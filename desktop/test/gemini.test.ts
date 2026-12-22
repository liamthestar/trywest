import { afterEach, expect, it, vi } from "vitest";
import { askKey } from "../src/main/ai/keys";

afterEach(() => vi.unstubAllGlobals());
const good = () => Response.json({ candidates: [{ content: { parts: [{ text: "ok" }] } }], usageMetadata: { totalTokenCount: 7 } });
const models = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.map(call => /models\/([^:]+)/.exec(String(call[0]))![1]);

it("looks with Gemini's quick model and tries the other when it's busy", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response("", { status: 503 })).mockImplementation(async () => good());
  vi.stubGlobal("fetch", fetch);
  expect(await askKey("gemini-key", "k", "s", "u", "cGlj")).toEqual({ text: "ok", tokens: 7 });
  expect(models(fetch)).toEqual(["gemini-flash-lite-latest", "gemini-flash-latest"]);
  fetch.mockClear();
  await askKey("gemini-key", "k", "s", "u");
  expect(models(fetch)).toEqual(["gemini-flash-latest"]);
});
it("doesn't try again with a key that is wrong", async () => {
  const fetch = vi.fn(async () => new Response("", { status: 400 }));
  vi.stubGlobal("fetch", fetch);
  await expect(askKey("gemini-key", "k", "s", "u")).rejects.toThrow();
  expect(fetch).toHaveBeenCalledOnce();
});
