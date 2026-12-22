"use client";

import { useState } from "react";
import { NumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement } from "@ui-sdk/react/number-input";
import type { CSSProperties } from "react";
import styles from "./number-stepper.module.css";

export interface NumberStepperProps {
  /** Controlled value. Pair it with onValueChange. */
  value?: number;
  /** Starting value when uncontrolled. Defaults to min, or 0. */
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  /** Lowest value allowed. */
  min?: number;
  /** Highest value allowed. */
  max?: number;
  /** Amount one press adds or removes. Its decimals set the precision. */
  step?: number;
  /** Names the field for assistive technology. */
  label: string;
  /** A word after the number, such as "seats". A function gets the value, so it can pick the singular. */
  unit?: string | ((value: number) => string);
  /** Fill the width of its container, with the number centered between the buttons. */
  stretch?: boolean;
  disabled?: boolean;
  className?: string;
}

const places = (n: number) => (Number.isFinite(n) ? (String(n).split(".")[1] ?? "").length : 0);

/** A bounded number field with minus and plus buttons. Only the digits that change roll, each through a blur, in the direction the value moved. */
export function NumberStepper({ value, defaultValue, onValueChange, min = -Infinity, max = Infinity, step = 1, label, unit, stretch = false, disabled = false, className }: NumberStepperProps) {
  const [inner, setInner] = useState(defaultValue ?? (Number.isFinite(min) ? min : 0));
  const current = value ?? inner;
  const decimals = Math.max(places(step), places(min));
  const format = (n: number) => n.toFixed(decimals);

  /** Text being typed. While it is set the field shows it as is, and nothing rolls. */
  const [draft, setDraft] = useState<string | null>(null);
  const [quiet, setQuiet] = useState<number | null>(null);
  const [nudge, setNudge] = useState({ on: false, dir: 1, n: 0 });
  const [status, setStatus] = useState("");

  // The roll is derived from the value itself, so a change made by the parent rolls the same way as a press.
  const [roll, setRoll] = useState<{ value: number; from: string | null; dir: number; n: number }>({ value: current, from: null, dir: 1, n: 0 });
  if (roll.value !== current) {
    setRoll({ value: current, from: quiet === current ? null : format(roll.value), dir: current > roll.value ? 1 : -1, n: roll.n + 1 });
    if (quiet !== null) setQuiet(null);
  }

  /** A press or key that would go past a bound nudges the control that way and says why. */
  const bump = (dir: number) => {
    setNudge(now => ({ on: true, dir, n: now.n + 1 }));
    setStatus(dir > 0 ? `Maximum is ${format(max)}` : `Minimum is ${format(min)}`);
  };
  const atMax = current >= max, atMin = current <= min;

  const change = (next: number | null, details: { reason: string }) => {
    if (next === null) return;
    setStatus("");
    // Typed digits are already on screen, so they land without a roll. A typed value past a bound nudges as it is pulled back.
    if (details.reason === "input-change" || details.reason === "input-commit") {
      setQuiet(next);
      if (details.reason === "input-commit") {
        const typed = Number((draft ?? "").replace(",", "."));
        if (draft !== null && draft.trim() !== "" && (typed > max || typed < min)) bump(typed > max ? 1 : -1);
      }
    }
    if (value === undefined) setInner(next);
    onValueChange?.(next);
  };

  const text = draft ?? format(current);
  const unitText = typeof unit === "function" ? unit(current) : unit;
  // Old and new are lined up from the right, so the ones stay over the ones; a digit that is the same holds still.
  const from = draft === null ? roll.from : null;
  const size = Math.max(text.length, from?.length ?? 0);
  const digits = Array.from({ length: size }, (_, i) => {
    const now = text[text.length - size + i] ?? "", was = from ? from[from.length - size + i] ?? "" : now;
    if (now === was) return <span key={`s${i}`} className={styles.digit}>{now}</span>;
    return (
      <span key={`r${roll.n}-${i}`} className={styles.digit}>
        {was && <span className={styles.out}>{was}</span>}
        {now && <span className={styles.in}>{now}</span>}
      </span>
    );
  });
  // With a unit beside it the number hugs its own digits, so the word sits right after it; alone, it keeps room for the widest value.
  const width = unit ? Math.max(text.length, 1) : Math.max(text.length, Number.isFinite(min) ? format(min).length : 0, Number.isFinite(max) ? format(max).length : 0, 2);
  // UI SDK's step buttons: press, hold to repeat, and the bound. At a bound they turn inert, so the press that would go
  // past it is caught on the way down and answered with a nudge instead of silence.
  const icon = (dir: 1 | -1) => (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
      <path d={dir > 0 ? "M8 3.5v9M3.5 8h9" : "M3.5 8h9"} />
    </svg>
  );

  return (
    <NumberInput
      className={[styles.root, className].filter(Boolean).join(" ")}
      data-stretch={stretch || undefined}
      data-unit={unit ? "" : undefined}
      data-nudge={nudge.on ? (nudge.n % 2 ? "a" : "b") : undefined}
      style={{ "--ul-step-nudge": nudge.dir, "--ul-step-dir": roll.dir, "--ul-step-ch": width } as CSSProperties}
      onAnimationEnd={event => { if (event.target === event.currentTarget) setNudge(now => ({ ...now, on: false })); }}
      onPointerDownCapture={event => {
        if (disabled || event.button !== 0) return;
        const edge = (event.target as HTMLElement).closest("[data-at-bound]");
        if (edge) bump(edge.hasAttribute("data-increment") ? 1 : -1);
      }}
      value={current}
      onValueChange={change}
      min={Number.isFinite(min) ? min : undefined}
      max={Number.isFinite(max) ? max : undefined}
      step={step}
      largeStep={step * 10}
      format={{ minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: false }}
      locale="en-US"
      disabled={disabled}
    >
      <NumberInputGroup role="group" aria-label={label} className={styles.group}>
        <NumberInputDecrement className={styles.button} aria-label="Decrease" data-decrement="" onContextMenu={event => event.preventDefault()}>{icon(-1)}</NumberInputDecrement>
        <span className={styles.middle}>
          <span className={styles.field}>
            {/* UI SDK's input holds the caret, the selection, typing and the keys; its text is transparent and the layer below draws the digits. */}
            <NumberInputControl
              className={styles.input}
              aria-label={label}
              onInput={event => {
                setDraft(event.currentTarget.value);
                // Typing ends any roll, so leaving the field unchanged does not replay it.
                if (roll.from !== null) setRoll({ ...roll, from: null });
              }}
              onKeyDown={event => {
                if (event.key === "Enter") setDraft(null);
                else if (event.key === "Escape") setDraft(null);
                else if (((event.key === "ArrowUp" || event.key === "PageUp") && atMax) || ((event.key === "ArrowDown" || event.key === "PageDown") && atMin)) bump(event.key.includes("Up") ? 1 : -1);
              }}
              onBlur={() => setDraft(null)}
            />
            <span className={styles.visual} aria-hidden="true">{digits}</span>
          </span>
          {unitText && <span className={styles.unit} aria-hidden="true">{unitText}</span>}
        </span>
        <NumberInputIncrement className={styles.button} aria-label="Increase" data-increment="" onContextMenu={event => event.preventDefault()}>{icon(1)}</NumberInputIncrement>
      </NumberInputGroup>
      <span className={styles.srOnly} role="status" aria-live="polite">{status}</span>
    </NumberInput>
  );
}
