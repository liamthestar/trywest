import { Switch } from "@west/shared/ui/uilib/switch/switch";
import { TextField } from "@west/shared/ui/uilib/text-field/text-field";
import { SegmentedControl } from "@west/shared/ui/uilib/segmented-control/segmented-control";
import { play } from "@west/shared/ui/sound";
import type { Settings as Values, SoundId } from "@west/shared/core/types";
import { useState } from "react";
import { useWest } from "../lib/west";
import { Connect } from "../parts/Connect";
import { Data } from "../parts/Data";
import { UpdateSettings } from "../parts/Update";
import { LanguageMenu } from "../parts/LanguageMenu";

const SOUNDS: SoundId[] = ["off", "pop", "marimba", "bell"];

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
        <div className="sound-pick"><span>{t("set.sound")}</span><SegmentedControl label={t("set.sound")} size="sm" value={settings.sound} onValueChange={sound => { set({ sound }); play(sound); }} options={SOUNDS.map(value => ({ value, label: t(`sound.${value}`) }))} /></div>
      </div>
      </div>
      <section className="words"><h2>{t("ai.title")}</h2><Connect keys /></section>
      <Data />
      <UpdateSettings />
    </div>
  );
}
