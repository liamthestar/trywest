import { COLORS, TEAM, teamOf } from "@west/shared/core/bots";
import { Press } from "@west/shared/ui/Press";
import { Logo } from "@west/shared/art/Logo";
import { toast } from "@west/shared/ui/uilib/toast/toast";
import type { Bot, BotLook, ChatMessage } from "@west/shared/core/types";
import type { Key } from "@west/shared/i18n/index";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Looking } from "../../../bridge";
import { useRequest, useWest } from "../lib/west";
import { BotFace } from "../parts/BotFace";
import { Icon } from "../parts/Icon";
import { Stack } from "./Bots";

const PLACES: Record<string, Key> = { tasks: "chat.in.tasks", notes: "chat.in.notes", calendar: "chat.in.calendar", mail: "chat.in.mail" };
/** Where a lookup went. A tool's first word while it runs, a name once it's done. */
const usePlace = () => {
  const { t } = useWest();
  return (where: string) => (PLACES[where] ? t(PLACES[where]) : where === "west" ? t("chat.in.tasks") : /^[a-z]+$/.test(where) ? where.charAt(0).toUpperCase() + where.slice(1) : where);
};

/** A bot that was deleted still has its messages in the team's chat. */
const GONE: BotLook = { texture: "plain", shape: "round", color: "gray" };
const PAUSE = 15 * 60_000;
const speaker = (message: ChatMessage) => (message.who === "you" ? "you" : message.by?.id ?? "west");

interface Props { thread: string; note: "ready" | "saved" | null; onEdit: (thread: string) => void; onLimit: () => void; go: (screen: "mail") => void }

export function Chat({ thread, note, onEdit, onLimit, go }: Props) {
  const { state, lang, t, explain } = useWest();
  const members = teamOf(state);
  const bot = state.bots.find(one => one.id === thread);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const words = drafts[thread] ?? "", setWords = (text: string) => setDrafts(now => ({ ...now, [thread]: text }));
  const [now, setNow] = useState<Looking | null>(null);
  const [asked, setAsked] = useState("");
  const { busy, problem, send } = useRequest();
  const end = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null);
  const chat = state.chat.filter(message => (message.thread ?? "") === thread), empty = chat.length === 0;
  const here = asked === thread;
  useEffect(() => window.west.onLooking(setNow), []);
  useEffect(() => { if (problem?.code === "limit") onLimit(); }, [problem, onLimit]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [thread, chat.length, now?.bot, busy, problem]);
  useEffect(() => { box.current?.focus(); }, [thread]);
  const ask = (text: string) => { if (!text.trim() || busy) return; setWords(""); setAsked(thread); void send(() => window.west.chat(text, thread)); };

  const name = thread === TEAM ? state.team!.name || t("team.title") : bot?.name ?? "West";
  const typing = now?.thread === thread ? now : busy && here ? { thread, bot: thread === TEAM ? members[0]!.id : thread, where: "" } : null;
  const when = new Intl.DateTimeFormat(lang, { weekday: "short", hour: "numeric", minute: "2-digit" }), today = new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit" });
  const time = (at: number) => (new Date(at).toDateString() === new Date().toDateString() ? today : when).format(at);

  return (
    <div className="chat words">
      <header className="chat-head">
        {thread ? (
          <button className="chat-who" title={bot ? t("bots.editBot") : t("team.change")} onClick={() => onEdit(thread)}>{bot ? <BotFace look={bot.look} size={28} still /> : <Stack bots={members.slice(0, 3)} size={24} />}<h1>{name}</h1></button>
        ) : <span className="chat-who"><Logo bare size={22} /><h1>{name}</h1></span>}
        {!empty && <button className="link" disabled={busy} onClick={() => window.west.act({ type: "chat/clear", ...(thread ? { thread } : {}) })}>{t("chat.clear")}</button>}
      </header>
      <div className="chat-scroll">
        {empty && !typing && thread && (
          <div className="chat-meet">
            {bot ? <BotFace look={bot.look} size={168} /> : <Stack bots={members} size={104} />}
            <h2>{name}</h2>
            <p className="quiet">{bot ? note ? t(`bots.${note}`) : bot.job || t("bots.ready") : t("team.how", { name: members[0]!.name })}</p>
          </div>
        )}
        <ol className="chat-list" aria-live="polite">
          {chat.map((message, i) => {
            const before = chat[i - 1], after = chat[i + 1], pause = !before || message.at - before.at > PAUSE;
            const first = pause || speaker(before) !== speaker(message), last = !after || after.at - message.at > PAUSE || speaker(after) !== speaker(message);
            return <Message key={message.id} message={message} first={first} last={last} time={pause ? time(message.at) : null} named={thread === TEAM} bots={state.bots} lang={lang} go={go} />;
          })}
          {typing && <Typing now={typing} bots={state.bots} named={thread === TEAM} />}
        </ol>
        {problem && here && problem.code !== "limit" && <p className="problem chat-problem" role="alert">{explain(problem)}</p>}
        <div ref={end} />
      </div>
      <form className="chat-ask" onSubmit={event => { event.preventDefault(); ask(words); }}>
        <div className="composer">
          <textarea ref={box} rows={1} value={words} onChange={event => setWords(event.target.value)} placeholder={t("chat.to", { name })} aria-label={t("chat.to", { name })} maxLength={4000}
            onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); ask(words); } }} />
          <button className="composer-send" type="submit" disabled={!words.trim() || busy} aria-label={t("chat.send")} title={t("chat.send")}><Icon name="send" size={20} /></button>
        </div>
      </form>
    </div>
  );
}

