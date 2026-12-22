"use client";

import { Tooltip as TooltipRoot, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import type { HTMLAttributes, ReactElement, ReactNode } from "react";
import styles from "./tooltip.module.css";

export interface TooltipProps {
  /** Short text that names or explains the trigger. */
  content: ReactNode;
  /** One element that can take focus, such as a button or a link. */
  children: ReactElement<HTMLAttributes<HTMLElement>>;
  /** Preferred side. It flips when there is no room. */
  side?: "top" | "bottom";
  /** Milliseconds the pointer rests before the tooltip shows. Keyboard focus shows it at once. */
  delay?: number;
}

/**
 * A short label that appears next to an element on hover or keyboard focus.
 * The timing, placement, dismissal and the ARIA are UI SDK's Tooltip; the look and the motion are ours.
 */
export function Tooltip({ content, children, side = "top", delay = 400 }: TooltipProps) {
  return (
    // An empty tooltip never opens. A short close delay lets the pointer cross the gap onto the tooltip without losing it.
    <TooltipRoot delay={delay} closeDelay={80} disabled={!content}>
      {/* The child keeps its own element and handlers. */}
      <TooltipTrigger render={children} />
      <TooltipContent side={side} sideOffset={8} collisionPadding={8} arrowPadding={10} className={styles.tip}>
        {content}
      </TooltipContent>
    </TooltipRoot>
  );
}
