import Anthropic from "@anthropic-ai/sdk";
import { roughTokens } from "@west/shared/core/prompts";
import type { KeyProvider } from "../../bridge";
import { WestError } from "../problem";

export const KEY_NAMES: Record<KeyProvider, string> = { "anthropic-key": "Claude", "openai-key": "OpenAI", "gemini-key": "Gemini", "xai-key": "Grok", "deepseek-key": "DeepSeek" };

type Answer = { text: string; tokens: number };

function check(status: number, name: string): void {
  if (status === 401 || status === 403) throw new WestError({ code: "signin", name });
  if (status === 429) throw new WestError({ code: "busy" });
  if (status >= 400) throw new Error(`${name} answered ${status}`);
}

async function anthropic(key: string, system: string, user: string, image?: string): Promise<Answer> {
  try {
    const message = await new Anthropic({ apiKey: key, timeout: 120_000 }).beta.messages.create({
      model: "claude-opus-5-6",
      max_tokens: 8000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content: image ? [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } }, { type: "text", text: user }] : user }],
    });
    if (message.stop_reason === "refusal") throw new Error("declined");
    const text = message.content.map(block => (block.type === "text" ? block.text : "")).join("");
    return { text, tokens: message.usage.input_tokens + message.usage.output_tokens };
  } catch (error) {
    if (error instanceof Anthropic.APIConnectionError) throw new WestError({ code: "offline" });
    if (error instanceof Anthropic.APIError && error.status) check(error.status, "Claude");
    throw error;
  }
}

interface ModelList { data?: { id: string; created?: number }[] }
const chosen = new Map<string, string>();

/** OpenAI and xAI rename models often, so this asks which ones the key can use and takes the newest main one. */
async function newestModel(base: string, key: string, name: string, main: RegExp): Promise<string> {
  const known = chosen.get(base);
  if (known) return known;
  const response = await fetch(`${base}/models`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) });
  check(response.status, name);
  const models = ((await response.json()) as ModelList).data ?? [];
  const best = models.filter(model => main.test(model.id)).sort((a, b) => (b.created ?? 0) - (a.created ?? 0))[0];
  if (!best) throw new Error(`${name} lists no usable model`);
  chosen.set(base, best.id);
  return best.id;
}

async function chat(base: string, key: string, name: string, main: RegExp | string, system: string, user: string, image?: string): Promise<Answer> {
  const model = typeof main === "string" ? main : await newestModel(base, key, name, main);
  const content = image ? [{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${image}` } }, { type: "text", text: user }] : user;
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "system", content: system }, { role: "user", content }] }),
    signal: AbortSignal.timeout(120_000),
  });
  check(response.status, name);
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[]; usage?: { total_tokens?: number } };
  const text = data.choices?.[0]?.message?.content ?? "";
  return { text, tokens: data.usage?.total_tokens ?? roughTokens(system, user, text) };
}

/** The light model reads a screen in a second or two, which matters when someone is waiting for a voice. */
const GEMINI = { words: ["gemini-flash-latest", "gemini-flash-lite-latest"], picture: ["gemini-flash-lite-latest", "gemini-flash-latest"] };

async function gemini(key: string, system: string, user: string, image?: string): Promise<Answer> {
  const body = JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [...(image ? [{ inlineData: { mimeType: "image/jpeg", data: image } }] : []), { text: user }] }] });
  const ask = (model: string) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" }, body, signal: AbortSignal.timeout(image ? 40_000 : 120_000) });
  const [first, second] = image ? GEMINI.picture : GEMINI.words;
  let response = await ask(first!);
  // Google turns people away when one model is busy. The other one usually isn't.
  if (response.status === 503) response = await ask(second!);
  // Google answers 400 for a key that isn't valid.
  check(response.status === 400 ? 401 : response.status, "Gemini");
  const data = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; usageMetadata?: { totalTokenCount?: number } };
  const text = data.candidates?.[0]?.content?.parts?.map(part => part.text ?? "").join("") ?? "";
  return { text, tokens: data.usageMetadata?.totalTokenCount ?? roughTokens(system, user, text) };
}

export function askKey(id: KeyProvider, key: string, system: string, user: string, image?: string): Promise<Answer> {
  switch (id) {
    case "anthropic-key": return anthropic(key, system, user, image);
    case "openai-key": return chat("https://api.openai.com/v1", key, "OpenAI", /^gpt-\d+(\.\d+)?$/, system, user, image);
    case "xai-key": return chat("https://api.x.ai/v1", key, "Grok", /^grok-\d+(\.\d+)?$/, system, user, image);
    // This name always points at DeepSeek's newest cheap model, which also reads pictures.
    case "deepseek-key": return chat("https://api.deepseek.com", key, "DeepSeek", "deepseek-flash", system, user, image);
    case "gemini-key": return gemini(key, system, user, image);
  }
}
