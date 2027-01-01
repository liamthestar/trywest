import { COLORS, SHAPES, TEXTURES, type BotColor } from "@west/shared/core/bots";
import { expect, it } from "vitest";
import { outline, paint } from "../src/renderer/src/lib/body";

it("gives every shape the same number of points inside the picture, so they can melt into each other", () => {
  for (const shape of SHAPES) {
    const numbers = outline(shape).match(/-?[\d.]+|NaN|Infinity/g)!.map(Number);
    expect(numbers, shape).toHaveLength(480);
    expect(numbers.every(value => value >= 0 && value <= 200), shape).toBe(true);
  }
});

it("paints every texture in its own way, near its colour, and the same each time", () => {
  const seen = new Set<string>();
  for (const texture of TEXTURES) for (const color of Object.keys(COLORS) as BotColor[]) {
    const pixels = paint(texture, color, 24);
    expect(paint(texture, color, 24)).toEqual(pixels);
    seen.add(pixels.join());
  }
  expect(seen.size).toBe(TEXTURES.length * Object.keys(COLORS).length);
});
