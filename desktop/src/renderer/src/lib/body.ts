import { COLORS } from "@west/shared/core/bots";
import type { BotLook } from "@west/shared/core/types";

/** One piece of a drawing, in paint order. */
export interface Piece { d: string; fill?: string; stroke?: string; width?: number; opacity?: number }
export interface Body { outline: string; pieces: Piece[]; top: number; side: number; base: string; dark: string; light: string }

/** The middle of every bot, in a 200 by 200 picture. */
export const CX = 100, CY = 110;
const TAU = Math.PI * 2;
const SIZES: Record<BotLook["shape"], [number, number, number]> = { round: [66, 64, 2], tall: [53, 74, 2.3], square: [63, 61, 4.5], pear: [62, 68, 2] };

/** The same bot always gets the same fur, so nothing flickers when it's drawn again. */
function dice(seed: number) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Moves a colour towards white (up to 1) or a warm black (down to -1). */
export function tone(hex: string, by: number): string {
  const to = by > 0 ? [255, 252, 245] : [38, 20, 32], part = Math.abs(by);
  return `#${[1, 3, 5].map((at, i) => Math.round(parseInt(hex.slice(at, at + 2), 16) * (1 - part) + to[i]! * part).toString(16).padStart(2, "0")).join("")}`;
}

function radius(shape: BotLook["shape"], angle: number): number {
  const [a, b, power] = SIZES[shape], up = Math.sin(angle);
  const wide = shape === "pear" ? a * (1 + 0.24 * up) : a;
  return (Math.abs(Math.cos(angle) / wide) ** power + Math.abs(up / b) ** power) ** (-1 / power);
}
const n = (value: number) => value.toFixed(1);
const at = (angle: number, r: number): [number, number] => [CX + Math.cos(angle) * r, CY + Math.sin(angle) * r];
const line = (points: [number, number][]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
/** Light comes from the upper left. Goes from -1 in the shade to 1 in the light. */
const lit = (x: number, y: number) => Math.max(-1, Math.min(1, ((CX - x) * 0.45 + (CY - y)) / 72));

/** Collects strokes by colour, so a thousand hairs become a handful of paths. */
class Layer {
  #by = new Map<string, string[]>();
  add(color: string, d: string) { const list = this.#by.get(color); if (list) list.push(d); else this.#by.set(color, [d]); }
  fills = (): Piece[] => [...this.#by].map(([fill, d]) => ({ d: d.join(""), fill }));
  lines = (width: number): Piece[] => [...this.#by].map(([stroke, d]) => ({ d: d.join(""), stroke, width }));
}
const step = (value: number, size = 0.08) => Math.round(value / size) * size;

/** fine is false for small pictures, which get fewer and thicker hairs. */
export function drawBody(look: Pick<BotLook, "texture" | "shape" | "color">, fine: boolean): Body {
  const base = COLORS[look.color], r = (angle: number) => radius(look.shape, angle), random = dice(7);
  const wobble = (size: number) => (random() - 0.5) * 2 * size;
  const ring = (count: number, part: number, off = 0) => Array.from({ length: count }, (_, i) => at((i / count) * TAU + off, r((i / count) * TAU + off) * part));
  const outline = line(ring(90, 1));
  const pieces: Piece[] = [];

  if (look.texture === "fluffy") {
    pieces.push({ d: outline, fill: tone(base, -0.12) });
    const rings = fine ? 11 : 6;
    for (let k = 0; k < rings; k++) {
      const part = 1 - (k / rings) * 0.97, count = Math.round((fine ? 88 : 34) * part) + 5, layer = new Layer();
      for (let i = 0; i < count; i++) {
        const angle = ((i + random()) / count) * TAU, [x, y] = at(angle, r(angle) * part * 0.93 + wobble(3));
        // Hair grows outwards and hangs a little.
        const way = Math.atan2(Math.sin(angle) + 0.42, Math.cos(angle)) + wobble(0.38), long = (fine ? 19 : 23) + random() * 9, thick = fine ? 3.1 : 6, bend = wobble(0.5);
        const [sx, sy] = [Math.cos(way + Math.PI / 2) * thick, Math.sin(way + Math.PI / 2) * thick];
        const [mx, my] = [x + Math.cos(way + bend) * long * 0.55, y + Math.sin(way + bend) * long * 0.55], [tx, ty] = [x + Math.cos(way) * long, y + Math.sin(way) * long];
        layer.add(tone(base, step(lit(x, y) * 0.24 + 0.05 + wobble(0.13))), `M${n(x - sx)} ${n(y - sy)}Q${n(mx - sx)} ${n(my - sy)} ${n(tx)} ${n(ty)}Q${n(mx + sx)} ${n(my + sy)} ${n(x + sx)} ${n(y + sy)}Z`);
      }
      pieces.push(...layer.fills());
    }
  }

  if (look.texture === "curly") {
    pieces.push({ d: outline, fill: tone(base, -0.22) });
    const size = fine ? 10.5 : 16, rings = fine ? 7 : 4;
    for (let k = 0; k < rings; k++) {
      const part = 1 - k / rings, count = Math.max(1, Math.round((TAU * 62 * part) / (size * 1.45)));
      for (let i = 0; i < count; i++) {
        const angle = ((i + (k % 2) / 2) / count) * TAU, [x, y] = at(angle, r(angle) * part * 0.97 + wobble(1.5)), big = size * (1 + wobble(0.14)), turn = random() * TAU;
        const shade = lit(x, y) * 0.22 + wobble(0.05);
        pieces.push({ d: `M${n(x - big)} ${n(y)}a${n(big)} ${n(big)} 0 1 0 ${n(big * 2)} 0a${n(big)} ${n(big)} 0 1 0 ${n(-big * 2)} 0Z`, fill: tone(base, shade) });
        const curl = Array.from({ length: 15 }, (_, j) => { const a = turn + (j / 14) * TAU * 1.35, far = big * (0.86 - (j / 14) * 0.72); return `${n(x + Math.cos(a) * far)} ${n(y + Math.sin(a) * far)}`; });
        pieces.push({ d: `M${curl.join("L")}`, stroke: tone(base, shade - 0.2), width: fine ? 1.9 : 3 });
      }
    }
  }

  if (look.texture === "crinkly") {
    // Foil that was crumpled and opened again: flat pieces, each catching the light its own way.
    const counts = fine ? [21, 15, 9, 4] : [13, 8, 4], rings = counts.map((count, k) => Array.from({ length: count }, (_, i) => {
      const angle = ((i + (k % 2) * 0.5 + wobble(0.22)) / count) * TAU, part = 1.03 - (k / counts.length) * 0.98;
      return { angle, point: at(angle, r(angle) * part * (1 + wobble(k ? 0.1 : 0.055))) };
    }).sort((a, b) => a.angle - b.angle));
    const facet = (points: [number, number][]) => {
      const x = points.reduce((sum, p) => sum + p[0], 0) / points.length, y = points.reduce((sum, p) => sum + p[1], 0) / points.length;
      const color = tone(base, lit(x, y) * 0.16 + wobble(0.27));
      pieces.push({ d: line(points), fill: color, stroke: color, width: 0.8 });
    };
    for (let k = 0; k < rings.length - 1; k++) {
      const outer = rings[k]!, inner = rings[k + 1]!;
      let i = 0, j = 0;
      const angleOf = (list: typeof outer, index: number) => list[index % list.length]!.angle + (index >= list.length ? TAU : 0), of = (list: typeof outer, index: number) => list[index % list.length]!.point;
      while (i < outer.length || j < inner.length) {
        if (j >= inner.length || (i < outer.length && angleOf(outer, i + 1) < angleOf(inner, j + 1))) { facet([of(outer, i), of(outer, i + 1), of(inner, j)]); i++; } else { facet([of(outer, i), of(inner, j + 1), of(inner, j)]); j++; }
      }
    }
    facet(rings.at(-1)!.map(item => item.point));
    const creases = rings.slice(1).flatMap(list => list.filter((_, i) => i % 2 === 0).map(({ point: [x, y] }) => `M${n(x)} ${n(y)}l${n(wobble(13))} ${n(wobble(13))}`));
    pieces.push({ d: creases.join(""), stroke: tone(base, 0.62), width: fine ? 1.1 : 1.8, opacity: 0.75 });
    return { outline: line(rings[0]!.map(item => item.point)), pieces, top: CY - r(-Math.PI / 2), side: r(0), base, dark: tone(base, -0.42), light: tone(base, 0.45) };
  }

  if (look.texture === "knitted") {
    pieces.push({ d: outline, fill: tone(base, -0.3) });
    const wide = fine ? 12 : 19, tall = fine ? 9 : 14, layer = new Layer();
    for (let y = CY - 80; y < CY + 84; y += tall) for (let x = CX - 84; x < CX + 84; x += wide) {
      const middle = x + wide / 2, far = Math.hypot(middle - CX, y - CY);
      if (far > r(Math.atan2(y - CY, middle - CX)) + 1) continue;
      const color = tone(base, step(lit(middle, y) * 0.2 + 0.03 + wobble(0.03), 0.04)), h = tall * 1.5, w = wide / 2;
      for (const side of [-1, 1]) layer.add(color, `M${n(middle)} ${n(y + h)}C${n(middle + side * w * 0.2)} ${n(y + h * 0.5)} ${n(middle + side * w * 0.5)} ${n(y + h * 0.15)} ${n(middle + side * w * 0.95)} ${n(y)}C${n(middle + side * w * 1.1)} ${n(y + h * 0.45)} ${n(middle + side * w * 0.75)} ${n(y + h * 0.8)} ${n(middle)} ${n(y + h)}Z`);
    }
    pieces.push(...layer.fills());
    // Loose yarn.
    pieces.push({ d: `M${n(CX + r(0.6) * 0.8)} ${n(CY + r(0.6) * 0.56)}c16 4 20 14 12 20s-18 -4 -6 -8 22 4 20 14`, stroke: tone(base, 0.05), width: fine ? 3.2 : 5 });
  }

  if (look.texture === "spiky") {
    for (let k = 0, rings = fine ? 6 : 4; k < rings; k++) {
      const part = 1 - k / rings, count = Math.round((fine ? 30 : 17) * part) + 3, layer = new Layer();
      for (let i = 0; i < count; i++) {
        const angle = ((i + (k % 2) / 2) / count) * TAU, far = r(angle) * part * 0.9, [x, y] = at(angle, far), long = (k ? 19 : 23) + wobble(3), half = fine ? 7.5 : 12;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)], tip = `${n(x + cos * long)} ${n(y + sin * long)}`, shade = lit(x, y) * 0.2;
        // Two sides of a cone, one in the light.
        layer.add(tone(base, step(shade + 0.13)), `M${n(x - sin * -half)} ${n(y - cos * half)}L${tip}L${n(x)} ${n(y)}Z`);
        layer.add(tone(base, step(shade - 0.13)), `M${n(x - sin * half)} ${n(y + cos * half)}L${tip}L${n(x)} ${n(y)}Z`);
      }
      pieces.push({ d: line(ring(60, part * 0.91)), fill: tone(base, -0.06) }, ...layer.fills());
    }
  }
  return { outline, pieces, top: CY - r(-Math.PI / 2), side: r(0), base, dark: tone(base, -0.42), light: tone(base, 0.45) };
}
