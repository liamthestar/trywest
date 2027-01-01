import type { Bot, BotLook, ProviderId, State, Team } from "./types";

export const TEXTURES = ["fluffy", "regular", "crinkly", "curly", "knitted", "spiky", "jelly"] as const;
export const SHAPES = ["round", "tall", "square", "pear"] as const;
export const COLORS = { sun: "#ffb81c", tomato: "#f0603f", pink: "#f58db3", lilac: "#a78bea", sky: "#4ea4f2", mint: "#45c19a", moss: "#7f9d3c", cream: "#ecdcc2", coal: "#4c4c56" } as const;
export const EYES = ["dots", "wide", "sleepy", "happy", "one"] as const;
export const MOUTHS = ["smile", "open", "small", "flat", "tongue"] as const;
export const EXTRAS = ["none", "ears", "antenna", "horns", "leaf", "glasses"] as const;
export type BotColor = keyof typeof COLORS;

/** Every AI a bot can think with. */
export const PROVIDERS: readonly ProviderId[] = ["west", "claude", "codex", "grok", "opencode", "ollama", "lmstudio", "custom", "anthropic-key", "openai-key", "gemini-key", "xai-key"];

export const MAX_BOTS = 20, MAX_JOB = 1000, MAX_BOT_NAME = 24;
/** One bot isn't a team. */
export const TEAM_MIN = 2, TEAM_MAX = 5;
/** The team's chat. A bot's chat is named after its id, and West's own has no name. */
export const TEAM = "team";

const words = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const one = <T extends string>(list: readonly T[], value: unknown): T => list.find(item => item === value) ?? list[0]!;
const object = (value: unknown) => (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;

export function readLook(value: unknown): BotLook {
  const look = object(value);
  return { texture: one(TEXTURES, look.texture), shape: one(SHAPES, look.shape), color: one(Object.keys(COLORS) as BotColor[], look.color), eyes: one(EYES, look.eyes), mouth: one(MOUTHS, look.mouth), extra: one(EXTRAS, look.extra) };
}

/** Checks a bot from a window or a saved file. Null when it has no name or no usable id. */
export function readBot(value: unknown, now: number): Bot | null {
  const bot = object(value), id = words(bot.id, 60), name = words(bot.name, MAX_BOT_NAME);
  if (!name || !/^[\w-]+$/.test(id) || id === TEAM) return null;
  const provider = PROVIDERS.find(item => item === bot.provider) ?? null;
  return { id, name, job: words(bot.job, MAX_JOB), look: readLook(bot.look), provider, model: provider ? words(bot.model, 200) : "", createdAt: typeof bot.createdAt === "number" ? bot.createdAt : now };
}

/** A team only exists while enough of its bots do. */
export function readTeam(value: unknown, bots: readonly Bot[]): Team | null {
  const team = object(value), ids = Array.isArray(team.bots) ? team.bots : [];
  const members = bots.filter(bot => ids.includes(bot.id)).map(bot => bot.id).slice(0, TEAM_MAX);
  return members.length >= TEAM_MIN ? { name: words(team.name, 40), bots: members } : null;
}

export const teamOf = (state: Pick<State, "bots" | "team">): Bot[] => state.bots.filter(bot => state.team?.bots.includes(bot.id));

/** Who answers in the team's chat: the bots called with @name, or everyone. */
export function called(text: string, members: readonly Bot[]): Bot[] {
  const said = text.toLocaleLowerCase();
  const named = members.filter(bot => {
    const at = `@${bot.name.toLocaleLowerCase()}`;
    for (let i = said.indexOf(at); i !== -1; i = said.indexOf(at, i + 1)) if (!/[\p{L}\p{N}]/u.test(said[i + at.length] ?? "")) return true;
    return false;
  });
  return named.length ? named : [...members];
}
