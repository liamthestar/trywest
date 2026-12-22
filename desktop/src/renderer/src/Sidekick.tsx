import { Logo } from "@west/shared/art/Logo";
import { Press } from "@west/shared/ui/Press";
import { useEffect, useRef, useState } from "react";
import { useMicrophone, useSidekick, useTalking } from "./lib/sidekick";
import { useWest } from "./lib/west";
import { Icon } from "./parts/Icon";

/** West at the left edge. Click him to talk, or call him to keep talking. */
export function Sidekick() {
  const { state, lang, t, explain } = useWest();
  const side = useSidekick();
  const box = useRef<HTMLElement>(null), meter = useRef<HTMLElement>(null);
  const [words, setWords] = useState("");
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const [copied, setCopied] = useState(-1);
  useMicrophone(side?.status === "listening" ? side.turn : null, level => meter.current?.style.setProperty("--level", String(level)));
  useTalking(side, lang, state.settings.voice);
  useEffect(() => { setAdded(new Set()); setCopied(-1); }, [side?.turn]);
  const current = useRef<HTMLLIElement>(null);
  useEffect(() => { current.current?.scrollIntoView({ block: "nearest" }); }, [side?.step]);
  const ready = side !== null;
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(() => { if (box.current) window.west.resizeSidekick(box.current.offsetWidth + 16, box.current.offsetHeight + 16); });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [ready, side?.open]);
  if (!side) return null;
  const { status, call, answer, step, problem, said } = side, act = window.west.sidekickDo;

  if (!side.open) return (
    <main className="kick-pill" ref={box}>
      <button className="kick-west" title={t("side.talk")} aria-label={t("side.talk")} onClick={() => act("talk")}><Logo bare size={28} /></button>
      <button className="tool kick-call" title={t("side.call")} aria-label={t("side.call")} onClick={() => act("call")}><Icon name="phone" size={17} /></button>
    </main>
  );
  const allow = problem?.code === "mic" || problem?.code === "screen";
  return (
    <main className="kick words" ref={box}>
      <header>
        <Logo bare hop={status === "thinking"} size={28} />
        <p role="status">{status === "listening" ? t("side.listening") : status === "thinking" ? t("side.thinking") : call ? t("side.inCall") : t("side.title")}</p>
        {status === "listening" && <i className="kick-level" ref={meter} aria-hidden="true"><b /><b /><b /></i>}
        <button className="tool" title={t("side.close")} aria-label={t("side.close")} onClick={() => act("close")}><Icon name="close" size={17} /></button>
      </header>
      <div className="kick-body">
        {said && <p className="kick-said">{said}</p>}
        {problem && <div className="problem" role="alert">{explain(problem)}{allow && window.west.platform !== "linux" && <button className="link" onClick={() => act("allow")}>{t("side.allow")}</button>}</div>}
        {answer && (
          <div className="kick-answer" aria-live="polite">
            <p>{answer.say}</p>
            {answer.points.length > 0 && (
              <ol>{answer.points.map((point, i) => (
                <li key={i} ref={i === step ? current : undefined} data-now={(status === "talking" && i === step) || undefined} data-later={(status === "talking" && i > step) || undefined}>
                  <b>{point.label || point.say}</b>
                  {point.label && <p>{point.say}</p>}
                  {point.fix && <div className="kick-fix"><code>{point.fix}</code><button className="tool" title={t("mail.copy")} aria-label={t("mail.copy")} onClick={() => { void navigator.clipboard.writeText(point.fix); setCopied(i); }}><Icon name={copied === i ? "today" : "copy"} size={15} /></button></div>}
                </li>
              ))}</ol>
            )}
            {answer.tasks.length > 0 && <ul className="kick-tasks">{answer.tasks.map(task => <li key={task.title}><span>{task.title}</span>{added.has(task.title) ? <span className="tag">{t("notes.added")}</span> : <Press small look="plain" onClick={() => { window.west.act({ type: "task/add", title: task.title, size: task.size }); setAdded(before => new Set(before).add(task.title)); }}>{t("notes.add")}</Press>}</li>)}</ul>}
            {side.inChat && <Press small look="plain" onClick={() => window.west.openMain("chat")}>{t("side.inChat")}</Press>}
          </div>
        )}
      </div>
      <form onSubmit={event => { event.preventDefault(); if (!words.trim()) return; window.west.sidekickSaid(words); setWords(""); }}>
        <input value={words} onChange={event => setWords(event.target.value)} placeholder={t("side.type")} aria-label={t("side.type")} maxLength={2000} disabled={status === "thinking"} />
        <button type="button" className="kick-button" data-on={status === "listening" || undefined} title={t(status === "off" ? "side.talk" : status === "listening" ? "chat.send" : "side.stop")} aria-label={t(status === "off" ? "side.talk" : status === "listening" ? "chat.send" : "side.stop")} onClick={() => act(status === "off" || status === "listening" ? "talk" : "stop")}><Icon name={status === "off" || status === "listening" ? "mic" : "stop"} size={18} /></button>
        <button type="button" className="kick-button" data-call={call || undefined} title={t(call ? "side.hang" : "side.call")} aria-label={t(call ? "side.hang" : "side.call")} onClick={() => act("call")}><Icon name="phone" size={18} /></button>
      </form>
    </main>
  );
}
