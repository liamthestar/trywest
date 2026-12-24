/** Reading and writing email, with no network in it. */
export interface GmailPart { mimeType?: string; headers?: { name: string; value: string }[]; body?: { data?: string }; parts?: GmailPart[] }
export interface GmailMessage { id: string; threadId: string; internalDate: string; payload?: GmailPart }

export interface Mail {
  id: string;
  threadId: string;
  /** The email's own Message-ID, which keeps a reply in its conversation. */
  messageHeader: string;
  from: string;
  replyTo: string;
  subject: string;
  body: string;
  receivedAt: number;
  automated: boolean;
}

const ADDRESS = /^[^\s@<>()[\],;:"\\]+@[^\s@<>()[\],;:"\\]+\.[^\s@<>()[\],;:"\\]+$/;

/** The address out of `Sam Lee <sam@example.com>`, or nothing if there isn't exactly one good one. */
export function addressOf(value: string): string {
  const inside = [...value.matchAll(/<([^<>]*)>/g)].map(match => match[1]!.trim());
  const found = inside.length ? inside : value.split(",").map(part => part.trim());
  return found.length === 1 && ADDRESS.test(found[0]!) ? found[0]! : "";
}

const textOf = (part: GmailPart, type: string): string | null => {
  if (part.mimeType === type && part.body?.data) return Buffer.from(part.body.data, "base64url").toString("utf8");
  for (const child of part.parts ?? []) {
    const text = textOf(child, type);
    if (text) return text;
  }
  return null;
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'" };
/** More than anyone writes. Strangers decide how long an email is, so West stops reading here. */
const LONGEST = 400_000;

/** The words of an HTML email. Goes through it once, so no email can keep West busy for long. */
function plain(html: string): string {
  // Only A to Z, because other letters can change length and move everything after them.
  const small = html.replace(/[A-Z]+/g, part => part.toLowerCase()), gone = new Set<string>();
  /** The next one, asked for only once when there is none. */
  const find = (what: string, from: number) => {
    if (gone.has(what)) return -1;
    const at = small.indexOf(what, from);
    if (at < 0) gone.add(what);
    return at;
  };
  let words = "", at = 0;
  while (at < html.length) {
    const open = html.indexOf("<", at), close = open < 0 ? -1 : find(">", open);
    if (close < 0) { words += html.slice(at); break; }
    words += html.slice(at, open);
    at = close + 1;
    if (small.startsWith("<!--", open)) { const end = find("-->", open + 4); if (end >= 0) at = end + 3; continue; }
    const [, slash, name] = /^<(\/?)([a-z][a-z0-9]*)/.exec(small.slice(open, open + 12)) ?? [];
    if (name === "br" || (slash && /^(?:p|div|tr|li|h\d)$/.test(name!))) words += "\n";
    if (!slash && (name === "style" || name === "script" || name === "head")) {
      const end = find(`</${name}`, at), after = end < 0 ? -1 : find(">", end);
      if (after >= 0) at = after + 1;
    }
  }
  return words.replace(/&(#39|\w{1,8});/g, (whole, name: string) => ENTITIES[name] ?? whole);
}

/** Drops the quoted conversation under a reply and tidies the space. */
export function cleanBody(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const quote = lines.findIndex((line, i) => /^>/.test(line) && lines.slice(i, i + 3).every(next => /^>|^\s*$/.test(next)));
  const kept = quote > 0 ? lines.slice(0, /wrote:\s*$|schrieb|escribió|escreveu|yazdı|:\s*$/.test(lines[quote - 1]!) ? quote - 1 : quote) : lines;
  return kept.map(line => line.trimEnd()).join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 20_000);
}

export interface RawMail { id: string; threadId: string; receivedAt: number; from: string; replyTo: string; subject: string; messageHeader: string; text: string | null; html: string | null; listed: boolean; autoSubmitted: string; precedence: string }

/** One shape for mail, wherever it came from. */
export function mailFrom(mail: RawMail): Mail {
  const short = (value: string) => value.slice(0, 1000);
  const raw = { ...mail, from: short(mail.from), replyTo: short(mail.replyTo), subject: short(mail.subject), messageHeader: short(mail.messageHeader) };
  const automated =
    raw.listed ||
    /^(?!no$)./i.test(raw.autoSubmitted) ||
    /^(bulk|list|junk)$/i.test(raw.precedence) ||
    /^(no-?reply|do-?not-?reply|notifications?|mailer-daemon)([+@._-]|$)/i.test(addressOf(raw.from));
  return {
    id: raw.id,
    threadId: raw.threadId,
    messageHeader: raw.messageHeader,
    from: raw.from.replace(/\s*<[^>]*>\s*$/, "").replace(/^"|"$/g, "") || addressOf(raw.from),
    replyTo: addressOf(raw.replyTo || raw.from),
    subject: raw.subject,
    body: cleanBody((raw.text ?? plain((raw.html ?? "").slice(0, LONGEST))).slice(0, LONGEST)),
    receivedAt: raw.receivedAt,
    automated,
  };
}

export function readMessage(message: GmailMessage): Mail {
  const payload = message.payload ?? {};
  const header = (name: string) => payload.headers?.find(h => h.name.toLowerCase() === name)?.value ?? "";
  return mailFrom({
    id: message.id, threadId: message.threadId, receivedAt: Number(message.internalDate) || Date.now(),
    from: header("from"), replyTo: header("reply-to"), subject: header("subject"), messageHeader: header("message-id"),
    text: textOf(payload, "text/plain"), html: textOf(payload, "text/html"),
    listed: Boolean(header("list-unsubscribe") || header("list-id")), autoSubmitted: header("auto-submitted"), precedence: header("precedence"),
  });
}

/** One header line can never become two. */
const oneLine = (value: string) => value.replace(/[\r\n\0]+/g, " ").trim();
const encoded = (value: string) => {
  const clean = oneLine(value);
  if (/^[\x20-\x7e]*$/.test(clean)) return clean;
  // Each encoded word may be 75 characters at most, and must not split a character.
  const words: string[] = [];
  let part = "";
  for (const char of clean) {
    if (Buffer.byteLength(part + char) > 42) { words.push(part); part = ""; }
    part += char;
  }
  return [...words, part].map(word => `=?UTF-8?B?${Buffer.from(word).toString("base64")}?=`).join("\r\n ");
};

export function makeReply({ replyTo, subject, reply, messageHeader }: { replyTo: string; subject: string; reply: string; messageHeader?: string }): string {
  const to = addressOf(replyTo);
  if (!to) throw new Error("No good address to send to");
  const id = /^<[^\s<>]+>$/.test(messageHeader ?? "") ? messageHeader : undefined;
  return [
    `To: ${to}`,
    `Subject: ${encoded(/^re:/i.test(subject.trim()) ? subject : `Re: ${subject}`)}`,
    ...(id ? [`In-Reply-To: ${id}`, `References: ${id}`] : []),
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(reply.replace(/\r\n?|\n/g, "\r\n")).toString("base64").replace(/.{76}/g, "$&\r\n"),
  ].join("\r\n");
}

/** A gap West left for the person, such as [day that works]. */
export const hasGap = (reply: string) => /\[[^\]\n]{1,80}\]/.test(reply);
