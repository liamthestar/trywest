import { Toaster } from "@west/shared/ui/uilib/toast/toast";
import { LANGUAGES } from "@west/shared/i18n/index";
import { Popover } from "@west/shared/ui/uilib/popover/popover";
import { Press } from "@west/shared/ui/Press";
import { Logo } from "@west/shared/art/Logo";
import type { BotLook } from "@west/shared/core/types";
import { useEffect, useState, type ReactNode } from "react";
import { useWest } from "./lib/west";
import { Icon, type IconName } from "./parts/Icon";
import { LanguageMenu } from "./parts/LanguageMenu";
import { LevelUp } from "./parts/LevelUp";
import { Paywall } from "./parts/Paywall";
import { UpdateReady } from "./parts/Update";
import { Points } from "./parts/Points";
import { BotFace } from "./parts/BotFace";
import { Bots, FIRST_LOOK } from "./screens/Bots";
import { Accounts } from "./screens/Accounts";
import { Chat } from "./screens/Chat";
import { Journey } from "./screens/Journey";
import { Mail } from "./screens/Mail";
import { Meetings } from "./screens/Meetings";
import { Settings } from "./screens/Settings";
import { Start } from "./screens/Start";
import { Today } from "./screens/Today";
import { Usage } from "./screens/Usage";

const SCREENS = ["today", "chat", "bots", "mail", "meetings", "accounts", "journey", "usage", "settings"] as const satisfies readonly IconName[];
type ScreenId = (typeof SCREENS)[number];

export function Main() {
  const { state, t } = useWest();
  const [screen, setScreen] = useState<ScreenId>("today");
  const [paywall, setPaywall] = useState<"open" | "limit" | null>(null);
  const [thread, setThread] = useState("");
  const [note, setNote] = useState<"ready" | "saved" | null>(null);
  const [edit, setEdit] = useState("");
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

  const waiting = state.drafts.filter(draft => draft.status === "waiting").length;
  const seePlans = (limit = false) => setPaywall(limit ? "limit" : "open");
  const body: Record<ScreenId, ReactNode> = {
    today: <Today go={setScreen} />,
    chat: <Chat thread={thread} note={note} open={to => { setNote(null); setThread(to); }} onEdit={id => { setEdit(id); setScreen("bots"); }} onLimit={() => seePlans(true)} go={setScreen} />,
    bots: <Bots edit={edit} onLook={setMaking} talk={(to, said) => { setThread(to); setNote(said ?? null); setScreen("chat"); }} go={setScreen} />,
    mail: <Mail onLimit={() => seePlans(true)} go={setScreen} />,
    accounts: <Accounts />,
    meetings: <Meetings unsorted={unsorted} onLimit={() => seePlans(true)} seePlans={() => seePlans()} />,
    journey: <Journey />,
    usage: <Usage seePlans={() => seePlans()} />,
    settings: <Settings go={setScreen} />,
  };
  // Until there's a bot, the menu shows the one being made.
  const face = making ?? (state.bots.length === 0 ? FIRST_LOOK : null);
  return (
    <div className="shell">
      <nav className="nav words">
        <div className="brand"><Logo size={24} /></div>
        {SCREENS.map(id => (
          <button key={id} className="nav-item" aria-current={screen === id ? "page" : undefined} onClick={() => { setEdit(""); setNote(null); setScreen(id); }}>
            {id === "bots" && face ? <BotFace className="nav-bot" look={face} size={28} /> : <Icon name={id} size={19} />}<span>{t(id === "accounts" ? "nav.connect" : id === "bots" && state.bots.length === 0 ? "bots.first" : `nav.${id}`)}</span>
            {id === "mail" && waiting > 0 && <em className="num">{waiting}</em>}
          </button>
        ))}
        <div className="nav-foot">
          <UpdateReady />
          <Points />
          {state.plan === "free" && <Press small wide onClick={() => seePlans()}>{t("plan.see")}</Press>}
          <Popover placement="top-start" arrow={false} className="language-pop" label={t("set.language")} content={<LanguageMenu go={setScreen} />}>
            <button className="nav-item"><Icon name="globe" size={19} /><span>{LANGUAGES.find(l => l.id === state.settings.lang)!.name}</span></button>
          </Popover>
        </div>
      </nav>
      <main className="screen" key={screen}>{body[screen]}</main>
      {paywall && <Paywall limitHit={paywall === "limit"} onClose={() => setPaywall(null)} onOwnAi={() => { setPaywall(null); setScreen("settings"); }} />}
      <LevelUp />
      {locking && meeting && <div className="locking" role="status"><Logo bare size={96} /><p>{t("meet.on")}</p></div>}
      <Toaster />
    </div>
  );
}
