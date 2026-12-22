import { Scene } from "@west/shared/art/Scene";
import { West } from "@west/shared/art/West";
import { levelFor, type PlaceId } from "@west/shared/core/levels";
import { PLANS } from "@west/shared/core/plans";
import { POINTS } from "@west/shared/core/state";
import type { Lang, Size } from "@west/shared/core/types";
import { compact, LANGUAGES, matchLanguage, translate, type Key, type Values } from "@west/shared/i18n/index";
import { flyPoints } from "@west/shared/ui/fly";
import { Press } from "@west/shared/ui/Press";
import { play } from "@west/shared/ui/sound";
import { Checkbox } from "@west/shared/ui/uilib/checkbox/checkbox";
import { Select } from "@west/shared/ui/uilib/select/select";
import { useEffect, useRef, useState } from "react";
import { LINES, type Line } from "./lines";

/** Turn on once the first installers are published on GitHub. */
const RELEASED = import.meta.env.VITE_RELEASED !== "no";
const DOWNLOAD = "https://github.com/liamthestar/trywest/releases/latest/download";

interface Words { lang: Lang; t: (key: Key, values?: Values) => string; line: (key: Line) => string }
const wordsFor = (lang: Lang): Words => ({ lang, t: (key, values) => translate(lang, key, values), line: key => LINES[lang][key] });

export function Page() {
  const [lang, setLang] = useState<Lang>("en");
  const [from, setFrom] = useState<PlaceId | null>(null);
  const place = LANGUAGES.find(l => l.id === lang)!.place;

  const travel = (next: Lang) => {
    if (next === lang) return;
    try { localStorage.setItem("lang", next); } catch { /* Private windows. */ }
    const root = document.documentElement;
    setFrom(place);
    root.dataset.words = "leaving";
    setTimeout(() => { setLang(next); root.lang = next; root.dataset.words = "arriving"; }, 200);
    setTimeout(() => { setFrom(null); delete root.dataset.words; }, 1500);
  };
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem("lang"); } catch { /* Private windows. */ }
    const mine = matchLanguage(saved ?? navigator.language);
    setLang(mine);
    document.documentElement.lang = mine;
  }, []);

  const w = wordsFor(lang), { t, line } = w;
  return (
    <>
      <header className="top">
        <a className="brand" href="#top"><West size={40} /><b>West</b></a>
        <div className="top-lang">
          <Select label={<span className="sr">{t("set.language")}</span>} value={lang} onValueChange={value => travel(value as Lang)} options={LANGUAGES.map(l => ({ value: l.id, label: l.name, description: t(`place.${l.place}`) }))} />
        </div>
      </header>
      <main id="top">
        <section className="hero">
          <div className="view" data-travelling={from ? true : undefined}>
            {from && from !== place && <div className="view-old"><Scene place={from} still /></div>}
            <div className="view-new" key={place}><Scene place={place} /></div>
            <div className="speaker">
              <West size={190} mood={from ? "cheer" : "happy"} />
              <p className="bubble words" key={lang}><b>{t("hello.morning")}</b>{t("hello.drafts", { n: 3 })}</p>
            </div>
          </div>
          <div className="hero-words words">
            <h1>{line("title")}</h1>
            <div><p>{line("sub")}</p><Get {...w} /></div>
          </div>
        </section>
        <Finish {...w} />
        <Reply {...w} />
        <Focus {...w} />
        <section className="plain words">
          <div><h2>{line("ai")}</h2><p>{line("aiText")}</p></div>
          <div><h2>{line("yours")}</h2><p>{line("yoursText")}</p></div>
        </section>
        <Plans {...w} />
      </main>
      <footer className="foot"><span>West</span><a href="https://github.com/liamthestar/trywest">GitHub</a></footer>
    </>
  );
}

