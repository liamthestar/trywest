import { composeHello } from "@west/shared/core/hello";
import { levelFor } from "@west/shared/core/levels";
import { Scene } from "@west/shared/art/Scene";
import { West } from "@west/shared/art/West";
import { useCallback, useRef, useState, type CSSProperties } from "react";
import { useNow, useWest } from "../lib/west";
import { AddTask, TaskList, TaskRow } from "../parts/Tasks";

export function Today({ go }: { go: (screen: "mail" | "journey") => void }) {
  const { state, t } = useWest();
  const now = useNow();
  const [cheering, setCheering] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cheer = useCallback(() => {
    setCheering(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCheering(false), 1700);
  }, []);

  const hello = composeHello(state, now);
  const { place, next, into, span } = levelFor(state.points);
  const travelled = into / span;
  // The first task keeps its place while it is being celebrated.
  const [finishing, setFinishing] = useState<string | null>(null);
  const first = state.tasks.find(task => task.id === finishing) ?? hello.first;
  const replies = hello.news.key === "hello.drafts";

  return (
    <div className="today">
      <header className="sky" style={{ "--travelled": travelled } as CSSProperties}>
        <Scene place={place} />
        <button className="road" onClick={() => go("journey")} aria-label={t("journey.next", { n: span - into, place: `place.${next}` })}>
          <span className="road-next">{t(`place.${next}`)}</span>
        </button>
        <div className="speaker" data-flip={travelled > 0.45 || undefined}>
          <West size={122} mood={cheering ? "cheer" : hello.mood} outfit={state.settings.outfit} />
          <div className="bubble words" aria-live="polite">
            <h1>{t(hello.greeting.key as never, hello.greeting.values)}</h1>
            <p>{t(hello.news.key as never, hello.news.values)}</p>
            {replies && <button className="bubble-go" onClick={() => go("mail")}>{t("nav.mail")}</button>}
          </div>
        </div>
      </header>
      <div className="today-body words">
        <section>
          <AddTask />
          {first && (
            <div className="first">
              <h2>{t("today.first")}</h2>
              <ul><TaskRow key={first.id} task={first} big onDone={() => { cheer(); setFinishing(first.id); setTimeout(() => setFinishing(null), 1000); }} /></ul>
            </div>
          )}
          {state.tasks.some(task => task.id !== first?.id && task.doneAt === null) && <h2>{t("today.tasks")}</h2>}
          <TaskList except={first?.id} onDone={cheer} />
        </section>
        <aside>
          <figure className="quote">
            <blockquote lang="en">{hello.quote.text}</blockquote>
            <figcaption><b>{hello.quote.who}</b><span className="quiet">{hello.quote.from}</span></figcaption>
          </figure>
          {state.days.length > 0 && <p className="days">{t("today.days", { n: state.days.length })}</p>}
        </aside>
      </div>
    </div>
  );
}
