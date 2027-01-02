// The app's own bots, drawn by the app's own code.
import { C, outline, skin } from "../../desktop/src/renderer/src/lib/body.ts";

const NS = "http://www.w3.org/2000/svg";
const make = (name, values = {}, ...inside) => { const node = document.createElementNS(NS, name); for (const [key, value] of Object.entries(values)) node.setAttribute(key, value); node.append(...inside); return node; };
let count = 0;

/** A bot that glances around. Call its dress() to change what it's made of. */
export function bot(look, label) {
  const id = `bot${++count}`, edge = make("path", { class: "bot-edge" }), image = make("image", { width: 200, height: 200, preserveAspectRatio: "none" });
  const eyes = make("g", { class: "bot-lids", fill: "#fff" }, ...[-1, 1].map(side => make("rect", { x: C + side * 23 - 10, y: C - 8, width: 20, height: 40, rx: 10 })));
  const pop = make("g", { class: "bot-pop" }, make("g", { class: "bot-body" }, make("g", { "clip-path": `url(#${id})` }, image), make("g", { class: "bot-eyes" }, eyes)));
  const svg = make("svg", { viewBox: "0 0 200 200", class: "bot", ...(label ? { role: "img", "aria-label": label } : { "aria-hidden": "true" }) }, make("clipPath", { id }, edge), pop);
  svg.style.setProperty("--start", `${-(count * 1.37) % 5}s`);
  svg.dress = (next, show = true) => {
    const d = outline(next.shape); edge.setAttribute("d", d); edge.style.d = `path("${d}")`; image.setAttribute("href", skin(next.texture, next.color));
    if (show && !matchMedia("(prefers-reduced-motion: reduce)").matches) { pop.animate([{ transform: "none" }, { transform: "scale(1.12)", offset: .45 }, { transform: "none" }], { duration: 360, easing: "ease-in-out" }); eyes.animate([{ transform: "none" }, { transform: "scaleY(.14)", offset: .5 }, { transform: "none" }], { duration: 200, delay: 190 }); }
  };
  svg.dress(look, false);
  return svg;
}
