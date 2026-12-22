import { Logo } from "@west/shared/art/Logo";
import { Press } from "@west/shared/ui/Press";
import { useEffect, useRef, useState } from "react";
import { useNow, useRequest, useWest } from "./lib/west";
import { useListening } from "./lib/listen";
import { Icon } from "./parts/Icon";

const clock = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000)), hours = Math.floor(seconds / 3600);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${hours ? `${hours}:` : ""}${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
};

/** Stays at the bottom of the screen during a meeting. */
export function Bar() {
  useListening();
  const { state, t, explain } = useWest();
  const now = useNow(500);
  const box = useRef<HTMLElement>(null);
  const [said, setSaid] = useState("");
  const [replies, setReplies] = useState<string[]>([]);
  const { busy, problem, send } = useRequest();
  useEffect(() => {
    const watch = new ResizeObserver(() => { if (box.current) window.west.resizeBar(box.current.offsetHeight + 24); });
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  const { meeting } = state;
  if (!meeting) return null;
  const { call } = meeting;
  // Suggestions work from what was heard last when nothing is typed.
  const words = said.trim() || (call?.heard.slice(-1200) ?? "");
  const left = meeting.endsAt - now, soon = left <= 5 * 60_000;
  return (
    <main className="bar words" ref={box} data-soon={soon || undefined}>
      <div className="bar-line">
        <Logo bare size={34} />
        <div className="bar-time"><b className="num">{clock(left)}</b><span>{meeting.title || t("bar.left")}</span></div>
        <div className="bar-track" aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0, left / (meeting.endsAt - meeting.startedAt))})` }} /></div>
        <button className="tool" aria-pressed={meeting.helper} title={t(meeting.helper ? "bar.hide" : "bar.show")} aria-label={t(meeting.helper ? "bar.hide" : "bar.show")} onClick={() => window.west.act({ type: "meeting/set", patch: { helper: !meeting.helper } })}><Icon name="talk" /></button>
        <Press small look="plain" onClick={() => window.west.act({ type: "meeting/extend", minutes: 10 })}>{t("bar.more")}</Press>
        <Press small onClick={() => { window.west.act({ type: "meeting/end" }); window.west.openMain("meetings"); }}>{t("bar.end")}</Press>
      </div>
      {call && (
        <div className="bar-call" role="status">
          <i data-on={call.status === "on" || undefined} /><b>{t(`call.${call.status}`)}</b>
          {call.heard && call.status === "on" && <span><bdi>{call.heard.slice(-160)}</bdi></span>}
          {(call.status === "asking" || call.status === "on") && <button className="link" onClick={() => window.west.showSeat()}>{t("call.show")}</button>}
        </div>
      )}
      {meeting.helper && (
        <form className="bar-helper" onSubmit={async event => { event.preventDefault(); if (!words) return; const next = await send(() => window.west.suggest(words)); if (next) { setReplies(next); setSaid(""); } }}>
          <div className="bar-say"><input value={said} onChange={event => setSaid(event.target.value)} placeholder={t("bar.said")} aria-label={t("bar.said")} /><Press small type="submit" loading={busy} disabled={!words}>{t("bar.suggest")}</Press></div>
          {problem && <p className="problem" role="alert">{explain(problem)}</p>}
          {replies.length > 0 && <ul aria-live="polite">{replies.map(reply => <li key={reply}><p>{reply}</p><button type="button" className="tool" title={t("mail.copy")} aria-label={t("mail.copy")} onClick={() => void navigator.clipboard.writeText(reply)}><Icon name="copy" size={17} /></button></li>)}</ul>}
        </form>
      )}
    </main>
  );
}
