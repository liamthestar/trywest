import { City } from "@west/shared/art/City";
import { Plans } from "@west/shared/ui/Plans";
import { Logo } from "@west/shared/art/Logo";
import { LEGAL_READY } from "@west/shared/core/owner";
import { levelFor, type PlaceId } from "@west/shared/core/levels";
import { POINTS } from "@west/shared/core/state";
import type { Lang, Size } from "@west/shared/core/types";
import { compact, LANGUAGES, matchLanguage, translate, type Key, type Values } from "@west/shared/i18n/index";
import { CityMenu } from "@west/shared/ui/CityMenu";
import { flyPoints } from "@west/shared/ui/fly";
import { Press } from "@west/shared/ui/Press";
import { play } from "@west/shared/ui/sound";
import { Checkbox } from "@west/shared/ui/uilib/checkbox/checkbox";
import { Popover } from "@west/shared/ui/uilib/popover/popover";
import { Progress } from "@west/shared/ui/uilib/progress/progress";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LegalLinks } from "./legal";
import { LINES, type Line } from "./lines";

/** Turn on once the first installers are published on GitHub. */
const RELEASED = import.meta.env.VITE_RELEASED !== "no";
/** The Worker sends these straight to the newest installer that is ready. */
const FILES = { mac: "/download/mac", windows: "/download/windows" } as const;
type System = keyof typeof FILES;
const systemOf = (agent: string, touch: number): System | null => (/Windows/.test(agent) ? "windows" : /Macintosh/.test(agent) && touch < 2 ? "mac" : null);

interface Words { lang: Lang; t: (key: Key, values?: Values) => string; line: (key: Line) => string }
const wordsFor = (lang: Lang): Words => ({ lang, t: (key, values) => translate(lang, key, values), line: key => LINES[lang][key] });

const LOOKS = ["light", "dark"] as const;
type Look = (typeof LOOKS)[number];
const icon = (d: string) => <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const ROWS = [
  { key: "nav.today", icon: icon("M4 12.5l5 5L20 7"), href: "#today" },
  { key: "nav.mail", icon: icon("M3 6h18v12H3zM3.5 7l8.5 6 8.5-6"), href: "#mail" },
  { key: "nav.meetings", icon: icon("M4 5h16v11h-9l-4 4v-4H4z"), href: "#meetings" },
] satisfies { key: Key; icon: ReactNode; href: string }[];

const store = {
  get: (key: string) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* Private windows. */ } },
};

