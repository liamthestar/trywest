"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { Textarea as TextareaField } from "@ui-sdk/react/textarea";
import type { ChangeEvent, CSSProperties, PointerEvent as ReactPointerEvent, ReactNode, Ref, TextareaHTMLAttributes } from "react";
import styles from "./textarea.module.css";

export interface TextareaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "rows" | "onSubmit"> {
  /** Visible label above the field. */
  label: ReactNode;
  /** One supporting line under the label. */
  description?: ReactNode;
  /** Error message. When set, the field is marked invalid and the message unfolds below it. */
  error?: ReactNode;
  /** Height of the empty field, in lines. */
  minRows?: number;
  /** The field grows to this many lines, then scrolls. */
  maxRows?: number;
  /** A soft character limit. Shows a live counter, and typing past it is allowed but marked. */
  limit?: number;
  /** Class on the root. */
  className?: string;
  /** Ref to the textarea. */
  ref?: Ref<HTMLTextAreaElement>;
}

const alertIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5.25M12 16.25h.01" />
  </svg>
);

/** A labelled multi-line input that grows with its content and can count characters against a soft limit. */
export function Textarea({ label, description, error, minRows = 3, maxRows = 8, limit, className, ref, id, required, disabled, readOnly, value, defaultValue, onChange, "aria-describedby": describedBy, ...rest }: TextareaProps) {
  const auto = useId();
  const fieldId = id ?? `${auto}-field`;
  const descriptionId = `${auto}-description`;
  const errorId = `${auto}-error`;
  const countId = `${auto}-count`;
  const box = useRef<HTMLDivElement>(null);
  const invalid = error !== undefined && error !== null && error !== false && error !== "";

  // The last message stays in place while the row folds away.
  const [shown, setShown] = useState<ReactNode>(invalid ? error : null);
  if (invalid && error !== shown) setShown(error);

  // Uncontrolled fields still need their length for the counter.
  const [innerLength, setInnerLength] = useState(() => String(defaultValue ?? "").length);
  const length = value !== undefined ? String(value).length : innerLength;
  const over = limit !== undefined && length > limit;
  const atLimit = limit !== undefined && length === limit;

  // Browsers with field-sizing grow the field in CSS. The rest get the height measured from the content.
  useLayoutEffect(() => {
    const field = box.current?.querySelector("textarea");
    if (!field || (typeof CSS !== "undefined" && CSS.supports("field-sizing", "content"))) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  }, [length, value, minRows, maxRows]);

  // The grip in the corner drags the field taller or shorter, past the line count it would grow to by itself.
  const [pulled, setPulled] = useState<number | null>(null);
  const [pulling, setPulling] = useState(false);
  const pull = (event: ReactPointerEvent<HTMLSpanElement>) => {
    const field = box.current?.querySelector("textarea");
    if (!field || disabled) return;
    event.preventDefault();
    const startY = event.clientY, startHeight = field.offsetHeight;
    const least = parseFloat(getComputedStyle(field).minHeight) || 0;
    setPulling(true);
    const move = (next: PointerEvent) => setPulled(Math.max(least, Math.round(startHeight + next.clientY - startY)));
    const up = () => { setPulling(false); removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  };

  const change = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setInnerLength(event.target.value.length);
    onChange?.(event);
  };

  const describes = [describedBy, description ? descriptionId : null, invalid ? errorId : null, limit !== undefined ? countId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={[styles.root, className].filter(Boolean).join(" ")} data-invalid={invalid || over || undefined} data-disabled={disabled || undefined} data-readonly={readOnly || undefined}>
      <div className={styles.header}>
        <label className={styles.label} htmlFor={fieldId}>
          {label}
          {required && <span className={styles.required} aria-hidden="true">*</span>}
        </label>
        {description && <p className={styles.description} id={descriptionId}>{description}</p>}
      </div>
      <div ref={box} className={styles.box}>
        <TextareaField
          {...rest}
          ref={ref}
          id={fieldId}
          className={styles.field}
          rows={minRows}
          style={{ "--ul-ta-min": minRows, "--ul-ta-max": Math.max(minRows, maxRows), ...(pulled !== null ? { height: pulled, minHeight: pulled, maxHeight: "none", fieldSizing: "fixed" } : null) } as CSSProperties}
          value={value === undefined ? undefined : String(value)}
          defaultValue={defaultValue === undefined ? undefined : String(defaultValue)}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={invalid || over || undefined}
          aria-describedby={describes}
          onChange={change}
        />
        {!disabled && !readOnly && (
          <span className={styles.grip} data-active={pulling || undefined} aria-hidden="true" onPointerDown={pull} onDoubleClick={() => setPulled(null)}>
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round"><path d="M9 3 3 9M9 6.5 6.5 9" /></svg>
          </span>
        )}
      </div>
      <div className={styles.footer}>
        <div className={styles.fold} data-open={invalid || undefined} aria-live="polite">
          <div className={styles.foldInner}>
            <p className={styles.error} id={errorId}>{alertIcon}<span>{shown}</span></p>
          </div>
        </div>
        {limit !== undefined && (
          <p className={styles.count} id={countId} data-over={over || undefined}>
            <span aria-hidden="true">{over ? `${length - limit} over the limit` : `${length} / ${limit}`}</span>
            <span className={styles.srOnly}>{over ? `${length - limit} characters over the limit of ${limit}` : `${length} of ${limit} characters used`}</span>
          </p>
        )}
      </div>
      {/* The text only changes when the limit is reached or crossed, so it is read once and not on every key. */}
      {limit !== undefined && <span className={styles.srOnly} role="status">{over ? "Over the character limit" : atLimit ? "Character limit reached" : ""}</span>}
    </div>
  );
}
