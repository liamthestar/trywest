export type Size = "quick" | "normal" | "big";
export type Lang = "en" | "de" | "es" | "pt" | "tr" | "ja" | "zh";
export type PlanId = "free" | "gotit" | "busy" | "workaholic";
export type ProviderId = "west" | "claude" | "codex" | "grok" | "anthropic-key" | "openai-key" | "gemini-key" | "xai-key";
export type Feature = "mail" | "notes" | "reply";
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
  origin: "gmail" | "pasted" | "sample";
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
}

export interface Settings {
  name: string;
  lang: Lang;
  theme: Theme;
  sound: SoundId;
  outfit: OutfitId;
  provider: ProviderId;
  openAtLogin: boolean;
  panelOpen: boolean;
  onboarded: boolean;
}

export type OutfitId = "none" | "scarf" | "glasses" | "shades" | "headphones" | "sailor";

export interface State {
  version: 1;
  tasks: Task[];
  drafts: Draft[];
  notes: NoteReview[];
  usage: UsageEntry[];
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
  | { type: "meeting/start"; title: string; minutes: number; quiet: Meeting["quiet"]; helper: boolean }
  | { type: "meeting/set"; patch: Partial<Pick<Meeting, "helper" | "warned">> }
  | { type: "meeting/extend"; minutes: number }
  | { type: "meeting/end" }
  | { type: "settings"; patch: Partial<Settings> }
  | { type: "seen" };
