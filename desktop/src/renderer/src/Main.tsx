import { Logo } from "@west/shared/art/Logo";
import { TEAM } from "@west/shared/core/bots";
import type { BotLook } from "@west/shared/core/types";
import { Toaster } from "@west/shared/ui/uilib/toast/toast";
import { useEffect, useState, type ReactNode } from "react";
import { useWest } from "./lib/west";
import { Account } from "./parts/Account";
import { Paywall } from "./parts/Paywall";
import { Sidebar } from "./parts/Sidebar";
import { Accounts } from "./screens/Accounts";
import { FIRST_LOOK, Maker, TeamMaker } from "./screens/Bots";
import { Chat } from "./screens/Chat";
import { Mail } from "./screens/Mail";
import { Meetings } from "./screens/Meetings";
import { Settings } from "./screens/Settings";
import { Start } from "./screens/Start";
import { Today } from "./screens/Today";
import { Usage } from "./screens/Usage";

/** A chat with a bot is where you are, unless you asked for one of the others. */
const SCREENS = ["chat", "bot", "team", "today", "mail", "meetings", "accounts", "usage", "settings"] as const;
export type ScreenId = (typeof SCREENS)[number];
/** West's own chat, from before there were bots. */
const OLD = "";

export function Main() {
  const { state, t } = useWest();
  const { bots, team } = state;
  const [wanted, setScreen] = useState<ScreenId>("chat");
  const [paywall, setPaywall] = useState<"open" | "limit" | null>(null);
  const [chosen, setThread] = useState<string | null>(null);
  const [note, setNote] = useState<"ready" | "saved" | null>(null);
  /** The bot being changed. A new one gets a new number, so its page starts empty. */
  const [edit, setEdit] = useState<string | number>(0);
  const [making, setMaking] = useState<BotLook | null>(null);
  const [unsorted, setUnsorted] = useState("");
  const [locking, setLocking] = useState(false);
  useEffect(() => window.west.onScreen(next => { if ((SCREENS as readonly string[]).includes(next)) setScreen(next as ScreenId); }), []);
  useEffect(() => window.west.onUnsorted(heard => { setUnsorted(heard); setScreen("meetings"); }), []);

  const meeting = state.meeting !== null;
  useEffect(() => {
    if (!meeting) return;
    setLocking(true);
    const timer = setTimeout(() => setLocking(false), 2400);
    return () => clearTimeout(timer);
  }, [meeting]);

  if (!state.settings.onboarded) return <Start />;

  const has = (id: string | undefined): id is string => id !== undefined && ((id === TEAM && team !== null) || bots.some(bot => bot.id === id));
  const old = state.chat.some(message => !message.thread);
  // The chat you opened, or else the one that was used last.
  const thread = chosen === OLD && old ? OLD : has(chosen ?? undefined) ? chosen! : state.chat.findLast(message => has(message.thread))?.thread ?? bots[0]?.id;
  // Nobody to talk to yet, so this is where the first bot is made.
  const screen = wanted === "chat" && thread === undefined ? "bot" : wanted;
  const isNew = screen === "bot" && !bots.some(bot => bot.id === edit);

  const seePlans = (limit = false) => setPaywall(limit ? "limit" : "open");
  const talk = (to: string, said: "ready" | "saved" | null = null) => { setThread(to); setNote(said); setScreen("chat"); };
  const change = (id: string) => { if (id === TEAM) setScreen("team"); else { setEdit(id); setScreen("bot"); } };
  const body: Record<ScreenId, () => ReactNode> = {
    chat: () => <Chat thread={thread ?? OLD} note={note} onEdit={change} onLimit={() => seePlans(true)} go={setScreen} />,
    bot: () => <Maker key={edit} edit={String(edit)} onLook={setMaking} talk={talk} done={bots.length ? () => setScreen("chat") : undefined} removed={() => { setEdit(Date.now()); setThread(null); setScreen("chat"); }} go={setScreen} />,
    team: () => <TeamMaker talk={talk} done={() => setScreen("chat")} />,
    today: () => <Today />,
    mail: () => <Mail onLimit={() => seePlans(true)} go={setScreen} />,
    meetings: () => <Meetings unsorted={unsorted} onLimit={() => seePlans(true)} seePlans={() => seePlans()} />,
    accounts: () => <Accounts />,
    usage: () => <Usage seePlans={() => seePlans()} />,
    settings: () => <Settings go={setScreen} />,
  };
  return (
    <div className="shell">
      <Sidebar thread={screen === "chat" ? thread ?? "" : screen === "bot" ? String(edit) : screen === "team" ? TEAM : ""} making={isNew ? making ?? FIRST_LOOK : null} open={talk} onMake={() => { setEdit(Date.now()); setScreen("bot"); }} onTeam={() => setScreen("team")}>
        <Account go={setScreen} seePlans={() => seePlans()} old={old ? () => talk(OLD) : null} />
      </Sidebar>
      <main className="screen" key={screen}>{body[screen]()}</main>
      {paywall && <Paywall limitHit={paywall === "limit"} onClose={() => setPaywall(null)} onOwnAi={() => { setPaywall(null); setScreen("settings"); }} />}
      {locking && meeting && <div className="locking" role="status"><Logo bare size={96} /><p>{t("meet.on")}</p></div>}
      <Toaster />
    </div>
  );
}
