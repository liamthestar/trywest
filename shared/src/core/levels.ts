import type { OutfitId, SoundId } from "./types";

export type PlaceId = "newyork" | "fuji" | "shanghai" | "istanbul" | "berlin" | "madrid" | "lisbon";
export type Reward = { kind: "outfit"; id: OutfitId } | { kind: "sound"; id: SoundId } | null;

/** In order, always heading west. */
export const STOPS: readonly { place: PlaceId; at: number; reward: Reward }[] = [
  { place: "newyork", at: 0, reward: null },
  { place: "fuji", at: 60, reward: { kind: "outfit", id: "scarf" } },
  { place: "shanghai", at: 160, reward: { kind: "sound", id: "marimba" } },
  { place: "istanbul", at: 300, reward: { kind: "outfit", id: "shades" } },
  { place: "berlin", at: 480, reward: { kind: "outfit", id: "headphones" } },
  { place: "madrid", at: 700, reward: { kind: "sound", id: "bell" } },
  { place: "lisbon", at: 960, reward: { kind: "outfit", id: "sailor" } },
];

/** After Lisbon the trip starts over, one stop every 300 points. */
const LAP_STEP = 300;

/** Points needed to reach a level. Level 1 is the start. */
export function pointsAt(level: number): number {
  const last = STOPS[STOPS.length - 1]!;
  return level <= STOPS.length ? STOPS[Math.max(level, 1) - 1]!.at : last.at + (level - STOPS.length) * LAP_STEP;
}

export interface LevelInfo {
  level: number;
  place: PlaceId;
  next: PlaceId;
  /** Points into this level, and points between this level and the next. */
  into: number;
  span: number;
}

export function levelFor(points: number): LevelInfo {
  let level = 1;
  while (pointsAt(level + 1) <= points) level++;
  const place = STOPS[(level - 1) % STOPS.length]!.place;
  const next = STOPS[level % STOPS.length]!.place;
  const from = pointsAt(level);
  return { level, place, next, into: points - from, span: pointsAt(level + 1) - from };
}

export const unlocked = (points: number) => {
  const { level } = levelFor(points);
  const rewards = STOPS.slice(0, level).map(stop => stop.reward);
  return {
    outfits: ["none", ...rewards.flatMap(r => (r?.kind === "outfit" ? [r.id] : []))] as OutfitId[],
    sounds: ["off", "pop", ...rewards.flatMap(r => (r?.kind === "sound" ? [r.id] : []))] as SoundId[],
  };
};
