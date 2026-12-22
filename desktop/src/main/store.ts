import { applyAction, loadState } from "@west/shared/core/state";
import type { Action, State } from "@west/shared/core/types";
import { copyFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** Replaces a file in one step, so a crash can't leave half of it. */
export function writeWhole(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(`${path}.new`, text, { mode: 0o600 });
  renameSync(`${path}.new`, path);
}

/** Owns everything West remembers. Windows only see copies. */
export class Store {
  #state: State;
  #listeners = new Set<(state: State, before: State) => void>();

  constructor(readonly path: string) {
    this.#state = loadState(this.#read());
  }

  #read(): unknown {
    let text: string;
    try { text = readFileSync(this.path, "utf8"); } catch { return null; }
    try { return JSON.parse(text); } catch {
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
    writeWhole(this.path, JSON.stringify(next));
    for (const listener of this.#listeners) listener(next, before);
  }

  onChange(listener: (state: State, before: State) => void): void { this.#listeners.add(listener); }
}
