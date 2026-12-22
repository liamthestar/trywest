import { firstMove } from "@west/shared/core/hello";
import { West } from "@west/shared/art/West";
import { useState } from "react";
import { useNow, useWest } from "./lib/west";
import { Icon } from "./parts/Icon";
import { Points } from "./parts/Points";
import { AddTask, TaskList } from "./parts/Tasks";

/** The list that stays beside your work. */
export function Panel() {
  const { state, t } = useWest();
  const now = useNow();
  const [cheering, setCheering] = useState(false);
  const first = firstMove(state, now);
  const waiting = state.drafts.filter(draft => draft.status === "waiting").length;
  return (
    <div className="panel words">
      <header>
        <West size={46} mood={cheering ? "cheer" : "happy"} outfit={state.settings.outfit} />
        <Points />
        <button className="tool" title={t("panel.hide")} aria-label={t("panel.hide")} onClick={() => window.west.act({ type: "settings", patch: { panelOpen: false } })}><Icon name="close" size={18} /></button>
      </header>
      <div className="panel-body">
        {first && <p className="panel-first"><span>{t("today.first")}</span><b>{first.title}</b></p>}
        <TaskList onDone={() => { setCheering(true); setTimeout(() => setCheering(false), 1600); }} />
      </div>
      <footer>
        <AddTask compact />
        <div className="panel-links">
          {waiting > 0 && <button onClick={() => window.west.openMain("mail")}><Icon name="mail" size={17} />{t("nudge.drafts", { n: waiting })}</button>}
          <button onClick={() => window.west.openMain("today")}><Icon name="open" size={16} />{t("panel.open")}</button>
        </div>
      </footer>
    </div>
  );
}