const GONE_BOT = { look: GONE };
const tint = (bot?: Pick<Bot, "look">) => (bot ? ({ "--bot": COLORS[bot.look.color] } as CSSProperties) : undefined);
const Face = ({ id, bot, mood }: { id: string; bot?: Bot; mood?: "busy" }) => (id === "west" ? <Logo bare size={28} /> : <BotFace look={bot?.look ?? GONE} size={38} mood={mood} still={!mood} />);

/** Three dots in the bubble the answer will land in. */
function Typing({ now, bots, named }: { now: Looking; bots: readonly Bot[]; named: boolean }) {
  const { t } = useWest();
  const place = usePlace(), bot = bots.find(one => one.id === now.bot);
  return (
    <li className="said theirs" data-last style={tint(bot)} role="status">
      <span className="said-face"><Face id={now.bot || "west"} bot={bot} mood="busy" /></span>
      <div className="said-body">
        {named && bot && <b className="said-name">{bot.name}</b>}
        <p className="bubble waiting"><span className="dots" aria-hidden="true"><i /><i /><i /></span><span className={now.where ? "" : "sr"}>{now.where ? t("chat.looking", { where: place(now.where) }) : t("chat.thinking")}</span></p>
      </div>
    </li>
  );
}

interface MessageProps { message: ChatMessage; first: boolean; last: boolean; time: string | null; named: boolean; bots: readonly Bot[]; lang: string; go: (screen: "mail") => void }
function Message({ message, first, last, time, named, bots, lang, go }: MessageProps) {
  const { t } = useWest();
  const place = usePlace(), id = speaker(message), bot = bots.find(one => one.id === id), mine = id === "you";
  const { looked, tasks, reply } = message;
  const take = (index?: number) => window.west.act({ type: "chat/take", id: message.id, index });
  // Each paragraph gets its own bubble, the way people write in a chat.
  const parts = mine ? [message.text] : message.text.split(/\n{2,}/).filter(part => part.trim());
  const more = Boolean(tasks || reply || looked);
  return (
    <>
      {time && <li className="chat-time num">{time}</li>}
      <li className={`said ${mine ? "mine" : "theirs"}`} data-first={first || undefined} data-last={last || undefined} style={tint(bot ?? (mine || id === "west" ? undefined : GONE_BOT))}>
        {!mine && <span className="said-face">{last && <Face id={id} bot={bot} />}</span>}
        <div className="said-body">
          {named && first && !mine && <b className="said-name">{bot?.name ?? message.by?.name}</b>}
          {parts.map((part, i) => <p key={i} className="bubble" data-tail={(last && !more && i === parts.length - 1) || undefined}>{part}</p>)}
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
        <button className="tool said-copy" title={t("mail.copy")} aria-label={t("mail.copy")} onClick={() => void navigator.clipboard.writeText(message.text).then(() => toast(t("mail.copied")))}><Icon name="copy" size={16} /></button>
      </li>
    </>
  );
}
