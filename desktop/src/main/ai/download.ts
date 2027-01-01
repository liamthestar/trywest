import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createBrotliDecompress, createGunzip } from "node:zlib";
import type { AppProvider } from "../../bridge";
import { writeWhole } from "../store";

/** Each company publishes its app on npm, as one package per kind of computer. */
const PACKAGES: Record<AppProvider, { main: string; program: string; windows: string }> = {
  claude: { main: "@anthropic-ai/claude-code", program: "claude", windows: "win32" },
  codex: { main: "@openai/codex", program: "codex", windows: "win32" },
  grok: { main: "@xai-official/grok", program: "grok", windows: "win32" },
  opencode: { main: "opencode-ai", program: "opencode", windows: "windows" },
};
const REGISTRY = "https://registry.npmjs.org";

/**
 * Takes the files out of an npm package as it streams past. Only plain files inside package/ are written,
 * so a package can't put anything outside its own folder.
 */
export async function unpack(source: AsyncIterable<Buffer>, folder: string): Promise<string[]> {
  const written: string[] = [];
  let held: Buffer = Buffer.alloc(0), left = 0, padding = 0, out: ReturnType<typeof createWriteStream> | null = null, note = "", longName = "";
  let keepNote = false;
  const write = (piece: Buffer) => new Promise<void>((done, fail) => out!.write(piece, error => (error ? fail(error) : done())));
  const close = async () => { if (out) { const file = out; out = null; await new Promise<void>((done, fail) => { file.on("error", fail); file.end(() => done()); }); } };
  for await (const chunk of source) {
    held = held.length ? Buffer.concat([held, chunk]) : chunk;
    for (;;) {
      if (left > 0) {
        const piece = held.subarray(0, left);
        if (!piece.length) break;
        if (out) await write(piece);
        if (keepNote) note += piece.toString("utf8");
        left -= piece.length;
        held = held.subarray(piece.length);
        if (left > 0) break;
        await close();
        if (keepNote) { longName = /(?:^|\n)\d+ path=([^\n]+)/.exec(note)?.[1] ?? ""; keepNote = false; note = ""; }
      }
      if (held.length < padding + 512) break;
      const header = held.subarray(padding, padding + 512);
      held = held.subarray(padding + 512);
      padding = 0;
      if (header.every(byte => byte === 0)) continue;
      const field = (from: number, size: number) => header.subarray(from, from + size).toString("utf8").split("\0")[0]!;
      const size = parseInt(field(124, 12).trim() || "0", 8), type = String.fromCharCode(header[156]!);
      if (!Number.isSafeInteger(size) || size < 0) throw new Error("the package is damaged");
      left = size;
      padding = (512 - (size % 512)) % 512;
      if (type === "x") { if (size > 100_000) throw new Error("the package is damaged"); keepNote = size > 0; continue; }
      const prefix = field(345, 155), name = longName || (prefix ? `${prefix}/` : "") + field(0, 100);
      longName = "";
      const parts = name.split("/");
      if ((type !== "0" && type !== "\0") || parts[0] !== "package" || parts.some(part => part === ".." || part === "" || /[\\:]/.test(part))) continue;
      const path = join(folder, ...parts);
      mkdirSync(dirname(path), { recursive: true });
      out = createWriteStream(path, { mode: parseInt(field(100, 8).trim() || "644", 8) & 0o100 ? 0o755 : 0o644 });
      out.on("error", () => {});
      written.push(path);
      if (size === 0) await close();
    }
  }
  if (left > 0) throw new Error("the package ended early");
  return written;
}

interface Kept { version: string; file: string }

/** Gets the official apps for people who don't have them, and keeps West's copies up to date. Logins stay where each app puts them. */
export class Downloads {
  #running = new Map<AppProvider, Promise<void>>();
  constructor(private folder: string, private progress: (id: AppProvider, part: number) => void = () => {}, private registry = REGISTRY, private platform: string = process.platform, private arch: string = process.arch) {}

