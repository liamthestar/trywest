import { Button as ButtonRoot } from "@ui-sdk/react/button";
import type { ButtonHTMLAttributes, MouseEvent, Ref } from "react";
import styles from "./button.module.css";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual weight. Use one primary button per surface. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner and swallows presses while keeping keyboard focus. */
  loading?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * A button with a spring press and an in-place loading state.
 * Presses, the disabled and loading states and their ARIA are UI SDK's Button; the look and the motion are ours.
 */
export function Button({ variant = "primary", size = "md", loading = false, className, children, onClick, disabled, ref, ...props }: ButtonProps) {
  return (
    <ButtonRoot
      ref={ref}
      type="button"
      {...props}
      className={[styles.button, styles[variant], styles[size], className].filter(Boolean).join(" ")}
      data-loading={loading || undefined}
      aria-busy={loading || undefined}
      // A natively disabled button drops focus mid-action, so loading keeps it focusable and only ignores the press.
      disabled={disabled || loading}
      focusableWhenDisabled={loading}
      onClick={loading ? event => event.preventDefault() : (onClick as ((event: MouseEvent<HTMLElement>) => void) | undefined)}
    >
      <span className={styles.spinner} aria-hidden="true" />
      <span className={styles.label}>{children}</span>
    </ButtonRoot>
  );
}
