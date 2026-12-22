import type { Draft } from "@west/shared/core/types";
import { West } from "@west/shared/art/West";
import { Press } from "@west/shared/ui/Press";
import { Textarea } from "@west/shared/ui/uilib/textarea/textarea";
import { toast } from "@west/shared/ui/uilib/toast/toast";
import { useEffect, useState } from "react";
import type { Connections } from "../../../bridge";
import { useRequest, useWest } from "../lib/west";

const GAP = /\[[^\]\n]{1,80}\]/;

export function Mail({ onLimit }: { onLimit: () => void }) {
  const { state, t, explain } = useWest();
  const [gmail, setGmail] = useState<Connections["gmail"] | null>(null);
  const [pasting, setPasting] = useState(false);
  const [email, setEmail] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const [job, setJob] = useState<"check" | "draft" | "sample" | "connect" | null>(null);
  const { problem, send, busy } = useRequest();
  useEffect(() => { void window.west.connections().then(c => setGmail(c.gmail)); }, []);
  useEffect(() => { if (problem?.code === "limit") onLimit(); }, [problem, onLimit]);

  const waiting = state.drafts.filter(draft => draft.status === "waiting");
  const open = waiting.find(draft => draft.id === chosen) ?? waiting[0];
  const start = async <T,>(name: NonNullable<typeof job>, request: Parameters<typeof send<T>>[0]) => {
    setJob(name);
    const value = await send(request);
    setJob(null);
    return value;
  };
  const check = async () => { const found = await start("check", () => window.west.checkMail()); if (found?.added === 0) toast(t("mail.none")); };
  const sample = () => void start("sample", () => window.west.sampleMail());
  const connect = async () => { const next = await start("connect", () => window.west.connectGmail()); if (next) setGmail(next.gmail); };
  const draft = async () => {
    const made = await start("draft", () => window.west.draftReply(email));
    if (made === undefined) return;
    if (made === null) { toast(t("mail.noReply")); return; }
    setEmail(""); setPasting(false); setChosen(made.id);
  };
  const paste = (
    <form className="paste" onSubmit={event => { event.preventDefault(); if (email.trim()) void draft(); }}>
      <Textarea label={t("mail.paste")} description={t("mail.pasteHint")} minRows={6} maxRows={14} value={email} onChange={event => setEmail(event.target.value)} autoFocus={pasting} />
      <div className="row"><Press type="submit" loading={job === "draft"} disabled={!email.trim()}>{t("mail.draft")}</Press>{pasting && <button type="button" className="link" onClick={() => setPasting(false)}>{t("cancel")}</button>}</div>
    </form>
  );
  return (
    <div className="page words">
      <header className="page-head">
        <h1>{t("mail.title")}</h1>
        <div className="row">
          {gmail === "connected" && <Press small loading={job === "check"} onClick={() => void check()}>{t("mail.check")}</Press>}
          {gmail === "disconnected" && <Press small loading={job === "connect"} onClick={() => void connect()}>{t("mail.connect")}</Press>}
          {!pasting && waiting.length > 0 && <Press small look="plain" onClick={() => setPasting(true)}>{t("mail.paste")}</Press>}
        </div>
      </header>
      {problem && problem.code !== "limit" && <p className="problem" role="alert">{explain(problem)}</p>}
      {pasting ? paste : open ? (
        <div className="mail">
          <ul className="mail-list">
            {waiting.map(item => (
              <li key={item.id}><button aria-current={item.id === open.id || undefined} onClick={() => setChosen(item.id)}>
                <b>{item.from || t("mail.paste")}</b>{item.origin === "sample" && <small className="tag">{t("mail.sampleTag")}</small>}
                <span>{item.why || item.subject}</span>
              </button></li>
            ))}
          </ul>
          <Reply key={open.id} draft={open} />
        </div>
      ) : (
        <div className="mail-empty">
          <div className="mail-empty-words">
            <West size={130} mood={busy ? "thinking" : "happy"} outfit={state.settings.outfit} />
            <div>
              <h2>{busy ? t("mail.checking") : t("mail.empty")}</h2>
              <p className="quiet">{t("mail.emptyHint")}</p>
              {gmail === "off" && <p className="quiet">{t("mail.gmailOff")}</p>}
              <Press look="plain" small loading={job === "sample"} onClick={sample}>{t("mail.sample")}</Press>
            </div>
          </div>
          {paste}
        </div>
      )}
    </div>
  );
}

function Reply({ draft }: { draft: Draft }) {
  const { t, explain } = useWest();
  const [reply, setReply] = useState(draft.reply);
  const { busy, problem, send } = useRequest();
  const gap = GAP.test(reply);
  // Saved shortly after typing stops, and again before anything is done with it.
  const save = () => { if (reply !== draft.reply) window.west.act({ type: "draft/edit", id: draft.id, reply }); };
  useEffect(() => { const timer = setTimeout(save, 400); return () => clearTimeout(timer); });
  const skip = () => window.west.act({ type: "draft/status", id: draft.id, status: "skipped" });
  return (
    <article className="reply">
      <header>
        <h2>{draft.subject || draft.why}</h2>
        <p className="quiet">{draft.from}{draft.replyTo && ` · ${draft.replyTo}`}</p>
      </header>
      <div className="letter">{draft.body}</div>
      <Textarea label={t("mail.reply")} minRows={5} maxRows={16} value={reply} onChange={event => setReply(event.target.value)} onBlur={save} error={gap ? t("mail.gap") : undefined} />
      {problem && <p className="problem" role="alert">{explain(problem)}</p>}
      <footer className="row">
        {draft.origin === "gmail" ? (
          <Press loading={busy} disabled={gap || !reply.trim()} onClick={async () => { save(); if ((await send(() => window.west.sendDraft(draft.id))) !== undefined) toast(t("mail.sent")); }}>{t("mail.send")}</Press>
        ) : (
          <Press disabled={gap || !reply.trim()} onClick={async () => { save(); await navigator.clipboard.writeText(reply); toast(t("mail.copied")); }}>{t("mail.copy")}</Press>
        )}
        <Press look="plain" onClick={() => { window.west.act({ type: "task/add", title: draft.why || draft.subject, size: "quick", source: "mail" }); toast(t("notes.added")); }}>{t("mail.asTask")}</Press>
        <button className="link" onClick={skip}>{t("mail.skip")}</button>
      </footer>
      {draft.origin === "sample" && <p className="quiet small-print">{t("mail.sampleNote")}</p>}
    </article>
  );
}
