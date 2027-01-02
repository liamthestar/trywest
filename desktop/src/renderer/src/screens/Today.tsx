import { firstMove } from "@west/shared/core/hello";
import { useState } from "react";
import { useNow, useWest } from "../lib/west";
import { AddTask, TaskList, TaskRow } from "../parts/Tasks";

/** Your tasks, with the one to start with on top. */
export function Today() {
  const { state, t } = useWest();
  const now = useNow();
  // The first task keeps its place while it is being celebrated.
  const [finishing, setFinishing] = useState<string | null>(null);
  const first = state.tasks.find(task => task.id === finishing) ?? firstMove(state, now);
  return (
    <div className="page today words">
      <h1>{t("nav.today")}</h1>
      <section>
        <AddTask />
        {first && (
          <div className="first">
            <h2>{t("today.first")}</h2>
            <ul><TaskRow key={first.id} task={first} big onDone={() => { setFinishing(first.id); setTimeout(() => setFinishing(null), 1000); }} /></ul>
          </div>
        )}
        {state.tasks.some(task => task.id !== first?.id && task.doneAt === null) && <h2>{t("today.tasks")}</h2>}
        <TaskList except={first?.id} />
      </section>
    </div>
  );
}
