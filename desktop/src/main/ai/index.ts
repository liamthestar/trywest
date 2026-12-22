import { buildPrompt, MAX_INPUT, readAnswer, type Answers } from "@west/shared/core/prompts";
import type { Feature } from "@west/shared/core/types";
import type { AppProvider, KeyProvider } from "../../bridge";
import { API_URL } from "../config";
import { WestError } from "../problem";
import type { Secrets } from "../secrets";
import type { Store } from "../store";
import { askApp } from "./apps";
import { askKey, KEY_NAMES } from "./keys";

const DEVICE = "west-device";

export class Ai {
  constructor(private store: Store, private secrets: Secrets) {}

  /** Asks whichever AI is chosen, counts it, and returns an answer that has been checked. */
  async ask<F extends Feature>(feature: F, text: string): Promise<Answers[F]> {
    const { provider, name, lang } = this.store.state.settings;
    const input = { text: text.slice(0, MAX_INPUT), name, lang };
    let answer: { text: string; tokens: number };
    if (provider === "west") answer = await this.#askWest(feature, input);
    else {
      const { system, user } = buildPrompt(feature, input);
      if (provider in KEY_NAMES) {
        const id = provider as KeyProvider;
        const key = this.secrets.get(id);
        if (!key) throw new WestError({ code: "signin", name: KEY_NAMES[id] });
        answer = await askKey(id, key, system, user);
      } else answer = await askApp(provider as AppProvider, system, user);
    }
    this.store.act({ type: "usage/add", entry: { at: Date.now(), feature, provider, tokens: answer.tokens } });
    const read = readAnswer(feature, answer.text);
    if (!read) throw new WestError({ code: "read" });
    return read;
  }

  /** The prompt is built on the server, so the free AI only does what West does. */
  async #askWest(feature: Feature, input: { text: string; name: string; lang: string }, retried = false): Promise<{ text: string; tokens: number }> {
    const token = this.secrets.get(DEVICE) ?? (await this.#newDevice());
    const response = await fetch(`${API_URL}/api/ask`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ feature, ...input }),
      signal: AbortSignal.timeout(90_000),
    });
    if (response.status === 401 && !retried) {
      this.secrets.set(DEVICE, null);
      return this.#askWest(feature, input, true);
    }
    if (response.status === 402) throw new WestError({ code: "limit" });
    if (response.status === 429) throw new WestError({ code: "busy" });
    if (!response.ok) throw new Error(`West's AI answered ${response.status}`);
    return (await response.json()) as { text: string; tokens: number };
  }

  async #newDevice(): Promise<string> {
    const response = await fetch(`${API_URL}/api/device`, { method: "POST", signal: AbortSignal.timeout(20_000) });
    if (response.status === 429) throw new WestError({ code: "busy" });
    if (!response.ok) throw new Error(`Couldn't set up the free AI: ${response.status}`);
    const { token } = (await response.json()) as { token: string };
    this.secrets.set(DEVICE, token);
    return token;
  }
}
