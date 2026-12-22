"use client";

import { Switch as SwitchRoot, SwitchThumb } from "@ui-sdk/react/switch";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import styles from "./switch.module.css";

export interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "role" | "children" | "value" | "onChange"> {
  /** Controlled state. Pair it with onCheckedChange. */
  checked?: boolean;
  /** Starting state when uncontrolled. */
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  /** The visible label. Without it, pass aria-label. */
  children?: ReactNode;
  /** Form field name. Without one the switch submits nothing. */
  name?: string;
  /** What it submits while on. */
  value?: string;
  required?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * An on/off toggle for a setting that applies the moment it is flipped.
 * The state, the keyboard, form submission and the ARIA are UI SDK's Switch; the look and the motion are ours.
 */
export function Switch({ children, className, onCheckedChange, onKeyDown, ref, ...props }: SwitchProps) {
  return (
    <label className={[styles.root, className].filter(Boolean).join(" ")}>
      <span className={styles.control}>
        <SwitchRoot
          ref={ref}
          {...props}
          className={styles.track}
          onCheckedChange={next => onCheckedChange?.(next)}
          onKeyDown={event => {
            onKeyDown?.(event);
            // Space toggles it. A switch is expected to answer to Enter as well.
            if (event.key !== "Enter" || event.defaultPrevented) return;
            event.preventDefault();
            event.currentTarget.click();
          }}
        >
          <SwitchThumb className={styles.thumb} />
        </SwitchRoot>
      </span>
      {children != null && <span className={styles.text}>{children}</span>}
    </label>
  );
}
