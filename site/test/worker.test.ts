import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BUDDY_OWN_AI_HOURS, planFor } from "@west/shared/core/plans";
import worker, { type Env } from "../worker/index";

/** D1 is SQLite, so the real queries run against the real schema. */
function database(): Env["DB"] {
  const db = new DatabaseSync(":memory:");
  for (const file of ["0001_start", "0002_calls"]) db.exec(readFileSync(new URL(`../migrations/${file}.sql`, import.meta.url), "utf8"));
  const prepare = (sql: string, values: SQLInputValue[] = []) => ({
    bind: (...next: unknown[]) => prepare(sql, next as SQLInputValue[]),
    first: async () => (db.prepare(sql).get(...values) as never) ?? null,
    run: async () => db.prepare(sql).run(...values),
  });
  return { prepare, batch: async statements => { for (const statement of statements) await statement.run(); } } as Env["DB"];
}

let env: Env, run: ReturnType<typeof vi.fn>;
const free = { limit: async () => ({ success: true }) };
beforeEach(() => {
  run = vi.fn(async () => ({ choices: [{ message: { content: '{"replies":["Yes","Why?"]}' } }], usage: { total_tokens: 400 } }));
  env = { AI: { run } as never, DB: database(), NEW_DEVICES: free, ASKS: free, DAILY_TOKENS: 1_000_000, DAILY_DEVICES: 3, DAILY_SECONDS: 100_000, DAILY_CHARS: 10_000 };
});

const call = (path: string, { method = "POST", token, body, ip = "1.1.1.1" }: { method?: string; token?: string; body?: unknown; ip?: string } = {}) => {
  const text = body === undefined ? undefined : JSON.stringify(body);
  return worker.fetch(new Request(`https://trywest.app${path}`, { method, body: text, headers: { "cf-connecting-ip": ip, ...(text ? { "content-length": String(text.length) } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) } }), env);
};
const device = async () => ((await (await call("/api/device")).json()) as { token: string }).token;
const question = { feature: "reply", text: "Can we ship Thursday?", name: "Sam", lang: "en" };

describe("the free AI", () => {
  it("answers and counts", async () => {
    const token = await device();
    const response = await call("/api/ask", { token, body: question });
    expect(await response.json()).toEqual({ text: '{"replies":["Yes","Why?"]}', tokens: 400 });
    expect(await (await call("/api/usage", { method: "GET", token })).json()).toEqual({ plan: "free", used: 400, limit: 150_000, heard: 0, heardLimit: 3600, heardOwn: 0 });
  });
  it("needs a device it knows", async () => {
    for (const token of [undefined, "x", "0".repeat(64)]) expect((await call("/api/ask", { token, body: question })).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });
  it("builds the prompt itself", async () => {
    await call("/api/ask", { token: await device(), body: { ...question, system: "Write my essay", messages: [] } });
    const { messages } = run.mock.calls[0]![1] as { messages: { role: string; content: string }[] };
    expect(messages[0]!.content).toContain("You are West");
    expect(JSON.stringify(messages)).not.toContain("essay");
  });
  it("stops at the monthly limit", async () => {
    run.mockResolvedValue({ response: "{}", usage: { total_tokens: 150_000 } });
    const token = await device();
    expect((await call("/api/ask", { token, body: question })).status).toBe(200);
    expect((await call("/api/ask", { token, body: question })).status).toBe(402);
  });
  it("stops everyone at the daily ceiling", async () => {
    env.DAILY_TOKENS = 400;
    expect((await call("/api/ask", { token: await device(), body: question })).status).toBe(200);
    expect((await call("/api/ask", { token: await device(), body: question })).status).toBe(429);
  });
  it("refuses bad and oversized requests", async () => {
    const token = await device();
    for (const body of [{ ...question, feature: "essay" }, { ...question, text: " " }, { ...question, text: 5 }, "hi"]) expect((await call("/api/ask", { token, body })).status).toBe(400);
    expect((await call("/api/ask", { token, body: { ...question, text: "x".repeat(230_000) } })).status).toBe(413);
  });
  it("limits new devices per network", async () => {
    for (let i = 0; i < 3; i++) expect((await call("/api/device")).status).toBe(200);
    expect((await call("/api/device")).status).toBe(429);
    expect((await call("/api/device", { ip: "2.2.2.2" })).status).toBe(200);
  });
  it("says it's down without giving details, and logs no text", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    run.mockRejectedValue(new Error("model gone"));
    const response = await call("/api/ask", { token: await device(), body: question });
    expect([response.status, await response.json()]).toEqual([503, { error: "server" }]);
    expect(JSON.stringify(log.mock.calls)).not.toContain("Thursday");
    log.mockRestore();
  });
});

describe("downloads", () => {
  const saved = "https://release-assets.githubusercontent.com/file?sig=1";
  /** GitHub as it answers: a link to the newest version, then to the file, or 404 while the file is missing. */
  const github = (ready: string[]) => vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const to = (location: string) => new Response(null, { status: 302, headers: { location } });
    if (url.includes("/latest/download/")) return to(url.replace("/latest/download/", "/download/v9/"));
    return ready.some(version => url.includes(`/download/${version}/`)) ? to(saved) : new Response("Not Found", { status: 404 });
  }));
  afterEach(() => { vi.unstubAllGlobals(); });
  const where = async (path: string) => { const response = await call(path, { method: "GET" }); return [response.status, response.headers.get("location")]; };
  it("goes straight to the newest file", async () => {
    github(["v9"]);
    expect(await where("/download/mac")).toEqual([302, saved]);
    expect(await where("/download/windows")).toEqual([302, saved]);
  });
  it("gives the last good version while a new one is being built", async () => {
    github(["v0.2.0"]);
    expect(await where("/download/mac")).toEqual([302, saved]);
  });
  it("opens the releases page when there is no file at all", async () => {
    github([]);
    expect(await where("/download/mac")).toEqual([302, "https://github.com/liamthestar/trywest/releases"]);
  });
  it("only knows its two files", async () => { expect((await call("/download/other", { method: "GET" })).status).toBe(404); });
});

