"use client";

/*
 * UI Library motion: the small runtime behind every component that moves under script. No dependencies.
 * Installed once beside foundation.css and imported as "../motion".
 *
 * A Spring is a number that travels to its target and can be given a new target at any moment: it carries on from
 * where it is, at the speed it has. Paint with `frame(fn)`, which runs fn once per frame however many springs moved.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent, RefObject } from "react";

export interface SpringConfig { stiffness: number; damping: number }

/** A spring described the way a designer would: how long it looks like it takes, and how much it overshoots (0 to 1). */
export function springOf(duration: number, bounce = 0): SpringConfig {
  const root = (2 * Math.PI) / (duration * 1.2);
  return { stiffness: root * root, damping: 2 * (1 - bounce) * root };
}

export const springs = {
  /** Presses, thumbs, cursors and small indicators. Quick, with a hint of life. */
  snappy: springOf(.22, .12),
  /** Panels, heights, scales and anything that reports state. Never overshoots. */
  smooth: springOf(.3, 0),
  /** Shared highlights, shapes and widths that follow new content. */
  morph: springOf(.32, .14),
  /** First reveals: slower, and never past the value it reports. */
  reveal: springOf(.5, 0),
};

/** The same curves for CSS and the Web Animations API, where a spring cannot be interrupted but costs nothing. */
export const ease = {
  enter: "cubic-bezier(.16, 1, .3, 1)",
  standard: "cubic-bezier(.22, 1, .36, 1)",
  exit: "cubic-bezier(.7, 0, .84, 0)",
};

export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
export const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;

/** True when the person asked for less motion. Read in effects and handlers, never during render. */
export const prefersReducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

const moving = new Set<Spring>();
const paints = new Set<() => void>();
let ticking = 0, last = 0;

function tick(now: number) {
  // A tab that slept wakes with one long frame; treat it as a normal one so nothing teleports.
  const elapsed = Math.min((now - last) / 1000, 1 / 30);
  last = now;
  for (const spring of moving) spring.step(elapsed);
  const queued = [...paints];
  paints.clear();
  for (const paint of queued) paint();
  ticking = moving.size || paints.size ? requestAnimationFrame(tick) : 0;
}

function wake() {
  if (ticking || typeof requestAnimationFrame !== "function") return;
  last = performance.now();
  ticking = requestAnimationFrame(tick);
}

/** Runs fn once on the next frame, after every spring has moved. Calling it again before then changes nothing. */
export function frame(paint: () => void) {
  paints.add(paint);
  wake();
}

/** Takes a queued paint back, for unmount. */
export function cancelFrame(paint: () => void) {
  paints.delete(paint);
}

export class Spring {
  private value: number;
  private target: number;
  private speed = 0;
  private config: SpringConfig;
  private listeners = new Set<(value: number) => void>();
  private wait = 0;
  private precision = .01;

  constructor(initial: number, config: SpringConfig = springs.smooth) {
    this.value = this.target = initial;
    this.config = config;
  }

  /** Sets the distance under which the spring counts as arrived. The default suits pixels; pass less for fractions, more for large numbers. */
  precise(distance: number) { this.precision = distance; return this; }
  get() { return this.value; }
  goal() { return this.target; }
  velocity() { return this.speed; }
  resting() { return !moving.has(this); }

  /** Calls listener whenever the value moves. Returns the function that stops it. */
  on(listener: (value: number) => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** Lands on a value at once, with no travel. */
  jump(value: number) {
    this.value = this.target = value;
    this.speed = this.wait = 0;
    moving.delete(this);
    this.emit();
  }

  /**
   * Travels to a value from wherever it is, keeping its speed. `velocity` hands over the speed of a gesture, in units
   * per second. `delay` (seconds) holds it still first, for staggers. With reduced motion it lands at once.
   */
  set(target: number, options: { config?: SpringConfig; velocity?: number; delay?: number; always?: boolean } = {}) {
    if (options.config) this.config = options.config;
    if (prefersReducedMotion() && !options.always) { this.jump(target); return; }
    this.target = target;
    if (options.velocity !== undefined) this.speed = options.velocity;
    this.wait = options.delay ?? 0;
    if (this.value === target && this.speed === 0) return;
    moving.add(this);
    wake();
  }

  stop() {
    moving.delete(this);
    this.speed = 0;
    this.target = this.value;
  }

  /** Advances by a slice of time, in steps short enough to stay stable for stiff springs. */
  step(elapsed: number) {
    if (this.wait > 0) { this.wait -= elapsed; if (this.wait > 0) return; elapsed = -this.wait; this.wait = 0; }
    const { stiffness, damping } = this.config;
    for (let left = elapsed; left > 0; left -= 1 / 240) {
      const slice = Math.min(left, 1 / 240);
      this.speed += (stiffness * (this.target - this.value) - damping * this.speed) * slice;
      this.value += this.speed * slice;
    }
    if (Math.abs(this.speed) < this.precision * 2 && Math.abs(this.target - this.value) < this.precision) {
      this.value = this.target;
      this.speed = 0;
      moving.delete(this);
    }
    this.emit();
  }

  private emit() {
    for (const listener of this.listeners) listener(this.value);
  }
}

/** A spring that lives as long as the component. It stops when the component unmounts. */
export function useSpring(initial: number, config: SpringConfig = springs.smooth) {
  const [spring] = useState(() => new Spring(initial, config));
  useEffect(() => () => spring.stop(), [spring]);
  return spring;
}

/**
 * Blends named lists of numbers (the corners of a shape, the points of a line) from whatever is drawn right now to a
 * new target, on one spring. Give it a new target mid-flight and it carries on from the shape on screen.
 */
export class Morph {
  readonly spring: Spring;
  private from = new Map<string, number[]>();
  private drawn = new Map<string, number[]>();
  private to = new Map<string, number[]>();

