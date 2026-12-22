import type { PlaceId } from "../core/levels";
import type { Lang } from "../core/types";
import { de } from "./de";
import { en } from "./en";
import { es } from "./es";
import { ja } from "./ja";
import { pt } from "./pt";
import { tr } from "./tr";
import { zh } from "./zh";

export type Key = keyof typeof en;
export type Dict = Record<Key, string>;

export const DICTS: Record<Lang, Dict> = { en, de, es, pt, tr, ja, zh };

/** Each language has a place to travel to. */
export const LANGUAGES: readonly { id: Lang; name: string; place: PlaceId }[] = [
  { id: "en", name: "English", place: "newyork" },
  { id: "de", name: "Deutsch", place: "berlin" },
  { id: "es", name: "Español", place: "madrid" },
  { id: "pt", name: "Português", place: "lisbon" },
  { id: "tr", name: "Türkçe", place: "istanbul" },
  { id: "ja", name: "日本語", place: "fuji" },
  { id: "zh", name: "简体中文", place: "shanghai" },
];

export type Values = Record<string, string | number>;

/**
 * Fills `{name}` with a value and `{n|one|many}` with the form that fits the number.
 * A value that is itself a key, such as a place, is translated first.
 */
export function translate(lang: Lang, key: Key, values: Values = {}): string {
  const dict = DICTS[lang];
  const plural = new Intl.PluralRules(lang);
  const number = new Intl.NumberFormat(lang);
  return dict[key].replace(/\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g, (whole, name: string, one?: string, many?: string) => {
    const value = values[name];
    if (value === undefined) return whole;
    if (one !== undefined) return plural.select(Number(value)) === "one" ? one : many!;
    if (typeof value === "number") return number.format(value);
    return /^(place|outfit|sound)\./.test(value) && value in dict ? dict[value as Key] : value;
  });
}

/** 1500000 becomes "1.5M", in the way each language writes it. */
export const compact = (lang: Lang, n: number) => new Intl.NumberFormat(lang, { notation: "compact", maximumFractionDigits: 1 }).format(n);

/** The best match for a system locale such as "pt-BR". */
export const matchLanguage = (locale: string): Lang => LANGUAGES.find(l => locale.toLowerCase().startsWith(l.id))?.id ?? "en";
