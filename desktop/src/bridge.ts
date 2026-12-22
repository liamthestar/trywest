import type { ScreenAnswer } from "@west/shared/core/screen";
import type { Action, Draft, NoteReview, ProviderId, State } from "@west/shared/core/types";

/** Why something failed, in a form a window can put into words. */
export interface Problem { code: "ai" | "signin" | "offline" | "read" | "mail" | "send" | "busy" | "limit" | "health" | "password" | "calendar" | "site" | "delete" | "mic" | "screen" | "unheard"; name?: string }
export type Result<T> = { ok: true; value: T } | { ok: false; problem: Problem };

export type AppProvider = "claude" | "codex" | "grok";
export type KeyProvider = "anthropic-key" | "openai-key" | "gemini-key" | "xai-key" | "deepseek-key";
export type AppStatus = "ready" | "signed-out" | "missing";

export interface Connections {
  apps: Record<AppProvider, AppStatus>;
  keys: Record<KeyProvider, boolean>;
  gmail: "off" | "disconnected" | "connected";
  /** The address of the connected mailbox. */
  email: string | null;
  calendar: boolean;
  notion: boolean;
  linear: boolean;
}

export type AccountId = "gmail" | "email" | "calendar" | "notion" | "linear";
/** What the person typed to connect an account. Servers are only needed for an unusual provider. */
export interface AccountDetails { address?: string; password?: string; imap?: string; smtp?: string; link?: string }

/** What is known about newer versions. "manual" means this copy can't replace itself. */
export interface UpdateState { version: string; status: "none" | "loading" | "ready" | "failed" | "manual"; next?: string }
/** Seconds Buddy has spent in calls this month, and what is left today on top when the person uses their own AI. */
export interface BuddyTime { used: number; limit: number; extra: number }

/** What the sidekick is doing. The bubble and the marks both draw from this. */
export interface SidekickState {
  status: "off" | "listening" | "thinking" | "talking";
  /** In a call West listens again after every answer, until the person hangs up. */
  call: boolean;
  /** Shows the bubble's card instead of only the logo. */
  open: boolean;
  said: string;
  answer: ScreenAnswer | null;
  /** The point being talked about. -1 while West says the first line. */
  step: number;
  /** The answer went to the chat, where there may be a reply or a task to look at. */
  inChat: boolean;
  problem: Problem | null;
  /** Goes up with each question, so a window can tell an old answer from a new one. */
  turn: number;
}
export type SidekickAction = "talk" | "call" | "stop" | "close" | "done" | "allow";
/** Where the mouse is, inside the marks window. */
export interface Spot { x: number; y: number }

/** Everything a window can do. Windows have no other access to the computer. */
export interface Bridge {
  platform: string;
  getState(): Promise<State>;
  onState(listener: (state: State) => void): () => void;
  act(action: WindowAction): void;
  connections(): Promise<Connections>;
  signIn(id: AppProvider): Promise<Result<AppStatus>>;
  getApp(id: AppProvider): void;
  setKey(id: KeyProvider, key: string | null): Promise<Connections>;
  connectAccount(id: AccountId, details?: AccountDetails): Promise<Result<Connections>>;
  disconnectAccount(id: AccountId): Promise<Connections>;
  chat(words: string): Promise<Result<null>>;
  /** Where West is looking right now. Empty when it isn't. */
  onLooking(listener: (where: string) => void): () => void;
  /** A piece of the call West sits in. */
  heard(sound: ArrayBuffer): Promise<void>;
  showSeat(): void;
  /** Null when the server can't be asked. */
  buddy(): Promise<BuddyTime | null>;
  update(): Promise<UpdateState>;
  onUpdate(listener: (update: UpdateState) => void): () => void;
  checkUpdate(): Promise<UpdateState>;
  installUpdate(): void;
  getUpdate(): void;
  saveLog(): Promise<boolean>;
  deleteAll(): Promise<Result<null>>;
  openLegal(page: LegalPage): void;
  checkMail(): Promise<Result<{ added: number }>>;
  draftReply(email: string): Promise<Result<Draft | null>>;
  sampleMail(): Promise<Result<{ added: number }>>;
  sendDraft(id: string): Promise<Result<null>>;
  reviewNotes(notes: string): Promise<Result<NoteReview>>;
  suggest(said: string): Promise<Result<string[]>>;
  openMain(screen?: string): void;
  /** What West heard in a call when it couldn't be sorted. */
  onUnsorted(listener: (heard: string) => void): () => void;
  onScreen(listener: (screen: string) => void): () => void;
  resizeBar(height: number): void;
  openFocusSettings(): void;
  sidekick(): Promise<SidekickState>;
  onSidekick(listener: (state: SidekickState) => void): () => void;
  sidekickDo(action: SidekickAction): void;
  /** What the person said, as sound or typed. Null when nothing was heard. */
  sidekickSaid(words: ArrayBuffer | string | null): void;
  sidekickStep(step: number): void;
  sidekickNoMic(): void;
  /** Asks the bubble to stop listening and send what it has. */
  onSidekickFinish(listener: () => void): () => void;
  /** A line in West's voice. Null means the computer's own voice should say it. */
  sidekickVoice(line: string): Promise<ArrayBuffer | null>;
  resizeSidekick(width: number, height: number): void;
  onSpot(listener: (spot: Spot) => void): () => void;
}

export type LegalPage = "privacy" | "terms" | "health";

/** What a window may change by itself. Usage, plans and sent mail are up to the main process. */
export type WindowAction = Exclude<
  Action,
  { type: "usage/add" } | { type: "draft/add" } | { type: "note/add" } | { type: "seen" } | { type: "log" } | { type: "tidy" } | { type: "chat/add" } | { type: "call/heard" } | { type: "call/status" }
>;

export const WINDOW_ACTIONS: readonly WindowAction["type"][] = [
  "task/add", "task/toggle", "task/remove", "task/tomorrow", "level/celebrated", "draft/edit", "draft/status", "draft/clearSamples",
  "note/remove", "note/take", "meeting/start", "meeting/set", "meeting/extend", "meeting/end", "settings", "chat/take", "chat/clear",
];

export type { ProviderId };

declare global {
  interface Window { west: Bridge }
}
