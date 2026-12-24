import ICAL from "ical.js";
import { WestError } from "../problem";
import type { Secrets } from "../secrets";

const SECRET = "calendar";
const LARGEST = 15_000_000;
export interface CalendarEvent { title: string; start: number; end: number; allDay: boolean; where: string; notes: string }

/** A calendar's private link, as Google, Outlook and iCloud give out. It can only be read. */
export function calendarLink(value: string): string | null {
  try {
    const url = new URL(value.trim().replace(/^webcals?:/i, "https:"));
    return url.protocol === "https:" && !url.username ? url.href : null;
  } catch { return null; }
}

/** Everything between two moments, repeats included, earliest first. */
export function eventsBetween(ics: string, from: number, to: number): CalendarEvent[] {
  const calendar = new ICAL.Component(ICAL.parse(ics) as unknown as string);
  for (const zone of calendar.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(zone);
  const events = calendar.getAllSubcomponents("vevent").map(part => new ICAL.Event(part));
  const found: CalendarEvent[] = [];
  const add = (event: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
    if (event.component.getFirstPropertyValue("status") === "CANCELLED") return;
    const [a, b] = [start.toJSDate().getTime(), end.toJSDate().getTime()];
    if (b > from && a < to) found.push({ title: event.summary ?? "", start: a, end: b, allDay: start.isDate, where: event.location ?? "", notes: (event.description ?? "").slice(0, 2000) });
  };
  for (const event of events) {
    if (event.isRecurrenceException()) continue;
    if (!event.isRecurring()) { add(event, event.startDate, event.endDate); continue; }
    for (const other of events) if (other.isRecurrenceException() && other.uid === event.uid) event.relateException(other);
    const each = event.iterator();
    // A daily event since 2010 is about 6,000 steps. This stops anything endless.
    for (let i = 0, next = each.next(); next && i < 20_000; i++, next = each.next()) {
      if (next.toJSDate().getTime() > to) break;
      const { item, startDate, endDate } = event.getOccurrenceDetails(next);
      add(item, startDate, endDate);
    }
  }
  return found.sort((a, b) => a.start - b.start).slice(0, 60);
}

export class Calendar {
  #saved: { text: string; at: number } | null = null;

  constructor(private secrets: Secrets, private get: typeof fetch = (...args) => fetch(...args)) {}

  get connected(): boolean { return Boolean(this.secrets.get(SECRET)); }

  async #load(link: string): Promise<string> {
    const response = await this.get(link, { signal: AbortSignal.timeout(30_000), redirect: "follow" });
    if (!response.ok || !response.url.startsWith("https:")) throw new WestError({ code: "calendar" }, response.status);
    const parts: Uint8Array[] = [];
    let size = 0;
    // Stops while it loads, not after, so a huge file can't fill the memory.
    for await (const part of response.body ?? []) { size += part.length; if (size > LARGEST) throw new WestError({ code: "calendar" }); parts.push(part); }
    const text = new TextDecoder().decode(Buffer.concat(parts));
    if (!text.trimStart().startsWith("BEGIN:VCALENDAR")) throw new WestError({ code: "calendar" });
    return text;
  }

  async connect(value: string): Promise<void> {
    const link = calendarLink(value);
    if (!link) throw new WestError({ code: "calendar" });
    this.#saved = { text: await this.#load(link), at: Date.now() };
    this.secrets.set(SECRET, link);
  }

  disconnect(): void { this.secrets.set(SECRET, null); this.#saved = null; }

  async events(from: number, to: number): Promise<CalendarEvent[]> {
    const link = this.secrets.get(SECRET);
    if (!link) throw new WestError({ code: "signin", name: "Calendar" });
    if (!this.#saved || Date.now() - this.#saved.at > 5 * 60_000) this.#saved = { text: await this.#load(link), at: Date.now() };
    return eventsBetween(this.#saved.text, from, to);
  }
}