  #kept(id: AppProvider): Kept | null {
    try {
      const kept = JSON.parse(readFileSync(join(this.folder, id, "current.json"), "utf8")) as Kept;
      return typeof kept.file === "string" && existsSync(join(this.folder, id, kept.file)) ? kept : null;
    } catch { return null; }
  }

  /** Where West's own copy is, if it has one. */
  file(id: AppProvider): string | null {
    const kept = this.#kept(id);
    return kept && join(this.folder, id, kept.file);
  }

  get(id: AppProvider): Promise<void> {
    const running = this.#running.get(id) ?? this.#get(id).finally(() => this.#running.delete(id));
    this.#running.set(id, running);
    return running;
  }

  /** Newer versions of what was downloaded before. */
  async refresh(): Promise<void> {
    for (const id of Object.keys(PACKAGES) as AppProvider[]) if (this.#kept(id)) await this.get(id).catch(error => console.error("[west] app update:", id, error instanceof Error ? error.message : "failed"));
  }

  async #json(path: string): Promise<Record<string, unknown>> {
    const response = await fetch(`${this.registry}/${path}`, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`npm answered ${response.status}`);
    return (await response.json()) as Record<string, unknown>;
  }

  async #get(id: AppProvider): Promise<void> {
    const { main, program, windows } = PACKAGES[id], computer = `${this.platform === "win32" ? windows : this.platform}-${this.arch}`;
    const { optionalDependencies } = (await this.#json(`${main}/latest`)) as { optionalDependencies?: Record<string, string> };
    const [name, wanted] = Object.entries(optionalDependencies ?? {}).find(([key]) => key.endsWith(`-${computer}`)) ?? [];
    if (!name || !wanted) throw new Error(`no ${id} for ${computer}`);
    // Codex calls its packages by another name: "npm:@openai/codex@1.2.3-darwin-arm64".
    const alias = /^npm:(.+)@([^@]+)$/.exec(wanted), version = alias?.[2] ?? wanted;
    if (!/^[\w.+-]+$/.test(version)) throw new Error("npm gave an odd version");
    if (this.#kept(id)?.version === version) return;
    const { dist } = (await this.#json(`${alias?.[1] ?? name}/${version}`)) as { dist?: { tarball?: string; integrity?: string } };
    const fingerprint = /(?:^|\s)sha512-([A-Za-z0-9+/=]+)/.exec(dist?.integrity ?? "")?.[1];
    if (!fingerprint || !dist?.tarball?.startsWith(`${this.registry}/`)) throw new Error("npm gave no fingerprint");

    const home = join(this.folder, id), spot = `${version}-${Date.now().toString(36)}`, into = join(home, spot), packed = join(home, `${spot}.tgz`);
    mkdirSync(into, { recursive: true });
    try {
      const response = await fetch(dist.tarball, { signal: AbortSignal.timeout(30 * 60_000) });
      if (!response.ok || !response.body) throw new Error(`npm answered ${response.status}`);
      const total = Number(response.headers.get("content-length")) || 0, hash = createHash("sha512");
      let had = 0, told = -1;
      const count = new Transform({ transform: (chunk: Buffer, _encoding, next) => {
        hash.update(chunk);
        had += chunk.length;
        const part = total ? Math.floor((had / total) * 95) : 0;
        if (part !== told) this.progress(id, (told = part) / 100);
        next(null, chunk);
      } });
      await pipeline(Readable.fromWeb(response.body as never), count, createWriteStream(packed, { mode: 0o600 }));
      // Nothing is opened before it is known to be what the company published.
      if (hash.digest("base64") !== fingerprint) throw new Error("the download doesn't match its fingerprint");
      const gunzip = createGunzip(), reading = pipeline(createReadStream(packed), gunzip).catch(error => { gunzip.destroy(error as Error); });
      const files = await unpack(gunzip as AsyncIterable<Buffer>, into);
      await reading;
      const names = [program, `${program}.exe`, `${program}.br`, `${program}.exe.br`];
      let file = files.find(path => names.includes(path.split(/[\\/]/).at(-1)!));
      if (!file) throw new Error(`no ${program} in the package`);
      if (file.endsWith(".br")) {
        const plain = join(dirname(file), this.platform === "win32" ? `${program}.exe` : program);
        await pipeline(createReadStream(file), createBrotliDecompress(), createWriteStream(`${plain}.part`, { mode: 0o755 }));
        await rename(`${plain}.part`, plain);
        await rm(file);
        file = plain;
      }
      writeWhole(join(home, "current.json"), JSON.stringify({ version, file: file.slice(home.length + 1) } satisfies Kept));
      this.progress(id, 1);
    } catch (error) {
      await rm(into, { recursive: true, force: true });
      throw error;
    } finally { await rm(packed, { force: true }); }
    // A copy that is running right now can't be deleted on Windows. The next download tries again.
    for (const old of readdirSync(home)) if (old !== spot && old !== "current.json") await rm(join(home, old), { recursive: true, force: true }).catch(() => {});
  }

  clear(): void { rmSync(this.folder, { recursive: true, force: true }); }
}
