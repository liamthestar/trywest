import { COLORS, type BotColor } from "@west/shared/core/bots";
import type { BotLook } from "@west/shared/core/types";

/** The middle of every bot, in a 200 by 200 picture, and how far it reaches. */
export const C = 100;
const R = 84, STEPS = 240, TAU = Math.PI * 2;

/** How far the edge is from the middle in each direction, where 1 is the usual size. Angles go clockwise from the right. */
const EDGE: Record<BotLook["shape"], (angle: number) => number> = {
  round: () => 1,
  soft: a => (Math.abs(Math.cos(a)) ** 4.6 + Math.abs(Math.sin(a)) ** 4.6) ** (-1 / 4.6) * 0.97,
  // Four big circles overlapping, so the sides swell a little.
  square: a => Math.min(...[Math.cos(a), Math.sin(a), -Math.cos(a), -Math.sin(a)].map(toward => { const far = 4 - 0.96; return -toward * far + Math.sqrt((toward * far) ** 2 - far ** 2 + 16); })),
  pill: a => {
    const x = Math.abs(Math.cos(a)), y = Math.abs(Math.sin(a)), half = 0.62, arm = 0.4, flat = half / y;
    return flat * x <= arm ? flat : x * arm + Math.sqrt((x * arm) ** 2 - arm ** 2 + half ** 2);
  },
  triangle: a => 0.92 * (1 + 0.145 * Math.cos(3 * (a + Math.PI / 2))),
  hexagon: a => 0.87 / Math.cos((((a % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3)) - Math.PI / 6),
  star: a => 0.9 * (1 + 0.16 * Math.cos(5 * (a - Math.PI / 2))),
  pebble: a => 0.96 * (1 + 0.075 * Math.cos(3 * (a + Math.PI / 2))),
};

const outlines = new Map<string, string>();
/** Every outline has the same number of points, so one shape can melt into another. */
export function outline(shape: BotLook["shape"]): string {
  let d = outlines.get(shape);
  if (!d) {
    const points = Array.from({ length: STEPS }, (_, i) => { const a = (i / STEPS) * TAU, r = EDGE[shape](a) * R; return `${(C + Math.cos(a) * r).toFixed(1)} ${(C + Math.sin(a) * r).toFixed(1)}`; });
    outlines.set(shape, (d = `M${points.join("L")}Z`));
  }
  return d;
}

/** The same bot always gets the same creases, so nothing flickers when it's drawn again. */
function dice(seed: number) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

type Rgb = readonly [number, number, number];
const mix = (from: Rgb, to: Rgb, part: number): Rgb => [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part, from[2] + (to[2] - from[2]) * part];
const WHITE: Rgb = [255, 255, 255], DARK: Rgb = [24, 8, 30];
/** Towards white (up to 1) or dark (down to -1). */
const tone = (base: Rgb, by: number) => mix(base, by > 0 ? WHITE : DARK, Math.min(1, Math.abs(by)));
const clamp = (value: number) => Math.max(-1, Math.min(1, value));

/** Gives the colour at a point. x and y go from 0 to 1. */
type Paint = (x: number, y: number) => Rgb;
const PAINTS: Record<BotLook["texture"], (base: Rgb) => Paint> = {
  plain: base => (x, y) => tone(base, 0.05 - Math.max(0, x + y - 0.75) * 0.13),

  // Crumpled foil: little peaks with sharp ridges, lit from the upper left.
  crinkly: base => {
    const random = dice(23), points = Array.from({ length: 120 }, () => ({ x: random() * 1.1 - 0.05, y: random() * 1.1 - 0.05, steep: 0.3 + random() * 0.7 }));
    return (x, y) => {
      const bx = x + 0.01 * Math.sin(y * 31), by = y + 0.01 * Math.sin(x * 27);
      let first = points[0]!, second = first, near = 9, next = 9;
      for (const p of points) {
        const far = (bx - p.x) ** 2 + (by - p.y) ** 2;
        if (far < near) { second = first; next = near; first = p; near = far; } else if (far < next) { second = p; next = far; }
      }
      // A peak rises from where two pieces meet, so its slope is the difference between the ways to them.
      const d1 = Math.sqrt(near) + 1e-6, d2 = Math.sqrt(next) + 1e-6;
      const slope = ((bx - second.x + by - second.y) / d2 - (bx - first.x + by - first.y) / d1) / 2.83, shade = slope * first.steep;
      return tone(base, shade > 0 ? shade ** 1.5 * 0.95 : -((-shade) ** 1.25) * 0.68);
    };
  },

  speckle: base => {
    const random = dice(5), cells = 74, grid = Float32Array.from({ length: (cells + 2) ** 2 }, random), light = tone(base, 0.82), dark = tone(base, -0.72);
    return (x, y) => {
      const gx = x * cells, gy = y * cells, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, at = (a: number, b: number) => grid[(j + b) * (cells + 2) + i + a]!;
      const value = (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
      return value > 0.66 ? light : value < 0.33 ? dark : base;
    };
  },

  chrome: base => {
    // What a bent mirror would show: dark ground, a bright horizon, then sky.
    const stops: [number, Rgb][] = [[0, tone(base, -0.72)], [0.2, tone(base, -0.38)], [0.42, tone(base, 0.08)], [0.56, tone(base, 0.62)], [0.64, tone(base, 0.97)], [0.72, tone(base, 0.5)], [0.86, tone(base, -0.1)], [1, tone(base, -0.72)]];
    return (x, y) => {
      const wave = y * 2.1 + 0.2 * Math.sin(x * 6.4 + 0.6) + 0.09 * Math.sin(x * 11 + y * 7) - x * 0.42 + 0.35, part = wave - Math.floor(wave);
      const next = stops.findIndex(([at]) => at >= part), [b, to] = stops[Math.max(1, next)]!, [a, from] = stops[Math.max(1, next) - 1]!, t = (part - a) / (b - a);
      return mix(from, to, t * t * (3 - 2 * t));
    };
  },

  bubble: base => {
    const wide = 0.128, tall = wide * 0.866, sheet = tone(base, -0.1), rim = tone(base, 0.5);
    return (x, y) => {
      const near = Math.round(y / tall);
      let far = 9, dx = 0, dy = 0;
      for (const row of [near - 1, near, near + 1]) {
        const off = row % 2 ? wide / 2 : 0, cx = Math.round((x - off) / wide) * wide + off, ex = x - cx, ey = y - row * tall, d = Math.hypot(ex, ey);
        if (d < far) { far = d; dx = ex; dy = ey; }
      }
      const r = far / (wide * 0.43);
      if (r > 1) return r < 1.1 ? mix(rim, sheet, (r - 1) * 10) : sheet;
      const side = -(dx + dy) / (wide * 0.43) / 1.414, glint = Math.max(0, 1 - Math.hypot(dx + wide * 0.14, dy + wide * 0.15) / (wide * 0.13));
      return tone(tone(base, clamp(side * r * 0.55 + 0.03)), Math.min(0.95, glint * 1.5));
    };
  },
};

const rgb = (color: BotColor): Rgb => { const hex = COLORS[color]; return [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16)) as unknown as Rgb; };
/** A square of material, as red, green, blue and opacity for each pixel. */
export function paint(texture: BotLook["texture"], color: BotColor, size: number): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(size * size * 4), at = PAINTS[texture](rgb(color));
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++) { const [r, g, b] = at((x + 0.5) / size, (y + 0.5) / size); pixels[i++] = r; pixels[i++] = g; pixels[i++] = b; pixels[i++] = 255; }
  return pixels;
}

const skins = new Map<string, string>();
/** The material as a picture. Each one is made once. */
export function skin(texture: BotLook["texture"], color: BotColor): string {
  const key = `${texture} ${color}`;
  let url = skins.get(key);
  if (!url) {
    // Smooth materials need fewer pixels than ones with detail.
    const size = texture === "plain" ? 64 : 340, canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    canvas.getContext("2d")!.putImageData(new ImageData(paint(texture, color, size), size, size), 0, 0);
    skins.set(key, (url = canvas.toDataURL()));
  }
  return url;
}
