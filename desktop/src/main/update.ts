import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { accessSync, constants, createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import type { UpdateState } from "../bridge";

const run = promisify(execFile);
const RELEASES = "https://github.com/liamthestar/trywest/releases/download/";
const FILES: Partial<Record<NodeJS.Platform, string>> = { darwin: "West-mac.zip", win32: "West-windows.exe" };
const MAX_SIZE = 600_000_000;

/** Whether version a comes after version b. */
export function isNewer(a: string, b: string): boolean {
  const [x, y] = [a, b].map(version => version.split(".").map(Number)) as [number[], number[]];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

interface Release { version: string; name: string; url: string; size: number; sha256: string }

/** The file for this computer in GitHub's answer. Null while there isn't one with a fingerprint to check it by. */
export function readRelease(answer: unknown, platform: NodeJS.Platform, from = RELEASES): Release | null {
  const { tag_name: tag, assets } = (answer ?? {}) as { tag_name?: unknown; assets?: { name?: string; state?: string; size?: number; digest?: string; browser_download_url?: string }[] };
  const version = typeof tag === "string" ? /^v(\d+\.\d+\.\d+)$/.exec(tag)?.[1] : undefined;
  const file = Array.isArray(assets) ? assets.find(asset => asset?.name === FILES[platform]) : undefined;
  const sha256 = /^sha256:([0-9a-f]{64})$/.exec(file?.digest ?? "")?.[1];
  if (!version || !file?.name || file.state !== "uploaded" || !sha256 || !file.browser_download_url?.startsWith(from)) return null;
  if (!file.size || file.size > MAX_SIZE) return null;
  return { version, name: file.name, url: file.browser_download_url, size: file.size, sha256 };
}

async function fingerprint(path: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(path), hash);
  return hash.digest("hex");
}

interface Options {
  /** The version that is running. */
  version: string;
  platform: NodeJS.Platform;
  /** Where downloads wait. Only West uses it. */
  folder: string;
  /** Where to ask for the newest release, and what its files' addresses start with. */
  source: string;
  files?: string;
  /** The program that is running. */
  program: string;
  onChange(state: UpdateState): void;
}

/** Gets new versions from GitHub, checks them, and puts them in place of this one. */
export class Updater {
  #state: UpdateState;
  #busy = false;
  constructor(private options: Options) { this.#state = { version: options.version, status: "none" }; }

  get state(): UpdateState { return this.#state; }
  #set(status: UpdateState["status"], next?: string): void {
    this.#state = { version: this.options.version, status, ...(next ? { next } : {}) };
    this.options.onChange(this.#state);
  }
  #at(name: string): string { return join(this.options.folder, name); }
  #read(name: string): Record<string, string> | null { try { return JSON.parse(readFileSync(this.#at(name), "utf8")) as Record<string, string>; } catch { return null; } }

  /** Finds a version that was downloaded earlier. Clears the folder once it isn't needed. */
  async restore(): Promise<void> {
    const waiting = this.#read("waiting.json");
    const file = waiting && this.#at(basename(waiting.name ?? ""));
    if (waiting?.version && file && isNewer(waiting.version, this.options.version) && existsSync(file) && (await fingerprint(file)) === waiting.sha256) this.#set("ready", waiting.version);
    else rmSync(this.options.folder, { recursive: true, force: true });
  }

  /** Whether a waiting version was already tried. It isn't tried twice without a click, so a broken one can't go round in circles. */
  get tried(): boolean { return this.#read("tried.json")?.version === this.#state.next; }

  /** Looks for a new version and downloads it. Never throws. */
  async check(): Promise<UpdateState> {
    if (this.#busy) return this.#state;
    this.#busy = true;
    const waiting = this.#state.status === "ready" ? this.#state.next : undefined;
    try {
      const response = await fetch(this.options.source, { headers: { accept: "application/vnd.github+json", "user-agent": "West" }, signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
      const release = readRelease(await response.json(), this.options.platform, this.options.files);
      if (!release || !isNewer(release.version, this.options.version)) { if (!waiting) this.#set("none"); }
      else if (release.version !== waiting) await this.#download(release);
    } catch (error) {
      console.error("[west] update:", error instanceof Error ? error.message : error);
      if (waiting) this.#set("ready", waiting); else this.#set("failed");
    } finally { this.#busy = false; }
    return this.#state;
  }

  async #download({ version, name, url, size, sha256 }: Release): Promise<void> {
    this.#set("loading", version);
    rmSync(this.options.folder, { recursive: true, force: true });
    mkdirSync(this.options.folder, { recursive: true, mode: 0o700 });
    const response = await fetch(url, { headers: { "user-agent": "West" }, signal: AbortSignal.timeout(30 * 60_000) });
    if (!response.ok || !response.body) throw new Error(`the download answered ${response.status}`);
    const hash = createHash("sha256"), part = this.#at(`${name}.part`);
    let got = 0;
    const count = new Transform({ transform(chunk: Buffer, _encoding, done) { got += chunk.length; hash.update(chunk); done(got > size ? new Error("the download is too long") : null, chunk); } });
    await pipeline(Readable.fromWeb(response.body as never), count, createWriteStream(part, { mode: 0o700 }));
    if (got !== size || hash.digest("hex") !== sha256) { rmSync(part, { force: true }); throw new Error("the download doesn't match its fingerprint"); }
    renameSync(part, this.#at(name));
    writeFileSync(this.#at("waiting.json"), JSON.stringify({ version, name, sha256 }));
    this.#set("ready", version);
  }

  /** Starts the waiting version once West has closed. The caller quits when this returns true. */
  async install(): Promise<boolean> {
    const next = this.#state.next, waiting = this.#read("waiting.json");
    if (this.#state.status !== "ready" || !next || waiting?.version !== next) return false;
    const file = this.#at(basename(waiting.name ?? ""));
    try {
      writeFileSync(this.#at("tried.json"), JSON.stringify({ version: next }));
      if ((await fingerprint(file)) !== waiting.sha256) throw new Error("the download was changed");
      if (this.options.platform === "darwin") await this.#swap(file, next);
      // The installer waits for West to close, replaces it without questions, and opens it again.
      else await started(spawn(file, ["--updated", "/S", "--force-run"], { detached: true, stdio: "ignore" }));
      return true;
    } catch (error) {
      console.error("[west] install:", error instanceof Error ? error.message : error);
      this.#set("manual", next);
      return false;
    }
  }

  /** Puts the new app where this one is. The old one is kept until the new one has opened. */
  async #swap(zip: string, version: string): Promise<void> {
    const app = resolve(this.options.program, "../../.."), place = dirname(app);
    // macOS runs an app that was never moved out of its download from a copy that can't be replaced.
    if (!app.endsWith(".app") || app.includes("/AppTranslocation/") || app.startsWith("/Volumes/")) throw new Error("West isn't in Applications");
    accessSync(place, constants.W_OK);
    const fresh = this.#at("fresh"), old = this.#at(`old-${this.options.version}.app`);
    for (const path of [fresh, old]) rmSync(path, { recursive: true, force: true });
    await run("/usr/bin/ditto", ["-x", "-k", zip, fresh]);
    const next = join(fresh, "West.app"), plist = join(next, "Contents/Info.plist");
    await run("/usr/bin/codesign", ["--verify", "--deep", "--strict", next]);
    const say = async (key: string) => (await run("/usr/bin/plutil", ["-extract", key, "raw", plist])).stdout.trim();
    if ((await say("CFBundleIdentifier")) !== "app.trywest.west" || (await say("CFBundleShortVersionString")) !== version) throw new Error("the download isn't the version it says");
    renameSync(app, old);
    try { renameSync(next, app); } catch (error) { renameSync(old, app); throw error; }
    await started(spawn("/bin/sh", ["-c", 'while kill -0 "$1" 2>/dev/null; do sleep 0.2; done; exec /usr/bin/open "$2"', "west", String(process.pid), app], { detached: true, stdio: "ignore" }));
  }
}

/** Resolves once a program runs without West, or rejects if it can't start. */
const started = (child: ReturnType<typeof spawn>) => new Promise<void>((done, fail) => {
  child.once("error", fail);
  child.once("spawn", () => { child.unref(); done(); });
});
