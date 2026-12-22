import { Press } from "@west/shared/ui/Press";
import { Logo } from "@west/shared/art/Logo";
import { toast } from "@west/shared/ui/uilib/toast/toast";
import type { ChatMessage } from "@west/shared/core/types";
import type { Key } from "@west/shared/i18n/index";
import { useEffect, useRef, useState } from "react";
import { useRequest, useWest } from "../lib/west";

const PLACES: Record<string, Key> = { tasks: "chat.in.tasks", notes: "chat.in.notes", calendar: "chat.in.calendar", mail: "chat.in.mail" };
/** Where a lookup went. A tool's first word while it runs, a name once it's done. */
const usePlace = () => {
  const { t } = useWest();
  return (where: string) => (PLACES[where] ? t(PLACES[where]) : where === "west" ? t("chat.in.tasks") : /^[a-z]+$/.test(where) ? where.charAt(0).toUpperCase() + where.slice(1) : where);
};

export function Chat({ onLimit, go }: { onLimit: () => void; go: (screen: "mail" | "accounts") => void }) {
  const { state, lang, t, explain } = useWest();
  const [words, setWords] = useState("");
  const [looking, setLooking] = useState("");
  const { busy, problem, send } = useRequest();
  const place = usePlace();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => window.west.onLooking(setLooking), []);
  useEffect(() => { if (problem?.code === "limit") onLimit(); }, [problem, onLimit]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [state.chat.length, busy, problem]);
  const ask = (text: string) => { if (!text.trim() || busy) return; setWords(""); void send(() => window.west.chat(text)); };
  const empty = state.chat.length === 0;

  return (
    <div className="chat words">
      <header className="chat-head">
        <h1>{t("chat.title")}</h1>
        {!empty && <button className="link" disabled={busy} onClick={() => window.west.act({ type: "chat/clear" })}>{t("chat.clear")}</button>}
      </header>
      <div className="chat-scroll">
        {empty && (
          <div className="chat-empty">
            <p>{t("chat.hint")}</p>
            <ul>{(["chat.try1", "chat.try2", "chat.try3"] as const).map(key => <li key={key}><button onClick={() => ask(t(key))}>{t(key)}</button></li>)}</ul>
            <button className="link" onClick={() => go("accounts")}>{t("con.title")}</button>
          </div>
        )}
        <ol className="chat-list" aria-live="polite">
          {state.chat.map(message => <Message key={message.id} message={message} lang={lang} go={go} />)}
          {busy && <li className="said west" role="status"><Logo bare size={26} /><p className="chat-wait">{looking ? t("chat.looking", { where: place(looking) }) : t("chat.thinking")}<i aria-hidden="true" /></p></li>}
        </ol>
        {problem && problem.code !== "limit" && <p className="problem" role="alert">{explain(problem)}</p>}
        <div ref={end} />
      </div>
      <form className="chat-ask" onSubmit={event => { event.preventDefault(); ask(words); }}>
        <div className="add">
          <input value={words} onChange={event => setWords(event.target.value)} placeholder={t("chat.ask")} aria-label={t("chat.ask")} maxLength={4000} autoFocus />
          <Press small type="submit" disabled={!words.trim() || busy}>{t("chat.send")}</Press>
        </div>
      </form>
    </div>
  );
}

function Message({ message, lang, go }: { message: ChatMessage; lang: string; go: (screen: "mail") => void }) {
  const { t } = useWest();
  const place = usePlace();
  if (message.who === "you") return <li className="said mine"><p>{message.text}</p></li>;
  const { looked, tasks, reply } = message;
  const take = (index?: number) => window.west.act({ type: "chat/take", id: message.id, index });
  return (
    <li className="said west">
      <Logo bare size={26} />
      <div>
        <p>{message.text}</p>
        {tasks && <ul className="chat-tasks">{tasks.map((task, i) => <li key={i}><span>{task.title}</span>{task.added ? <span className="tag">{t("notes.added")}</span> : <Press small look="plain" onClick={() => take(i)}>{t("notes.add")}</Press>}</li>)}</ul>}
        {reply && (
          <div className="chat-reply">
            <h3 aria-level={2}>{t("chat.replyTo", { name: reply.draft.from })}</h3>
            <p className="letter">{reply.draft.reply}</p>
            <Press small look={reply.taken ? "plain" : "ink"} onClick={() => { if (!reply.taken) { take(); toast(t("notes.added")); } go("mail"); }}>{t(reply.taken ? "nav.mail" : "chat.toMail")}</Press>
          </div>
        )}
        {looked && <p className="chat-looked">{t("chat.looked", { where: new Intl.ListFormat(lang).format(looked.map(place)) })}</p>}
      </div>
    </li>
  );
}
