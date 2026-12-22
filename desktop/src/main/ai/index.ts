import { aiAllowed } from "@west/shared/core/health";
import { buildPrompt, MAX_INPUT, readAnswer, type Answers, type AskInput } from "@west/shared/core/prompts";
import type { Feature, ProviderId } from "@west/shared/core/types";
import type { AppProvider, BuddyTime, KeyProvider } from "../../bridge";
import { BUDDY_OWN_AI_HOURS, planFor } from "@west/shared/core/plans";
import { API_URL } from "../config";
import { WestError } from "../problem";
import type { Secrets } from "../secrets";
import type { Store } from "../store";
import { APPS, askApp } from "./apps";
import { askKey, KEY_NAMES } from "./keys";

const DEVICE = "west-device";
/** Who receives the text, for the log. */
const COMPANY: Record<ProviderId, string> = { west: "West (Cloudflare)", claude: "Anthropic", "anthropic-key": "Anthropic", codex: "OpenAI", "openai-key": "OpenAI", grok: "xAI", "xai-key": "xAI", "gemini-key": "Google", "deepseek-key": "DeepSeek" };

export class Ai {
  constructor(private store: Store, private secrets: Secrets) {}

  /** Asks whichever AI is chosen, counts it, and returns an answer that has been checked. */
  async ask<F extends Feature>(feature: F, text: string, { image, ...more }: Pick<AskInput, "chat" | "tools" | "mood"> & { image?: string } = {}): Promise<Answers[F]> {
    const { provider: chosen, name, lang } = this.store.state.settings;
    // The companies' own apps can't be handed a picture this way, so West's AI does the looking. Settings says so.
    const provider = image && chosen in APPS ? "west" : chosen;
    if (!aiAllowed(this.store.state.settings)) throw new WestError({ code: "health" });
    const input = { text: text.slice(0, MAX_INPUT), name, lang, ...more };
    this.store.act({ type: "log", entry: { at: Date.now(), what: image ? "seen" : "ai", where: COMPANY[provider], size: (image?.length ?? 0) + input.text.length + (more.chat?.length ?? 0) } });
    let answer: { text: string; tokens: number };
    if (provider === "west") answer = await this.#askWest(feature, { ...input, image });
    else {
      const { system, user } = buildPrompt(feature, input);
      if (provider in KEY_NAMES) {
        const id = provider as KeyProvider;
        const key = this.secrets.get(id);
        if (!key) throw new WestError({ code: "signin", name: KEY_NAMES[id] });
        answer = await askKey(id, key, system, user, image);
      } else answer = await askApp(provider as AppProvider, system, user);
    }
    this.store.act({ type: "usage/add", entry: { at: Date.now(), feature, provider, tokens: answer.tokens } });
    const read = readAnswer(feature, answer.text);
    if (!read) throw new WestError({ code: "read" });
    return read;
  }

  /** The prompt is built on the server, so the free AI only does what West does. */
  async #askWest(feature: Feature, input: AskInput & { image?: string }, retried = false): Promise<{ text: string; tokens: number }> {
    const token = this.secrets.get(DEVICE) ?? (await this.#newDevice());
    const response = await fetch(`${API_URL}/api/${input.image ? "screen" : "ask"}`, {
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

  /** Has a piece of a call written down by West's server. The sound isn't kept there. */
  async hear(sound: Uint8Array, retried = false): Promise<string> {
    if (this.store.state.settings.health) throw new WestError({ code: "health" });
    const token = this.secrets.get(DEVICE) ?? (await this.#newDevice());
    const response = await fetch(`${API_URL}/api/hear`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "audio/webm", ...(this.store.state.settings.provider === "west" ? {} : { "x-own-ai": "1" }) },
      body: Buffer.from(sound),
      signal: AbortSignal.timeout(60_000),
    });
    if (response.status === 401 && !retried) { this.secrets.set(DEVICE, null); return this.hear(sound, true); }
    if (response.status === 402) throw new WestError({ code: "limit" });
    if (!response.ok) throw new Error(`West's hearing answered ${response.status}`);
    this.store.act({ type: "log", entry: { at: Date.now(), what: "heard", where: COMPANY.west, size: sound.length } });
    return ((await response.json()) as { text: string }).text;
  }

  /** A line in West's voice, or null when the computer's own voice should say it. */
  async speak(text: string): Promise<ArrayBuffer | null> {
    const { health, voice, lang } = this.store.state.settings, token = this.secrets.get(DEVICE);
    if (health || !voice || !token) return null;
    const response = await fetch(`${API_URL}/api/speak`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ text, lang }),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    return response?.ok ? response.arrayBuffer() : null;
  }

  /** How long Buddy can still sit in calls. The server counts, so it is asked. */
  async buddyTime(): Promise<BuddyTime | null> {
    const { settings, plan } = this.store.state, token = this.secrets.get(DEVICE);
    if (settings.health) return null;
    const own = settings.provider !== "west", most = BUDDY_OWN_AI_HOURS * 3600;
    if (!token) return { used: 0, limit: planFor(plan).buddyHours * 3600, extra: own ? most : 0 };
    const response = await fetch(`${API_URL}/api/usage`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return null;
    const { heard, heardLimit, heardOwn } = (await response.json()) as Record<string, number | undefined>;
    if (heard === undefined || heardLimit === undefined) return null;
    return { used: Math.min(heard, heardLimit), limit: heardLimit, extra: own ? Math.max(0, most - (heardOwn ?? 0)) : 0 };
  }

  /** Deletes what West's server has about this computer. */
  async forget(): Promise<void> {
    const token = this.secrets.get(DEVICE);
    if (!token) return;
    const response = await fetch(`${API_URL}/api/device`, { method: "DELETE", headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
    // 401 means there is nothing left to delete.
    if (!response.ok && response.status !== 401) throw new Error(`West's server answered ${response.status}`);
    this.secrets.set(DEVICE, null);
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
