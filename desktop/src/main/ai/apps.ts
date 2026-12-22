import { roughTokens } from "@west/shared/core/prompts";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { AppProvider, AppStatus } from "../../bridge";
import { WestError } from "../problem";
import { findProgram, type Program } from "./find";
import { run } from "./run";

/**
 * Your own AI through each company's official app, the way OpenBot does it. The person signs in on the company's page and
 * the app keeps the login. West starts the app as it is, reads its answer, and never touches the login.
 *
 * Email text goes to the app as plain text, with every tool, plugin and settings file switched off.
 */
interface App {
  program: string;
  name: string;
  /** What to call the app in "needs the … app". */
  appName: string;
  site: string;
  signIn: string[];
  signedIn(program: Program): Promise<boolean>;
  ask(program: Program, system: string, user: string): Promise<{ text: string; tokens: number }>;
}

const lastJson = (text: string): Record<string, unknown> | null => {
  for (const line of [text, ...text.trim().split("\n").reverse()]) {
    try {
      const value: unknown = JSON.parse(line);
      if (typeof value === "object" && value !== null) return value as Record<string, unknown>;
    } catch { /* Not this line. */ }
  }
  return null;
};
const sum = (value: unknown, ...keys: string[]) =>
  typeof value === "object" && value !== null ? keys.reduce((total, key) => total + (Number((value as Record<string, unknown>)[key]) || 0), 0) : 0;

export const APPS: Record<AppProvider, App> = {
  claude: {
    program: "claude",
    name: "Claude",
    appName: "Claude Code",
    site: "https://claude.com/product/claude-code",
    signIn: ["auth", "login", "--claudeai"],
    signedIn: async program => lastJson((await run(program, ["auth", "status"], { seconds: 20 })).out)?.loggedIn === true,
    async ask(program, system, user) {
      const done = await run(program, ["-p", "--output-format", "json", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--system-prompt", system], { input: user });
      const answer = lastJson(done.out);
      if (!answer || answer.is_error || typeof answer.result !== "string") throw new Error(`claude stopped with ${done.code}`);
      return { text: answer.result, tokens: sum(answer.usage, "input_tokens", "output_tokens", "cache_creation_input_tokens", "cache_read_input_tokens") || roughTokens(system, user, answer.result) };
    },
  },
  codex: {
    program: "codex",
    name: "ChatGPT",
    appName: "Codex",
    site: "https://developers.openai.com/codex/cli",
    signIn: ["login"],
    signedIn: async program => (await run(program, ["login", "status"], { seconds: 20 })).code === 0,
    async ask(program, system, user) {
      const off = ["shell_tool", "unified_exec", "apps", "plugins", "hooks", "multi_agent", "browser_use", "computer_use", "image_generation", "view_image"].flatMap(feature => ["--disable", feature]);
      const done = await run(program, ["exec", "--json", "--ephemeral", "--ignore-user-config", "--ignore-rules", "--skip-git-repo-check", "--sandbox", "read-only", ...off, "-c", 'web_search="disabled"', "-"], { input: `${system}\n\n${user}` });
      let text = "", tokens = 0;
      for (const line of done.out.split("\n")) {
        const event = line.startsWith("{") ? lastJson(line) : null;
        const item = event?.item as { type?: string; text?: string } | undefined;
        if (event?.type === "item.completed" && item?.type === "agent_message") text = item.text ?? "";
        if (event?.type === "turn.completed") tokens = sum(event.usage, "input_tokens", "output_tokens");
      }
      if (!text) throw new Error(`codex stopped with ${done.code}`);
      return { text, tokens: tokens || roughTokens(system, user, text) };
    },
  },
  grok: {
    program: "grok",
    name: "Grok",
    appName: "Grok",
    site: "https://x.ai/cli",
    signIn: ["login", "--oauth"],
    signedIn: async program => {
      const { out, err, code } = await run(program, ["models"], { seconds: 20 });
      return code === 0 && !/not authenticated/i.test(out + err);
    },
    async ask(program, system, user) {
      const done = await run(program, ["--output-format", "json", "--tools", "", "--disable-web-search", "--no-memory", "--no-subagents", "--no-plan", "--max-turns", "1", "--verbatim", "--system-prompt-override", system], {
        files: async folder => {
          await writeFile(join(folder, "prompt.txt"), user, { mode: 0o600 });
          return ["--prompt-file", join(folder, "prompt.txt")];
        },
      });
      const answer = lastJson(done.out);
      const text = [answer?.text, answer?.result, answer?.response].find(value => typeof value === "string") as string | undefined;
      if (!text) throw new Error(`grok stopped with ${done.code}`);
      return { text, tokens: sum(answer?.usage, "input_tokens", "output_tokens") || roughTokens(system, user, text) };
    },
  },
};

export async function appStatus(id: AppProvider): Promise<AppStatus> {
  const program = findProgram(APPS[id].program);
  if (!program) return "missing";
  try { return (await APPS[id].signedIn(program)) ? "ready" : "signed-out"; } catch { return "signed-out"; }
}

/** Opens the company's sign-in page and waits up to five minutes for the person to finish there. */
export async function signIn(id: AppProvider): Promise<AppStatus> {
  const program = findProgram(APPS[id].program);
  if (!program) return "missing";
  await run(program, APPS[id].signIn, { seconds: 300 });
  return appStatus(id);
}

export async function askApp(id: AppProvider, system: string, user: string) {
  const app = APPS[id];
  const program = findProgram(app.program);
  if (!program) throw new WestError({ code: "signin", name: app.name });
  try {
    return await app.ask(program, system, user);
  } catch (error) {
    if ((await appStatus(id)) !== "ready") throw new WestError({ code: "signin", name: app.name });
    throw error;
  }
}
