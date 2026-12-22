import { Progress as ProgressRoot, ProgressTrack } from "@ui-sdk/react/progress";
import type { CSSProperties, Ref } from "react";
import { Roll, TextMorph } from "../motion";
import styles from "./progress.module.css";

export interface ProgressProps {
  /** Amount done, from 0 to max. Leave it out while the total is not known yet. */
  value?: number;
  max?: number;
  /** Names the bar for assistive technology, and is shown above it. */
  label: string;
  /** Text for the amount, such as "3 of 8 files". Defaults to a percentage. */
  valueText?: string;
  /** Hides the label and amount above the bar. The label still names it. */
  hideLabel?: boolean;
  size?: "sm" | "md";
  className?: string;
  ref?: Ref<HTMLDivElement>;
}

/**
 * A bar that fills as work completes, and slides on its own while the total is unknown.
 * The progressbar role, its values and what screen readers hear are UI SDK's Progress; the look and the motion are ours.
 */
export function Progress({ value, max = 100, label, valueText, hideLabel = false, size = "md", className, ref }: ProgressProps) {
  const known = typeof value === "number" && Number.isFinite(value) && max > 0;
  const fraction = known ? Math.min(Math.max(value / max, 0), 1) : 0;
  const text = known ? valueText ?? `${Math.round(fraction * 100)}%` : valueText;
  return (
    <ProgressRoot
      ref={ref}
      aria-label={label}
      value={known ? Math.min(Math.max(value, 0), max) : null}
      max={max}
      getValueLabel={text ? () => text : undefined}
      className={[styles.root, styles[size], className].filter(Boolean).join(" ")}
      data-state={!known ? "unknown" : fraction >= 1 ? "complete" : "running"}
      style={{ "--ul-progress": fraction } as CSSProperties}
    >
      {!hideLabel && (
        <div className={styles.head} aria-hidden="true">
          <span className={styles.label}><TextMorph text={label} /></span>
          {text && <span className={styles.value}><Roll text={text} /></span>}
        </div>
      )}
      {/* The fill is our own element: it grows by a transform, where the SDK indicator would set a width. */}
      <ProgressTrack className={styles.track}><div className={styles.fill} /></ProgressTrack>
    </ProgressRoot>
  );
}