  constructor(config: SpringConfig = springs.smooth) {
    this.spring = new Spring(1, config).precise(.001);
  }

  /**
   * Sets the shapes to travel to. A shape that was not drawn before starts from `enter(id, target)`, by default
   * from its own target. `jump` lands at once, for a first layout or a resize.
   */
  set(target: Map<string, number[]>, options: { config?: SpringConfig; delay?: number; jump?: boolean; enter?: (id: string, target: number[]) => number[] } = {}) {
    const start = new Map<string, number[]>();
    for (const [id, to] of target) {
      const was = this.drawn.get(id);
      start.set(id, was && was.length === to.length ? was : options.enter?.(id, to) ?? to);
    }
    this.from = start;
    this.to = target;
    if (options.jump) { this.spring.jump(1); return; }
    this.spring.jump(0);
    this.spring.set(1, { config: options.config, delay: options.delay });
  }

  /** The shapes as they are right now. Call it from a paint. */
  read() {
    const amount = this.spring.get(), now = new Map<string, number[]>();
    for (const [id, to] of this.to) {
      const start = this.from.get(id) ?? to;
      now.set(id, to.map((value, index) => lerp(start[index] ?? value, value, amount)));
    }
    this.drawn = now;
    return now;
  }
}

/** A Morph that lives as long as the component. */
export function useMorph(config: SpringConfig = springs.smooth) {
  const [morph] = useState(() => new Morph(config));
  useEffect(() => () => morph.spring.stop(), [morph]);
  return morph;
}

/**
 * A floating element (a tooltip, a readout) that lands where it is first sent and glides after that. It returns
 * `[ref, glide]`. Put `ref` on an absolutely positioned element at the top left of its positioned parent. `glide.to(x, y)` points its bottom centre at a spot
 * in the parent's coordinates and keeps it inside the parent; `glide.rest()` says it has closed, so the next `to` lands again.
 */
export function useGlide<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  const x = useSpring(0, springs.snappy), y = useSpring(0, springs.snappy);
  const open = useRef(false);
  const paint = useCallback(() => {
    const node = ref.current, parent = node?.offsetParent;
    if (!node || !parent) return;
    const half = node.offsetWidth / 2, left = clamp(x.get(), half, Math.max(half, parent.clientWidth - half));
    node.style.transform = `translate(${left.toFixed(1)}px, ${Math.max(y.get(), node.offsetHeight).toFixed(1)}px) translate(-50%, -100%)`;
  }, [x, y]);
  useLayoutEffect(() => {
    const repaint = () => frame(paint);
    const offX = x.on(repaint), offY = y.on(repaint);
    return () => { offX(); offY(); cancelFrame(paint); };
  }, [x, y, paint]);
  const to = useCallback((left: number, top: number) => {
    if (open.current) { x.set(left); y.set(top); } else { x.jump(left); y.jump(top); }
    open.current = true;
  }, [x, y]);
  const rest = useCallback(() => { open.current = false; }, []);
  return [ref, { to, rest, paint }] as const;
}

const subscribeMotion = (notify: () => void) => {
  const query = matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

/** Reduced motion as state. False on the server and on the first client render, so the markup always matches. */
export function useReducedMotion() {
  return useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => false);
}

/** True once the element has been on screen. `amount` is the share of it that must show; `once: false` follows it in and out. */
export function useInView(ref: RefObject<Element | null>, { amount = .35, once = true }: { amount?: number; once?: boolean } = {}) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") { const id = requestAnimationFrame(() => setSeen(true)); return () => cancelAnimationFrame(id); }
    const observer = new IntersectionObserver(entries => {
      const visible = entries.some(entry => entry.isIntersecting);
      if (visible || !once) setSeen(visible);
      if (visible && once) observer.disconnect();
    }, { threshold: amount });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, amount, once]);
  return seen;
}

/** The element's inner width and height, read before the first paint and followed on resize. Zero until measured. */
export function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const read = () => setSize(current => current.width === node.clientWidth && current.height === node.clientHeight ? current : { width: node.clientWidth, height: node.clientHeight });
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** Keeps something mounted for `exit` milliseconds after `shown` turns false, so it can animate out. */
export function usePresence(shown: boolean, exit = 180) {
  const [mounted, setMounted] = useState(shown);
  if (shown && !mounted) setMounted(true);
  useEffect(() => {
    if (shown) return;
    const id = setTimeout(() => setMounted(false), prefersReducedMotion() ? 0 : exit);
    return () => clearTimeout(id);
  }, [shown, exit]);
  return mounted;
}

