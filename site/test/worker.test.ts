import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import worker, { type Env } from "../worker/index";

/** D1 is SQLite, so the real queries run against the real schema. */
function database(): Env["DB"] {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../migrations/0001_start.sql", import.meta.url), "utf8"));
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
  env = { AI: { run } as never, DB: database(), NEW_DEVICES: free, ASKS: free, DAILY_TOKENS: 1_000_000, DAILY_DEVICES: 3 };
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
    expect(await (await call("/api/usage", { method: "GET", token })).json()).toEqual({ plan: "free", used: 400, limit: 150_000 });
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
    expect((await call("/api/ask", { token, body: { ...question, text: "x".repeat(200_000) } })).status).toBe(413);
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
