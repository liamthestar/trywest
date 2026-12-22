"use client";

import { useId, useState } from "react";
import { Checkbox as CheckboxRoot } from "@ui-sdk/react/checkbox";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import styles from "./checkbox.module.css";

export interface CheckboxProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "role" | "children" | "value" | "onChange"> {
  /** Controlled state. Pair it with onCheckedChange. */
  checked?: boolean;
  /** Starting state when uncontrolled. */
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  /** Shows a dash for "some, not all". Purely visual: it does not change checked. */
  indeterminate?: boolean;
  /** The visible label. Without it, pass aria-label. */
  children?: ReactNode;
  /** Secondary text under the label, read as the description. */
  description?: ReactNode;
  /** Form field name. Without one the checkbox submits nothing. */
  name?: string;
  /** What it submits while checked. */
  value?: string;
  required?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * A checkbox whose check draws itself, with a mixed state, a label and optional supporting text.
 * The state, the keyboard, form submission and the ARIA are UI SDK's Checkbox; the look and the motion are ours.
 */
export function Checkbox({ children, description, indeterminate = false, className, id, checked, defaultChecked = false, onCheckedChange, ref, ...props }: CheckboxProps) {
  const [inner, setInner] = useState(defaultChecked);
  const current = checked ?? inner;
  const generated = useId();
  const inputId = id ?? generated;
  const descriptionId = `${inputId}-description`;

  return (
    <div className={[styles.root, className].filter(Boolean).join(" ")}>
      <span className={styles.control}>
        <CheckboxRoot
          ref={ref}
          aria-describedby={description != null ? descriptionId : undefined}
          {...props}
          id={inputId}
          className={styles.box}
          // The dash is only a look laid over the real state: a press still flips what is underneath it.
          checked={indeterminate ? "indeterminate" : current}
          onCheckedChange={() => {
            if (checked === undefined) setInner(!current);
            onCheckedChange?.(!current);
          }}
        >
          {/* Two strokes that share a joint. Rotated they are a check, laid flat and raised they are a dash, so one morphs into the other. */}
          <svg className={styles.mark} width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
            <g className={styles.joint}>
              <path className={styles.short} d="M6.5 11.25h-3.9" pathLength={1} />
              <path className={styles.long} d="M6.5 11.25h8.3" pathLength={1} />
            </g>
          </svg>
        </CheckboxRoot>
      </span>
      {(children != null || description != null) && (
        <span className={styles.text}>
          {children != null && <label htmlFor={inputId} className={styles.label}>{children}</label>}
          {description != null && <span id={descriptionId} className={styles.description}>{description}</span>}
        </span>
      )}
    </div>
  );
}