/** Resistance past a limit: follows the finger at first, then gives less and less, never more than `dimension`. */
export const rubberBand = (overshoot: number, dimension: number) => (1 - 1 / ((overshoot * .55) / dimension + 1)) * dimension;

/** Where a release would come to rest: the current position plus this much, for a velocity in pixels per second. */
export const project = (velocity: number, seconds = .18) => velocity * seconds;

/** Measures pointer speed from the last few moves. A pointer that paused before letting go carries none. */
export function createTracker() {
  let samples: [number, number][] = [];
  return {
    reset(time: number, position: number) { samples = [[time, position]]; },
    add(time: number, position: number) {
      samples.push([time, position]);
      while (samples.length > 2 && time - samples[0]![0] > 100) samples.shift();
    },
    /** Units per second at `time`, the moment of release. */
    velocity(time: number) {
      const first = samples[0], final = samples[samples.length - 1];
      if (!first || !final || final === first || time - final[0] > 80) return 0;
      return ((final[1] - first[1]) / Math.max(final[0] - first[0], 1)) * 1000;
    },
  };
}

function animate(node: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
  return typeof node.animate === "function" ? node.animate(keyframes, options) : null;
}

/**
 * One character of a rolling text. When it changes, the old glyph lifts away into a blur while the new one rises out
 * of one and settles with a little spring. `order` is its place from the end, so a number changes as a ripple that
 * starts at its last digit rather than all at once.
 */
function RollCell({ char, direction, order = 0 }: { char: string; direction: number; order?: number }) {
  const cell = useRef<HTMLSpanElement>(null);
  const live = useRef<HTMLSpanElement>(null);
  const shown = useRef(char);
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = char;
    const box = cell.current, glyph = live.current;
    if (before === char || !box || !glyph || prefersReducedMotion()) return;
    const ghost = document.createElement("span");
    ghost.textContent = before;
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.cssText = "position:absolute;top:0;right:0;white-space:pre;pointer-events:none";
    box.appendChild(ghost);
    // An odometer: the old digit rolls out one way as the new one rolls in from the other, both streaked by a blur
    // that clears as they land. The cell fades at its top and bottom edge while they pass, so digits slip in and out
    // of view instead of sliding over their neighbours. Later places start a breath after the last one.
    const wait = Math.min(order, 4) * 12;
    box.style.maskImage = "linear-gradient(transparent 2%, #000 26%, #000 74%, transparent 98%)";
    const leaving = animate(ghost, [{ opacity: 1, transform: "none", filter: "blur(0)" }, { opacity: .5, filter: "blur(5px)", offset: .5 }, { opacity: 0, transform: `translateY(${-direction}em) scaleY(1.25)`, filter: "blur(8px)" }], { duration: 200, delay: wait, easing: "cubic-bezier(.4, 0, .7, .4)", fill: "forwards" });
    if (leaving) leaving.onfinish = leaving.oncancel = () => ghost.remove(); else ghost.remove();
    const arriving = animate(glyph, [{ opacity: 0, transform: `translateY(${direction}em) scaleY(1.25)`, filter: "blur(8px)" }, { opacity: 1, transform: `translateY(${-.045 * direction}em)`, filter: "blur(.6px)", offset: .68 }, { opacity: 1, transform: "none", filter: "blur(0)" }], { duration: 320, delay: wait, easing: "cubic-bezier(.16, 1, .3, 1)", fill: "backwards" });
    const clear = () => { if (!box.querySelector("span[aria-hidden]")) box.style.maskImage = ""; };
    if (arriving) arriving.onfinish = arriving.oncancel = clear; else clear();
    return () => ghost.remove();
  }, [char, direction, order]);
  return <span ref={cell} style={cellStyle}><span ref={live} style={glyphStyle}>{char}</span></span>;
}

const rollStyle: CSSProperties = { display: "inline-flex", justifyContent: "flex-end", whiteSpace: "pre", fontVariantNumeric: "tabular-nums", verticalAlign: "bottom" };
const rollStartStyle: CSSProperties = { ...rollStyle, justifyContent: "flex-start" };
const cellStyle: CSSProperties = { position: "relative", display: "inline-block", whiteSpace: "pre" };
const glyphStyle: CSSProperties = { display: "inline-block", whiteSpace: "pre" };
// Text with spaces may wrap between its words when its container is narrow; each word stays whole.
const wordStyle: CSSProperties = { display: "inline-flex", whiteSpace: "pre" };

export interface RollProps {
  /** The text on show. Keep it short: a number, a date, a label. */
  text: string;
  /** 1 when the value rose or moved later (new text comes up from below), -1 when it fell. Left out, it is read from the numbers in the text. */
  direction?: 1 | -1;
  /** Which edge holds still while the width changes: "end" for numbers (the default), "start" for words and sentences. */
  align?: "start" | "end";
  className?: string;
}

