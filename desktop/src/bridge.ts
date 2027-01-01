import type { Action, Draft, NoteReview, ProviderId, State } from "@west/shared/core/types";

/** Why something failed, in a form a window can put into words. */
export interface Problem { code: "ai" | "signin" | "offline" | "read" | "mail" | "send" | "busy" | "limit" | "health" | "password" | "calendar" | "site" | "delete" | "server" | "asleep" | "download"; name?: string }
export type Result<T> = { ok: true; value: T } | { ok: false; problem: Problem };

export type AppProvider = "claude" | "codex" | "grok" | "opencode";
export type LocalProvider = "ollama" | "lmstudio" | "custom";
export type KeyProvider = "anthropic-key" | "openai-key" | "gemini-key" | "xai-key";
export type AppStatus = "ready" | "signed-out" | "missing";

export interface ModelChoice { id: string; name: string }
/** A server that talks like OpenAI's. The key is optional. */
export interface ServerDetails { url: string; key?: string }
/** What is happening while an answer is on its way: who is at it, and where it's looking. */
export interface Looking { thread: string; bot: string; where: string }

export interface Connections {
  apps: Record<AppProvider, AppStatus>;
  /** Whether something answers there and has a model. */
  local: Record<LocalProvider, boolean>;
  /** The address of the person's own server. */
  server: string | null;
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

/** Everything a window can do. Windows have no other access to the computer. */
export interface Bridge {
  platform: string;
  getState(): Promise<State>;
  onState(listener: (state: State) => void): () => void;
  act(action: WindowAction): void;
  connections(): Promise<Connections>;
  signIn(id: AppProvider): Promise<Result<AppStatus>>;
  getApp(id: AppProvider): void;
  /** Gets the company's app, then opens its sign-in page. */
  downloadApp(id: AppProvider): Promise<Result<AppStatus>>;
  onDownload(listener: (progress: { id: AppProvider; part: number }) => void): () => void;
  models(id: ProviderId): Promise<ModelChoice[]>;
  setServer(details: ServerDetails | null): Promise<Result<Connections>>;
  setKey(id: KeyProvider, key: string | null): Promise<Connections>;
  connectAccount(id: AccountId, details?: AccountDetails): Promise<Result<Connections>>;
  disconnectAccount(id: AccountId): Promise<Connections>;
  chat(words: string, thread?: string): Promise<Result<null>>;
  onLooking(listener: (now: Looking | null) => void): () => void;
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
  "bot/save", "bot/remove", "team/save", "team/remove",
];

export type { ProviderId };

declare global {
  interface Window { west: Bridge }
}
