import { Switch } from "@west/shared/ui/uilib/switch/switch";
import { TextField } from "@west/shared/ui/uilib/text-field/text-field";
import type { Settings as Values } from "@west/shared/core/types";
import { useState } from "react";
import { useWest } from "../lib/west";
import { Connect } from "../parts/Connect";
import { Data } from "../parts/Data";
import { SidekickSettings } from "../parts/SidekickSettings";
import { UpdateSettings } from "../parts/Update";
import { LanguageMenu } from "../parts/LanguageMenu";

export function Settings({ go }: { go: (screen: "today" | "mail" | "meetings") => void }) {
  const { state, t } = useWest();
  const { settings } = state;
  const [name, setName] = useState(settings.name);
  const set = (patch: Partial<Values>) => window.west.act({ type: "settings", patch });
  const keys = window.west.platform === "darwin" ? "⌥⇧W" : "Alt+Shift+W";
  return (
    <div className="page settings">
      <h1 className="words">{t("nav.settings")}</h1>
      <div className="settings-top">
      <LanguageMenu go={go} />
      <div className="words you">
        <TextField label={t("set.name")} value={name} onChange={event => setName(event.target.value)} onBlur={() => set({ name: name.trim() })} maxLength={60} autoComplete="given-name" />
        <Switch checked={settings.panelOpen} onCheckedChange={panelOpen => set({ panelOpen })}>{t("set.panel")}</Switch>
        <p className="quiet">{t("set.shortcut", { keys })}</p>
        <Switch checked={settings.openAtLogin} onCheckedChange={openAtLogin => set({ openAtLogin })}>{t("set.login")}</Switch>
      </div>
      </div>
      <section className="words"><h2>{t("ai.title")}</h2><Connect keys /></section>
      <SidekickSettings />
      <Data />
      <UpdateSettings />
    </div>
  );
}
