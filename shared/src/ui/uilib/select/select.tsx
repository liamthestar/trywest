"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Select as SelectRoot, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@ui-sdk/react/select";
import { endGrow, growSurface } from "../motion";
import type { GrowMemory } from "../motion";
import type { ReactNode, Ref } from "react";
import styles from "./select.module.css";

export interface SelectOption {
  value: string;
  label: string;
  /** A second, quieter line under the label. */
  description?: string;
  disabled?: boolean;
  /** Options that share a group name are listed together under it. */
  group?: string;
}

export interface SelectProps {
  options: SelectOption[];
  /** Controlled value. Pair it with onValueChange. */
  value?: string;
  /** Starting value when uncontrolled. */
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Shown in the trigger while nothing is chosen. */
  placeholder?: string;
  /** Visible label above the trigger. */
  label: ReactNode;
  disabled?: boolean;
  /** Form field name. The chosen value is submitted with the form. */
  name?: string;
  /** Class on the root. */
  className?: string;
  /** Ref to the trigger button. */
  ref?: Ref<HTMLButtonElement>;
}

const PARTS = "[data-glide], [data-slot=select-item], [data-slot=select-group-label]";

/**
 * A custom select: a trigger that shows the chosen option and a list that opens from it, with a highlight that glides as you arrow through.
 * Opening, the keyboard, typeahead, placement and the ARIA are UI SDK's Select; the look and the motion are ours.
 */
export function Select({ options, value, defaultValue, onValueChange, placeholder = "Select an option", label, disabled = false, name, className, ref }: SelectProps) {
  const [inner, setInner] = useState(defaultValue);
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const grow = useRef<GrowMemory>({});

  // Options in the order they are shown: grouped by first appearance, so arrow keys follow the eye.
  const groups: { name: string; items: SelectOption[] }[] = [];
  for (const option of options) {
    const group = groups.find(entry => entry.name === (option.group ?? ""));
    if (group) group.items.push(option);
    else groups.push({ name: option.group ?? "", items: [option] });
  }
  const flat = groups.flatMap(group => group.items);
  const chosen = flat.findIndex(option => option.value === current);

  // The list grows out of the trigger, and its options arrive one after another.
  useLayoutEffect(() => {
    const node = list.current;
    if (!open || !node) return;
    // The rows start with the window, close together: waiting longer left the list open and empty for a moment.
    growSurface(node, trigger.current, true, [...node.querySelectorAll(PARTS)], grow.current, 0, 18);
    const selected = node.querySelector<HTMLElement>("[data-selected]");
    if (selected) node.scrollTop = selected.offsetTop - node.clientHeight / 2 + selected.offsetHeight / 2;
  }, [open]);

  // One highlight moves between options. It is placed from the highlighted option's box, without travel the first time it shows.
  useLayoutEffect(() => {
    const node = list.current;
    const glide = node?.querySelector<HTMLElement>("[data-glide]");
    if (!node || !glide) return;
    const row = node.querySelector<HTMLElement>("[data-highlighted]");
    if (!row) { delete glide.dataset.on; return; }
    const fresh = glide.dataset.on === undefined;
    if (fresh) glide.style.transition = "none";
    glide.style.setProperty("--ul-select-y", `${row.offsetTop}px`);
    glide.style.setProperty("--ul-select-h", `${row.offsetHeight}px`);
    glide.dataset.on = "";
    if (fresh) { void glide.offsetHeight; glide.style.transition = ""; }
  }, [active, open, flat.length]);

  // The shown value rolls the way the list runs: a later option rises from below, an earlier one drops from above.
  const [roll, setRoll] = useState({ index: chosen, way: 0 });
  if (roll.index !== chosen) setRoll({ index: chosen, way: chosen > roll.index ? 1 : -1 });

  return (
    <div className={[styles.root, className].filter(Boolean).join(" ")} data-disabled={disabled || undefined}>
      <SelectRoot<string>
        value={current ?? null}
        onValueChange={next => {
          if (next === null || Array.isArray(next)) return;
          if (value === undefined) setInner(next);
          if (next !== current) onValueChange?.(next);
        }}
        open={open}
        onOpenChange={next => {
          setOpen(next);
          // Closing folds the list back into the trigger while it is still on screen. Started here, UI SDK waits for it.
          const node = list.current;
          if (!next && node) growSurface(node, trigger.current, false, [...node.querySelectorAll(PARTS)], grow.current);
        }}
        onOpenChangeComplete={next => { if (!next) endGrow(list.current, grow.current); }}
        onHighlight={next => setActive(next)}
        placeholder={placeholder}
        disabled={disabled}
        name={name}
        loop={false}
        virtualFocus
      >
        <SelectLabel className={styles.label}>{label}</SelectLabel>
        <SelectTrigger ref={node => { trigger.current = node; if (typeof ref === "function") ref(node); else if (ref) ref.current = node; }} className={styles.trigger}>
          <SelectValue className={styles.value}>
            {state => <span key={chosen} className={styles.shown} data-way={roll.way || undefined}>{state.placeholder ? placeholder : state.label}</span>}
          </SelectValue>
          <svg className={styles.chevron} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />
          </svg>
        </SelectTrigger>
        <SelectContent ref={list} className={styles.list} sideOffset={6} collisionPadding={8}>
          <span className={styles.glide} data-glide="" aria-hidden="true" />
          {groups.map(group => {
            const rows = group.items.map(option => (
              <SelectItem key={option.value} value={option.value} label={option.label} disabled={option.disabled} className={styles.option}>
                <span className={styles.text}>
                  <span className={styles.optionLabel}>{option.label}</span>
                  {option.description && <span className={styles.optionDescription}>{option.description}</span>}
                </span>
                <svg className={styles.check} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5.5 12.5 4.25 4.25L18.5 8" pathLength={1} />
                </svg>
              </SelectItem>
            ));
            if (!group.name) return rows;
            return (
              <SelectGroup key={group.name} className={styles.group}>
                <SelectGroupLabel className={styles.groupName}>{group.name}</SelectGroupLabel>
                {rows}
              </SelectGroup>
            );
          })}
        </SelectContent>
      </SelectRoot>
    </div>
  );
}
