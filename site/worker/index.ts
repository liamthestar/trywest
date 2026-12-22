import { BUDDY_OWN_AI_HOURS, planFor } from "@west/shared/core/plans";
import { buildPrompt, MAX_CHAT, MAX_INPUT, MAX_TOOLS, roughTokens } from "@west/shared/core/prompts";
import { MAX_IMAGE, MAX_SPOKEN } from "@west/shared/core/screen";
import type { Feature, Lang, Mood, PlanId } from "@west/shared/core/types";

interface Limiter { limit(options: { key: string }): Promise<{ success: boolean }> }
interface Statement { bind(...values: unknown[]): Statement; first<T>(): Promise<T | null>; run(): Promise<unknown> }
interface Database { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<unknown> }
export interface Env {
  AI: { run(model: string, input: unknown, options?: { returnRawResponse: boolean }): Promise<unknown> };
  DB: Database;
  NEW_DEVICES: Limiter;
  ASKS: Limiter;
  DAILY_TOKENS: number;
  DAILY_DEVICES: number;
  /** The most seconds of calls West writes down for everyone in one day. */
  DAILY_SECONDS: number;
  /** The most characters West says out loud for everyone in one day. */
  DAILY_CHARS: number;
}

const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const FEATURES: readonly Feature[] = ["mail", "notes", "reply", "chat"];
/** The good voice only speaks these two. Other languages use the computer's own. */
const VOICES: Partial<Record<Lang, { model: string; speaker?: string }>> = { en: { model: "@cf/deepgram/aura-2-en", speaker: "athena" }, es: { model: "@cf/deepgram/aura-2-es" } };
const MOODS: readonly Mood[] = ["kind", "passive", "brutal"];
const HEARING = "@cf/openai/whisper-large-v3-turbo";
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
  // New devices arrive all day, so this is also when old records go: network hashes after two days, usage after a year.
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO devices (id, created_at) VALUES (?1, ?2)").bind(await hash(token), Date.now()),
    env.DB.prepare("DELETE FROM daily WHERE day < ?1").bind(ago(2).toISOString().slice(0, 10)),
    env.DB.prepare("DELETE FROM usage WHERE month < ?1").bind(ago(365).toISOString().slice(0, 7)),
    env.DB.prepare("DELETE FROM devices WHERE created_at < ?1 AND id NOT IN (SELECT device FROM usage)").bind(ago(365).getTime()),
  ]);
  return json({ token });
}

interface Device { id: string; plan: PlanId; tokens: number | null; seconds: number | null }

async function deviceOf(request: Request, env: Env): Promise<Device | null> {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return null;
  return env.DB.prepare("SELECT d.id, d.plan, u.tokens, u.seconds FROM devices d LEFT JOIN usage u ON u.device = d.id AND u.month = ?2 WHERE d.id = ?1").bind(await hash(token), today().slice(0, 7)).first<Device>();
}

/** Reads the answer in either shape Workers AI uses. */
function readOutput(output: unknown): { text: string; tokens: number } {
  const o = (output ?? {}) as { response?: unknown; choices?: { message?: { content?: unknown } }[]; usage?: { total_tokens?: number } };
  const content = o.choices?.[0]?.message?.content ?? o.response;
  return { text: typeof content === "string" ? content : content ? JSON.stringify(content) : "", tokens: o.usage?.total_tokens ?? 0 };
}

