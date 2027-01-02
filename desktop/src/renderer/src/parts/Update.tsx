import { Press } from "@west/shared/ui/Press";
import { Switch } from "@west/shared/ui/uilib/switch/switch";
import { useEffect, useState } from "react";
import type { UpdateState } from "../../../bridge";
import { useWest } from "../lib/west";
import { Icon } from "./Icon";

function useUpdate(): UpdateState | null {
  const [update, setUpdate] = useState<UpdateState | null>(null);
  useEffect(() => { void window.west.update().then(setUpdate); return window.west.onUpdate(setUpdate); }, []);
  return update;
}

const onMac = () => window.west.platform === "darwin";

/** One click from the sidebar, once a new version waits. */
export function UpdateNow() {
  const { state, t } = useWest(), update = useUpdate();
  if (update?.status !== "ready" || state.meeting) return null;
  return <button className="round update-now" title={t("update.restart")} aria-label={t("update.restart")} onClick={() => window.west.installUpdate()}><Icon name="down" size={20} /></button>;
}

/** The same in the menu, with what to expect. */
export function UpdateReady() {
  const { state, t } = useWest(), update = useUpdate();
  // Never in the middle of a meeting.
  if (update?.status !== "ready" || state.meeting) return null;
  return (
    <section className="update-ready" aria-live="polite">
      <p><b>{t("update.ready", { v: update.next! })}</b></p>
      {onMac() && <p className="quiet">{t("update.mac")}</p>}
      <Press small wide onClick={() => window.west.installUpdate()}>{t("update.restart")}</Press>
    </section>
  );
}

/** The version, and whether West looks for new ones by itself. */
export function UpdateSettings() {
  const { state, t } = useWest(), update = useUpdate();
  const [checked, setChecked] = useState(false), [busy, setBusy] = useState(false);
  if (!update) return null;
  const { status, next } = update;
  const words = status === "none" ? checked && t("update.none") : status === "failed" ? checked && t("update.failed") : t(`update.${status}`, { v: next! });
  return (
    <section className="words update">
      <h2>{t("update.version", { v: update.version })}</h2>
      <Switch checked={state.settings.autoUpdate} onCheckedChange={autoUpdate => window.west.act({ type: "settings", patch: { autoUpdate } })}>{t("update.auto")}</Switch>
      <div className="row">
        {status === "ready" ? <Press small disabled={state.meeting !== null} onClick={() => window.west.installUpdate()}>{t("update.restart")}</Press>
          : status === "manual" ? <Press small onClick={() => window.west.getUpdate()}>{t("update.get")}</Press>
          : <Press small look="plain" loading={busy || status === "loading"} onClick={async () => { setBusy(true); await window.west.checkUpdate(); setChecked(true); setBusy(false); }}>{t("update.check")}</Press>}
        <p className="quiet" role="status">{words}</p>
      </div>
      {status === "ready" && onMac() && <p className="quiet">{t("update.mac")}</p>}
    </section>
  );
}
