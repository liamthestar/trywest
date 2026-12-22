import { levelFor, unlocked } from "./levels";
import { planFor } from "./plans";
import { dayKey } from "./time";
import type { Action, Settings, Size, State, Task } from "./types";

export const POINTS: Record<Size, number> = { quick: 5, normal: 10, big: 20 };
const SIZES: readonly string[] = ["quick", "normal", "big"];
const KEEP_USAGE_MS = 400 * 86_400_000;

export const emptyState = (): State => ({
  version: 1,
  tasks: [],
  drafts: [],
  notes: [],
  usage: [],
  points: 0,
  celebrated: 1,
  days: [],
  tomorrow: null,
  lastSeen: null,
  plan: "free",
  meeting: null,
  settings: {
    name: "",
    lang: "en",
    theme: "system",
    sound: "pop",
    outfit: "none",
    provider: "west",
    openAtLogin: true,
    panelOpen: true,
    onboarded: false,
  },
});

let counter = 0;
export const newId = (now: number) => `${now.toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function applyAction(state: State, action: Action, now: number): State {
  switch (action.type) {
    case "task/add": {
      const title = action.title.trim().slice(0, 300);
      if (!title) return state;
      const task: Task = { id: newId(now), title, size: action.size, source: action.source ?? "you", createdAt: now, doneAt: null };
      return { ...state, tasks: [...state.tasks, task] };
    }
    case "task/toggle": {
      const task = state.tasks.find(t => t.id === action.id);
      if (!task) return state;
      const done = task.doneAt === null;
      const tasks = state.tasks.map(t => (t.id === task.id ? { ...t, doneAt: done ? now : null } : t));
      const points = Math.max(0, state.points + (done ? 1 : -1) * POINTS[task.size]);
      // The day counts while at least one task finished on it is still finished.
      const day = dayKey(done ? now : task.doneAt!);
      const others = state.days.filter(d => d !== day);
      const counts = tasks.some(t => t.doneAt !== null && dayKey(t.doneAt) === day);
      return {
        ...state,
        tasks,
        points,
        days: counts ? [...others, day].sort() : others,
        tomorrow: done && state.tomorrow?.taskId === task.id ? null : state.tomorrow,
      };
    }
    case "task/remove":
      return {
        ...state,
        tasks: state.tasks.filter(t => t.id !== action.id),
        tomorrow: state.tomorrow?.taskId === action.id ? null : state.tomorrow,
      };
    case "task/tomorrow":
      return { ...state, tomorrow: action.id ? { taskId: action.id, setOn: dayKey(now) } : null };
    case "level/celebrated":
      return { ...state, celebrated: Math.max(state.celebrated, levelFor(state.points).level) };
    case "draft/add": {
      const known = new Set(state.drafts.map(d => d.messageId ?? d.id));
      const fresh = action.drafts.filter(d => !known.has(d.messageId ?? d.id));
      return fresh.length ? { ...state, drafts: [...fresh, ...state.drafts].slice(0, 200) } : state;
    }
    case "draft/edit":
      return { ...state, drafts: state.drafts.map(d => (d.id === action.id ? { ...d, reply: action.reply } : d)) };
    case "draft/status":
      return { ...state, drafts: state.drafts.map(d => (d.id === action.id ? { ...d, status: action.status } : d)) };
    case "draft/clearSamples":
      return { ...state, drafts: state.drafts.filter(d => d.origin !== "sample") };
    case "note/add":
      return { ...state, notes: [action.note, ...state.notes].slice(0, 100) };
    case "note/remove":
      return { ...state, notes: state.notes.filter(n => n.id !== action.id) };
    case "note/take": {
      const item = state.notes.find(n => n.id === action.id)?.actions[action.index];
      if (!item || item.added) return state;
      const notes = state.notes.map(n =>
        n.id === action.id ? { ...n, actions: n.actions.map((a, i) => (i === action.index ? { ...a, added: true } : a)) } : n,
      );
      return applyAction({ ...state, notes }, { type: "task/add", title: item.title, size: item.size, source: "notes" }, now);
    }
    case "usage/add":
      return { ...state, usage: [...state.usage.filter(u => u.at > now - KEEP_USAGE_MS), action.entry] };
    case "meeting/start": {
      const minutes = Math.min(Math.max(1, Math.round(action.minutes)), planFor(state.plan).meetingMinutes);
      return {
        ...state,
        meeting: {
          startedAt: now,
          endsAt: now + minutes * 60_000,
          title: action.title.trim().slice(0, 120),
          quiet: action.quiet,
          helper: action.helper,
          warned: false,
        },
      };
    }
    case "meeting/set":
      return state.meeting ? { ...state, meeting: { ...state.meeting, ...action.patch } } : state;
    case "meeting/extend": {
      if (!state.meeting) return state;
      const cap = state.meeting.startedAt + planFor(state.plan).meetingMinutes * 60_000;
      const endsAt = Math.min(state.meeting.endsAt + action.minutes * 60_000, cap);
      return { ...state, meeting: { ...state.meeting, endsAt, warned: endsAt - now < 5 * 60_000 } };
    }
    case "meeting/end":
      return { ...state, meeting: null };
    case "settings": {
      const settings: Settings = { ...state.settings, ...action.patch };
      const open = unlocked(state.points);
      // A locked reward can't be worn, whatever a window asks for.
      if (!open.outfits.includes(settings.outfit)) settings.outfit = state.settings.outfit;
      if (!open.sounds.includes(settings.sound)) settings.sound = state.settings.sound;
      return { ...state, settings };
    }
    case "seen":
      return { ...state, lastSeen: now };
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const list = <T>(value: unknown, ok: (item: Record<string, unknown>) => boolean): T[] =>
  Array.isArray(value) ? (value.filter(item => isObject(item) && ok(item)) as T[]) : [];

/** Reads a saved file. Anything missing or damaged falls back to a safe default, and the rest is kept. */
export function loadState(raw: unknown): State {
  const base = emptyState();
  if (!isObject(raw)) return base;
  const settings = isObject(raw.settings) ? raw.settings : {};
  const kept = Object.fromEntries(
    Object.entries(base.settings).map(([key, fallback]) => [key, typeof settings[key] === typeof fallback ? settings[key] : fallback]),
  ) as unknown as Settings;
  const number = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback);
  const meeting = isObject(raw.meeting) && typeof raw.meeting.endsAt === "number" && isObject(raw.meeting.quiet) ? (raw.meeting as unknown as State["meeting"]) : null;
  const tomorrow = isObject(raw.tomorrow) && typeof raw.tomorrow.taskId === "string" && typeof raw.tomorrow.setOn === "string" ? (raw.tomorrow as unknown as State["tomorrow"]) : null;
  return {
    ...base,
    tasks: list(raw.tasks, t => typeof t.id === "string" && typeof t.title === "string" && SIZES.includes(String(t.size)) && (t.doneAt === null || typeof t.doneAt === "number")),
    drafts: list(raw.drafts, d => typeof d.id === "string" && typeof d.reply === "string" && typeof d.body === "string"),
    notes: list(raw.notes, n => typeof n.id === "string" && ["good", "decisions", "actions", "unclear"].every(key => Array.isArray(n[key]))),
    usage: list(raw.usage, u => typeof u.at === "number" && typeof u.tokens === "number"),
    days: Array.isArray(raw.days) ? raw.days.filter(d => typeof d === "string") : [],
    points: number(raw.points, 0),
    celebrated: Math.max(1, number(raw.celebrated, 1)),
    lastSeen: typeof raw.lastSeen === "number" ? raw.lastSeen : null,
    plan: planFor(raw.plan as State["plan"]).id,
    tomorrow,
    meeting,
    settings: kept,
  };
}