/**
 * Text that rolls to its next value. Characters are keyed by place from the right, so unchanged digits hold still,
 * and the width eases to fit so whatever sits beside it glides. Pair it with a visually hidden copy when the plain
 * text should be read out, because the rolling copy is hidden from assistive technology.
 */
export function Roll({ text, direction, align = "end", className }: RollProps) {
  const root = useRef<HTMLSpanElement>(null);
  const measured = useRef({ text, width: 0 });
  const sizing = useRef<Animation | null>(null);
  // The way the number moved, worked out in the render that brings the new text so its cells roll the right way.
  const [memory, setMemory] = useState({ text, way: 1 as 1 | -1 });
  if (memory.text !== text) {
    const from = Number(memory.text.replace(/[^0-9.-]/g, "")), to = Number(text.replace(/[^0-9.-]/g, ""));
    setMemory({ text, way: Number.isFinite(from) && Number.isFinite(to) && to < from ? -1 : 1 });
  }
  const way = direction ?? memory.way;
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    // Text that changes again before the last width change has finished, as a fast stream of numbers does, takes its
    // new width at once: easing each step would leave the box always behind its digits and clip the first of them.
    // The running change is stopped before measuring, so the width comes from the text and not from the animation.
    const running = sizing.current;
    if (running) { sizing.current = null; running.cancel(); node.style.overflowX = ""; node.style.flexWrap = text.includes(" ") ? "wrap" : ""; }
    const width = node.getBoundingClientRect().width, before = measured.current;
    // Only new text eases the width. A late font or a resize is not the person's doing and lands at once.
    if (!running && before.text !== text && before.width && Math.abs(before.width - width) > .5 && !prefersReducedMotion()) {
      node.style.overflowX = "clip";
      // While the box is between two widths it is narrower than its new words, which would drop them onto a second
      // line for the length of the change. They stay on one line until the box has reached its width.
      const wrap = node.style.flexWrap;
      node.style.flexWrap = "nowrap";
      const change = animate(node, [{ width: `${before.width}px` }, { width: `${width}px` }], { duration: 300, easing: ease.standard });
      sizing.current = change;
      // Only the latest change puts the overflow back, so an older one finishing cannot let digits spill out early.
      if (change) change.onfinish = change.oncancel = () => { if (sizing.current === change) { sizing.current = null; node.style.overflowX = ""; node.style.flexWrap = wrap; } };
      else { node.style.overflowX = ""; node.style.flexWrap = wrap; }
    }
    measured.current = { text, width };
  });
  const chars = [...text];
  const style = align === "start" ? rollStartStyle : rollStyle;
  if (!text.includes(" ")) return <span ref={root} className={className} style={style} aria-hidden="true">{chars.map((char, index) => <RollCell key={chars.length - index} char={char} direction={way} order={chars.length - 1 - index} />)}</span>;
  // Words are kept as groups, each carrying the space after it, so a line can break between them. Groups and their
  // cells are keyed from the end, like single characters, so a sentence whose start changes keeps its ending still.
  const words = text.match(/[^ ]+ *| +/g) ?? [text];
  return (
    <span ref={root} className={className} style={{ ...style, flexWrap: "wrap" }} aria-hidden="true">
      {words.map((word, w) => {
        const cells = [...word];
        return <span key={words.length - w} style={wordStyle}>{cells.map((char, index) => <RollCell key={cells.length - index} char={char} direction={way} order={Math.min(index, 6)} />)}</span>;
      })}
    </span>
  );
}


/*
 * The tray: one object that changes into its next state instead of opening something new beside it.
 *
 * A component describes, for each of its stages, where every part sits inside one tray and how big the tray is.
 * When the stage changes, parts that stay spring to their new place (and can be redirected mid-way), the tray
 * springs to its new size, parts that arrive fade up out of a blur after the move has started, and parts that
 * leave fade straight away. Everything is painted by one loop that stops when nothing moves.
 *
 * Each part must be absolutely positioned at the tray's top left; the hook writes its transform, size, opacity and
 * blur. The tray must clip (overflow: hidden) and be positioned.
 */
export interface TrayRect { x: number; y: number; w: number; h: number }
/** The tray's size and corner radius in a stage, and where each part sits. Parts left out of a stage fade away. */
export interface TrayLayout { w: number; h: number; r: number; parts: Record<string, TrayRect> }
/** A spring as stiffness k and damping c. */
export interface TrayFeel { k: number; c: number }
/** How one change of stage is timed, in ms from the change: the spring, when the tray and the parts that stay set
 *  off, when new parts arrive, and the gap between arrivals, top to bottom. */
export interface TrayStep { feel: TrayFeel; tray: number; move: number; enter: number; stagger: number }

export const trayFeel = {
  /** Opening into something larger. */
  soft: { k: 250, c: 21 } as TrayFeel,
  /** Every other move, and any change within a stage. */
  firm: { k: 400, c: 32 } as TrayFeel,
  /** A press: quick, with a little bounce. */
  press: { k: 520, c: 18 } as TrayFeel,
};
/** Parts fade in and out over this long, sliding 6px and sharpening from an 8px blur as they come. */
export const TRAY_FADE = 240;

