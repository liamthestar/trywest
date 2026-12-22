import { ImapFlow, type FetchMessageObject } from "imapflow";
import { simpleParser } from "mailparser";
import { createTransport } from "nodemailer";
import { makeReply, mailFrom, type Mail } from "../mail";
import { WestError } from "../problem";
import type { Secrets } from "../secrets";

export interface EmailAccount { address: string; password: string; imap: string; smtp: string }
const SECRET = "email";

/** The big providers. Everyone else is found as imap.<domain> and smtp.<domain>, or typed in. */
const KNOWN: [RegExp, string, string][] = [
  [/^(gmail|googlemail)\.com$/, "imap.gmail.com", "smtp.gmail.com"],
  [/^(icloud|me|mac)\.com$/, "imap.mail.me.com", "smtp.mail.me.com"],
  [/^yahoo\./, "imap.mail.yahoo.com", "smtp.mail.yahoo.com"],
  [/^aol\.com$/, "imap.aol.com", "smtp.aol.com"],
  [/^fastmail\.(com|fm)$/, "imap.fastmail.com", "smtp.fastmail.com"],
  [/^zoho\.com$/, "imap.zoho.com", "smtp.zoho.com"],
  [/^gmx\.(net|de|com)$/, "imap.gmx.net", "mail.gmx.net"],
];
export function serversFor(address: string): { imap: string; smtp: string } {
  const domain = address.split("@")[1]?.toLowerCase() ?? "";
  const known = KNOWN.find(([match]) => match.test(domain));
  return known ? { imap: known[1], smtp: known[2] } : { imap: `imap.${domain}`, smtp: `smtp.${domain}` };
}

const DAY = 86_400_000;

/** Email from any provider, with a password made for one app. Always encrypted on the way. */
export class Email {
  /** Tests use a server on this computer. */
  constructor(private secrets: Secrets, private ports = { imap: 993, smtp: 465, checked: true }) {}

  get account(): EmailAccount | null {
    try { return JSON.parse(this.secrets.get(SECRET) ?? "null") as EmailAccount | null; } catch { return null; }
  }

  async #open<T>(account: EmailAccount, work: (client: ImapFlow) => Promise<T>): Promise<T> {
    const client = new ImapFlow({ host: account.imap, port: this.ports.imap, secure: true, auth: { user: account.address, pass: account.password }, logger: false, tls: { rejectUnauthorized: this.ports.checked }, socketTimeout: 30_000, greetingTimeout: 15_000 });
    // Without a listener, a dropped line would end the app.
    client.on("error", () => {});
    try {
      await client.connect();
    } catch (error) {
      if ((error as { authenticationFailed?: boolean }).authenticationFailed) throw new WestError({ code: "password" }, error);
      throw new WestError({ code: "mail" }, error);
    }
    try {
      // Read only: West never marks mail as read, moves it or deletes it.
      const lock = await client.getMailboxLock("INBOX", { readOnly: true });
      try { return await work(client); } finally { lock.release(); }
    } finally { await client.logout().catch(() => client.close()); }
  }

  /** Saved only once it works. */
  async connect(account: EmailAccount): Promise<void> {
    await this.#open(account, async () => {});
    this.secrets.set(SECRET, JSON.stringify(account));
  }

  disconnect(): void { this.secrets.set(SECRET, null); }

  #need(): EmailAccount {
    const { account } = this;
    if (!account) throw new WestError({ code: "signin", name: "Email" });
    return account;
  }

  async #fetch(client: ImapFlow, uids: number[]): Promise<Mail[]> {
    const mails: Mail[] = [];
    const validity = client.mailbox && client.mailbox.uidValidity;
    for await (const message of client.fetch(uids.join(","), { uid: true, source: { maxLength: 400_000 }, internalDate: true }, { uid: true })) mails.push(await read(message, String(validity)));
    return mails;
  }

  /** New mail from people from the last three days, oldest first. */
  async unread(seen: ReadonlySet<string>): Promise<Mail[]> {
    return this.#open(this.#need(), async client => {
      const uids = (await client.search({ seen: false, since: new Date(Date.now() - 3 * DAY) }, { uid: true })) || [];
      const validity = client.mailbox && client.mailbox.uidValidity;
      const fresh = uids.filter(uid => !seen.has(`${validity}:${uid}`)).slice(-15);
      return fresh.length ? (await this.#fetch(client, fresh)).sort((a, b) => a.receivedAt - b.receivedAt) : [];
    });
  }

  /** The newest mail that matches, newest first. */
  async search({ words, from, days }: MailSearch): Promise<Mail[]> {
    return this.#open(this.#need(), async client => {
      const uids = (await client.search({ since: new Date(Date.now() - days * DAY), ...(from ? { from } : {}), ...(words ? { text: words } : {}) }, { uid: true })) || [];
      const last = uids.slice(-8);
      return last.length ? (await this.#fetch(client, last)).sort((a, b) => b.receivedAt - a.receivedAt) : [];
    });
  }

  async read(id: string): Promise<Mail | null> {
    const uid = Number(/^\d+:(\d+)$/.exec(id)?.[1]);
    return uid ? this.#open(this.#need(), async client => (await this.#fetch(client, [uid]))[0] ?? null) : null;
  }

  async send(mail: { replyTo: string; subject: string; reply: string; messageHeader?: string }): Promise<void> {
    const account = this.#need();
    const transport = createTransport({ host: account.smtp, port: this.ports.smtp, secure: true, auth: { user: account.address, pass: account.password }, tls: { rejectUnauthorized: this.ports.checked }, connectionTimeout: 20_000 });
    try {
      await transport.sendMail({ envelope: { from: account.address, to: [mail.replyTo] }, raw: `From: ${account.address}\r\nDate: ${new Date().toUTCString().replace("GMT", "+0000")}\r\n${makeReply(mail)}` });
    } finally { transport.close(); }
  }
}

export interface MailSearch { words: string; from: string; days: number }

async function read(message: FetchMessageObject, validity: string): Promise<Mail> {
  const mail = await simpleParser(message.source ?? Buffer.alloc(0), { skipHtmlToText: true, skipTextToHtml: true, skipImageLinks: true });
  const line = (name: string) => { const value = mail.headers.get(name); return typeof value === "string" ? value : value ? "yes" : ""; };
  return mailFrom({
    id: `${validity}:${message.uid}`, threadId: "", receivedAt: new Date(message.internalDate ?? Date.now()).getTime(),
    from: mail.from?.text ?? "", replyTo: mail.replyTo?.text ?? "", subject: mail.subject ?? "", messageHeader: mail.messageId ?? "",
    text: mail.text ?? null, html: mail.html || null,
    listed: mail.headers.has("list"), autoSubmitted: line("auto-submitted"), precedence: line("precedence"),
  });
}
