import { aiAllowed } from "@west/shared/core/health";
import { buildPrompt, MAX_INPUT, readAnswer, type Answers, type AskInput } from "@west/shared/core/prompts";
import type { Bot, Feature, ProviderId } from "@west/shared/core/types";
import type { AppProvider, BuddyTime, KeyProvider, LocalProvider, ModelChoice } from "../../bridge";
import { BUDDY_OWN_AI_HOURS, planFor } from "@west/shared/core/plans";
import { API_URL } from "../config";
import { WestError } from "../problem";
import type { Secrets } from "../secrets";
import type { Store } from "../store";
import { appModels, APPS, askApp } from "./apps";
import { askKey, KEY_NAMES } from "./keys";
import { Local, LOCAL_NAMES } from "./local";

const DEVICE = "west-device";
/** Who receives the text, for the log. */
const COMPANY: Record<ProviderId, string> = { west: "West (Cloudflare)", claude: "Anthropic", "anthropic-key": "Anthropic", codex: "OpenAI", "openai-key": "OpenAI", grok: "xAI", "xai-key": "xAI", "gemini-key": "Google", opencode: "OpenCode", ollama: "Ollama (this computer)", lmstudio: "LM Studio (this computer)", custom: "Your server" };

export class Ai {
  readonly local: Local;
  constructor(private store: Store, private secrets: Secrets) { this.local = new Local(secrets); }

  /** Who thinks for West, or for one bot. In health information mode everyone uses the AI the person has an agreement for. */
  brain(bot?: Bot): { provider: ProviderId; model: string } {
    const { provider, models, health } = this.store.state.settings, own = health ? null : bot?.provider;
    const chosen = own ?? provider, model = (own && bot!.model) || models[chosen] || "";
    // It ends up on a command line, so it has to look like a name.
    return { provider: chosen, model: /^[\w][\w.:/@-]*$/.test(model) ? model : "" };
  }

  /** The models an AI offers. Empty when there's nothing to choose. */
  async models(id: ProviderId): Promise<ModelChoice[]> {
    if (Object.hasOwn(APPS, id)) return appModels(id as AppProvider);
    if (Object.hasOwn(LOCAL_NAMES, id)) return ((await this.local.models(id as LocalProvider)) ?? []).map(name => ({ id: name, name }));
    return [];
  }

  /** Asks whichever AI is chosen, counts it, and returns an answer that has been checked. */
  async ask<F extends Feature>(feature: F, text: string, more: Pick<AskInput, "chat" | "tools"> & { bot?: Bot; others?: string[] } = {}): Promise<Answers[F]> {
    const { name, lang } = this.store.state.settings, { bot, others, ...rest } = more, { provider, model } = this.brain(bot);
    if (!aiAllowed({ ...this.store.state.settings, provider })) throw new WestError({ code: "health" });
    const input = { text: text.slice(0, MAX_INPUT), name, lang, ...rest, ...(bot ? { bot: { name: bot.name, job: bot.job, others } } : {}) };
    this.store.act({ type: "log", entry: { at: Date.now(), what: "ai", where: provider === "ollama" && /[:-]cloud$/.test(model) ? "Ollama (cloud)" : COMPANY[provider], size: input.text.length + (more.chat?.length ?? 0) } });
    let answer: { text: string; tokens: number };
    if (provider === "west") answer = await this.#askWest(feature, input);
    else {
      const { system, user } = buildPrompt(feature, input);
      if (provider in KEY_NAMES) {
        const id = provider as KeyProvider;
        const key = this.secrets.get(id);
        if (!key) throw new WestError({ code: "signin", name: KEY_NAMES[id] });
        answer = await askKey(id, key, system, user);
      } else if (provider in LOCAL_NAMES) answer = await this.local.ask(provider as LocalProvider, model, system, user);
      else answer = await askApp(provider as AppProvider, system, user, model);
    }
    this.store.act({ type: "usage/add", entry: { at: Date.now(), feature, provider, tokens: answer.tokens } });
    const read = readAnswer(feature, answer.text);
    if (!read) throw new WestError({ code: "read" });
    return read;
  }

  /** The prompt is built on the server, so the free AI only does what West does. */
  async #askWest(feature: Feature, input: AskInput, retried = false): Promise<{ text: string; tokens: number }> {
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