interface TraySpring { value: number; velocity: number; target: number; feel: TrayFeel; next?: { target: number; feel: TrayFeel; at: number } }
interface TrayPart { x: TraySpring; y: TraySpring; w: TraySpring; h: TraySpring; press: TraySpring; fade: { from: number; to: number; at: number } }

const traySpring = (value: number): TraySpring => ({ value, velocity: 0, target: value, feel: trayFeel.firm });
const trayAim = (s: TraySpring, target: number, feel: TrayFeel, at: number) => { s.next = { target, feel, at }; };
const traySnap = (s: TraySpring, value: number) => { s.value = s.target = value; s.velocity = 0; s.next = undefined; };
const traySmooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const fadeTo = (part: TrayPart, fade: TrayPart["fade"]) => { part.fade = fade; };
const trayPart = (): TrayPart => ({ x: traySpring(0), y: traySpring(0), w: traySpring(44), h: traySpring(44), press: traySpring(1), fade: { from: 0, to: 0, at: 0 } });

/** Moves a spring on by dt seconds and says whether it is still moving. */
function trayAdvance(s: TraySpring, now: number, dt: number) {
  if (s.next && now >= s.next.at) { s.target = s.next.target; s.feel = s.next.feel; s.next = undefined; }
  for (let t = 0; t < dt; t += 1 / 240) {
    const step = Math.min(1 / 240, dt - t);
    s.velocity += (s.feel.k * (s.target - s.value) - s.feel.c * s.velocity) * step;
    s.value += s.velocity * step;
  }
  if (Math.abs(s.target - s.value) < 0.01 && Math.abs(s.velocity) < 0.01) { s.value = s.target; s.velocity = 0; }
  return Boolean(s.next) || s.value !== s.target;
}

export interface TrayOptions<S extends string> {
  stage: S;
  /** Where everything sits in a stage. Null until the parts that size themselves from text have been measured. */
  layout: (stage: S) => TrayLayout | null;
  /** Every part the tray can show, in the order they arrive. */
  keys: string[];
  /** How a change from one stage to another is timed. */
  step: (from: S, to: S) => TrayStep;
  /** The part whose arrival time another one shares, such as a highlight that comes with its row. */
  arriveWith?: (key: string) => string;
  /** Anything else that should re-place the parts within a stage, such as which row is chosen. */
  revision?: string | number;
}

/**
 * Drives a tray. Returns a ref for the tray, a ref maker for each part, a way to read a part's element back, and
 * pointer handlers that make a part grow a little under the pointer and on press (put data-part="key" on it too).
 */
