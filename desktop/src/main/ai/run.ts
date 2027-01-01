import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { searchPath, type Program } from "./find";

const MAX_OUTPUT = 4_000_000;

export interface Finished { code: number | null; out: string; err: string }

/** Runs a program without a shell, in an empty folder of its own, and collects what it prints. */
export async function run(program: Program, args: string[], { input = "", seconds = 120, files, set, until }: { input?: string; seconds?: number; files?: (folder: string) => Promise<string[]>; set?: (folder: string) => Record<string, string>; until?: (out: string) => boolean } = {}): Promise<Finished> {
  const folder = await mkdtemp(join(tmpdir(), "west-"));
  try {
    const extra = (await files?.(folder)) ?? [];
    // West may itself be started from one of these tools. Its settings must not leak into the one we run.
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(CLAUDE|CODEX_|GROK_|ELECTRON_|OPENCODE)/.test(name) || name === "CLAUDE_CONFIG_DIR" || name === "CODEX_HOME"));
    return await new Promise<Finished>((resolve, reject) => {
      const child = spawn(program.file, [...program.before, ...args, ...extra], { cwd: folder, env: { ...env, PATH: searchPath(), DISABLE_AUTOUPDATER: "1", ...set?.(folder) }, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
      let out = "", err = "";
      const timer = setTimeout(() => child.kill(), seconds * 1000);
      child.stdout.setEncoding("utf8").on("data", (text: string) => { if (out.length < MAX_OUTPUT) out += text; if (until?.(out)) child.kill(); });
      child.stderr.setEncoding("utf8").on("data", (text: string) => { if (err.length < MAX_OUTPUT) err += text; });
      child.on("error", error => { clearTimeout(timer); reject(error); });
      child.on("close", code => { clearTimeout(timer); resolve({ code, out, err }); });
      // The program may stop before it has read everything.
      child.stdin.on("error", () => {});
      // A program that keeps talking stops when its input ends, so that waits until it has said enough.
      if (until) child.stdin.write(input); else child.stdin.end(input);
    });
  } finally {
    await rm(folder, { recursive: true, force: true }).catch(() => {});
  }
}
