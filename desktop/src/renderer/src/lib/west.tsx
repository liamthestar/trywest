import { translate, type Key, type Values } from "@west/shared/i18n/index";
import type { Lang, State } from "@west/shared/core/types";
import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import type { Problem, Result } from "../../../bridge";

interface Context {
  state: State;
  lang: Lang;
  t: (key: Key, values?: Values) => string;
  /** Puts a failure into words. */
  explain: (problem: Problem) => string;
}

const WestContext = createContext<Context | null>(null);
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function WestProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State | null>(null);
  const [shown, setShown] = useState<Lang | null>(null);

  useEffect(() => {
    void window.west.getState().then(setState);
    return window.west.onState(setState);
  }, []);

  const wanted = state?.settings.lang ?? null;
  // Words blur out in the old language and settle in the new one.
  useEffect(() => {
    if (!wanted || wanted === shown) return;
    const root = document.documentElement;
    if (!shown || reduced()) { setShown(wanted); return; }
    root.dataset.words = "leaving";
    const swap = setTimeout(() => { setShown(wanted); root.dataset.words = "arriving"; }, 200);
    const settle = setTimeout(() => { delete root.dataset.words; }, 640);
    return () => { clearTimeout(swap); clearTimeout(settle); delete root.dataset.words; };
    // shown changes in the middle of this and must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  const theme = state?.settings.theme;
  useLayoutEffect(() => {
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => { document.documentElement.dataset.theme = theme === "dark" || (theme !== "light" && dark.matches) ? "dark" : "light"; };
    apply();
    dark.addEventListener("change", apply);
    return () => dark.removeEventListener("change", apply);
  }, [theme]);
  useLayoutEffect(() => { if (shown) document.documentElement.lang = shown; }, [shown]);

  const lang = shown ?? wanted ?? "en";
  const t = useCallback((key: Key, values?: Values) => translate(lang, key, values), [lang]);
  const value = useMemo(() => state && { state, lang, t, explain: (p: Problem) => (p.code === "limit" ? t("plan.limitHit") : t(`error.${p.code}`, { name: p.name ?? "" })) }, [state, lang, t]);
  return value ? <WestContext value={value}>{children}</WestContext> : null;
}

export function useWest(): Context {
  const context = use(WestContext);
  if (!context) throw new Error("No WestProvider");
  return context;
}

/** Tracks one request to the main process: whether it is running and what went wrong. */
export function useRequest() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const send = useCallback(async <T,>(request: () => Promise<Result<T>>): Promise<T | undefined> => {
    setBusy(true);
    setProblem(null);
    try {
      const result = await request();
      if (result.ok) return result.value;
      setProblem(result.problem);
    } finally { setBusy(false); }
  }, []);
  return { busy, problem, setProblem, send };
}

/** The time now, refreshed while a component is on screen. */
export function useNow(every = 60_000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, every);
    // Timers slow down while a window is hidden, so the time is read again when it shows.
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [every]);
  return now;
}