export function useTray<S extends string>({ stage, layout, keys, step, arriveWith, revision }: TrayOptions<S>) {
  const tray = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<string, HTMLElement | null>());
  const parts = useRef(new Map<string, TrayPart>());
  const box = useRef({ w: traySpring(0), h: traySpring(0), r: traySpring(0) });
  const loop = useRef(0);
  const shown = useRef<S | null>(null);
  const timing = useRef({ step, arriveWith });
  useLayoutEffect(() => { timing.current = { step, arriveWith }; });
  const keyList = keys.join("|");

  const paint = useCallback((now: number) => {
    for (const [key, part] of parts.current) {
      const el = nodes.current.get(key);
      if (!el) continue;
      const { from, to, at } = part.fade;
      const e = from + (to - from) * traySmooth((now - at) / TRAY_FADE);
      const hidden = e <= 0.001 && to === 0;
      el.style.visibility = hidden ? "hidden" : "visible";
      el.style.pointerEvents = to === 0 ? "none" : "";
      if (hidden) continue;
      el.style.transform = `translate3d(${part.x.value}px, ${part.y.value + 6 * (1 - e)}px, 0) scale(${(0.94 + 0.06 * e) * part.press.value})`;
      el.style.width = `${part.w.value}px`;
      el.style.height = `${part.h.value}px`;
      el.style.opacity = String(e);
      el.style.filter = e < 1 ? `blur(${8 * (1 - e)}px)` : "";
    }
    const t = tray.current;
    if (t) {
      t.style.width = `${box.current.w.value}px`;
      t.style.height = `${box.current.h.value}px`;
      t.style.borderRadius = `${Math.min(box.current.h.value / 2, box.current.r.value)}px`;
    }
  }, []);

  const run = useCallback(() => {
    cancelAnimationFrame(loop.current);
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(now - last, 64) / 1000;
      last = now;
      let moving = false;
      for (const part of parts.current.values()) {
        for (const s of [part.x, part.y, part.w, part.h, part.press]) moving = trayAdvance(s, now, dt) || moving;
        if (now < part.fade.at + TRAY_FADE) moving = true;
      }
      for (const s of [box.current.w, box.current.h, box.current.r]) moving = trayAdvance(s, now, dt) || moving;
      paint(now);
      if (moving) loop.current = requestAnimationFrame(tick);
    };
    loop.current = requestAnimationFrame(tick);
  }, [paint]);

  // Every change of stage moves the parts: the ones that stay spring to their new place, new ones fade in, old ones fade out.
  useLayoutEffect(() => {
    const target = layout(stage);
    if (!target) return;
    const now = performance.now();
    const from = shown.current;
    for (const key of keyList.split("|")) if (!parts.current.has(key)) parts.current.set(key, trayPart());
    const first = from === null || prefersReducedMotion();
    const p = timing.current.step(from ?? stage, stage);
    // Parts arrive in the order the layout lists them, one after another.
    const ranked = Object.keys(target.parts);
    const rank = (key: string) => Math.max(0, ranked.indexOf(timing.current.arriveWith?.(key) ?? key) - 1);
    const changed = first || from !== stage;
    for (const [key, part] of parts.current) {
      const rect = target.parts[key], visible = part.fade.to === 1;
      if (rect && visible && !first) {
        const feel = changed ? p.feel : trayFeel.firm, at = now + (changed ? p.move : 0);
        trayAim(part.x, rect.x, feel, at); trayAim(part.y, rect.y, feel, at); trayAim(part.w, rect.w, feel, at); trayAim(part.h, rect.h, feel, at);
      } else if (rect) {
        traySnap(part.x, rect.x); traySnap(part.y, rect.y); traySnap(part.w, rect.w); traySnap(part.h, rect.h);
        fadeTo(part, first ? { from: 1, to: 1, at: 0 } : { from: 0, to: 1, at: now + p.enter + rank(key) * p.stagger });
      } else if (visible) {
        fadeTo(part, first ? { from: 0, to: 0, at: 0 } : { from: 1, to: 0, at: now });
      }
    }
    if (first) { traySnap(box.current.w, target.w); traySnap(box.current.h, target.h); traySnap(box.current.r, target.r); }
    else {
      const feel = changed ? p.feel : trayFeel.firm, at = now + (changed ? p.tray : 0);
      trayAim(box.current.w, target.w, feel, at); trayAim(box.current.h, target.h, feel, at); trayAim(box.current.r, target.r, feel, at);
    }
    shown.current = stage;
    paint(now);
    run();
  }, [stage, layout, paint, run, keyList, revision]);

  useEffect(() => () => cancelAnimationFrame(loop.current), []);

  const part = useCallback((key: string) => (el: HTMLElement | null) => { nodes.current.set(key, el); }, []);
  const node = useCallback((key: string) => nodes.current.get(key) ?? undefined, []);

  // A press grows a part a little and lets it spring back. Pointing at it with a mouse grows it a hair.
  const press = useCallback((event: ReactPointerEvent<HTMLElement>, scale: number) => {
    const key = event.currentTarget.dataset.part;
    const one = key ? parts.current.get(key) : undefined;
    if (!one) return;
    trayAim(one.press, scale, trayFeel.press, 0);
    run();
  }, [run]);
  const pressable = useMemo(() => ({
    onPointerEnter: (event: ReactPointerEvent<HTMLElement>) => { if (event.pointerType === "mouse") press(event, 1.012); },
    onPointerLeave: (event: ReactPointerEvent<HTMLElement>) => press(event, 1),
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => press(event, 1.04),
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => press(event, event.pointerType === "mouse" ? 1.012 : 1),
    onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => press(event, 1),
  }), [press]);
  return { tray, part, node, pressable };
}

/**
 * Springs a list of numbers from where they are to new values with a tray feel, painting every frame, and calls done
 * when they rest. Returns a stop function. For one-off shapes that are not parts of a tray, such as a menu's surface.
 */
export function springValues(from: number[], to: number[], feel: TrayFeel, paint: (values: number[]) => void, done?: () => void) {
  const springs = from.map((value, i) => ({ value, velocity: 0, target: to[i] ?? value, feel }) as TraySpring);
  let last = performance.now(), loop = 0;
  const tick = (now: number) => {
    const dt = Math.min(now - last, 64) / 1000;
    last = now;
    let moving = false;
    for (const s of springs) moving = trayAdvance(s, now, dt) || moving;
    paint(springs.map(s => s.value));
    if (moving) loop = requestAnimationFrame(tick); else done?.();
  };
  loop = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(loop);
}

/** The tray's arrival as keyframes: up 6px out of an 8px blur, from 94%. Use with TRAY_FADE and a delay per row. */
export const TRAY_ENTER: Keyframe[] = [
  { opacity: 0, transform: "translateY(6px) scale(.94)", filter: "blur(8px)" },
  { opacity: 1, transform: "none", filter: "blur(0)" },
];
/** The smoothstep the tray uses for fades, as a CSS curve. */
export const TRAY_FADE_CURVE = "cubic-bezier(.45, 0, .55, 1)";

/** What growSurface remembers between an opening and the closing that follows, so either can turn round mid-way. */
export interface GrowMemory { stop?: () => void; now?: number[] }

