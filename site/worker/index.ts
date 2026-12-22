import { planFor } from "@west/shared/core/plans";
import { buildPrompt, MAX_INPUT, roughTokens } from "@west/shared/core/prompts";
import type { Feature, Lang, PlanId } from "@west/shared/core/types";

interface Limiter { limit(options: { key: string }): Promise<{ success: boolean }> }
interface Statement { bind(...values: unknown[]): Statement; first<T>(): Promise<T | null>; run(): Promise<unknown> }
interface Database { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<unknown> }
export interface Env {
  AI: { run(model: string, input: unknown): Promise<unknown> };
  DB: Database;
  NEW_DEVICES: Limiter;
  ASKS: Limiter;
  DAILY_TOKENS: number;
  DAILY_DEVICES: number;
}

const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const FEATURES: readonly Feature[] = ["mail", "notes", "reply"];
const LANGS: readonly Lang[] = ["en", "de", "es", "pt", "tr", "ja", "zh"];

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "cache-control": "no-store" } });
const hash = async (text: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, "0")).join("");
const today = () => new Date().toISOString().slice(0, 10);

const addDaily = (env: Env, what: string, amount: number) =>
  env.DB.prepare("INSERT INTO daily (day, what, total) VALUES (?1, ?2, ?3) ON CONFLICT (day, what) DO UPDATE SET total = total + ?3 RETURNING total").bind(today(), what, amount);

async function newDevice(request: Request, env: Env): Promise<Response> {
  const network = request.headers.get("cf-connecting-ip") ?? "unknown";
  if (!(await env.NEW_DEVICES.limit({ key: network })).success) return json({ error: "busy" }, 429);
  const count = await addDaily(env, `network:${await hash(`${today()} ${network}`)}`, 1).first<{ total: number }>();
  if (!count || count.total > env.DAILY_DEVICES) return json({ error: "busy" }, 429);
  const token = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");
  await env.DB.prepare("INSERT INTO devices (id, created_at) VALUES (?1, ?2)").bind(await hash(token), Date.now()).run();
  return json({ token });
}

interface Device { id: string; plan: PlanId; tokens: number | null }

async function deviceOf(request: Request, env: Env): Promise<Device | null> {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return null;
  return env.DB.prepare("SELECT d.id, d.plan, u.tokens FROM devices d LEFT JOIN usage u ON u.device = d.id AND u.month = ?2 WHERE d.id = ?1").bind(await hash(token), today().slice(0, 7)).first<Device>();
}

/** Reads the answer in either shape Workers AI uses. */
function readOutput(output: unknown): { text: string; tokens: number } {
  const o = (output ?? {}) as { response?: unknown; choices?: { message?: { content?: unknown } }[]; usage?: { total_tokens?: number } };
  const content = o.choices?.[0]?.message?.content ?? o.response;
  return { text: typeof content === "string" ? content : content ? JSON.stringify(content) : "", tokens: o.usage?.total_tokens ?? 0 };
}

async function ask(request: Request, env: Env): Promise<Response> {
  const device = await deviceOf(request, env);
  if (!device) return json({ error: "device" }, 401);
  if (!(await env.ASKS.limit({ key: device.id })).success) return json({ error: "busy" }, 429);

  // Checked before reading, so nobody can send a huge body. Six bytes is the most one character can take in JSON.
  if (Number(request.headers.get("content-length") ?? Infinity) > MAX_INPUT * 6 + 2000) return json({ error: "too long" }, 413);
  const body = (await request.json().catch(() => null)) as { feature?: unknown; text?: unknown; name?: unknown; lang?: unknown } | null;
  const feature = FEATURES.find(f => f === body?.feature), lang = LANGS.find(l => l === body?.lang) ?? "en";
  if (!feature || typeof body?.text !== "string" || !body.text.trim()) return json({ error: "request" }, 400);

  if ((device.tokens ?? 0) >= planFor(device.plan).tokens) return json({ error: "limit" }, 402);
  const spent = await env.DB.prepare("SELECT total FROM daily WHERE day = ?1 AND what = 'tokens'").bind(today()).first<{ total: number }>();
  if ((spent?.total ?? 0) >= env.DAILY_TOKENS) return json({ error: "busy" }, 429);

  const { system, user } = buildPrompt(feature, { text: body.text, name: typeof body.name === "string" ? body.name : "", lang });
  const answer = readOutput(await env.AI.run(MODEL, { messages: [{ role: "system", content: system }, { role: "user", content: user }], max_completion_tokens: 2000, chat_template_kwargs: { enable_thinking: false } }));
  const tokens = answer.tokens || roughTokens(system, user, answer.text);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO usage (device, month, tokens) VALUES (?1, ?2, ?3) ON CONFLICT (device, month) DO UPDATE SET tokens = tokens + ?3").bind(device.id, today().slice(0, 7), tokens),
    addDaily(env, "tokens", tokens),
  ]);
  return json({ text: answer.text, tokens });
}

async function usage(request: Request, env: Env): Promise<Response> {
  const device = await deviceOf(request, env);
  return device ? json({ plan: device.plan, used: device.tokens ?? 0, limit: planFor(device.plan).tokens }) : json({ error: "device" }, 401);
}

const RELEASES = "https://github.com/liamthestar/trywest/releases";
const INSTALLERS: Record<string, string> = { "/download/mac": "West-mac.dmg", "/download/windows": "West-windows.exe" };
/** Used while a brand-new release is still waiting for its installers. */
const READY = "v0.1.1";

/** Sends the visitor straight to the file, so the browser saves it without opening GitHub. */
async function download(file: string): Promise<Response> {
  const go = (location: string) => new Response(null, { status: 302, headers: { location, "cache-control": "no-store" } });
  for (const start of [`${RELEASES}/latest/download/${file}`, `${RELEASES}/download/${READY}/${file}`]) {
    let url = start;
    for (let hop = 0; hop < 3; hop++) {
      const next = (await fetch(url, { redirect: "manual" })).headers.get("location");
      if (!next) break;
      const { protocol, hostname } = new URL(next);
      if (protocol !== "https:") break;
      if (hostname.endsWith(".githubusercontent.com")) return go(next);
      if (hostname !== "github.com") break;
      url = next;
    }
  }
  return go(RELEASES);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url), route = `${request.method} ${pathname}`;
    try {
      if (route === "POST /api/device") return await newDevice(request, env);
      if (route === "POST /api/ask") return await ask(request, env);
      if (route === "GET /api/usage") return await usage(request, env);
      const file = INSTALLERS[pathname];
      if (file && (request.method === "GET" || request.method === "HEAD")) return await download(file);
      return json({ error: "not found" }, 404);
    } catch (error) {
      // The message only: what people send never goes in the logs.
      console.error("api", route, error instanceof Error ? error.message.slice(0, 200) : "unknown");
      return json({ error: "server" }, 503);
    }
  },
};
