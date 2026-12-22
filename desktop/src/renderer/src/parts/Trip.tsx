import { West } from "@west/shared/art/West";
import { Scene } from "@west/shared/art/Scene";
import { LANGUAGES } from "@west/shared/i18n/index";
import { Select } from "@west/shared/ui/uilib/select/select";
import { useEffect, useRef, useState } from "react";
import { useWest } from "../lib/west";

/** Changing language is a trip: the view travels west and West rides along. */
export function Trip() {
  const { state, t } = useWest();
  const lang = state.settings.lang;
  const place = LANGUAGES.find(l => l.id === lang)!.place;
  const [from, setFrom] = useState<typeof place | null>(null);
  const last = useRef(place);
  useEffect(() => {
    if (last.current === place) return;
    setFrom(last.current);
    last.current = place;
    const timer = setTimeout(() => setFrom(null), 1300);
    return () => clearTimeout(timer);
  }, [place]);
  const travelling = from !== null && from !== place;
  return (
    <div className="trip">
      <div className="trip-view" data-travelling={travelling || undefined}>
        {travelling && <div className="trip-old"><Scene place={from} still /></div>}
        <div className="trip-new" key={place}><Scene place={place} /></div>
        <West className="trip-west" size={64} outfit={state.settings.outfit} mood={travelling ? "cheer" : "happy"} />
      </div>
      <div className="trip-pick">
        <Select label={t("set.language")} value={lang} onValueChange={value => window.west.act({ type: "settings", patch: { lang: value as typeof lang } })} options={LANGUAGES.map(l => ({ value: l.id, label: l.name, description: t(`place.${l.place}`) }))} />
      </div>
    </div>
  );
}
