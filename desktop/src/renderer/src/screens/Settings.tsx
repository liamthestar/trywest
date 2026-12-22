import { SegmentedControl } from "@west/shared/ui/uilib/segmented-control/segmented-control";
import { Switch } from "@west/shared/ui/uilib/switch/switch";
import { TextField } from "@west/shared/ui/uilib/text-field/text-field";
import type { Settings as Values } from "@west/shared/core/types";
import { useState } from "react";
import { useWest } from "../lib/west";
import { Connect } from "../parts/Connect";
import { Trip } from "../parts/Trip";

export function Settings() {
  const { state, t } = useWest();
  const { settings } = state;
  const [name, setName] = useState(settings.name);
  const set = (patch: Partial<Values>) => window.west.act({ type: "settings", patch });
  const keys = window.west.platform === "darwin" ? "⌥⇧W" : "Alt+Shift+W";
  return (
    <div className="page settings">
      <h1 className="words">{t("nav.settings")}</h1>
      <Trip />
      <section className="words you">
        <TextField label={t("set.name")} value={name} onChange={event => setName(event.target.value)} onBlur={() => set({ name: name.trim() })} maxLength={60} autoComplete="given-name" />
        <div><span className="limit-label">{t("set.theme")}</span><SegmentedControl label={t("set.theme")} value={settings.theme} onValueChange={theme => set({ theme })} options={(["system", "light", "dark"] as const).map(value => ({ value, label: t(`theme.${value}`) }))} /></div>
      </section>
      <section className="words switches">
        <Switch checked={settings.panelOpen} onCheckedChange={panelOpen => set({ panelOpen })}>{t("set.panel")}</Switch>
        <p className="quiet">{t("set.shortcut", { keys })}</p>
        <Switch checked={settings.openAtLogin} onCheckedChange={openAtLogin => set({ openAtLogin })}>{t("set.login")}</Switch>
      </section>
      <section className="words"><h2>{t("ai.title")}</h2><Connect keys /></section>
    </div>
  );
}
