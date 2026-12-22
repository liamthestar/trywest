"use client";

import { useEffect, useState } from "react";
import { Button as SdkButton } from "@ui-sdk/react/button";
import type { CSSProperties, ReactNode, Ref } from "react";
import styles from "./alert.module.css";

export type AlertTone = "info" | "warning" | "danger" | "neutral";

export interface AlertAction {
  label: string;
  onClick: () => void;
}

export interface AlertProps {
  /** What kind of message this is. Sets the icon, the tint and how urgently it is announced. */
  tone?: AlertTone;
  /** The message in a few words. */
  title: ReactNode;
  /** One or two sentences of detail. */
  children?: ReactNode;
  /** Up to two actions. The first is the main one. */
  actions?: AlertAction[];
  /** Shows a dismiss button and is called when it is pressed. */
  onDismiss?: () => void;
  /** Controlled visibility. Pair it with onOpenChange. */
  open?: boolean;
  /** Whether the alert starts visible when uncontrolled. */
  defaultOpen?: boolean;
  /** Called when the alert asks to open or close. */
  onOpenChange?: (open: boolean) => void;
  /** Pixels of space kept below the alert. It collapses with the alert, so the rows beneath never jump. */
  gap?: number;
  /** Accessible name of the dismiss button. */
  dismissLabel?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
}

const EXIT_MS = 260;

const icons: Record<AlertTone, ReactNode> = {
  info: <><circle cx="10" cy="10" r="7.25" /><path d="M10 9.25v4M10 6.5h.01" /></>,
  warning: <><path d="M8.6 3.3 2.2 14.4a1.6 1.6 0 0 0 1.4 2.4h12.8a1.6 1.6 0 0 0 1.4-2.4L11.4 3.3a1.6 1.6 0 0 0-2.8 0Z" /><path d="M10 7.75v3.5M10 13.9h.01" /></>,
  danger: <><path d="M7 2.75h6L17.25 7v6L13 17.25H7L2.75 13V7L7 2.75Z" /><path d="m7.75 7.75 4.5 4.5M12.25 7.75l-4.5 4.5" /></>,
  neutral: <><path d="M5 8.5a5 5 0 0 1 10 0c0 3.25 1.5 4.75 1.5 4.75h-13S5 11.75 5 8.5Z" /><path d="M8.25 16.25a2 2 0 0 0 3.5 0" /></>,
};

/** An inline message that unfolds into the page, says what happened and what to do, and collapses when it is dismissed. */
export function Alert({ tone = "info", title, children, actions, onDismiss, open, defaultOpen = true, onOpenChange, gap = 0, dismissLabel = "Dismiss", className, ref }: AlertProps) {
  const [inner, setInner] = useState(defaultOpen);
  const isOpen = open ?? inner;
  // The alert stays in the tree while it collapses, then leaves it, so a reopened alert is announced again.
  const [present, setPresent] = useState(isOpen);
  if (isOpen && !present) setPresent(true);

  useEffect(() => {
    if (isOpen || !present) return;
    const timer = setTimeout(() => setPresent(false), EXIT_MS);
    return () => clearTimeout(timer);
  }, [isOpen, present]);

  if (!present) return null;

  const dismiss = () => {
    if (open === undefined) setInner(false);
    onOpenChange?.(false);
    onDismiss?.();
  };

  return (
    <div ref={ref} className={[styles.root, className].filter(Boolean).join(" ")} data-tone={tone} data-open={isOpen || undefined} inert={!isOpen} style={{ "--ul-alert-gap": `${gap}px` } as CSSProperties}>
      <div className={styles.clip}>
        <div className={styles.box} role={tone === "danger" ? "alert" : "status"}>
          <svg className={styles.icon} width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[tone]}</svg>
          <div className={styles.body}>
            <p className={styles.title}>{title}</p>
            {children ? <div className={styles.text}>{children}</div> : null}
          </div>
          {actions?.length ? (
            <div className={styles.actions}>
              {actions.slice(0, 2).map((action, index) => (
                <SdkButton key={action.label} type="button" className={styles.action} data-main={index === 0 || undefined} onClick={() => { action.onClick(); }}>{action.label}</SdkButton>
              ))}
            </div>
          ) : null}
          {onDismiss ? (
            <SdkButton type="button" className={styles.dismiss} aria-label={dismissLabel} onClick={() => { dismiss(); }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>
            </SdkButton>
          ) : null}
        </div>
      </div>
    </div>
  );
}