export function Page() {
  const [lang, setLang] = useState<Lang>("en");
  const [look, setLook] = useState<Look>("light");
  const [system, setSystem] = useState<System | null>(null);
  const [cheer, setCheer] = useState(false);
  const place = LANGUAGES.find(l => l.id === lang)!.place;

  const speak = (next: Lang) => {
    if (next === lang) return;
    store.set("lang", next);
    const root = document.documentElement;
    root.dataset.words = "leaving";
    setCheer(true);
    setTimeout(() => { setLang(next); root.lang = next; root.dataset.words = "arriving"; }, 240);
    setTimeout(() => { delete root.dataset.words; }, 760);
    setTimeout(() => setCheer(false), 1900);
  };
  const paint = (next: Look) => { store.set("look", next); setLook(next); document.documentElement.dataset.theme = next; };
  useEffect(() => {
    setSystem(systemOf(navigator.userAgent, navigator.maxTouchPoints));
    const first = matchLanguage(store.get("lang") ?? navigator.language);
    if (first !== "en") { setLang(first); document.documentElement.lang = first; }
    setLook(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  const w = wordsFor(lang), { t, line } = w;
  // One click downloads the right file. A phone gets both buttons instead.
  const here = RELEASED && system ? FILES[system] : "#get";
  const menu = <CityMenu lang={lang} onLang={speak} look={look} looks={LOOKS} onLook={paint} rows={ROWS} t={t} />;
  return (
    <>
      <header className="top">
        <a className="brand" href="#top"><Logo size={27} /></a>
        <a className="top-get" href={here}>{line("download")}</a>
        <Popover placement="bottom-end" arrow={false} className="menu-pop" label={t("set.language")} content={menu}>
          <button className="top-lang"><span>{LANGUAGES.find(l => l.id === lang)!.name}</span>{icon("M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17")}</button>
        </Popover>
      </header>
      <main id="top">
        <section className="hero">
          <div className="hello">
            <Logo bare hop={cheer} size={72} />
            <p className="hello-says words"><b>{t("hello.morning")}</b> {t("hello.tasks", { n: 3 })}</p>
          </div>
          <div className="hero-words words"><h1>{line("title")}</h1><p>{line("sub")}</p><Get {...w} system={system} /></div>
          <City className="hero-city" place={place} span={92} />
        </section>
        <section className="shelf">
          <Finish {...w} />
          <Reply {...w} />
          <Focus {...w} />
          <article className="piece" id="talk">
            <div className="stage"><div className="menu-card">{menu}</div></div>
            <div className="words"><h2>{line("talk")}</h2><p>{line("talkText")}</p></div>
          </article>
        </section>
        <section className="plain words">
          <div><h2>{line("ai")}</h2><p>{line("aiText")}</p></div>
          <div><h2>{line("yours")}</h2><p>{line("yoursText")}</p></div>
        </section>
        <Pricing {...w} here={here} />
        <Ending {...w} place={place} system={system} />
      </main>
      <footer className="foot"><span>West</span>{LEGAL_READY ? <LegalLinks /> : <a href="/licenses.txt">Open source</a>}<a href="https://github.com/liamthestar/trywest">GitHub</a></footer>
    </>
  );
}

function Get({ line, system }: Words & { system: System | null }) {
  if (!RELEASED) return <p className="soon">{line("soon")}</p>;
  return (
    <>
      <div className="get">
        <a className={system === "windows" ? "get-link plain-link" : "get-link"} href={FILES.mac}>{line("mac")}</a>
        <a className={system === "windows" ? "get-link" : "get-link plain-link"} href={FILES.windows}>{line("windows")}</a>
      </div>
      {/* Goes away once the installers are signed. */}
      <details className="first">
        <summary>{line("first")}</summary>
        <p>{line("firstMac")}</p>
        <p>{line("firstWindows")}</p>
      </details>
    </>
  );
}

const DEMO: { id: "task1" | "task2" | "task3"; size: Size }[] = [{ id: "task1", size: "quick" }, { id: "task2", size: "normal" }, { id: "task3", size: "big" }];
const START = 25;

/** The app's own rules, live on the page. Finishing all three reaches Mount Fuji. */
function Finish({ t, line }: Words) {
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const list = useRef<HTMLUListElement>(null);
  const points = START + DEMO.reduce((sum, task) => sum + (done.has(task.id) ? POINTS[task.size] : 0), 0);
  const { place, next, into, span } = levelFor(points);
  const finish = (id: string, size: Size, on: boolean) => {
    setDone(before => { const after = new Set(before); if (on) after.add(id); else after.delete(id); return after; });
    if (!on) return;
    play("pop");
    const row = list.current?.querySelector(`[data-id="${id}"]`);
    if (row) flyPoints(row, size === "big" ? 9 : size === "normal" ? 6 : 4);
  };
  return (
    <article className="piece" id="today">
      <div className="stage">
        <div className="card finish">
          <div className="finish-view"><City place={place} span={78} /></div>
          <div className="finish-body words">
            <div className="score" data-points>
              <i className="coin" /><Progress value={into} max={span} label={t("points", { n: points })} valueText={`${t(`place.${next}`)} · ${span - into}`} />
            </div>
            <ul ref={list}>
              {DEMO.map(({ id, size }) => (
                <li key={id} data-id={id} data-done={done.has(id) || undefined}>
                  <Checkbox checked={done.has(id)} onCheckedChange={on => finish(id, size, on === true)} aria-label={t(done.has(id) ? "task.undo" : "task.finish", { task: line(id) })} />
                  <span className="finish-title"><span>{line(id)}</span></span><b className="num">+{POINTS[size]}</b>
                </li>
              ))}
            </ul>
            <p className="finish-end" aria-live="polite">{done.size === DEMO.length && <><b>{t("level.title", { place: `place.${place}` })}</b><button className="link" onClick={() => setDone(new Set())}>{line("again")}</button></>}</p>
          </div>
        </div>
      </div>
      <div className="words"><h2>{line("try")}</h2><p>{line("tryText")}</p></div>
    </article>
  );
}

function Reply({ t, line }: Words) {
  const [sent, setSent] = useState(false);
  return (
    <article className="piece" id="mail">
      <div className="stage">
        <div className="card mock words">
          <p className="mock-from"><b>Dana Ortiz</b></p>
          <p className="mock-letter">{line("mailSaid")}</p>
          <p className="mock-label">{t("mail.reply")}</p>
          <p className="mock-reply">{line("mailReply")}</p>
          <Press disabled={sent} onClick={() => setSent(true)}>{t(sent ? "mail.sent" : "mail.send")}</Press>
        </div>
      </div>
      <div className="words"><h2>{t("mail.title")}</h2><p>{line("mail")}</p></div>
    </article>
  );
}

function Focus({ t, line }: Words) {
  const [left, setLeft] = useState(24 * 60 + 58);
  useEffect(() => {
    const timer = setInterval(() => setLeft(s => (s > 1 ? s - 1 : 1500)), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <article className="piece" id="meetings">
      <div className="stage">
        <div className="card focus-bar words">
          <div className="focus-line">
            <Logo bare size={38} />
            <b className="num" aria-hidden="true">{String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}</b>
            <div className="focus-track" aria-hidden="true"><i style={{ transform: `scaleX(${left / 1500})` }} /></div>
          </div>
          <p className="focus-said">{line("said")}</p>
          <p className="focus-say">{line("reply")}</p>
        </div>
      </div>
      <div className="words"><h2>{line("focus")}</h2><p>{line("focusText")}</p></div>
    </article>
  );
}

function Pricing({ t, line, lang, here }: Words & { here: string }) {
  return (
    <section className="pricing" id="plans">
      <div className="words">
        <h2>{line("plans")}</h2>
        <p>{line("plansText")}</p>
        <Plans lang={lang} t={t} best="busy" action={(plan, best) => <a className={best ? "get-link" : "get-link plain-link"} href={here}>{line(plan.price ? "startFree" : "download")}</a>} />
      </div>
    </section>
  );
}

function Ending({ place, system, ...words }: Words & { place: PlaceId; system: System | null }) {
  return (
    <section className="night after-dark" id="get">
      <div className="night-body words">
        <h2>{words.line("getTitle")}</h2>
        <p>{words.line("getText")}</p>
        <Get {...words} system={system} />
      </div>
      <City className="night-city" place={place} span={96} night />
    </section>
  );
}
