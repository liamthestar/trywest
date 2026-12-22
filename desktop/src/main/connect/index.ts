import type { Mail } from "../mail";
import type { Gmail } from "../gmail";
import { WestError } from "../problem";
import type { Secrets } from "../secrets";
import type { Store } from "../store";
import { Calendar } from "./calendar";
import { Email, type MailSearch } from "./email";
import { SITES, ToolSites, type ToolSite } from "./tools";

export interface MailBox {
  unread(seen: ReadonlySet<string>): Promise<Mail[]>;
  search(what: MailSearch): Promise<Mail[]>;
  read(id: string): Promise<Mail | null>;
  send(mail: { replyTo: string; subject: string; reply: string; threadId?: string; messageHeader?: string }): Promise<void>;
}

const text = (value: unknown, max = 200) => (typeof value === "string" || typeof value === "number" ? String(value).trim().slice(0, max) : "");
const sites = Object.keys(SITES) as ToolSite[];

/** What a lookup found, and where, in words for the person. */
export interface Looked { where: string; found: string; mails: Mail[] }

/** Every account the person connected. Reading only: the one thing West can send is a reply the person clicked Send on. */
export class Connections {
  readonly email: Email;
  readonly calendar: Calendar;
  readonly sites: ToolSites;

  constructor(private store: Store, secrets: Secrets, readonly gmail: Gmail, openPage: (url: string) => void) {
    this.email = new Email(secrets);
    this.calendar = new Calendar(secrets);
    this.sites = new ToolSites(secrets, openPage);
  }

  /** The mailbox to use, and what to call it. */
  mail(): { box: MailBox; kind: "gmail" | "email"; name: string } | null {
    if (this.gmail.status === "connected") return { box: this.gmail, kind: "gmail", name: "Gmail" };
    const { account } = this.email;
    return account ? { box: this.email, kind: "email", name: account.address } : null;
  }

  /** Notion and Linear stay out of health information mode. */
  #siteOpen(site: ToolSite): boolean { return !this.store.state.settings.health && this.sites.connected(site); }

  /** The list the AI chooses from. */
  async tools(now: Date): Promise<string> {
    const lines = [`Now: ${now.toLocaleString("en-GB", { weekday: "long", dateStyle: undefined, day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}, ${Intl.DateTimeFormat().resolvedOptions().timeZone}.`,
      "west.tasks {} : the to-do list in West", 'west.notes {"words"?: string} : reviewed meeting notes in West'];
    if (this.mail()) lines.push('mail.search {"words"?: string, "from"?: string, "days"?: number} : finds emails, newest first, with the start of each. words must appear together in the email, so use one or two', 'mail.read {"id": string} : one whole email');
    if (this.calendar.connected) lines.push('calendar.list {"from": "YYYY-MM-DD", "days": number} : what is in the calendar');
    for (const site of sites) {
      if (!this.#siteOpen(site)) continue;
      for (const tool of await this.sites.tools(site).catch(() => [])) lines.push(`${site}.${tool.name} {${tool.input}} : ${tool.about}`);
    }
    const off = [!this.mail() && "email", !this.calendar.connected && "calendar", ...sites.map(site => !this.#siteOpen(site) && SITES[site].name)].filter(Boolean);
    if (off.length) lines.push(`Not connected: ${off.join(", ")}.`);
    return lines.join("\n");
  }

  #log(where: string, size: number): void { this.store.act({ type: "log", entry: { at: Date.now(), what: "read", where, size } }); }

  async look(tool: string, input: Record<string, unknown>): Promise<Looked> {
    const { state } = this.store;
    if (tool === "west.tasks") return { where: "tasks", mails: [], found: state.tasks.filter(t => !t.doneAt || t.doneAt > Date.now() - 7 * 86_400_000).slice(-60).map(t => `${t.doneAt ? "done" : "open"}: ${t.title}`).join("\n") || "The list is empty." };
    if (tool === "west.notes") {
      const words = text(input.words).toLowerCase();
      const notes = state.notes.filter(note => !words || JSON.stringify(note).toLowerCase().includes(words)).slice(0, 5);
      return { where: "notes", mails: [], found: notes.map(n => `${new Date(n.createdAt).toDateString()}: ${n.title}\n${n.summary}\nDecided: ${n.decisions.join("; ")}\nTo do: ${n.actions.map(a => a.title).join("; ")}`).join("\n\n") || "No notes match." };
    }
    if (tool === "mail.search" || tool === "mail.read") {
      const mail = this.mail();
      if (!mail) throw new WestError({ code: "signin", name: "Email" });
      const one = tool === "mail.read" ? await mail.box.read(text(input.id, 100)) : null;
      const mails = tool === "mail.read" ? (one ? [one] : []) : await mail.box.search({ words: text(input.words), from: text(input.from), days: Math.min(Math.max(Number(input.days) || 30, 1), 730) });
      this.#log(mail.name, mails.length);
      return { where: mail.name, mails, found: mails.map(m => `id: ${m.id}\nFrom: ${m.from} <${m.replyTo}>\nDate: ${new Date(m.receivedAt).toString().slice(0, 21)}\nSubject: ${m.subject}\n${m.body.slice(0, tool === "mail.read" ? 9000 : 500)}`).join("\n---\n") || "No email matches." };
    }
    if (tool === "calendar.list") {
      const [year, month, day] = /^(\d{4})-(\d\d)-(\d\d)/.exec(text(input.from))?.slice(1).map(Number) ?? [];
      const now = new Date(), from = year ? new Date(year, month! - 1, day) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const to = new Date(from); to.setDate(to.getDate() + Math.min(Math.max(Number(input.days) || 1, 1), 62));
      const events = await this.calendar.events(from.getTime(), to.getTime());
      this.#log("Calendar", events.length);
      const time = (at: number) => new Date(at).toTimeString().slice(0, 5);
      return { where: "calendar", mails: [], found: events.map(e => `${new Date(e.start).toDateString()} ${e.allDay ? "all day" : `${time(e.start)} to ${time(e.end)}`}: ${e.title}${e.where && ` (${e.where})`}${e.notes && `\n  ${e.notes.replace(/\s+/g, " ").slice(0, 200)}`}`).join("\n") || "Nothing in the calendar then." };
    }
    const site = sites.find(name => tool.startsWith(`${name}.`));
    if (site && this.#siteOpen(site)) {
      const found = await this.sites.use(site, tool.slice(site.length + 1), input);
      this.#log(SITES[site].name, 1);
      return { where: SITES[site].name, mails: [], found: found.slice(0, 9000) || "Nothing found." };
    }
    return { where: "", mails: [], found: `There is no tool called ${tool.slice(0, 60)}.` };
  }

  async disconnectAll(): Promise<void> {
    await this.gmail.disconnect();
    this.email.disconnect();
    this.calendar.disconnect();
    for (const site of sites) await this.sites.disconnect(site);
  }
}
