import { applyAction, loadState } from "@west/shared/core/state";
import type { Action, State } from "@west/shared/core/types";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

/** Replaces a file in one step, so a crash can't leave half of it. */
export function writeWhole(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(`${path}.new`, text, { mode: 0o600 });
  renameSync(`${path}.new`, path);
}

/** Locks and unlocks what is written to disk. */
export interface Seal { close(text: string): string; open(text: string): string }
const SEALED = "west1:";

/** Whether the saved file can be opened. False when the keychain won't give its key. */
export function canOpen(path: string, seal: Seal | null): boolean {
  let text: string;
  try { text = readFileSync(path, "utf8"); } catch { return true; }
  if (!text.startsWith(SEALED)) return true;
  try { return Boolean(seal?.open(text.slice(SEALED.length))); } catch { return false; }
}

/** Owns everything West remembers. Windows only see copies. */
export class Store {
  #state: State;
  #listeners = new Set<(state: State, before: State) => void>();

  constructor(readonly path: string, private seal: Seal | null = null) {
    this.#state = loadState(this.#read());
    // A file from before West locked them is locked right away.
    if (seal && this.#open) this.#write();
  }

  /** Whether the file on disk was plain text. */
  #open = false;

  #read(): unknown {
    let text: string;
    try { text = readFileSync(this.path, "utf8"); } catch { return null; }
    this.#open = !text.startsWith(SEALED);
    try { return JSON.parse(text.startsWith(SEALED) ? this.seal!.open(text.slice(SEALED.length)) : text); } catch {
      // Start clean, but keep what was there.
      copyFileSync(this.path, `${this.path}.damaged-${Date.now()}`);
      return null;
    }
  }

  get state(): State { return this.#state; }

  act(action: Action, now = Date.now()): void {
    const before = this.#state;
    const next = applyAction(before, action, now);
    if (next === before) return;
    this.#state = next;
    this.#write();
    for (const listener of this.#listeners) listener(next, before);
  }

  #write(): void {
    const text = JSON.stringify(this.#state);
    writeWhole(this.path, this.seal ? SEALED + this.seal.close(text) : text);
  }

  /** Back to a first start, older damaged copies included. */
  reset(): void {
    const before = this.#state, folder = dirname(this.path), name = basename(this.path);
    for (const file of readdirSync(folder)) if (file.startsWith(`${name}.damaged-`)) rmSync(join(folder, file));
    this.#state = applyAction(loadState(null), { type: "settings", patch: { lang: before.settings.lang, theme: before.settings.theme } }, Date.now());
    this.#write();
    for (const listener of this.#listeners) listener(this.#state, before);
  }

  onChange(listener: (state: State, before: State) => void): void { this.#listeners.add(listener); }
}
