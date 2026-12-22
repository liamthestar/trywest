"use client";

import { useId, useState } from "react";
import { Input } from "@ui-sdk/react/input";
import type { InputHTMLAttributes, MouseEvent, ReactNode, Ref } from "react";
import styles from "./text-field.module.css";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  /** Visible label above the field. */
  label: ReactNode;
  /** One supporting line under the label. */
  description?: ReactNode;
  /** Error message. When set, the field is marked invalid and the message unfolds below it. */
  error?: ReactNode;
  /** An icon or short prefix inside the field, before the text. */
  leading?: ReactNode;
  /** Anything inside the field after the text: a unit, a suffix, a small button. */
  trailing?: ReactNode;
  /** Height of the field: 40px or 48px. */
  size?: "md" | "lg";
  /** Class on the root. */
  className?: string;
  /** Ref to the input. */
  ref?: Ref<HTMLInputElement>;
}

/**
 * A labelled single-line input with a description, icon slots and an error message that unfolds below it.
 * The input is UI SDK's Input; the label, the messages, the look and the motion are ours.
 */
export function TextField({ label, description, error, leading, trailing, size = "md", className, ref, id, required, disabled, readOnly, type = "text", value, defaultValue, "aria-describedby": describedBy, ...rest }: TextFieldProps) {
  const auto = useId();
  const inputId = id ?? `${auto}-input`;
  const descriptionId = `${auto}-description`;
  const errorId = `${auto}-error`;
  const invalid = error !== undefined && error !== null && error !== false && error !== "";

  // The last message stays in place while the row folds away, so the text does not vanish before the space does.
  const [shown, setShown] = useState<ReactNode>(invalid ? error : null);
  if (invalid && error !== shown) setShown(error);

  // A press on the icon or the padding lands in the input, as it would in a native field.
  const focusInput = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("input, button, a, select, textarea")) return;
    event.currentTarget.querySelector("input")?.focus();
  };

  const describes = [describedBy, description ? descriptionId : null, invalid ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={[styles.root, styles[size], className].filter(Boolean).join(" ")} data-invalid={invalid || undefined} data-disabled={disabled || undefined} data-readonly={readOnly || undefined}>
      <div className={styles.header}>
        <label className={styles.label} htmlFor={inputId}>
          {label}
          {required && <span className={styles.required} aria-hidden="true">*</span>}
        </label>
        {description && <p className={styles.description} id={descriptionId}>{description}</p>}
      </div>
      <div className={styles.control} onClick={focusInput}>
        {leading && <span className={styles.leading}>{leading}</span>}
        <Input
          {...rest}
          ref={ref}
          id={inputId}
          type={type}
          className={styles.input}
          value={value === undefined ? undefined : String(value)}
          defaultValue={defaultValue === undefined ? undefined : String(defaultValue)}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={invalid || undefined}
          aria-describedby={describes}
        />
        {trailing && <span className={styles.trailing}>{trailing}</span>}
      </div>
      <div className={styles.fold} data-open={invalid || undefined} aria-live="polite">
        <div className={styles.foldInner}>
          <p className={styles.error} id={errorId}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7.5v5.25M12 16.25h.01" />
            </svg>
            <span>{shown}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
