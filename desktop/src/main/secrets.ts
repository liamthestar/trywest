import { safeStorage } from "electron";
import { readFileSync } from "node:fs";
import { writeWhole } from "./store";

/** Keys and tokens, encrypted with the system keychain. They never reach a window. */
export class Secrets {
  #values: Record<string, string> = {};
  #canSave: boolean;

  constructor(readonly path: string) {
    // Some Linux systems have no keychain and would store plain text. Keep it in memory there.
    this.#canSave = safeStorage.isEncryptionAvailable() && !(process.platform === "linux" && safeStorage.getSelectedStorageBackend() === "basic_text");
    if (!this.#canSave) return;
    try {
      const saved = JSON.parse(readFileSync(path, "utf8")) as Record<string, string>;
      for (const [name, value] of Object.entries(saved)) {
        try { this.#values[name] = safeStorage.decryptString(Buffer.from(value, "base64")); } catch { /* From another computer or user. Ask again. */ }
      }
    } catch { /* Nothing saved yet. */ }
  }

  get(name: string): string | undefined { return this.#values[name]; }

  set(name: string, value: string | null): void {
    if (value) this.#values[name] = value;
    else delete this.#values[name];
    if (!this.#canSave) return;
    writeWhole(this.path, JSON.stringify(Object.fromEntries(Object.entries(this.#values).map(([key, v]) => [key, safeStorage.encryptString(v).toString("base64")]))));
  }
}
