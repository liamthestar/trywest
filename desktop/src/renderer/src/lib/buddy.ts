import { useEffect, useState } from "react";
import type { BuddyTime } from "../../../bridge";
import { useWest } from "./west";

/** Buddy's time in calls, asked again when a call ends or the AI changes. */
export function useBuddy() {
  const { state, lang, t } = useWest();
  const [time, setTime] = useState<BuddyTime | null>(null);
  const inCall = Boolean(state.meeting?.call), { provider, health } = state.settings;
  useEffect(() => { let on = true; void window.west.buddy().then(next => { if (on) setTime(next); }); return () => { on = false; }; }, [inCall, provider, health, state.plan]);
  /** Minutes below an hour, then hours. A started minute counts as used. */
  const say = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    return minutes < 60 ? t("plan.min", { n: minutes }) : t("plan.h", { n: new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(Math.floor(minutes / 6) / 10) });
  };
  return { time, say };
}