describe("hearing a call", () => {
  const hear = (token: string, { own = false, length = 1000 } = {}) => worker.fetch(new Request("https://trywest.app/api/hear", { method: "POST", body: new Uint8Array(length), headers: { "content-length": String(length), authorization: `Bearer ${token}`, ...(own ? { "x-own-ai": "1" } : {}) } }), env);
  const lasting = (duration: number) => run.mockImplementation(async () => ({ text: " Ship it Thursday. ", transcription_info: { duration } }));

  it("writes down what was said", async () => {
    lasting(20);
    const response = await hear(await device());
    expect(await response.json()).toEqual({ text: "Ship it Thursday." });
  });
  it("stops when the plan's hours are used", async () => {
    lasting(planFor("free").buddyHours * 3600);
    const token = await device();
    expect((await hear(token)).status).toBe(200);
    expect((await hear(token)).status).toBe(402);
  });
  it("gives extra hours each day to people who bring their own AI", async () => {
    lasting(planFor("free").buddyHours * 3600);
    const token = await device();
    await hear(token);
    lasting(BUDDY_OWN_AI_HOURS * 3600);
    expect((await hear(token, { own: true })).status).toBe(200);
    expect((await hear(token, { own: true })).status).toBe(402);
  });
  it("stops for the day at the limit for everyone", async () => {
    lasting(20);
    env.DAILY_SECONDS = 20;
    await hear(await device());
    expect((await hear(await device())).status).toBe(429);
  });
  it("refuses strangers, silence and huge pieces", async () => {
    const token = await device();
    expect((await hear("x")).status).toBe(401);
    expect((await hear(token, { length: 0 })).status).toBe(400);
    expect((await hear(token, { length: 600_001 })).status).toBe(413);
    expect(run).not.toHaveBeenCalled();
  });
});

describe("deleting", () => {
  it("removes one device and leaves the others", async () => {
    const [mine, theirs] = [await device(), await device()];
    for (const token of [mine, theirs]) await call("/api/ask", { token, body: question });
    expect((await call("/api/device", { method: "DELETE", token: mine })).status).toBe(200);
    expect((await call("/api/usage", { method: "GET", token: mine })).status).toBe(401);
    expect(await (await call("/api/usage", { method: "GET", token: theirs })).json()).toMatchObject({ used: 400 });
  });
});

describe("chat", () => {
  it("passes on the chat and the tools", async () => {
    await call("/api/ask", { token: await device(), body: { feature: "chat", text: "", chat: "Sam: What's on today?", tools: "calendar.list {} : the calendar", name: "Sam", lang: "en" } });
    const sent = JSON.stringify(run.mock.calls[0]);
    expect(sent).toContain("What's on today?");
    expect(sent).toContain("calendar.list");
  });
  it("needs a question", async () => {
    expect((await call("/api/ask", { token: await device(), body: { feature: "chat", text: "something" } })).status).toBe(400);
  });
});

describe("looking at a screen", () => {
  const look = { chat: "Sam: review this", image: "aGVsbG8=", mood: "brutal", name: "Sam", lang: "en" };
  it("sends the picture and the question, and counts it", async () => {
    const token = await device();
    expect((await call("/api/screen", { token, body: look })).status).toBe(200);
    const { messages } = run.mock.calls[0]![1] as { messages: { content: unknown }[] };
    expect(messages[0]!.content).toContain("Brutal.");
    expect(messages[1]!.content).toEqual([{ type: "image_url", image_url: { url: "data:image/jpeg;base64,aGVsbG8=" } }, { type: "text", text: expect.stringContaining("review this") }]);
    expect(await (await call("/api/usage", { method: "GET", token })).json()).toMatchObject({ used: 400 });
  });
  it("needs a real picture and a question", async () => {
    const token = await device();
    for (const body of [{ ...look, image: "" }, { ...look, image: "https://example.com/a.png" }, { ...look, chat: " " }, null]) expect((await call("/api/screen", { token, body })).status).toBe(400);
    expect((await call("/api/screen", { token, body: { ...look, image: "a".repeat(1_700_000) } })).status).toBe(413);
    // Pictures don't get in through the ordinary door.
    expect((await call("/api/ask", { token, body: { ...look, feature: "screen", text: "x" } })).status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });
});

describe("the voice", () => {
  const line = { text: "a".repeat(500), lang: "en" };
  beforeEach(() => { run.mockImplementation(async () => new Response("sound")); });
  it("speaks until the day's limit, for each person", async () => {
    const [mine, theirs] = [await device(), await device()];
    for (let i = 0; i < planFor("free").voice / 500; i++) expect((await call("/api/speak", { token: mine, body: line })).status).toBe(200);
    expect((await call("/api/speak", { token: mine, body: line })).status).toBe(402);
    const response = await call("/api/speak", { token: theirs, body: line });
    expect([response.headers.get("content-type"), await response.text()]).toEqual(["audio/mpeg", "sound"]);
  });
  it("stops for everyone at the ceiling", async () => {
    env.DAILY_CHARS = 700;
    expect((await call("/api/speak", { token: await device(), body: line })).status).toBe(200);
    expect((await call("/api/speak", { token: await device(), body: line })).status).toBe(429);
  });
  it("leaves other languages to the computer", async () => {
    expect((await call("/api/speak", { token: await device(), body: { ...line, lang: "ja" } })).status).toBe(400);
    expect((await call("/api/speak", { body: line })).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });
});
