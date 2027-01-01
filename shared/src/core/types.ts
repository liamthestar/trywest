import type { BotColor, EXTRAS, EYES, MOUTHS, SHAPES, TEXTURES } from "./bots";
import type { Call } from "./call";

export type Size = "quick" | "normal" | "big";
export type Lang = "en" | "de" | "es" | "pt" | "tr" | "ja" | "zh";
export type PlanId = "free" | "gotit" | "busy" | "workaholic";
export type ProviderId = "west" | "claude" | "codex" | "grok" | "opencode" | "ollama" | "lmstudio" | "custom" | "anthropic-key" | "openai-key" | "gemini-key" | "xai-key";
export type Feature = "mail" | "notes" | "reply" | "chat";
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
  /** Which chat it's in: a bot's id, or "team". West's own chat has none. */
  thread?: string;
  /** The bot that said it. The name is kept for after the bot is gone. */
  by?: { id: string; name: string };
  /** Where West looked before answering. */
  looked?: string[];
  /** Offers. Nothing happens until the person clicks one. */
  tasks?: { title: string; size: Size; added: boolean }[];
  reply?: { draft: Draft; taken: boolean };
}

export interface BotLook {
  texture: (typeof TEXTURES)[number];
  shape: (typeof SHAPES)[number];
  color: BotColor;
  eyes: (typeof EYES)[number];
  mouth: (typeof MOUTHS)[number];
  extra: (typeof EXTRAS)[number];
}

export interface Bot {
  id: string;
  name: string;
  /** What it's for and how it should talk, in the person's words. */
  job: string;
  look: BotLook;
  /** The AI it thinks with. Null follows West's. */
  provider: ProviderId | null;
  /** Empty lets the AI choose. */
  model: string;
  createdAt: number;
}

export interface Team { name: string; bots: string[] }

/** One line per time something left this computer or was read from an account. Never what it said. */
export interface LogEntry { at: number; what: "ai" | "read" | "sent" | "heard"; where: string; size: number }

export interface Settings {
  name: string;
  lang: Lang;
  theme: Theme;
  sound: SoundId;
  provider: ProviderId;
  /** The model picked for an AI that offers several. */
  models: Partial<Record<ProviderId, string>>;
  openAtLogin: boolean;
  /** Gets new versions by itself. */
  autoUpdate: boolean;
  panelOpen: boolean;
  onboarded: boolean;
  /** Health information mode, and whether the person confirmed a signed agreement with their AI company. */
  health: boolean;
  agreed: boolean;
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
  bots: Bot[];
  /** Null until the person puts at least two bots together. */
  team: Team | null;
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
  | { type: "chat/clear"; thread?: string }
  | { type: "bot/save"; bot: Omit<Bot, "createdAt"> }
  | { type: "bot/remove"; id: string }
  | { type: "team/save"; name: string; bots: string[] }
  | { type: "team/remove" }
  | { type: "log"; entry: LogEntry }
  | { type: "tidy" }
  | { type: "seen" };
