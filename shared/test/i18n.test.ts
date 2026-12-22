import { describe, expect, it } from "vitest";
import { DICTS, LANGUAGES, matchLanguage, translate, type Key } from "../src/i18n";

const names = (text: string) => [...new Set([...text.matchAll(/\{(\w+)/g)].map(m => m[1]))].sort();

describe("translations", () => {
  const keys = Object.keys(DICTS.en) as Key[];
  it.each(LANGUAGES.map(l => l.id))("%s has every line, with the same blanks", lang => {
    expect(Object.keys(DICTS[lang]).sort()).toEqual([...keys].sort());
    for (const key of keys) {
      expect(DICTS[lang][key].trim(), key).not.toBe("");
      expect(names(DICTS[lang][key]), key).toEqual(names(DICTS.en[key]));
    }
  });
  it("picks singular and plural", () => {
    expect(translate("en", "hello.drafts", { n: 1 })).toBe("1 reply is written and waiting for your OK.");
    expect(translate("en", "hello.drafts", { n: 3 })).toBe("3 replies are written and waiting for your OK.");
    expect(translate("de", "hello.drafts", { n: 1 })).toBe("1 Antwort ist fertig und wartet auf dein OK.");
  });
  it("translates places inside a line, and leaves people's words alone", () => {
    expect(translate("ja", "hello.nearly", { n: 10, place: "place.fuji" })).toBe("富士山まであと10ポイント。もうひとつで届くよ。");
    expect(translate("en", "hello.leftOut", { task: "fix {n} bugs $& place.fuji" })).toContain("fix {n} bugs $& place.fuji");
  });
  it("matches system locales", () => {
    expect(["pt-BR", "zh-Hans-CN", "fr-FR", "TR"].map(matchLanguage)).toEqual(["pt", "zh", "en", "tr"]);
  });
});
