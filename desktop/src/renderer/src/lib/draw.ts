import type { Box, Mark } from "@west/shared/core/screen";

interface Size { width: number; height: number }
export interface Drawn {
  /** One path per stroke, in the order a hand would draw them. */
  strokes: string[];
  /** Where West stands while he talks about it. */
  spot: { x: number; y: number };
  /** Where the words go: after the place, where a line of code or text usually ends. Without room, under or over it. */
  label: { x: number; y: number; at: "after" | "under" | "over" };
}

const n = (value: number) => Math.round(value * 10) / 10;
/** The same wobble every time for the same place, so a mark doesn't jump when it is drawn again. */
const wobble = (seed: number) => { const x = Math.sin(seed * 127.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };

/** Turns a place on the screen into pen strokes. */
export function draw(box: Box, mark: Mark, screen: Size): Drawn {
  const left = (box.left / 1000) * screen.width, right = (box.right / 1000) * screen.width;
  const top = (box.top / 1000) * screen.height, bottom = (box.bottom / 1000) * screen.height;
  const width = right - left, middle = (left + right) / 2, center = (top + bottom) / 2, seed = box.left + box.top * 3;
  const over = bottom > screen.height - 110, end = Math.max(right, ((box.end ?? 0) / 1000) * screen.width), after = end + 260 < screen.width;
  const place = (gap: number): Drawn["label"] => (after ? { x: n(Math.max(right + gap, end + 14)), y: n(center), at: "after" } : { x: n(Math.min(Math.max(left, 16), screen.width - 300)), y: n(over ? top - gap : bottom + gap), at: over ? "over" : "under" });
  const beside = { x: n(Math.min(right + 2, screen.width - 44)), y: n(Math.min(bottom + 12, screen.height - 44)) };

  if (mark === "squiggle") {
    const y = Math.min(bottom + 4, screen.height - 6), step = 9;
    let path = `M${n(left)} ${n(y)}`;
    for (let i = 0; i * step < width; i++) path += `Q${n(left + (i + 0.5) * step)} ${n(y + (i % 2 ? 5 : -5) + wobble(seed + i))} ${n(Math.min(left + (i + 1) * step, right + 4))} ${n(y)}`;
    return { strokes: [path], spot: beside, label: place(18) };
  }
  if (mark === "circle") {
    // Goes round a little more than once, like a pen in a hurry.
    const rx = width / 2 + 14, ry = (bottom - top) / 2 + 11, turns = 26;
    const points = Array.from({ length: turns + 3 }, (_, i) => {
      const angle = -2.4 + (i / turns) * Math.PI * 2, drift = 1 + (i / turns) * 0.05 + wobble(seed + i) * 0.012;
      return [middle + Math.cos(angle) * rx * drift, center + Math.sin(angle) * ry * drift] as const;
    });
    return { strokes: [`M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}`], spot: beside, label: place(28) };
  }
  if (mark === "arrow") {
    // Comes from whichever side has room, and stops just short of the words.
    const fromRight = !after && right + 130 < screen.width || left < 130, tip = fromRight ? right + 9 : left - 9, side = fromRight ? 1 : -1;
    const start = { x: tip + side * 92, y: center + (center > screen.height / 2 ? -52 : 52) };
    const head = (up: number) => `M${n(tip)} ${n(center)}L${n(tip + side * 15)} ${n(center + up)}`;
    return { strokes: [`M${n(start.x)} ${n(start.y)}Q${n(tip + side * 66)} ${n(center + 4)} ${n(tip)} ${n(center)}`, head(-9), head(11)], spot: { x: n(start.x + (fromRight ? 8 : -40)), y: n(start.y) }, label: place(fromRight && after ? 112 : 18) };
  }
  const y = Math.min(bottom + 3, screen.height - 8);
  return { strokes: [`M${n(left - 2)} ${n(y)}Q${n(middle)} ${n(y + 3 + wobble(seed))} ${n(right + 3)} ${n(y - 1)}`, `M${n(right - 3)} ${n(y + 4)}Q${n(middle)} ${n(y + 5)} ${n(left + width * 0.12)} ${n(y + 5)}`], spot: beside, label: place(18) };
}
