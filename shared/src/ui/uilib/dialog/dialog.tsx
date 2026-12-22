"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Dialog as DialogRoot, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@ui-sdk/react/dialog";
import type { ReactNode } from "react";
import { endGrow, growSurface } from "../motion";
import type { GrowMemory } from "../motion";
import styles from "./dialog.module.css";

export interface DialogProps {
  /** Controlled open state. Pair it with onOpenChange. */
  open?: boolean;
  /** Starting state when uncontrolled. */
  defaultOpen?: boolean;
  /** Called with false when Escape, the backdrop or the close button asks to close. */
  onOpenChange?: (open: boolean) => void;
  /** Heading of the dialog and its accessible name. */
  title: ReactNode;
  /** One or two sentences under the title, read out when the dialog opens. */
  description?: ReactNode;
  /** Body content. It scrolls when it is taller than the screen. */
  children?: ReactNode;
  /** Actions, right-aligned at the bottom. Put the safest one first. */
  footer?: ReactNode;
  className?: string;
}

/**
 * A modal dialog with an entrance and an exit that finishes before it closes.
 * The top layer, the focus trap, scroll lock, dismissal and the ARIA are UI SDK's Dialog; the look and the motion are ours.
 */
export function Dialog({ open, defaultOpen = false, onOpenChange, title, description, children, footer, className }: DialogProps) {
  const [inner, setInner] = useState(defaultOpen);
  const isOpen = open ?? inner;
  const node = useRef<HTMLDivElement>(null);
  const grow = useRef<GrowMemory>({});
  // The control that opened the dialog, noted as it opens: the dialog grows out of it and folds back into it.
  const [seen, setSeen] = useState({ open: false, opener: null as Element | null });
  if (seen.open !== isOpen) {
    const active = isOpen && typeof document !== "undefined" ? document.activeElement : null;
    setSeen({ open: isOpen, opener: isOpen ? (active && active !== document.body ? active : null) : seen.opener });
  }

  const setOpen = (next: boolean) => {
    if (open === undefined) setInner(next);
    onOpenChange?.(next);
  };

  useLayoutEffect(() => {
    const dialog = node.current, opener = seen.opener;
    if (!dialog || !opener?.isConnected) return;
    const parts = [...(dialog.firstElementChild?.children ?? [])];
    if (isOpen) growSurface(dialog, opener, true, parts, grow.current);
    // Folding back starts as the dialog closes, so UI SDK keeps it on the page until it is done.
    else if (dialog.hasAttribute("data-ul-grow")) growSurface(dialog, opener, false, parts, grow.current);
  }, [isOpen, seen.opener]);

  return (
    <DialogRoot open={isOpen} onOpenChange={setOpen} onOpenChangeComplete={next => { if (!next) endGrow(node.current, grow.current); }}>
      <DialogContent ref={node} className={[styles.dialog, className].filter(Boolean).join(" ")}>
        <div className={styles.panel}>
          <div className={styles.header}>
            <DialogTitle className={styles.title}>{title}</DialogTitle>
            {description && <DialogDescription className={styles.description}>{description}</DialogDescription>}
          </div>
          {children && <div className={styles.body}>{children}</div>}
          {footer && <div className={styles.footer}>{footer}</div>}
          {/* Last in the markup, so the first focus lands on the content or the safest action instead of on close. */}
          <DialogClose className={styles.close} aria-label="Close">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </DialogClose>
        </div>
      </DialogContent>
    </DialogRoot>
  );
}
