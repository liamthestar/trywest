"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SegmentedControl as SegmentedRoot, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import type { ReactNode } from "react";
import styles from "./segmented-control.module.css";

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string = string> {
  options: SegmentedOption<T>[];
  /** Controlled value. Pair it with onValueChange. */
  value?: T;
  /** Starting value when uncontrolled. Defaults to the first option. */
  defaultValue?: T;
  onValueChange?: (value: T) => void;
  /** Names the group for assistive technology. */
  label: string;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Each edge of the highlight is its own spring. The edge on the side it travels toward leaves first and fast; the other
 * follows a moment later and softer, so the highlight stretches on the way and draws itself in as it lands.
 */
const LEAD = { stiffness: 400, damping: 26, delay: 0 };
const TRAIL = { stiffness: 320, damping: 24, delay: 60 };

interface Edge { x: number; v: number; from: number; to: number; delay: number; stiffness: number; damping: number }

/**
 * Two to five views of the same thing, with one highlight that stretches between them.
 * The checked item, the arrow keys and the ARIA are UI SDK's Segmented Control; the look and the two-spring highlight are ours.
 */
export function SegmentedControl<T extends string = string>({ options, value, defaultValue, onValueChange, label, size = "md", className }: SegmentedControlProps<T>) {
  const [inner, setInner] = useState<T | undefined>(defaultValue ?? options[0]?.value);
  const current = value ?? inner;
  const root = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const edges = useRef<{ left: Edge; right: Edge; since: number } | null>(null);
  const frame = useRef(0);

  const paint = (left: number, right: number) => {
    const node = thumb.current;
    if (!node) return;
    // An overshoot stops at the inner wall, so the highlight squashes against the end instead of poking out.
    const items = root.current?.querySelectorAll<HTMLElement>("[data-slot=segmented-control-item]");
    const first = items?.[0], last = items?.[items.length - 1];
    if (first && last) {
      const min = first.offsetLeft, max = last.offsetLeft + last.offsetWidth;
      left = Math.min(Math.max(left, min), max);
      right = Math.min(Math.max(right, min), max);
    }
    node.style.transform = `translateX(${left}px)`;
    node.style.width = `${Math.max(0, right - left)}px`;
  };

  const run = () => {
    cancelAnimationFrame(frame.current);
    let last = performance.now();
    const step = (now: number) => {
      const state = edges.current;
      if (!state) return;
      // Small fixed steps keep the springs steady when a frame comes late.
      const elapsed = Math.min(now - last, 64) / 1000;
      last = now;
      let moving = false;
      for (const edge of [state.left, state.right]) {
        const target = now - state.since >= edge.delay ? edge.to : edge.from;
        for (let t = 0; t < elapsed; t += 1 / 240) {
          const dt = Math.min(1 / 240, elapsed - t);
          edge.v += (edge.stiffness * (target - edge.x) - edge.damping * edge.v) * dt;
          edge.x += edge.v * dt;
        }
        if (target !== edge.to || Math.abs(edge.to - edge.x) > 0.05 || Math.abs(edge.v) > 0.05) moving = true;
        else { edge.x = edge.to; edge.v = 0; }
      }
      paint(state.left.x, state.right.x);
      if (moving) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };

  // The selected button's box is the target. The first placement, a resize and reduced motion all jump straight there.
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const place = (animate: boolean) => {
      const selected = node.querySelector<HTMLElement>("[data-checked]");
      if (!selected) return;
      const left = selected.offsetLeft, right = left + selected.offsetWidth;
      const state = edges.current;
      const still = !animate || !state || matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (still) {
        cancelAnimationFrame(frame.current);
        const edge = (x: number): Edge => ({ x, v: 0, from: x, to: x, ...LEAD });
        edges.current = { left: edge(left), right: edge(right), since: 0 };
        paint(left, right);
        thumb.current?.setAttribute("data-placed", "");
        return;
      }
      if (state.left.to === left && state.right.to === right) return;
      const forward = left > state.left.to;
      const aim = (edge: Edge, to: number, spring: typeof LEAD): Edge => ({ ...edge, from: edge.x, to, ...spring });
      edges.current = {
        left: aim(state.left, left, forward ? TRAIL : LEAD),
        right: aim(state.right, right, forward ? LEAD : TRAIL),
        since: performance.now(),
      };
      run();
    };
    place(true);
    if (typeof ResizeObserver === "undefined") return;
    // An observer reports once as it starts; only a real change of size snaps the highlight.
    let width = node.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (node.offsetWidth === width) return;
      width = node.offsetWidth;
      place(false);
    });
    observer.observe(node);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, options.length]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return (
    <SegmentedRoot<T>
      ref={root}
      aria-label={label}
      className={[styles.root, styles[size], className].filter(Boolean).join(" ")}
      value={current ?? null}
      onValueChange={next => {
        if (next === null) return;
        if (value === undefined) setInner(next);
        onValueChange?.(next);
      }}
    >
      <span ref={thumb} className={styles.thumb} aria-hidden="true" />
      {options.map(option => (
        <SegmentedControlItem key={option.value} value={option.value} disabled={option.disabled} className={styles.option}>
          <span className={styles.face}><span>{option.label}</span><span className={styles.ghost} aria-hidden="true">{option.label}</span></span>
        </SegmentedControlItem>
      ))}
    </SegmentedRoot>
  );
}
