import { safeStorage } from "electron";
import { readFileSync } from "node:fs";
import { writeWhole, type Seal } from "./store";

/** Some Linux systems have no keychain and would store plain text. */
const hasKeychain = () => safeStorage.isEncryptionAvailable() && !(process.platform === "linux" && safeStorage.getSelectedStorageBackend() === "basic_text");

/** Locks files with a key only this computer's keychain has. Null where there isn't one. */
export const keychainSeal = (): Seal | null =>
  hasKeychain() ? { close: text => safeStorage.encryptString(text).toString("base64"), open: text => safeStorage.decryptString(Buffer.from(text, "base64")) } : null;

/** Keys and tokens, encrypted with the system keychain. They never reach a window. */
export class Secrets {
  #values: Record<string, string> = {};
  #canSave: boolean;

  constructor(readonly path: string) {
    // Without a keychain, keys are kept in memory only.
    this.#canSave = hasKeychain();
    if (!this.#canSave) return;
    try {
      const saved = JSON.parse(readFileSync(path, "utf8")) as Record<string, string>;
      for (const [name, value] of Object.entries(saved)) {
        try { this.#values[name] = safeStorage.decryptString(Buffer.from(value, "base64")); } catch { /* From another computer or user. Ask again. */ }
      }
    } catch { /* Nothing saved yet. */ }
  }

  clear(): void { for (const name of Object.keys(this.#values)) this.set(name, null); }

  get(name: string): string | undefined { return this.#values[name]; }

  set(name: string, value: string | null): void {
    if (value) this.#values[name] = value;
    else delete this.#values[name];
    if (!this.#canSave) return;
    writeWhole(this.path, JSON.stringify(Object.fromEntries(Object.entries(this.#values).map(([key, v]) => [key, safeStorage.encryptString(v).toString("base64")]))));
  }
}
