import { accessSync, constants, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";

export interface Program { file: string; before: string[] }

const WINDOWS = process.platform === "win32";

/** Apps opened from the desktop get a short PATH, so the usual install places are added. */
function folders(): string[] {
  const home = homedir();
  const usual = WINDOWS
    ? [join(home, ".local", "bin"), join(process.env.APPDATA ?? home, "npm"), join(process.env.LOCALAPPDATA ?? home, "Programs"), join(home, ".grok", "bin")]
    : [join(home, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", join(home, ".npm-global", "bin"), join(home, ".grok", "bin"), join(home, ".bun", "bin"), join(home, ".volta", "bin")];
  return [...new Set([...(process.env.PATH ?? "").split(delimiter), ...usual])].filter(Boolean);
}

const runnable = (path: string) => {
  try { accessSync(path, constants.X_OK); return statSync(path).isFile(); } catch { return false; }
};

/**
 * npm installs a .cmd file on Windows, and running one needs a shell. Email text must never get near a shell,
 * so this reads which program the .cmd starts and runs that directly.
 */
export function readShim(text: string, folder: string): Program | null {
  const target = /"%(?:~dp0|dp0%)\\([^"]+\.(?:js|cjs|mjs|exe))"/i.exec(text)?.[1];
  if (!target) return null;
  const path = join(folder, ...target.split("\\"));
  return /\.exe$/i.test(path) ? { file: path, before: [] } : { file: "node", before: [path] };
}

export function findProgram(name: string): Program | null {
  for (const folder of folders()) {
    if (!WINDOWS) {
      if (runnable(join(folder, name))) return { file: join(folder, name), before: [] };
      continue;
    }
    if (runnable(join(folder, `${name}.exe`))) return { file: join(folder, `${name}.exe`), before: [] };
    try {
      const shim = join(folder, `${name}.cmd`);
      const program = readShim(readFileSync(shim, "utf8"), dirname(shim));
      if (program) return program;
    } catch { /* Not here. */ }
  }
  return null;
}

/** West's own copies of the apps, for people who didn't have them. */
let downloaded: (name: string) => string | null = () => null;
export const useDownloads = (find: typeof downloaded) => { downloaded = find; };

/** The person's own copy comes first, because they chose it. */
export function findApp(name: string): Program | null {
  const own = findProgram(name), copy = own ? null : downloaded(name);
  return own ?? (copy ? { file: copy, before: [] } : null);
}

export const searchPath = () => folders().join(delimiter);
