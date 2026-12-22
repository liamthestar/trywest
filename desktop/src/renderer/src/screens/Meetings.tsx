import { readCall, seatName } from "@west/shared/core/call";
import { planFor } from "@west/shared/core/plans";
import { Logo } from "@west/shared/art/Logo";
import { Press } from "@west/shared/ui/Press";
import { NumberStepper } from "@west/shared/ui/uilib/number-stepper/number-stepper";
import { Switch } from "@west/shared/ui/uilib/switch/switch";
import { Textarea } from "@west/shared/ui/uilib/textarea/textarea";
import { TextField } from "@west/shared/ui/uilib/text-field/text-field";
import type { NoteReview } from "@west/shared/core/types";
import { useEffect, useState } from "react";
import { useBuddy } from "../lib/buddy";
import { useRequest, useWest } from "../lib/west";
import { Icon } from "../parts/Icon";

export function Meetings({ unsorted, onLimit, seePlans }: { unsorted: string; onLimit: () => void; seePlans: () => void }) {
  const { state, t, explain } = useWest();
  const plan = planFor(state.plan);
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState(Math.min(30, plan.meetingMinutes));
  const [quiet, setQuiet] = useState({ mail: true, nudges: true, panel: true });
  const [helper, setHelper] = useState(false);
  const [link, setLink] = useState("");
  const [notes, setNotes] = useState(unsorted);
  useEffect(() => { if (unsorted) setNotes(unsorted); }, [unsorted]);
  const call = readCall(link), wrong = link.trim() !== "" && !call, { health } = state.settings;
  const { busy, problem, send } = useRequest();
  useEffect(() => { if (problem?.code === "limit") onLimit(); }, [problem, onLimit]);
  const { time, say } = useBuddy();
  const canSilence = window.west.platform !== "linux";

  return (
    <div className="page words">
      <section className="meet">
        <form onSubmit={event => { event.preventDefault(); window.west.act({ type: "meeting/start", title, minutes, quiet, helper, ...(call ? { link } : {}) }); setLink(""); }}>
          <h1>{t("meet.title")}</h1>
          <TextField label={t("meet.name")} value={title} onChange={event => setTitle(event.target.value)} maxLength={120} />
          {!health && (
            <div className="call">
              <TextField label={<>{t("call.link")} <span className="tag">{t("call.early")}</span></>} type="url" autoComplete="off" placeholder="meet.google.com/abc-defg-hij" value={link} onChange={event => setLink(event.target.value)} maxLength={2000} description={call ? undefined : t("call.hint")} error={wrong ? t("call.bad") : undefined} />
              {time && <p className="quiet">{t("buddy.left", { n: say(time.limit - time.used) })}{time.extra > 0 && <> · {t("buddy.extra", { n: say(time.extra) })}</>}</p>}
              {call && <p className="call-who"><Logo bare size={40} /><span>{t("call.who", { seat: seatName(state.settings.name) })}</span></p>}
            </div>
          )}
          <div className="limit">
            <span className="limit-label">{t("meet.limit")}</span>
            <NumberStepper label={t("meet.limit")} value={minutes} onValueChange={setMinutes} min={5} max={plan.meetingMinutes} step={5} />
            <span className="quiet">{t("meet.max", { n: plan.meetingMinutes, plan: plan.name })}</span>
            {state.plan !== "workaholic" && <button type="button" className="link" onClick={seePlans}>{t("plan.see")}</button>}
          </div>
          <Press type="submit" disabled={state.meeting !== null || wrong}>{t(state.meeting ? "meet.on" : call ? "call.start" : "meet.start")}</Press>
        </form>
        <fieldset className="quiet-list">
          <legend>{t("meet.quiet")}</legend>
          {(["mail", "nudges", "panel"] as const).map(key => <Switch key={key} checked={quiet[key]} onCheckedChange={on => setQuiet({ ...quiet, [key]: on })}>{t(`meet.quiet.${key}`)}</Switch>)}
          {canSilence && <button type="button" className="link with-icon" onClick={() => window.west.openFocusSettings()}>{t("meet.system")}<Icon name="open" size={15} /></button>}
          <div className="helper-switch"><Switch checked={helper} onCheckedChange={setHelper}>{t("meet.helper")}</Switch><p className="quiet">{t("meet.helperHint")}</p></div>
        </fieldset>
      </section>
      <section className="notes">
        <form onSubmit={async event => { event.preventDefault(); if (!notes.trim()) return; if (await send(() => window.west.reviewNotes(notes))) setNotes(""); }}>
          <Textarea label={<span className="h2">{t("notes.title")}</span>} description={t("notes.hint")} minRows={4} maxRows={12} value={notes} onChange={event => setNotes(event.target.value)} />
          <Press type="submit" loading={busy} disabled={!notes.trim()}>{t("notes.review")}</Press>
          {problem && problem.code !== "limit" && <p className="problem" role="alert">{explain(problem)}</p>}
        </form>
        {state.notes.map((note, i) => <Review key={note.id} note={note} open={i === 0} />)}
      </section>
    </div>
  );
}

function Review({ note, open }: { note: NoteReview; open: boolean }) {
  const { t, lang } = useWest();
  const list = (title: string, items: string[], kind: string) => items.length > 0 && <div className={`review-part ${kind}`}><h3>{title}</h3><ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul></div>;
  return (
    <details className="review" open={open}>
      <summary><b>{note.title}</b><span className="quiet">{new Intl.DateTimeFormat(lang, { day: "numeric", month: "short" }).format(note.createdAt)}</span></summary>
      <p>{note.summary}</p>
      {note.actions.length > 0 && (
        <div className="review-part mine">
          <h3>{t("notes.actions")}</h3>
          <ul>{note.actions.map((action, i) => (
            <li key={i}><span>{action.title}</span>{action.added ? <span className="tag">{t("notes.added")}</span> : <Press small look="plain" onClick={() => window.west.act({ type: "note/take", id: note.id, index: i })}>{t("notes.add")}</Press>}</li>
          ))}</ul>
        </div>
      )}
      <div className="review-rest">
        {list(t("notes.good"), note.good, "good")}
        {list(t("notes.decisions"), note.decisions, "decided")}
        {list(t("notes.unclear"), note.unclear, "unclear")}
      </div>
      <button className="link" onClick={() => window.west.act({ type: "note/remove", id: note.id })}>{t("notes.remove")}</button>
    </details>
  );
}
