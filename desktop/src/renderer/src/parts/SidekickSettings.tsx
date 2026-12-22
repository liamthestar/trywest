import type { Mood, Settings } from "@west/shared/core/types";
import { SegmentedControl } from "@west/shared/ui/uilib/segmented-control/segmented-control";
import { Switch } from "@west/shared/ui/uilib/switch/switch";
import { useWest } from "../lib/west";
import { AI_NAMES } from "./Connect";

const MOODS: readonly Mood[] = ["kind", "passive", "brutal"];

/** How West behaves when you talk to him, and what that sends out. */
export function SidekickSettings() {
  const { state, t } = useWest();
  const { settings } = state;
  const set = (patch: Partial<Settings>) => window.west.act({ type: "settings", patch });
  // Only an API key can be handed a picture. The companies' own apps leave the looking to West's AI.
  const looks = settings.provider.endsWith("-key") ? AI_NAMES[settings.provider] : t("ai.west");
  return (
    <section className="words sidekick-set">
      <h2>{t("side.title")}</h2>
      <p>{t("side.text", { keys: window.west.platform === "darwin" ? "⌃⌥W" : "Ctrl+Alt+W" })}</p>
      <Switch checked={settings.sidekick} onCheckedChange={sidekick => set({ sidekick })}>{t("side.on")}</Switch>
      <Switch checked={settings.voice} onCheckedChange={voice => set({ voice })}>{t("side.voice")}</Switch>
      <p>{t("side.mood")}</p>
      <SegmentedControl label={t("side.mood")} value={settings.mood} onValueChange={mood => set({ mood })} options={MOODS.map(mood => ({ value: mood, label: t(`side.${mood}`) }))} />
      <p className="quiet small-print">{t("side.private", { name: looks })}</p>
    </section>
  );
}
