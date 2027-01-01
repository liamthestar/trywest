import { roughTokens } from "@west/shared/core/prompts";
import { isIP } from "node:net";
import type { LocalProvider, ServerDetails } from "../../bridge";
import { WestError } from "../problem";
import type { Secrets } from "../secrets";

/** AI that runs on this computer, or on a server the person names. Each one is found by asking if it's there. */
export const LOCAL_NAMES: Record<LocalProvider, string> = { ollama: "Ollama", lmstudio: "LM Studio", custom: "Your server" };
const PLACES = { ollama: "http://127.0.0.1:11434", lmstudio: "http://127.0.0.1:1234" };
const CUSTOM = "custom-ai";

/** Without https, only addresses in the person's own home or office are allowed, so a key never crosses the internet in the open. */
export function serverAddress(typed: string): string | null {
  const text = typed.trim();
  let url: URL;
  try { url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`); } catch { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || url.search || url.hash) return null;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const near = host === "localhost" || host === "::1" || host.endsWith(".local") || (isIP(host) === 4 && /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host));
  if (url.protocol !== "https:" && !near) return null;
  return `${url.origin}${url.pathname.replace(/\/+$/, "").replace(/\/(chat\/completions|models)$/, "")}`;
}

interface Place { base: string; key: string }
/** Models that only turn text into numbers can't answer. */
const talks = (id: string) => !/embed|rerank|whisper|tts/i.test(id);

export class Local {
  constructor(private secrets: Secrets, private places: typeof PLACES = PLACES) {}

  get custom(): Place | null {
    try { return JSON.parse(this.secrets.get(CUSTOM) ?? "null") as Place | null; } catch { return null; }
  }

  #place(id: LocalProvider): Place | null { return id === "custom" ? this.custom : { base: `${this.places[id]}/v1`, key: "" }; }

  async #models({ base, key }: Place, name: string, wait: number): Promise<string[]> {
    const response = await fetch(`${base}/models`, { headers: key ? { authorization: `Bearer ${key}` } : {}, redirect: "error", signal: AbortSignal.timeout(wait) });
    if (response.status === 401 || response.status === 403) throw new WestError({ code: "signin", name });
    if (!response.ok) throw new Error(`${name} answered ${response.status}`);
    const { data } = (await response.json()) as { data?: { id?: unknown }[] };
    return (Array.isArray(data) ? data : []).flatMap(model => (typeof model?.id === "string" && talks(model.id) ? [model.id] : []));
  }

  /** What it can answer with. Null when nothing is running there. */
  async models(id: LocalProvider): Promise<string[] | null> {
    const place = this.#place(id);
    if (!place) return null;
    return this.#models(place, LOCAL_NAMES[id], id === "custom" ? 8000 : 1500).catch(() => null);
  }

  /** Saves the person's own server after it has answered. Null forgets it. */
  async setCustom(details: ServerDetails | null): Promise<void> {
    if (!details) { this.secrets.set(CUSTOM, null); return; }
    const base = serverAddress(String(details.url ?? "")), key = String(details.key ?? "").trim().slice(0, 500);
    if (!base) throw new WestError({ code: "server" });
    // People paste the address with and without /v1.
    for (const place of [{ base, key }, { base: `${base}/v1`, key }]) {
      try {
        if (!(await this.#models(place, LOCAL_NAMES.custom, 10_000)).length) continue;
        this.secrets.set(CUSTOM, JSON.stringify(place));
        return;
      } catch (error) { if (error instanceof WestError) throw error; }
    }
    throw new WestError({ code: "server" });
  }

  async ask(id: LocalProvider, wanted: string, system: string, user: string): Promise<{ text: string; tokens: number; model: string }> {
    const place = this.#place(id), name = LOCAL_NAMES[id], models = await this.models(id);
    if (!place || !models?.length) throw new WestError({ code: "asleep", name });
    const model = models.includes(wanted) ? wanted : models[0]!, messages = [{ role: "system", content: system }, { role: "user", content: user }];
    // Ollama cuts long text off without saying so, unless it's asked on its own address for the room.
    const room = Math.min(32_768, Math.max(8192, Math.ceil((system.length + user.length) / 3) + 3000));
    const response = await fetch(id === "ollama" ? `${this.places.ollama}/api/chat` : `${place.base}/chat/completions`, {
      method: "POST",
      redirect: "error",
      headers: { "content-type": "application/json", ...(place.key ? { authorization: `Bearer ${place.key}` } : {}) },
      body: JSON.stringify(id === "ollama" ? { model, messages, stream: false, options: { num_ctx: room } } : { model, messages, stream: false }),
      // A model that has to be loaded first takes its time.
      signal: AbortSignal.timeout(300_000),
    });
    if (response.status === 401 || response.status === 403) throw new WestError({ code: "signin", name });
    if (response.status === 429) throw new WestError({ code: "busy" });
    if (!response.ok) throw new Error(`${name} answered ${response.status}`);
    const data = (await response.json()) as { message?: { content?: string }; prompt_eval_count?: number; eval_count?: number; choices?: { message?: { content?: string } }[]; usage?: { total_tokens?: number } };
    // Some models think out loud first. Only the answer counts.
    const text = (data.message?.content ?? data.choices?.[0]?.message?.content ?? "").replace(/^\s*<think>[\s\S]*?<\/think>/, "");
    return { text, model, tokens: data.usage?.total_tokens ?? ((data.prompt_eval_count ?? 0) + (data.eval_count ?? 0) || roughTokens(system, user, text)) };
  }
}
