import type { Call } from "./call";

export type Size = "quick" | "normal" | "big";
export type Lang = "en" | "de" | "es" | "pt" | "tr" | "ja" | "zh";
export type PlanId = "free" | "gotit" | "busy" | "workaholic";
export type ProviderId = "west" | "claude" | "codex" | "grok" | "anthropic-key" | "openai-key" | "gemini-key" | "xai-key" | "deepseek-key";
export type Feature = "mail" | "notes" | "reply" | "chat" | "screen";
/** How West talks about what is on your screen. */
export type Mood = "kind" | "passive" | "brutal";
export type Theme = "system" | "light" | "dark";
export type SoundId = "off" | "pop" | "marimba" | "bell";

export interface Task {
  id: string;
  title: string;
  size: Size;
  source: "you" | "mail" | "notes";
  createdAt: number;
  doneAt: number | null;
}

export interface Draft {
  id: string;
  /** Where it came from. "sample" drafts are made up and can never be sent. */
  origin: "gmail" | "email" | "pasted" | "sample";
  from: string;
  /** The address a reply goes to. */
  replyTo: string;
  subject: string;
  body: string;
  receivedAt: number;
  reply: string;
  why: string;
  status: "waiting" | "sent" | "skipped";
  threadId?: string;
  messageId?: string;
  references?: string;
}

export interface NoteReview {
  id: string;
  title: string;
  createdAt: number;
  summary: string;
  good: string[];
  decisions: string[];
  actions: { title: string; size: Size; added: boolean }[];
  unclear: string[];
}

export interface UsageEntry {
  at: number;
  feature: Feature;
  provider: ProviderId;
  tokens: number;
}

export interface Meeting {
  startedAt: number;
  endsAt: number;
  title: string;
  quiet: { mail: boolean; nudges: boolean; panel: boolean };
  helper: boolean;
  warned: boolean;
  /** The call West sits in on, and what it has heard so far. */
  call: (Call & { status: "asking" | "on" | "left" | "full"; heard: string }) | null;
}

export interface ChatMessage {
  id: string;
  at: number;
  who: "you" | "west";
  text: string;
  /** Where West looked before answering. */
  looked?: string[];
  /** Offers. Nothing happens until the person clicks one. */
  tasks?: { title: string; size: Size; added: boolean }[];
  reply?: { draft: Draft; taken: boolean };
}

/** One line per time something left this computer or was read from an account. Never what it said. */
export interface LogEntry { at: number; what: "ai" | "read" | "sent" | "heard" | "seen"; where: string; size: number }

export interface Settings {
  name: string;
  lang: Lang;
  theme: Theme;
  sound: SoundId;
  provider: ProviderId;
  openAtLogin: boolean;
  /** Gets new versions by itself. */
  autoUpdate: boolean;
  panelOpen: boolean;
  onboarded: boolean;
  /** Health information mode, and whether the person confirmed a signed agreement with their AI company. */
  health: boolean;
  agreed: boolean;
  /** West at the left edge of the screen, his mood, and whether he answers out loud. */
  sidekick: boolean;
  mood: Mood;
  voice: boolean;
  /** Days that finished mail, notes and chat are kept. 0 keeps them. */
  keepDays: number;
}


export interface State {
  version: 1;
  tasks: Task[];
  drafts: Draft[];
  notes: NoteReview[];
  usage: UsageEntry[];
  chat: ChatMessage[];
  log: LogEntry[];
  /** Points ever earned. */
  points: number;
  /** Highest level already celebrated, so a level-up shows once. */
  celebrated: number;
  /** Local dates on which at least one task was finished. */
  days: string[];
  /** The task left out for the next morning. */
  tomorrow: { taskId: string; setOn: string } | null;
  lastSeen: number | null;
  plan: PlanId;
  meeting: Meeting | null;
  settings: Settings;
}

export type Action =
  | { type: "task/add"; title: string; size: Size; source?: Task["source"] }
  | { type: "task/toggle"; id: string }
  | { type: "task/remove"; id: string }
  | { type: "task/tomorrow"; id: string | null }
  | { type: "level/celebrated" }
  | { type: "draft/add"; drafts: Draft[] }
  | { type: "draft/edit"; id: string; reply: string }
  | { type: "draft/status"; id: string; status: Draft["status"] }
  | { type: "draft/clearSamples" }
  | { type: "note/add"; note: NoteReview }
  | { type: "note/remove"; id: string }
  | { type: "note/take"; id: string; index: number }
  | { type: "usage/add"; entry: UsageEntry }
  | { type: "meeting/start"; title: string; minutes: number; quiet: Meeting["quiet"]; helper: boolean; link?: string }
  | { type: "meeting/set"; patch: Partial<Pick<Meeting, "helper" | "warned">> }
  | { type: "meeting/extend"; minutes: number }
  | { type: "meeting/end" }
  | { type: "settings"; patch: Partial<Settings> }
  | { type: "call/status"; status: NonNullable<Meeting["call"]>["status"] }
  | { type: "call/heard"; text: string }
  | { type: "chat/add"; message: ChatMessage }
  | { type: "chat/take"; id: string; index?: number }
  | { type: "chat/clear" }
  | { type: "log"; entry: LogEntry }
  | { type: "tidy" }
  | { type: "seen" };
