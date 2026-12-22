import type { ProviderId, Settings } from "./types";

/**
 * Health information mode, for people who work with patient information. It keeps that information away from West's
 * own server and from any AI that doesn't sign a HIPAA agreement. The main process enforces it, not the windows.
 */
export const HEALTH_AI: readonly ProviderId[] = ["anthropic-key", "openai-key"];

/** Whether the chosen AI may be used right now. */
export const aiAllowed = ({ health, agreed, provider }: Pick<Settings, "health" | "agreed" | "provider">) => !health || (agreed && HEALTH_AI.includes(provider));