/**
 * Grows a popup out of the control that opened it, the way a tray grows: the popup is revealed through a window that
 * starts as the control's own box and springs open to the popup's full size (shadow included), while its rows arrive
 * one after another out of a blur. Closing runs the window back into the control and the rows leave at once.
 * The popup gets data-ul-grow while this runs, which foundation.css uses to quiet its own open transitions.
 * Does nothing under reduced motion. `lead` is how long the first row waits and `gap` the wait between rows, in ms:
 * a short list that opens fast wants both small, or its window is open and empty before a row shows.
 */
export function growSurface(surface: HTMLElement, origin: Element | DOMRect | null | undefined, opening: boolean, parts: Element[], memory: GrowMemory, lead = 70, gap = 30) {
  memory.stop?.();
  for (const part of parts) part.getAnimations().forEach(anim => anim.cancel());
  surface.getAnimations().forEach(anim => { if (anim instanceof CSSAnimation || anim instanceof CSSTransition) return; anim.cancel(); });
  if (prefersReducedMotion()) { surface.removeAttribute("data-ul-grow"); surface.style.removeProperty("clip-path"); return; }
  surface.setAttribute("data-ul-grow", "");
  const box = surface.getBoundingClientRect();
  const round = parseFloat(getComputedStyle(surface).borderTopLeftRadius) || 0;
  // The origin is the control that opened the popup, or a point such as where a context menu was asked for.
  const o = origin instanceof Element ? origin.getBoundingClientRect() : origin ?? undefined;
  const fromRadius = origin instanceof Element && o ? Math.min(parseFloat(getComputedStyle(origin).borderTopLeftRadius) || 0, o.height / 2) : o ? Math.min(o.width, o.height) / 2 : round;
  // [top, right, bottom, left, radius]: the window as insets from the popup's own box.
  const closed = o ? [o.top - box.top, box.right - o.right, box.bottom - o.bottom, o.left - box.left, fromRadius] : [box.height * .03, box.width * .03, box.height * .06, box.width * .03, round];
  const full = [-48, -48, -72, -48, round + 48];
  const paint = ([t, r, b, l, rad]: number[]) => {
    memory.now = [t!, r!, b!, l!, rad!];
    surface.style.clipPath = `inset(${t}px ${r}px ${b}px ${l}px round ${Math.max(0, rad!)}px)`;
  };
  if (opening) {
    const start = memory.now ?? closed;
    paint(start);
    memory.stop = springValues(start, full, trayFeel.soft, paint, () => { memory.now = undefined; surface.style.removeProperty("clip-path"); });
    parts.forEach((part, i) => part.animate(TRAY_ENTER, { duration: TRAY_FADE, delay: lead + Math.min(i, 8) * gap, easing: TRAY_FADE_CURVE, fill: "backwards" }));
  } else {
    parts.forEach(part => part.animate([{ opacity: 1 }, { opacity: 0, filter: "blur(4px)" }], { duration: 100, easing: "ease-in", fill: "forwards" }));
    surface.animate([{ opacity: 1 }, { opacity: 1, offset: .4 }, { opacity: 0 }], { duration: 200, easing: "ease-in", fill: "forwards" });
    memory.stop = springValues(memory.now ?? full, closed, trayFeel.firm, paint);
  }
}

/** Ends a growSurface for good, once the popup has closed, so its own styles apply again next time. */
export function endGrow(surface: HTMLElement | null, memory: GrowMemory) {
  memory.stop?.();
  memory.stop = undefined;
  memory.now = undefined;
  if (!surface) return;
  surface.removeAttribute("data-ul-grow");
  surface.style.removeProperty("clip-path");
  surface.getAnimations().forEach(anim => { if (!(anim instanceof CSSAnimation || anim instanceof CSSTransition)) anim.cancel(); });
}

/** A settle with a hint of overshoot, as a CSS curve, and how long it runs. For letters and widths that follow a tray. */
export const SNAP_CURVE = "linear(0, 0.0183, 0.066, 0.1338, 0.2142, 0.3009, 0.3895, 0.4762, 0.5586, 0.6348, 0.704, 0.7654, 0.819, 0.8649, 0.9036, 0.9356, 0.9614, 0.9819, 0.9977, 1.0094, 1.0178, 1.0233, 1.0266, 1.0282, 1.0283, 1.0274, 1.0258, 1.0237, 1.0213, 1.0188, 1.0163, 1.0139, 1.0116, 1.0096, 1.0077, 1.006, 1.0046, 1.0034, 1.0024, 1.0015, 1.0008, 1.0003, 0.9999, 0.9996, 1)";
export const SNAP_MS = 466;
/** A livelier pop with a visible overshoot, for icons and ticks that arrive. */
export const POP_CURVE = "linear(0, 0.0452, 0.16, 0.3156, 0.4875, 0.6566, 0.8092, 0.9365, 1.0347, 1.1031, 1.1441, 1.1616, 1.1604, 1.1458, 1.1227, 1.0953, 1.0672, 1.041, 1.0184, 1.0004, 0.9872, 0.9788, 0.9744, 0.9735, 0.975, 0.9783, 0.9826, 0.9872, 0.9916, 0.9956, 0.9988, 1.0013, 1.003, 1.0039, 1.0043, 1.0042, 1.0038, 1.0031, 1.0024, 1.0017, 1.001, 1.0004, 0.9999, 0.9996, 1)";
export const POP_MS = 971;

