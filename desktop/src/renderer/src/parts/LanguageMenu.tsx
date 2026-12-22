import type { Settings } from "@west/shared/core/types";
import { CityMenu } from "@west/shared/ui/CityMenu";
import { useWest } from "../lib/west";
import { Icon } from "./Icon";

const LOOKS = ["light", "dark", "system"] as const;
const ROWS = ["today", "mail", "meetings"] as const;

/** Look and language, with the city you picked standing behind the menu. */
export function LanguageMenu({ go }: { go?: (screen: (typeof ROWS)[number]) => void }) {
  const { state: { settings }, t } = useWest();
  const set = (patch: Partial<Settings>) => window.west.act({ type: "settings", patch });
  return (
    <CityMenu
      lang={settings.lang} onLang={lang => set({ lang })}
      look={settings.theme} looks={LOOKS} onLook={theme => set({ theme })}
      rows={ROWS.map(id => ({ key: `nav.${id}`, icon: <Icon name={id} size={19} />, onClick: go && (() => go(id)) }))}
      t={t}
    />
  );
}
