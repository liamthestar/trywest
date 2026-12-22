import { doneToday, openTasks } from "@west/shared/core/hello";
import { POINTS } from "@west/shared/core/state";
import type { Size, Task } from "@west/shared/core/types";
import { Checkbox } from "@west/shared/ui/uilib/checkbox/checkbox";
import { SegmentedControl } from "@west/shared/ui/uilib/segmented-control/segmented-control";
import { Press } from "@west/shared/ui/Press";
import { useRef, useState } from "react";
import { flyPoints } from "@west/shared/ui/fly";
import { play } from "@west/shared/ui/sound";
import { useNow, useWest } from "../lib/west";
import { Icon } from "./Icon";

/** How long a finished task stays in place before it leaves the list. */
const LINGER = 900;

export function TaskRow({ task, big, onDone }: { task: Task; big?: boolean; onDone?: () => void }) {
  const { state, t } = useWest();
  const row = useRef<HTMLLIElement>(null);
  const done = task.doneAt !== null;
  const forTomorrow = state.tomorrow?.taskId === task.id;
  const toggle = () => {
    if (!done) {
      play(state.settings.sound);
      flyPoints(row.current!.querySelector("[role=checkbox]")!, POINTS[task.size] === 5 ? 5 : POINTS[task.size] === 10 ? 8 : 12);
      onDone?.();
    }
    window.west.act({ type: "task/toggle", id: task.id });
  };
  return (
    <li ref={row} className={`task${big ? " big" : ""}`} data-done={done || undefined}>
      <Checkbox checked={done} onCheckedChange={toggle} aria-label={t(done ? "task.undo" : "task.finish", { task: task.title })} />
      <span className="task-title"><span>{task.title}</span>{task.source !== "you" && <small className="quiet">{t(`task.from.${task.source}`)}</small>}</span>
      <span className="task-points num">+{POINTS[task.size]}</span>
      <span className="task-tools">
        {!done && (
          <button className="tool" data-on={forTomorrow || undefined} aria-pressed={forTomorrow} title={t(forTomorrow ? "today.tomorrowSet" : "today.tomorrow")} aria-label={t("today.tomorrow")} onClick={() => window.west.act({ type: "task/tomorrow", id: forTomorrow ? null : task.id })}>
            <Icon name="moon" size={17} />
          </button>
        )}
        <button className="tool" title={t("task.remove", { task: "" }).replace(/[:：]\s*$/, "")} aria-label={t("task.remove", { task: task.title })} onClick={() => window.west.act({ type: "task/remove", id: task.id })}><Icon name="close" size={17} /></button>
      </span>
    </li>
  );
}

/** Open tasks, with just-finished ones held in place long enough to enjoy. */
export function TaskList({ except, onDone }: { except?: string; onDone?: () => void }) {
  const { state, t } = useWest();
  const now = useNow();
  const [holding, setHolding] = useState<ReadonlySet<string>>(new Set());
  const hold = (id: string) => {
    setHolding(old => new Set(old).add(id));
    setTimeout(() => setHolding(old => { const next = new Set(old); next.delete(id); return next; }), LINGER);
    onDone?.();
  };
  const open = state.tasks.filter(task => task.id !== except && (task.doneAt === null || holding.has(task.id)));
  const done = doneToday(state, now).filter(task => !holding.has(task.id));
  return (
    <>
      {open.length > 0 && <ul className="tasks">{open.map(task => <TaskRow key={task.id} task={task} onDone={() => hold(task.id)} />)}</ul>}
      {open.length === 0 && openTasks(state).length === 0 && <p className="tasks-clear quiet">{t("today.empty")}</p>}
      {done.length > 0 && (
        <details className="done-list">
          <summary>{t("today.done")} <span className="num">{done.length}</span></summary>
          <ul className="tasks">{done.map(task => <TaskRow key={task.id} task={task} />)}</ul>
        </details>
      )}
    </>
  );
}

export function AddTask({ compact }: { compact?: boolean }) {
  const { t } = useWest();
  const [title, setTitle] = useState("");
  const [size, setSize] = useState<Size>("normal");
  return (
    <form
      className={`add${compact ? " compact" : ""}`}
      onSubmit={event => {
        event.preventDefault();
        if (!title.trim()) return;
        window.west.act({ type: "task/add", title, size });
        setTitle("");
      }}
    >
      <input value={title} onChange={event => setTitle(event.target.value)} placeholder={t("today.add")} aria-label={t("today.add")} maxLength={300} />
      <SegmentedControl label={t("size.label")} size="sm" value={size} onValueChange={setSize} options={(["quick", "normal", "big"] as const).map(value => ({ value, label: t(`size.${value}`) }))} />
      <Press type="submit" small aria-label={t("today.addButton")}>{compact ? <Icon name="plus" size={16} /> : t("today.addButton")}</Press>
    </form>
  );
}
