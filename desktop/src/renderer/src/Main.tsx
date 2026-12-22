import { Toaster } from "@west/shared/ui/uilib/toast/toast";
import { Press } from "@west/shared/ui/Press";
import { West } from "@west/shared/art/West";
import { useEffect, useState, type ReactNode } from "react";
import { useWest } from "./lib/west";
import { Icon, type IconName } from "./parts/Icon";
import { LevelUp } from "./parts/LevelUp";
import { Paywall } from "./parts/Paywall";
import { Points } from "./parts/Points";
import { Journey } from "./screens/Journey";
import { Mail } from "./screens/Mail";
import { Meetings } from "./screens/Meetings";
import { Settings } from "./screens/Settings";
import { Start } from "./screens/Start";
import { Today } from "./screens/Today";
import { Usage } from "./screens/Usage";

const SCREENS = ["today", "mail", "meetings", "journey", "usage", "settings"] as const satisfies readonly IconName[];
type ScreenId = (typeof SCREENS)[number];

export function Main() {
  const { state, t } = useWest();
  const [screen, setScreen] = useState<ScreenId>("today");
  const [paywall, setPaywall] = useState<"open" | "limit" | null>(null);
  const [locking, setLocking] = useState(false);
  useEffect(() => window.west.onScreen(next => { if ((SCREENS as readonly string[]).includes(next)) setScreen(next as ScreenId); }), []);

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
    mail: <Mail onLimit={() => seePlans(true)} />,
    meetings: <Meetings onLimit={() => seePlans(true)} seePlans={() => seePlans()} />,
    journey: <Journey />,
    usage: <Usage seePlans={() => seePlans()} />,
    settings: <Settings />,
  };
  return (
    <div className="shell">
      <nav className="nav words">
        <div className="brand"><West size={38} /><b>West</b></div>
        {SCREENS.map(id => (
          <button key={id} className="nav-item" aria-current={screen === id ? "page" : undefined} onClick={() => setScreen(id)}>
            <Icon name={id} /><span>{t(`nav.${id}`)}</span>
            {id === "mail" && waiting > 0 && <em className="num">{waiting}</em>}
          </button>
        ))}
        <div className="nav-foot">
          <Points />
          {state.plan === "free" && <Press look="sun" small wide onClick={() => seePlans()}>{t("plan.see")}</Press>}
        </div>
      </nav>
      <main className="screen" key={screen}>{body[screen]}</main>
      {paywall && <Paywall limitHit={paywall === "limit"} onClose={() => setPaywall(null)} onOwnAi={() => { setPaywall(null); setScreen("settings"); }} />}
      <LevelUp />
      {locking && meeting && <div className="locking" role="status"><West size={150} mood="focus" outfit="headphones" /><p>{t("meet.on")}</p></div>}
      <Toaster />
    </div>
  );
}
