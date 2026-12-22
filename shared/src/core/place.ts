import type { Box } from "./screen";

/** A word read off the picture, and where it is. */
export interface Word { text: string; box: Box }

const plain = (text: string) => text.toLowerCase().replace(/[‘’“”`]/g, "'").replace(/\s+/g, "");
const pairs = (text: string) => {
  const count = new Map<string, number>();
  for (let i = 0; i < text.length - 1; i++) count.set(text.slice(i, i + 2), (count.get(text.slice(i, i + 2)) ?? 0) + 1);
  return count;
};
/** How alike two pieces of text are, from 0 to 1. A misread letter or two barely matters. */
function alike(a: Map<string, number>, b: Map<string, number>): number {
  let both = 0, all = 0;
  for (const [pair, n] of a) { both += Math.min(n, b.get(pair) ?? 0); all += n; }
  for (const n of b.values()) all += n;
  return all ? (2 * both) / all : 0;
}

/**
 * The AI knows which words it means, but is often a line off about where they are. This finds them in what was read
 * off the same picture. When they stand in several places, the one nearest the AI's guess wins. Null when they aren't there.
 */
export function findWords(see: string, lines: readonly Word[][], guess: Box): Box | null {
  const wanted = plain(see.split("\n").find(line => plain(line).length > 2) ?? "");
  if (wanted.length < 3) return null;
  const goal = pairs(wanted), away = (box: Box) => Math.hypot((box.left + box.right - guess.left - guess.right) / 2, box.top + box.bottom - guess.top - guess.bottom);
  let best: { box: Box; score: number } | null = null;
  for (const line of lines) for (let from = 0; from < line.length; from++) {
    let text = "";
    for (let to = from; to < line.length && text.length < wanted.length * 1.6; to++) {
      text += plain(line[to]!.text);
      const score = alike(goal, pairs(text));
      if (score < 0.66 || (best && score < best.score - 0.04)) continue;
      const run = line.slice(from, to + 1).map(word => word.box);
      const box = { left: Math.min(...run.map(b => b.left)), top: Math.min(...run.map(b => b.top)), right: Math.max(...run.map(b => b.right)), bottom: Math.max(...run.map(b => b.bottom)), end: Math.max(...line.map(word => word.box.right)) };
      if (!best || score > best.score + 0.04 || away(box) < away(best.box) - 1 || (score > best.score && away(box) < away(best.box) + 1)) best = { box, score };
    }
  }
  return best?.box ?? null;
}
