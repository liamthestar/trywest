import type { ReactNode } from "react";
import { City } from "../art/City";
import type { Lang } from "../core/types";
import { LANGUAGES, type Key } from "../i18n/index";
import { TextMorph } from "./uilib/motion";
import { SegmentedControl } from "./uilib/segmented-control/segmented-control";
import { Select } from "./uilib/select/select";
import "./city-menu.css";

const glyph = (d: ReactNode) => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const LOOKS = {
  light: glyph(<><circle cx="12" cy="12" r="4" /><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1" /></>),
  dark: glyph(<path d="M20 14.2A8.2 8.2 0 019.8 4a8.2 8.2 0 1010.2 10.2z" />),
  system: glyph(<path d="M3.5 5h17v11h-17zM9 20h6M12 16v4" />),
};
export type Look = keyof typeof LOOKS;

export interface MenuRow { key: Key; icon: ReactNode; onClick?: () => void; href?: string }

interface Props<L extends Look> {
  lang: Lang;
  onLang: (lang: Lang) => void;
  look: L;
  looks: readonly L[];
  onLook: (look: L) => void;
  rows: MenuRow[];
  t: (key: Key) => string;
}

/** The menu that shows where you are: a city stands behind its first rows and changes with the language. */
export function CityMenu<L extends Look>({ lang, onLang, look, looks, onLook, rows, t }: Props<L>) {
  const place = LANGUAGES.find(l => l.id === lang)!.place;
  return (
    <div className="city-menu">
      <div className="city-menu-top">
        <City place={place} span={62} />
        <ul>
          {rows.map(({ key, icon, onClick, href }) => {
            const inside = <>{icon}<TextMorph text={t(key)} /></>;
            return <li key={key}>{href ? <a href={href}>{inside}</a> : onClick ? <button type="button" onClick={onClick}>{inside}</button> : <span>{inside}</span>}</li>;
          })}
        </ul>
      </div>
      <div className="city-menu-row">
        <TextMorph text={t("set.theme")} />
        <SegmentedControl label={t("set.theme")} value={look} onValueChange={onLook} options={looks.map(value => ({ value, label: <span title={t(`theme.${value}`)}>{LOOKS[value]}<span className="sr">{t(`theme.${value}`)}</span></span> }))} />
      </div>
      <div className="city-menu-row">
        <TextMorph text={t("set.language")} />
        <div className="city-menu-lang">
          <Select label={<span className="sr">{t("set.language")}</span>} value={lang} onValueChange={value => onLang(value as Lang)} options={LANGUAGES.map(l => ({ value: l.id, label: l.name }))} />
        </div>
      </div>
    </div>
  );
}