interface MorphChar { id: number; ch: string; state: "stay" | "in" | "out"; order?: number; left?: number }

const morphStyle: CSSProperties = { position: "relative", display: "inline-flex", whiteSpace: "pre", fontKerning: "none" };
const charBase = { display: "inline-block", textBox: "trim-both cap alphabetic" } as CSSProperties;

/**
 * Text that changes letter by letter: what the old and the new text start with holds still, the letters after it
 * blur out where they stood and grow in where they belong, one after another, and kept letters slide to their new place.
 */
export function TextMorph({ text, className, fit = false }: { text: string; className?: string; /** Ease the text's width to each new word, so whatever sits beside it glides instead of jumping. */ fit?: boolean }) {
  const [chars, setChars] = useState<MorphChar[]>(() => [...text].map((ch, id) => ({ id, ch, state: "stay" })));
  const calm = useReducedMotion();
  const box = useRef<HTMLSpanElement>(null);
  const shownText = useRef(text);
  const counter = useRef(text.length);
  const before = useRef(new Map<number, number>());
  const fromWidth = useRef(0);

  useLayoutEffect(() => {
    if (shownText.current === text) return;
    const lefts = new Map<number, number>();
    box.current?.querySelectorAll<HTMLElement>("[data-id]").forEach(span => lefts.set(Number(span.dataset.id), span.offsetLeft));
    fromWidth.current = fit ? box.current?.getBoundingClientRect().width ?? 0 : 0;
    const old = [...shownText.current], next = [...text];
    let same = 0;
    while (same < old.length && same < next.length && old[same] === next[same]) same++;
    setChars(current => {
      const live = current.filter(char => char.state !== "out");
      const kept = live.slice(0, same).map(char => ({ ...char, state: "stay" as const, order: undefined }));
      const gone = live.slice(same).map(char => ({ ...char, state: "out" as const, left: lefts.get(char.id) ?? 0 }));
      const fresh = next.slice(same).map((ch, order) => ({ id: counter.current++, ch, state: "in" as const, order }));
      return [...kept, ...fresh, ...gone];
    });
    before.current = lefts;
    shownText.current = text;
  }, [text, fit]);

  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    // Letters that stay slide from where they were to where they now sit.
    const moved: HTMLElement[] = [];
    node.querySelectorAll<HTMLElement>('[data-state="stay"]').forEach(span => {
      const was = before.current.get(Number(span.dataset.id));
      if (was === undefined || was === span.offsetLeft) return;
      span.style.transition = "none";
      span.style.transform = `translateX(${was - span.offsetLeft}px)`;
      moved.push(span);
    });
    before.current = new Map();
    // The new word's width is known once its letters are in place: the box travels there from the old one.
    const from = fromWidth.current;
    fromWidth.current = 0;
    if (from && !calm) {
      const to = node.getBoundingClientRect().width;
      if (Math.abs(to - from) > .5) node.animate([{ width: `${from}px` }, { width: `${to}px` }], { duration: SNAP_MS, easing: SNAP_CURVE });
    }
    const entering = chars.some(char => char.state === "in"), leaving = chars.some(char => char.state === "out");
    if (!moved.length && !entering && !leaving) return;
    void node.offsetWidth;
    const raf = requestAnimationFrame(() => {
      moved.forEach(span => { span.style.transition = ""; span.style.transform = ""; });
      if (entering) setChars(current => current.map(char => (char.state === "in" ? { ...char, state: "stay" } : char)));
    });
    const clear = leaving ? setTimeout(() => setChars(current => current.filter(char => char.state !== "out")), 260) : undefined;
    return () => { cancelAnimationFrame(raf); if (clear) clearTimeout(clear); };
  }, [chars, calm]);

  const styleOf = (char: MorphChar): CSSProperties => {
    if (calm) return { ...charBase, ...(char.state === "out" ? { position: "absolute", top: 0, left: char.left, opacity: 0 } : char.state === "in" ? { opacity: 0 } : null) };
    if (char.state === "in") return { ...charBase, opacity: 0, filter: "blur(5px)", transform: "scale(.55)", transition: "none" };
    if (char.state === "out") return { ...charBase, position: "absolute", top: 0, left: char.left, opacity: 0, filter: "blur(5px)", transform: "scale(.55)", transition: "transform .2s cubic-bezier(.4, 0, 1, 1), opacity .13s ease, filter .15s ease" };
    return { ...charBase, transition: `transform ${SNAP_MS}ms ${SNAP_CURVE}, opacity .2s ease, filter .22s ease`, transitionDelay: char.order !== undefined ? `${char.order * 12}ms` : undefined };
  };

  return (
    <span ref={box} className={className} style={morphStyle} aria-label={text || undefined} role="text">
      {chars.map(char => (
        <span key={char.id} data-id={char.id} data-state={char.state} aria-hidden="true" style={styleOf(char)}>
          {char.ch}
        </span>
      ))}
    </span>
  );
}
