import { roughTokens } from "@west/shared/core/prompts";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { AppProvider, AppStatus, ModelChoice } from "../../bridge";
import { WestError } from "../problem";
import { findApp, type Program } from "./find";
import { run } from "./run";

/**
 * Your own AI through each company's official app, the way OpenBot does it: West uses the login that
 * is already there, or gets the app and lets the person sign in. The person signs in on the company's page and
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
  /** What the person can choose from. Missing when the app decides by itself. */
  models?(program: Program): Promise<ModelChoice[]>;
  /** An empty model leaves the choice to the app. */
  ask(program: Program, system: string, user: string, model: string): Promise<{ text: string; tokens: number }>;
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
/** A model the person picked, as the app wants to hear it. */
const use = (model: string) => (model ? ["--model", model] : []);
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
    // These names always mean the newest of each.
    models: async () => [{ id: "opus", name: "Opus" }, { id: "sonnet", name: "Sonnet" }, { id: "haiku", name: "Haiku" }],
    async ask(program, system, user, model) {
      const done = await run(program, ["-p", "--output-format", "json", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--system-prompt", system, ...use(model)], { input: user });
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
    // Codex tells other apps what it offers through its app server, one line of JSON at a time.
    async models(program) {
      const hello = [{ id: 1, method: "initialize", params: { clientInfo: { name: "west", title: "West", version: "1" } } }, { method: "initialized" }, { id: 2, method: "model/list", params: {} }];
      const { out } = await run(program, ["app-server"], { input: hello.map(line => `${JSON.stringify(line)}\n`).join(""), seconds: 20, until: text => /^\{"id":2,.*\}$/m.test(text) });
      const list = out.split("\n").map(line => (line.startsWith("{") ? lastJson(line) : null)).find(line => line?.id === 2)?.result as { data?: { id?: unknown; displayName?: unknown; hidden?: unknown }[] } | undefined;
      return (list?.data ?? []).flatMap(model => (typeof model.id === "string" && !model.hidden ? [{ id: model.id, name: typeof model.displayName === "string" ? model.displayName : model.id }] : []));
    },
    async ask(program, system, user, model) {
      const off = ["shell_tool", "unified_exec", "apps", "plugins", "hooks", "multi_agent", "browser_use", "computer_use", "image_generation", "view_image"].flatMap(feature => ["--disable", feature]);
      const done = await run(program, ["exec", "--json", "--ephemeral", "--ignore-user-config", "--ignore-rules", "--skip-git-repo-check", "--sandbox", "read-only", ...off, "-c", 'web_search="disabled"', ...use(model), "-"], { input: `${system}\n\n${user}` });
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
    models: async program => [...(await run(program, ["models"], { seconds: 20 })).out.matchAll(/^\s*[*-] ([\w.:/-]+)/gm)].map(([, id]) => ({ id: id!, name: id! })),
    async ask(program, system, user, model) {
      const done = await run(program, ["--output-format", "json", "--tools", "", "--disable-web-search", "--no-memory", "--no-subagents", "--no-plan", "--max-turns", "1", "--verbatim", "--system-prompt-override", system, ...use(model)], {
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
  opencode: {
    program: "opencode",
    name: "OpenCode",
    appName: "OpenCode",
    site: "https://opencode.ai/download",
    signIn: [],
    // Its free models need no account.
    signedIn: async () => true,
    models: async program => openModels(program),
    async ask(program, system, user, model) {
      const chosen = model || (await openModels(program))[0]?.id;
      if (!chosen) throw new Error("opencode lists no model");
      const off = { "*": "deny" };
      const settings = { share: "disabled", autoupdate: false, permission: off, agent: { west: { mode: "primary", prompt: system, tools: { "*": false }, permission: off } } };
      const done = await run(program, ["run", "--pure", "--format", "json", "--agent", "west", "--title", "West", ...use(chosen)], {
        input: user,
        // An empty settings folder leaves the person's own plugins and tools out. Their login is kept somewhere else.
        set: folder => ({ XDG_CONFIG_HOME: folder, OPENCODE_CONFIG_CONTENT: JSON.stringify(settings) }),
      });
      let text = "", tokens = 0, session = "";
      for (const line of done.out.split("\n")) {
        const event = line.startsWith("{") ? lastJson(line) : null, part = event?.part as { text?: string; tokens?: unknown } | undefined;
        if (typeof event?.sessionID === "string") session = event.sessionID;
        if (event?.type === "text") text += part?.text ?? "";
        if (event?.type === "step_finish") tokens += sum(part?.tokens, "input", "output", "reasoning");
      }
      // OpenCode keeps every chat. What West asked isn't the person's to tidy up.
      if (session) await run(program, ["session", "delete", session], { seconds: 20 }).catch(() => {});
      if (!text) throw new Error(`opencode stopped with ${done.code}`);
      return { text, tokens: tokens || roughTokens(system, user, text) };
    },
  },
};

/** One model on each line. The free ones come first, because they work without an account. */
async function openModels(program: Program): Promise<ModelChoice[]> {
  const { out } = await run(program, ["models"], { seconds: 30 });
  const ids = out.split("\n").map(line => line.trim()).filter(line => /^[\w.-]+\/[\w.:/@-]+$/.test(line)), free = (id: string) => /^opencode\/.*-free$/.test(id);
  return [...ids.filter(free), ...ids.filter(id => !free(id))].map(id => ({ id, name: id.replace(/^opencode\//, "") }));
}

export async function appModels(id: AppProvider): Promise<ModelChoice[]> {
  const program = findApp(APPS[id].program);
  return program ? ((await APPS[id].models?.(program).catch(() => [])) ?? []) : [];
}

export async function appStatus(id: AppProvider): Promise<AppStatus> {
  const program = findApp(APPS[id].program);
  if (!program) return "missing";
  try { return (await APPS[id].signedIn(program)) ? "ready" : "signed-out"; } catch { return "signed-out"; }
}

/** Opens the company's sign-in page and waits up to five minutes for the person to finish there. */
export async function signIn(id: AppProvider): Promise<AppStatus> {
  const program = findApp(APPS[id].program);
  if (!program) return "missing";
  await run(program, APPS[id].signIn, { seconds: 300 });
  return appStatus(id);
}

export async function askApp(id: AppProvider, system: string, user: string, model = "") {
  const app = APPS[id];
  const program = findApp(app.program);
  if (!program) throw new WestError({ code: "signin", name: app.name });
  try {
    return await app.ask(program, system, user, model);
  } catch (error) {
    if ((await appStatus(id)) !== "ready") throw new WestError({ code: "signin", name: app.name });
    throw error;
  }
}
