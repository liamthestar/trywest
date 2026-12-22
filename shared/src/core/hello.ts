import { levelFor } from "./levels";
import { quoteFor, type Mood, type Quote } from "./quotes";
import { POINTS } from "./state";
import { dayKey, daysBetween, partOfDay } from "./time";
import type { State, Task } from "./types";

/** A line West says: a dictionary key and its values. */
export interface Line { key: string; values?: Record<string, string | number> }

export interface Hello {
  greeting: Line;
  /** The one thing worth knowing right now. */
  news: Line;
  /** What West would do first. */
  first: Task | null;
  mood: "happy" | "sleepy" | "cheer";
  quote: Quote;
}

const HEAVY = 6;

export function openTasks(state: State): Task[] {
  return state.tasks.filter(task => task.doneAt === null);
}

export function doneToday(state: State, now: number): Task[] {
  return state.tasks.filter(task => task.doneAt !== null && dayKey(task.doneAt) === dayKey(now));
}

/** The task left out last night wins. Otherwise the smallest one, since starting is the hard part. */
export function firstMove(state: State, now: number): Task | null {
  const open = openTasks(state);
  const left = state.tomorrow && state.tomorrow.setOn !== dayKey(now) ? open.find(task => task.id === state.tomorrow!.taskId) : undefined;
  return left ?? [...open].sort((a, b) => POINTS[a.size] - POINTS[b.size] || a.createdAt - b.createdAt)[0] ?? null;
}

export function composeHello(state: State, now: number): Hello {
  const part = partOfDay(now);
  const name = state.settings.name.trim();
  const open = openTasks(state);
  const done = doneToday(state, now);
  const drafts = state.drafts.filter(draft => draft.status === "waiting").length;
  const first = firstMove(state, now);
  const away = state.lastSeen === null ? 0 : daysBetween(state.lastSeen, now);
  const { into, span, next } = levelFor(state.points);

  const greeting: Line = { key: `hello.${part}${name ? "Name" : ""}`, values: { name } };
  let news: Line;
  if (away >= 3) news = { key: "hello.back", values: { n: away } };
  else if (first && state.tomorrow?.taskId === first.id && state.tomorrow.setOn !== dayKey(now)) news = { key: "hello.leftOut", values: { task: first.title } };
  else if (drafts > 0) news = { key: "hello.drafts", values: { n: drafts } };
  else if (open.length === 0 && done.length > 0) news = { key: "hello.allDone", values: { n: done.length } };
  else if (open.length === 0) news = { key: "hello.empty" };
  else if (part === "evening" && !state.tomorrow) news = { key: "hello.pickTomorrow" };
  else if (span - into <= 20) news = { key: "hello.nearly", values: { n: span - into, place: `place.${next}` } };
  else if (done.length > 0) news = { key: "hello.going", values: { done: done.length, n: open.length } };
  else news = { key: "hello.tasks", values: { n: open.length } };

  const stale = open.some(task => now - task.createdAt > 5 * 86_400_000);
  const mood: Mood = away >= 3 ? "back" : part === "evening" ? "evening" : open.length >= HEAVY ? "heavy" : stale ? "stuck" : open.length === 0 ? "light" : "start";
  return {
    greeting,
    news,
    first,
    mood: open.length === 0 && done.length > 0 ? "cheer" : part === "evening" ? "sleepy" : "happy",
    quote: quoteFor(mood, Math.floor((now - new Date(now).getTimezoneOffset() * 60_000) / 86_400_000)),
  };
}