function Get({ line }: Words) {
  if (!RELEASED) return <p className="soon">{line("soon")}</p>;
  return (
    <>
      <div className="get">
        <a className="press get-link" href={`${DOWNLOAD}/West-mac.dmg`}>{line("mac")}</a>
        <a className="press plain get-link" href={`${DOWNLOAD}/West-windows.exe`}>{line("windows")}</a>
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
  const [cheer, setCheer] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const points = START + DEMO.reduce((sum, task) => sum + (done.has(task.id) ? POINTS[task.size] : 0), 0);
  const { place, next, into, span } = levelFor(points);
  const finish = (id: string, size: Size, on: boolean) => {
    setDone(before => { const after = new Set(before); if (on) after.add(id); else after.delete(id); return after; });
    if (!on) return;
    play("pop");
    setCheer(true);
    setTimeout(() => setCheer(false), 1500);
    const row = list.current?.querySelector(`[data-id="${id}"]`);
    if (row) flyPoints(row, size === "big" ? 9 : size === "normal" ? 6 : 4);
  };
  return (
    <section className="finish">
      <div className="finish-words words"><h2>{line("try")}</h2><p>{line("tryText")}</p></div>
      <div className="finish-app">
        <div className="finish-view" key={place}><Scene place={place} /><West size={92} mood={cheer ? "cheer" : "happy"} outfit={place === "newyork" ? "none" : "scarf"} /></div>
        <div className="finish-body words">
          <div className="score" data-points>
            <i className="coin" /><strong className="num">{t("points", { n: points })}</strong>
            <span className="quiet num" aria-live="polite">{done.size === DEMO.length ? t("level.title", { place: `place.${place}` }) : t("journey.next", { n: span - into, place: `place.${next}` })}</span>
            <div className="score-bar"><i style={{ transform: `scaleX(${into / span})` }} /></div>
          </div>
          <ul ref={list}>
            {DEMO.map(({ id, size }) => (
              <li key={id} data-id={id} data-done={done.has(id) || undefined}>
                <Checkbox checked={done.has(id)} onCheckedChange={on => finish(id, size, on === true)} aria-label={t(done.has(id) ? "task.undo" : "task.finish", { task: line(id) })} />
                <span className="finish-title"><span>{line(id)}</span></span><b className="num">+{POINTS[size]}</b>
              </li>
            ))}
          </ul>
          {done.size === DEMO.length && <button className="link" onClick={() => setDone(new Set())}>{line("again")}</button>}
        </div>
      </div>
    </section>
  );
}

function Reply({ t, line }: Words) {
  const [sent, setSent] = useState(false);
  return (
    <section className="reply-part">
      <div className="mock words">
        <p className="mock-from"><b>Dana Ortiz</b></p>
        <p className="mock-letter">{line("mailSaid")}</p>
        <p className="mock-label">{t("mail.reply")}</p>
        <p className="mock-reply">{line("mailReply")}</p>
        <Press disabled={sent} onClick={() => setSent(true)}>{t(sent ? "mail.sent" : "mail.send")}</Press>
      </div>
      <div className="words"><h2>{t("mail.title")}</h2><p>{line("mail")}</p></div>
    </section>
  );
}

function Focus({ t, line }: Words) {
  const [left, setLeft] = useState(24 * 60 + 58);
  useEffect(() => {
    const timer = setInterval(() => setLeft(s => (s > 1 ? s - 1 : 1500)), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <section className="focus">
      <div className="focus-words words"><h2>{line("focus")}</h2><p>{line("focusText")}</p></div>
      <div className="focus-bar words">
        <div className="focus-line">
          <West size={62} mood="focus" outfit="headphones" />
          <b className="num" aria-hidden="true">{String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}</b>
          <div className="focus-track" aria-hidden="true"><i style={{ transform: `scaleX(${left / 1500})` }} /></div>
        </div>
        <p className="focus-said">{line("said")}</p>
        <p className="focus-say">{line("reply")}</p>
      </div>
    </section>
  );
}

function Plans({ t, line, lang }: Words) {
  const length = (minutes: number) => (minutes < 60 ? t("plan.min", { n: minutes }) : t("plan.hours", { n: minutes / 60 }));
  return (
    <section className="night" id="plans">
      <div className="night-body words">
        <h2>{line("plans")}</h2>
        <p>{line("plansText")}</p>
        <ol className="tiers">
          {PLANS.map(plan => (
            <li key={plan.id}>
              <h3>{plan.name}</h3>
              <p className="tier-for">{t(`plan.${plan.id}`)}</p>
              <p className="tier-price num"><b>${plan.price}</b> {t("plan.month")}</p>
              <ul>
                <li>{t("plan.tokens", { n: compact(lang, plan.tokens) })}</li>
                <li>{t("plan.meeting", { n: length(plan.meetingMinutes) })}</li>
                {plan.buddyHours > 0 && <li>{t("plan.buddy", { n: t("plan.hours", { n: plan.buddyHours }) })}</li>}
              </ul>
            </li>
          ))}
        </ol>
      </div>
      <div className="night-view"><Scene place="lisbon" night /></div>
    </section>
  );
}
