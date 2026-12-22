import { planFor } from "./plans";
import type { Feature, PlanId, UsageEntry } from "./types";

export interface MonthUsage {
  /** West AI used this month, which is what the plan limits. */
  west: number;
  limit: number;
  left: number;
  /** Everything, by feature, your own AI included. */
  byFeature: Record<Feature, number>;
  /** One bar per day, from the 1st to today. */
  byDay: { day: number; west: number; own: number }[];
}

export function usageThisMonth(entries: readonly UsageEntry[], plan: PlanId, now: number): MonthUsage {
  const today = new Date(now);
  const start = new Date(today.getFullYear(), today.getMonth(), 1).getTime();
  const byDay = Array.from({ length: today.getDate() }, (_, i) => ({ day: i + 1, west: 0, own: 0 }));
  const byFeature: Record<Feature, number> = { mail: 0, notes: 0, reply: 0, chat: 0, screen: 0 };
  let west = 0;
  for (const entry of entries) {
    if (entry.at < start || entry.at > now) continue;
    const day = byDay[new Date(entry.at).getDate() - 1];
    if (day) day[entry.provider === "west" ? "west" : "own"] += entry.tokens;
    byFeature[entry.feature] += entry.tokens;
    if (entry.provider === "west") west += entry.tokens;
  }
  const limit = planFor(plan).tokens;
  return { west, limit, left: Math.max(0, limit - west), byFeature, byDay };
}
