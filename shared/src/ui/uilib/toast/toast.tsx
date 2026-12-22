"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { createToaster, Toast, ToastAction, ToastClose, ToastDescription, ToastRegion, ToastTitle } from "@ui-sdk/react/toast";
import type { CSSProperties, ReactNode } from "react";
import styles from "./toast.module.css";

export interface ToastOptions {
  /** A second line with more detail. */
  description?: ReactNode;
  /** One button, such as an undo. Pressing it also dismisses the toast. */
  action?: { label: string; onClick: () => void };
  /** Milliseconds on screen. Infinity keeps it until it is dismissed. */
  duration?: number;
}

export interface ToasterProps {
  /** Names the region for assistive technology. */
  label?: string;
  /** Milliseconds a toast stays when it sets no duration of its own. */
  duration?: number;
  /** "fixed" sits in the corner of the window. "contained" sits at the bottom center of the nearest positioned parent, for a panel or a preview. */
  position?: "fixed" | "contained";
  className?: string;
}

const LIMIT = 4;

// UI SDK's toaster is the queue: timers that pause on hover, focus and a hidden tab, swipe and Escape to dismiss, the
// stack's measurements and the screen reader announcements. The look and the motion are ours.
const queue = createToaster<ReactNode>();
let fallback = 4000;
let shown: string[] = [];

function show(message: ReactNode, options: ToastOptions = {}) {
  if (typeof window === "undefined") return "";
  const { action } = options;
  const id = queue(message, {
    description: options.description,
    duration: options.duration ?? fallback,
    action: action && { label: action.label, onAction: () => { action.onClick(); } },
    onDismiss: () => { shown = shown.filter(item => item !== id); },
  });
  // Only the newest few stay. Older ones leave as new ones arrive.
  shown.push(id);
  while (shown.length > LIMIT) queue.dismiss(shown.shift());
  return id;
}

/** Shows a toast from anywhere and returns its id. toast.dismiss(id) removes one, toast.dismiss() removes all. */
export const toast = Object.assign(show, { dismiss: (id?: string) => { queue.dismiss(id); } });

/** Mount once, near the end of the body. It renders every toast sent with toast(). */
export function Toaster({ label = "Notifications", duration = 4000, position = "fixed", className }: ToasterProps) {
  useEffect(() => { fallback = duration; }, [duration]);
  const anchor = useRef<HTMLSpanElement>(null);
  const region = useRef<HTMLElement | null>(null);

  // UI SDK keeps the stack in the top layer, above everything. Contained, it is held over its box: bottom center, as
  // wide as the box allows, following it as the page scrolls or the box resizes.
  useLayoutEffect(() => {
    const box = anchor.current;
    if (position !== "contained" || !box) return;
    const place = () => {
      const node = region.current;
      if (!node) return;
      const rect = box.getBoundingClientRect();
      node.style.setProperty("--ul-toast-left", `${rect.left + rect.width / 2}px`);
      node.style.setProperty("--ul-toast-bottom", `${window.innerHeight - rect.bottom + 16}px`);
      node.style.setProperty("--ul-toast-width", `${Math.min(340, rect.width - 32)}px`);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(box);
    addEventListener("scroll", place, { capture: true, passive: true });
    addEventListener("resize", place);
    return () => {
      observer.disconnect();
      removeEventListener("scroll", place, { capture: true });
      removeEventListener("resize", place);
    };
  }, [position]);

  return (
    <>
      {position === "contained" && <span ref={anchor} className={styles.anchor} aria-hidden="true" />}
      <ToastRegion
        ref={node => { region.current = node; }}
        toaster={queue}
        aria-label={label}
        side="bottom"
        align={position === "contained" ? "center" : "end"}
        className={[styles.viewport, className].filter(Boolean).join(" ")}
        data-position={position}
        style={{ "--ul-toast-gap": "10px" } as CSSProperties}
      >
        {() => (
          <Toast
            className={styles.toast}
            // Past the third the toasts hide behind the stack; a leaving one can't be reached.
            render={(props, state) => <li {...props} data-buried={state.index > 2 || undefined} inert={state.leaving || undefined} />}
          >
            <div className={styles.inner}>
              <div className={styles.text}>
                <ToastTitle className={styles.message} />
                <ToastDescription className={styles.description} />
              </div>
              {/* A mouse press doesn't take focus, so the toast it closes doesn't hand focus to the next one and hold its timer.
                  Keyboard presses do, so focus is never dropped on the page. */}
              <ToastAction className={styles.action} onMouseDown={event => event.preventDefault()} />
              <ToastClose className={styles.close} aria-label="Dismiss" onMouseDown={event => event.preventDefault()}>
                <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
                  <path d="M3 3l6 6M9 3l-6 6" />
                </svg>
              </ToastClose>
            </div>
          </Toast>
        )}
      </ToastRegion>
    </>
  );
}