/** Answers a question. With a picture it is always about the screen, and only then may the body be large. */
async function ask(request: Request, env: Env, picture = false): Promise<Response> {
  const device = await deviceOf(request, env);
  if (!device) return json({ error: "device" }, 401);
  if (!(await env.ASKS.limit({ key: device.id })).success) return json({ error: "busy" }, 429);

  // Checked before reading, so nobody can send a huge body. Six bytes is the most one character can take in JSON.
  if (Number(request.headers.get("content-length") ?? Infinity) > (picture ? MAX_CHAT * 6 + MAX_IMAGE : (MAX_INPUT + MAX_CHAT + MAX_TOOLS) * 6) + 2000) return json({ error: "too long" }, 413);
  const body = (await request.json().catch(() => null)) as { feature?: unknown; text?: unknown; name?: unknown; lang?: unknown; chat?: unknown; tools?: unknown; image?: unknown; mood?: unknown } | null;
  const feature = picture ? "screen" : FEATURES.find(f => f === body?.feature), lang = LANGS.find(l => l === body?.lang) ?? "en";
  const words = (value: unknown) => (typeof value === "string" ? value : "");
  if (!body || !feature || !(feature === "chat" || picture ? words(body.chat) : words(body.text)).trim()) return json({ error: "request" }, 400);
  const image = words(body.image);
  if (picture && !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return json({ error: "request" }, 400);

  if ((device.tokens ?? 0) >= planFor(device.plan).tokens) return json({ error: "limit" }, 402);
  const spent = await env.DB.prepare("SELECT total FROM daily WHERE day = ?1 AND what = 'tokens'").bind(today()).first<{ total: number }>();
  if ((spent?.total ?? 0) >= env.DAILY_TOKENS) return json({ error: "busy" }, 429);

  const { system, user } = buildPrompt(feature, { text: words(body.text), mood: MOODS.find(m => m === body.mood), name: words(body.name), lang, chat: words(body.chat), tools: words(body.tools) });
  const answer = readOutput(await env.AI.run(MODEL, { messages: [{ role: "system", content: system }, { role: "user", content: picture ? [{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${image}` } }, { type: "text", text: user }] : user }], max_completion_tokens: 2000, chat_template_kwargs: { enable_thinking: false },
    // Steadier with pictures: it then finds the same mistakes each time.
    ...(picture ? { temperature: 0.3 } : {}) }));
  const tokens = answer.tokens || roughTokens(system, user, answer.text);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO usage (device, month, tokens) VALUES (?1, ?2, ?3) ON CONFLICT (device, month) DO UPDATE SET tokens = tokens + ?3").bind(device.id, today().slice(0, 7), tokens),
    addDaily(env, "tokens", tokens),
  ]);
  return json({ text: answer.text, tokens });
}

/** Writes down one short piece of a call. The sound is never kept, here or on the way. */
async function hear(request: Request, env: Env): Promise<Response> {
  const device = await deviceOf(request, env);
  if (!device) return json({ error: "device" }, 401);
  if (!(await env.ASKS.limit({ key: device.id })).success) return json({ error: "busy" }, 429);
  if (Number(request.headers.get("content-length") ?? Infinity) > 600_000) return json({ error: "too long" }, 413);
  const sound = new Uint8Array(await request.arrayBuffer());
  if (!sound.length || sound.length > 600_000) return json({ error: "request" }, 400);

  // With your own AI, the first hours of each day don't touch the plan's.
  const mine = `own:${device.id}`, own = request.headers.get("x-own-ai") === "1";
  const totals = async (what: string) => (await env.DB.prepare("SELECT total FROM daily WHERE day = ?1 AND what = ?2").bind(today(), what).first<{ total: number }>())?.total ?? 0;
  if ((await totals("seconds")) >= env.DAILY_SECONDS) return json({ error: "busy" }, 429);
  const extra = own && (await totals(mine)) < BUDDY_OWN_AI_HOURS * 3600;
  if (!extra && (device.seconds ?? 0) >= planFor(device.plan).buddyHours * 3600) return json({ error: "limit" }, 402);

  let text = "";
  for (let i = 0; i < sound.length; i += 0x8000) text += String.fromCharCode(...sound.subarray(i, i + 0x8000));
  const answer = (await env.AI.run(HEARING, { audio: btoa(text), vad_filter: true })) as { text?: unknown; transcription_info?: { duration?: number } };
  // Counted from the sound itself. Without a length, 30 seconds is the most a piece should hold.
  const seconds = Math.ceil(answer?.transcription_info?.duration ?? 30);
  await env.DB.batch([
    extra ? addDaily(env, mine, seconds)
    : env.DB.prepare("INSERT INTO usage (device, month, tokens, seconds) VALUES (?1, ?2, 0, ?3) ON CONFLICT (device, month) DO UPDATE SET seconds = seconds + ?3").bind(device.id, today().slice(0, 7), seconds),
    addDaily(env, "seconds", seconds),
  ]);
  return json({ text: typeof answer?.text === "string" ? answer.text.trim() : "" });
}

/** Says a line in West's voice. The words aren't kept. */
async function speak(request: Request, env: Env): Promise<Response> {
  const device = await deviceOf(request, env);
  if (!device) return json({ error: "device" }, 401);
  if (!(await env.ASKS.limit({ key: `voice:${device.id}` })).success) return json({ error: "busy" }, 429);
  if (Number(request.headers.get("content-length") ?? Infinity) > MAX_SPOKEN * 6 + 200) return json({ error: "too long" }, 413);
  const body = (await request.json().catch(() => null)) as { text?: unknown; lang?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, MAX_SPOKEN) : "", voice = VOICES[LANGS.find(l => l === body?.lang) ?? "en"];
  if (!text || !voice) return json({ error: "request" }, 400);
  const mine = `voice:${device.id}`;
  // Counted before speaking, so many lines at once can't slip past the limit.
  const [own, everyone] = [await addDaily(env, mine, text.length).first<{ total: number }>(), await addDaily(env, "voice", text.length).first<{ total: number }>()];
  if ((own?.total ?? Infinity) > planFor(device.plan).voice) { await addDaily(env, "voice", -text.length).run(); return json({ error: "limit" }, 402); }
  if ((everyone?.total ?? Infinity) > env.DAILY_CHARS) return json({ error: "busy" }, 429);
  const sound = (await env.AI.run(voice.model, { text, encoding: "mp3", ...(voice.speaker ? { speaker: voice.speaker } : {}) }, { returnRawResponse: true })) as Response;
  if (!sound.ok) throw new Error(`voice answered ${sound.status}`);
  return new Response(sound.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}

/** Deletes everything the server has about a device. */
async function forget(request: Request, env: Env): Promise<Response> {
  const device = await deviceOf(request, env);
  if (!device) return json({ error: "device" }, 401);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM usage WHERE device = ?1").bind(device.id),
    env.DB.prepare("DELETE FROM daily WHERE what IN (?1, ?2)").bind(`own:${device.id}`, `voice:${device.id}`),
    env.DB.prepare("DELETE FROM devices WHERE id = ?1").bind(device.id),
  ]);
  return json({ deleted: true });
}

async function usage(request: Request, env: Env): Promise<Response> {
  const device = await deviceOf(request, env);
  if (!device) return json({ error: "device" }, 401);
  const own = await env.DB.prepare("SELECT total FROM daily WHERE day = ?1 AND what = ?2").bind(today(), `own:${device.id}`).first<{ total: number }>();
  const plan = planFor(device.plan);
  return json({ plan: device.plan, used: device.tokens ?? 0, limit: plan.tokens, heard: device.seconds ?? 0, heardLimit: plan.buddyHours * 3600, heardOwn: own?.total ?? 0 });
}

const RELEASES = "https://github.com/liamthestar/trywest/releases";
const INSTALLERS: Record<string, string> = { "/download/mac": "West-mac.dmg", "/download/windows": "West-windows.exe" };
/** Used while a brand-new release is still waiting for its installers. */
const READY = "v0.2.0";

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
      if (route === "POST /api/screen") return await ask(request, env, true);
      if (route === "POST /api/speak") return await speak(request, env);
      if (route === "POST /api/hear") return await hear(request, env);
      if (route === "DELETE /api/device") return await forget(request, env);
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
