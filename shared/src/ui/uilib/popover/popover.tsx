"use client";

import { cloneElement, useId, useLayoutEffect, useRef, useState } from "react";
import { Popover as PopoverRoot, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import type { HTMLAttributes, ReactElement, ReactNode } from "react";
import { endGrow, growSurface } from "../motion";
import type { GrowMemory } from "../motion";
import styles from "./popover.module.css";

type Side = "top" | "bottom" | "left" | "right";
export type PopoverPlacement = Side | `${Side}-start` | `${Side}-end`;

export interface PopoverProps {
  /** What the panel holds. Pass a function to receive `close`, which shuts the panel and returns focus to the trigger. */
  content: ReactNode | ((close: () => void) => ReactNode);
  /** The trigger: one button. It keeps its own props and handlers. */
  children: ReactElement<HTMLAttributes<HTMLElement> & { "data-state"?: string }>;
  /** Preferred side of the trigger, and how the panel lines up along it: centered, or flush with the trigger's start or end edge. */
  placement?: PopoverPlacement;
  /** Controlled open state. Pair it with onOpenChange. */
  open?: boolean;
  /** Starting state when uncontrolled. */
  defaultOpen?: boolean;
  /** Called when the panel opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** Pixels between the trigger and the panel. */
  offset?: number;
  /** Shows the arrow that points at the trigger. */
  arrow?: boolean;
  /** Accessible name of the panel. Defaults to the trigger's own name. */
  label?: string;
  /** Class on the panel. Set a width here. */
  className?: string;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A floating panel anchored to its trigger, for a few details or a short form. It is not modal: the page stays usable.
 * Placement, dismissal, focus and the ARIA are UI SDK's Popover; the look and the motion are ours.
 */
export function Popover({ content, children, placement = "bottom", open, defaultOpen = false, onOpenChange, offset = 10, arrow = true, label, className }: PopoverProps) {
  const [inner, setInner] = useState(defaultOpen);
  const isOpen = open ?? inner;
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const grow = useRef<GrowMemory>({});
  const [side, align = "center"] = placement.split("-") as [Side, ("start" | "end")?];
  const labelId = useId();
  const parts = (node: HTMLElement) => [...node.children].filter(child => !child.matches("[aria-hidden], [hidden]"));

  const setOpen = (next: boolean) => {
    if (open === undefined) setInner(next);
    onOpenChange?.(next);
  };
  // UI SDK returns focus to the trigger when the panel closes with focus inside it.
  const close = () => setOpen(false);

  // The panel grows out of its trigger and its content rises in after it. Closing folds it back while it is still on
  // screen: that starts as the panel closes, so UI SDK keeps it on the page until it is done.
  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    if (isOpen) growSurface(node, trigger.current, true, parts(node), grow.current);
    else if (node.hasAttribute("data-ul-grow")) growSurface(node, trigger.current, false, parts(node), grow.current);
  }, [isOpen]);

  return (
    <PopoverRoot open={isOpen} onOpenChange={setOpen} onOpenChangeComplete={next => { if (!next) endGrow(panel.current, grow.current); }}>
      <PopoverTrigger ref={trigger} render={cloneElement(children, { "data-state": isOpen ? "open" : "closed" })} />
      <PopoverContent
        ref={panel}
        side={side}
        align={align}
        sideOffset={offset}
        collisionPadding={8}
        // The arrow tracks the middle of the trigger, and stops short of the rounded corners.
        arrowPadding={22}
        // Focus moves in: to the first field or control, or to the panel itself when it only holds text.
        initialFocus={() => panel.current?.querySelector<HTMLElement>(`[data-autofocus], ${FOCUSABLE}`) ?? panel.current}
        // Without a label the panel is named by its trigger, which is UI SDK's default.
        aria-labelledby={label ? labelId : undefined}
        className={[styles.panel, className].filter(Boolean).join(" ")}
      >
        {label && <span id={labelId} hidden>{label}</span>}
        {arrow && <span className={styles.arrow} aria-hidden="true" />}
        {typeof content === "function" ? content(close) : content}
      </PopoverContent>
    </PopoverRoot>
  );
}
