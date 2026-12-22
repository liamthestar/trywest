import { Press } from "@west/shared/ui/Press";
import { TextField } from "@west/shared/ui/uilib/text-field/text-field";
import { HEALTH_AI } from "@west/shared/core/health";
import type { ProviderId } from "@west/shared/core/types";
import { useCallback, useEffect, useState } from "react";
import type { AppProvider, Connections, KeyProvider } from "../../../bridge";
import { useRequest, useWest } from "../lib/west";

const APPS: { id: AppProvider; app: string }[] = [{ id: "claude", app: "Claude Code" }, { id: "codex", app: "Codex" }, { id: "grok", app: "Grok" }];
const KEYS: { id: KeyProvider; name: string }[] = [{ id: "anthropic-key", name: "Claude" }, { id: "openai-key", name: "OpenAI" }, { id: "gemini-key", name: "Gemini" }, { id: "xai-key", name: "Grok" }, { id: "deepseek-key", name: "DeepSeek" }];

export const AI_NAMES: Record<ProviderId, string> = { west: "West", claude: "Claude", codex: "ChatGPT", grok: "Grok", "anthropic-key": "Claude", "openai-key": "OpenAI", "gemini-key": "Gemini", "xai-key": "Grok", "deepseek-key": "DeepSeek" };

/** Choose who does the thinking. Sign-in happens in each company's own app. */
export function Connect({ keys = false }: { keys?: boolean }) {
  const { state, t, explain } = useWest();
  const [status, setStatus] = useState<Connections | null>(null);
  const [waiting, setWaiting] = useState<AppProvider | null>(null);
  const { problem, send } = useRequest();
  const refresh = useCallback(() => { void window.west.connections().then(setStatus); }, []);
  useEffect(() => {
    refresh();
    // Someone may have just installed an app in another window.
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);
  const choose = (provider: ProviderId) => window.west.act({ type: "settings", patch: { provider } });
  const using = state.settings.provider, { health } = state.settings;

  const row = (id: ProviderId, name: string, hint: string, action: React.ReactNode) => (
    <li key={id} className="ai" data-using={using === id || undefined}>
      <div><h3 aria-level={keys ? 3 : 2}>{name}</h3><p className="quiet">{hint}</p></div>
      {using === id ? <span className="tag">{t("ai.using")}</span> : action}
    </li>
  );
  return (
    <div className="connect">
      {!health && <ul>
        {row("west", t("ai.west"), t("ai.westHint"), <Press small look="plain" onClick={() => choose("west")}>{t("ai.use")}</Press>)}
        {APPS.map(({ id, app }) => {
          const now = status?.apps[id];
          const hint = waiting === id ? t("ai.waiting") : now === "missing" ? t("ai.missing", { app }) : t("ai.via", { app });
          return row(id, t(`ai.${id}`), hint,
            now === undefined ? null
            : now === "missing" ? <Press small look="plain" onClick={() => window.west.getApp(id)}>{t("ai.get")}</Press>
            : now === "ready" ? <Press small look="plain" onClick={() => choose(id)}>{t("ai.use")}</Press>
            : <Press small loading={waiting === id} onClick={() => { setWaiting(id); void send(() => window.west.signIn(id)).finally(() => { setWaiting(null); refresh(); }); }}>{t("ai.signin")}</Press>);
        })}
      </ul>}
      {problem && <p className="problem" role="alert">{explain(problem)}</p>}
      {!health && <p className="quiet small-print">{t("ai.sub")} {t("ai.terms")}</p>}
      {keys && (
        <details className="keys" open={health || undefined}>
          <summary>{t("ai.keys")}</summary>
          {KEYS.filter(key => !health || (HEALTH_AI as readonly string[]).includes(key.id)).map(({ id, name }) => <KeyField key={id} id={id} name={name} saved={status?.keys[id] ?? false} onChange={setStatus} />)}
        </details>
      )}
    </div>
  );
}

function KeyField({ id, name, saved, onChange }: { id: KeyProvider; name: string; saved: boolean; onChange: (c: Connections) => void }) {
  const { state, t } = useWest();
  const [value, setValue] = useState("");
  const save = (key: string | null) => void window.west.setKey(id, key).then(next => { setValue(""); onChange(next); });
  return (
    <form className="key" onSubmit={event => { event.preventDefault(); if (value.trim()) save(value); }}>
      <TextField label={t("ai.key", { name })} type="password" autoComplete="off" value={value} onChange={event => setValue(event.target.value)} placeholder={saved ? t("ai.saved") : ""} />
      {saved && !value ? (
        <>
          {state.settings.provider === id ? <span className="tag">{t("ai.using")}</span> : <Press small look="plain" onClick={() => window.west.act({ type: "settings", patch: { provider: id } })}>{t("ai.use")}</Press>}
          <button type="button" className="link" onClick={() => save(null)}>{t("ai.forget")}</button>
        </>
      ) : <Press small type="submit" disabled={!value.trim()}>{t("ai.save")}</Press>}
    </form>
  );
}
