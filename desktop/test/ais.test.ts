import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Ai } from "../src/main/ai";
import { Downloads } from "../src/main/ai/download";
import { Local, serverAddress } from "../src/main/ai/local";
import { Chat } from "../src/main/chat";
import { Store } from "../src/main/store";
import { readLook, TEAM } from "@west/shared/core/bots";
import type { Bot } from "@west/shared/core/types";

// Outside the app there is no Electron.
vi.mock("electron", () => ({ app: { isPackaged: true, getVersion: () => "0.0.0" } }));

let answer: (request: IncomingMessage, response: ServerResponse, body: string) => void = () => {}, origin = "";
const http = createServer((request, response) => { let body = ""; request.on("data", chunk => { body += chunk; }); request.on("end", () => answer(request, response, body)); });
beforeAll(async () => { await new Promise<void>(done => http.listen(0, "127.0.0.1", done)); origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`; });
afterAll(() => { http.closeAllConnections(); http.close(); });
const json = (response: ServerResponse, value: unknown, status = 200) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(value)); };
const folder = () => mkdtempSync(join(tmpdir(), "west-test-"));
const keeper = () => { const kept = new Map<string, string>(); return { kept, get: (name: string) => kept.get(name) ?? null, set: (name: string, value: string | null) => { if (value) kept.set(name, value); else kept.delete(name); } }; };

/** One file as npm packs it. */
function packed(name: string, data: Buffer | string, mode = "755", type = "0"): Buffer {
  const body = Buffer.from(data), header = Buffer.alloc(512);
  header.write(name, 0); header.write(mode.padStart(7, "0"), 100); header.write(body.length.toString(8).padStart(11, "0"), 124); header.write(type, 156); header.write("ustar", 257);
  return Buffer.concat([header, body, Buffer.alloc((512 - (body.length % 512)) % 512)]);
}

describe("getting a company's app", () => {
  let files: Buffer[], version: string, broken: boolean;
  beforeEach(() => {
    files = [packed("package/package.json", "{}", "644"), packed("package/bin/claude", "#!/bin/sh\necho 1\n".repeat(9000))]; version = "1.0.0"; broken = false;
    answer = (request, response) => {
      const url = decodeURIComponent(request.url!), tarball = gzipSync(Buffer.concat([...files, Buffer.alloc(1024)]));
      if (url.endsWith("/latest")) return json(response, { optionalDependencies: url.includes("codex") ? { "@openai/codex-linux-x64": `npm:@openai/codex@${version}-linux-x64` } : { "pkg-linux-x64-musl": version, "pkg-linux-x64": version, "pkg-win32-x64": version } });
      if (url.endsWith(".tgz")) { response.writeHead(200, { "content-length": tarball.length }); return response.end(broken ? Buffer.concat([tarball, Buffer.from("x")]).subarray(1) : tarball); }
      json(response, { dist: { tarball: `${origin}/p.tgz`, integrity: `sha512-${createHash("sha512").update(tarball).digest("base64")}` } });
    };
  });
  it("unpacks it, can run it, and says how far it is", async () => {
    const home = folder(), parts: number[] = [], downloads = new Downloads(home, (_, part) => parts.push(part), origin, "linux", "x64");
    expect(downloads.file("claude")).toBeNull();
    await Promise.all([downloads.get("claude"), downloads.get("claude")]);
    const file = downloads.file("claude")!;
    expect(readFileSync(file, "utf8")).toHaveLength(17 * 9000);
    expect(statSync(file).mode & 0o111).toBeTruthy();
    expect(parts.at(-1)).toBe(1);
    version = "1.0.1";
    await downloads.refresh();
    expect(downloads.file("claude")).toContain("1.0.1");
    expect(readdirSync(join(home, "claude"))).toHaveLength(2);
  });
  it("reads npm's second name for Codex, and Grok's squeezed file", async () => {
    files = [packed("package/vendor/x/bin/codex", "codex")];
    const downloads = new Downloads(folder(), undefined, origin, "linux", "x64");
    await downloads.get("codex");
    expect(downloads.file("codex")).toMatch(/vendor.x.bin.codex$/);
    files = [packed("package/bin/grok.br", brotliCompressSync("grok!"), "644")];
    await downloads.get("grok");
    expect(readFileSync(downloads.file("grok")!, "utf8")).toBe("grok!");
  });
  it("opens nothing that was changed on the way", async () => {
    broken = true;
    const home = folder(), downloads = new Downloads(home, undefined, origin, "linux", "x64");
    await expect(downloads.get("claude")).rejects.toThrow("fingerprint");
    expect(downloads.file("claude")).toBeNull();
    expect(readdirSync(join(home, "claude"))).toEqual([]);
  });
  it("never writes outside its folder", async () => {
    files.unshift(packed("package/../../../escaped", "no"), packed("/etc/escaped", "no"), packed("package/link", "", "777", "2"));
    const home = folder(), downloads = new Downloads(join(home, "ai"), undefined, origin, "linux", "x64");
    await downloads.get("claude");
    expect(readdirSync(home)).toEqual(["ai"]);
    expect(existsSync(join(home, "..", "escaped"))).toBe(false);
    expect(readdirSync(join(downloads.file("claude")!, "..", ".."))).toEqual(["bin", "package.json"]);
  });
  it("says so when there's none for this computer", () => expect(new Downloads(folder(), undefined, origin, "sunos", "x64").get("claude")).rejects.toThrow("sunos"));
});

describe("AI on this computer", () => {
  it("finds Ollama, skips models that can't talk, and gives it enough room", async () => {
    let sent: { model?: string; options?: { num_ctx: number } } = {};
    answer = (request, response, body) => { if (request.url === "/v1/models") return json(response, { data: [{ id: "nomic-embed-text" }, { id: "llama" }, { id: "qwen" }] }); sent = JSON.parse(body); json(response, { message: { content: "<think>hm</think>{}" }, prompt_eval_count: 5, eval_count: 2 }); };
    const local = new Local(keeper() as never, { ollama: origin, lmstudio: "http://127.0.0.1:9" });
    expect(await local.models("ollama")).toEqual(["llama", "qwen"]);
    expect(await local.ask("ollama", "qwen", "s", "u".repeat(30_000))).toEqual({ text: "{}", tokens: 7, model: "qwen" });
    expect(sent.options!.num_ctx).toBeGreaterThan(12_000);
    expect((await local.ask("ollama", "gone", "s", "u")).model).toBe("llama");
    expect(await local.models("lmstudio")).toBeNull();
    await expect(local.ask("lmstudio", "", "s", "u")).rejects.toMatchObject({ problem: { code: "asleep" } });
  });
  it("keeps a person's own server only after it answered", async () => {
    answer = (request, response) => (request.headers.authorization !== "Bearer k" ? json(response, {}, 401) : request.url === "/v1/models" ? json(response, { data: [{ id: "m" }] }) : json(response, {}, 404));
    const secrets = keeper(), local = new Local(secrets as never);
    await expect(local.setCustom({ url: origin, key: "wrong" })).rejects.toMatchObject({ problem: { code: "signin" } });
    expect(secrets.kept.size).toBe(0);
    await local.setCustom({ url: origin, key: "k" });
    expect(local.custom).toEqual({ base: `${origin}/v1`, key: "k" });
    await local.setCustom(null);
    expect(local.custom).toBeNull();
  });
  it("won't send a key over the internet in the open", () => {
    for (const bad of ["http://example.com/v1", "http://8.8.8.8", "http://user:pass@localhost", "file:///etc", "http://127.0.0.1.evil.com", "http://10.evil.com", ""]) expect(serverAddress(bad)).toBeNull();
    expect(serverAddress("localhost:8080/v1/")).toBe("https://localhost:8080/v1");
    expect(serverAddress("http://192.168.1.4:8000/v1/chat/completions")).toBe("http://192.168.1.4:8000/v1");
    expect(serverAddress("openrouter.ai/api/v1")).toBe("https://openrouter.ai/api/v1");
  });
});

describe("bots that answer", () => {
  const bot = (id: string, more: Partial<Bot> = {}): Bot => ({ id, name: id, job: `${id}'s job`, look: readLook({}), provider: null, model: "", createdAt: 0, ...more });
  const setup = (ask: (...args: never[]) => unknown, ...bots: Bot[]) => {
    const store = new Store(join(folder(), "west.json"));
    for (const one of bots) store.act({ type: "bot/save", bot: one });
    const looking = vi.fn();
    return { store, looking, chat: new Chat(store, { ask } as never, { tools: async () => "", mail: () => null } as never, looking) };
  };
  it("keeps each bot's chat to itself", async () => {
    const ask = vi.fn(async (..._: unknown[]) => ({ say: "Hi", tasks: [], reply: null }));
    const { store, chat } = setup(ask, bot("Ann"), bot("Bo"));
    await chat.say("for West"); await chat.say("for Ann", "Ann"); await chat.say("nobody", "ghost");
    expect(store.state.chat.map(m => [m.thread, m.by?.name, m.text])).toEqual([[undefined, undefined, "for West"], [undefined, undefined, "Hi"], ["Ann", undefined, "for Ann"], ["Ann", "Ann", "Hi"]]);
    expect(ask.mock.calls[1]![2]).toMatchObject({ bot: { name: "Ann" }, chat: "User: for Ann" });
  });
  it("lets a team answer in turn, reading each other, past one that fails", async () => {
    const seen: string[] = [];
    const { store, chat, looking } = setup(async (_feature: unknown, _text: unknown, more: { chat: string; bot: Bot; others: string[] }) => {
      seen.push(more.chat);
      if (more.bot.name === "Bo") throw new Error("offline");
      return { say: `${more.bot.name} here, with ${more.others.join("+")}`, tasks: [], reply: null };
    }, bot("Ann"), bot("Bo"), bot("Cy"));
    await chat.say("hello", TEAM);
    expect(store.state.chat).toEqual([]);
    store.act({ type: "team/save", name: "", bots: ["Ann", "Bo", "Cy"] });
    await expect(chat.say("hello", TEAM)).rejects.toThrow("offline");
    expect(store.state.chat.map(m => m.text)).toEqual(["hello", "Ann here, with Bo+Cy", "Cy here, with Ann+Bo"]);
    expect(seen[2]).toBe("User: hello\nAnn: Ann here, with Bo+Cy");
    expect(looking).toHaveBeenLastCalledWith(null);
    await chat.say("@Cy only you", TEAM);
    expect(store.state.chat.at(-1)!.by!.name).toBe("Cy");
    expect(seen).toHaveLength(4);
  });
  it("uses the bot's own AI, except in health information mode", () => {
    const { store } = setup(async () => ({}));
    const ai = new Ai(store, keeper() as never), mine = bot("Ann", { provider: "claude", model: "opus" });
    store.act({ type: "settings", patch: { models: { west: "", codex: "gpt", claude: "--evil" } } });
    expect(ai.brain(mine)).toEqual({ provider: "claude", model: "opus" });
    expect(ai.brain(bot("Bo", { provider: "codex" }))).toEqual({ provider: "codex", model: "gpt" });
    expect(ai.brain(bot("Cy", { provider: "claude" })).model).toBe("");
    expect(ai.brain(bot("Di"))).toEqual({ provider: "west", model: "" });
    store.act({ type: "settings", patch: { provider: "anthropic-key" } });
    store.act({ type: "settings", patch: { health: true, agreed: true } });
    expect(ai.brain(mine).provider).toBe("anthropic-key");
  });
});
