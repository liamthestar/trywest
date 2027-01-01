import { Press } from "@west/shared/ui/Press";
import { Select } from "@west/shared/ui/uilib/select/select";
import { TextField } from "@west/shared/ui/uilib/text-field/text-field";
import { HEALTH_AI } from "@west/shared/core/health";
import type { ProviderId } from "@west/shared/core/types";
import { useEffect, useState } from "react";
import type { AppProvider, Connections, KeyProvider } from "../../../bridge";
import { AI_NAMES, isReady, useConnections, useModels } from "../lib/ais";
import { useRequest, useWest } from "../lib/west";

const APPS: { id: AppProvider; app: string }[] = [{ id: "claude", app: "Claude Code" }, { id: "codex", app: "Codex" }, { id: "grok", app: "Grok" }, { id: "opencode", app: "OpenCode" }];
const KEYS: { id: KeyProvider; name: string }[] = [{ id: "anthropic-key", name: "Claude" }, { id: "openai-key", name: "OpenAI" }, { id: "gemini-key", name: "Gemini" }, { id: "xai-key", name: "Grok" }];

/** Choose who does the thinking. Sign-in happens in each company's own app, which West can fetch. */
export function Connect({ keys = false }: { keys?: boolean }) {
  const { state, t, explain } = useWest();
  const { status, setStatus, refresh } = useConnections();
  const [waiting, setWaiting] = useState<AppProvider | null>(null);
  const [loading, setLoading] = useState<Partial<Record<AppProvider, number>>>({});
  const { problem, send } = useRequest();
  useEffect(() => window.west.onDownload(({ id, part }) => setLoading(now => (id in now ? { ...now, [id]: part } : now))), []);
  const choose = (provider: ProviderId) => window.west.act({ type: "settings", patch: { provider } });
  const using = state.settings.provider, { health } = state.settings;

  const signIn = (id: AppProvider) => { setWaiting(id); void send(() => window.west.signIn(id)).finally(() => { setWaiting(null); refresh(); }); };
  const download = (id: AppProvider) => {
    setLoading(now => ({ ...now, [id]: 0 }));
    void send(() => window.west.downloadApp(id)).finally(() => { setLoading(({ [id]: _, ...rest }) => rest); refresh(); });
  };
  const use = (id: ProviderId) => <Press small look="plain" onClick={() => choose(id)}>{t("ai.use")}</Press>;
  const row = (id: ProviderId, name: string, hint: string, action: React.ReactNode, part?: number) => (
    <li key={id} className="ai" data-using={using === id || undefined}>
      <div>
        <h3 aria-level={keys ? 3 : 2}>{name}</h3><p className="quiet">{hint}</p>
        {part !== undefined && part < 1 && <div className="ai-bar" role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}><i style={{ transform: `scaleX(${part})` }} /></div>}
      </div>
      {using === id ? <span className="tag">{t("ai.using")}</span> : action}
    </li>
  );
  return (
    <div className="connect">
      {!health && <ul>
        {row("west", t("ai.west"), t("ai.westHint"), use("west"))}
        {APPS.map(({ id, app }) => {
          const now = status?.apps[id], part = loading[id];
          const hint = part !== undefined ? t(part < 1 ? "ai.loading" : "ai.waiting", { app }) : waiting === id ? t("ai.waiting") : id === "opencode" ? t("ai.openHint") : now === "missing" ? t("ai.missing", { app }) : t("ai.via", { app });
          return row(id, t(`ai.${id}`), hint,
            now === undefined || part !== undefined ? null
            : now === "missing" ? <span className="row"><button className="link" onClick={() => window.west.getApp(id)}>{t("ai.site")}</button><Press small onClick={() => download(id)}>{t("ai.get")}</Press></span>
            : now === "ready" ? use(id)
            : <Press small loading={waiting === id} onClick={() => signIn(id)}>{t("ai.signin")}</Press>, part);
        })}
        {(["ollama", "lmstudio"] as const).filter(id => status?.local[id] || using === id).map(id => row(id, AI_NAMES[id], t("ai.localHint"), use(id)))}
        {status?.server && row("custom", t("ai.custom"), status.server, use("custom"))}
      </ul>}
      {!health && <ModelPick provider={using} ready={isReady(using, status)} />}
      {problem && <p className="problem" role="alert">{explain(problem)}</p>}
      {!health && <p className="quiet small-print">{t("ai.sub")} {t("ai.terms")}</p>}
      {keys && !health && <ServerField saved={status?.server ?? null} onChange={setStatus} />}
      {keys && (
        <details className="keys" open={health || undefined}>
          <summary>{t("ai.keys")}</summary>
          {KEYS.filter(key => !health || (HEALTH_AI as readonly string[]).includes(key.id)).map(({ id, name }) => <KeyField key={id} id={id} name={name} saved={status?.keys[id] ?? false} onChange={setStatus} />)}
        </details>
      )}
    </div>
  );
}

/** Only for an AI that offers more than one. */
function ModelPick({ provider, ready }: { provider: ProviderId; ready: boolean }) {
  const { state, t } = useWest();
  const models = useModels(provider, ready), { models: picked } = state.settings;
  if (models.length < 2) return null;
  return <Select label={t("ai.model")} value={models.some(model => model.id === picked[provider]) ? picked[provider] : "auto"}
    onValueChange={value => window.west.act({ type: "settings", patch: { models: { ...picked, [provider]: value === "auto" ? "" : value } } })}
    options={[{ value: "auto", label: t("ai.auto") }, ...models.map(model => ({ value: model.id, label: model.name }))]} />;
}

function ServerField({ saved, onChange }: { saved: string | null; onChange: (c: Connections) => void }) {
  const { t, explain } = useWest();
  const [url, setUrl] = useState(""), [key, setKey] = useState("");
  const { busy, problem, send } = useRequest();
  const save = async (details: { url: string; key: string } | null) => {
    const next = await send(() => window.west.setServer(details));
    if (next) { setUrl(""); setKey(""); onChange(next); }
  };
  return (
    <details className="keys">
      <summary>{t("ai.server")}</summary>
      <p className="quiet small-print">{t("ai.serverHint")}</p>
      <form className="key server" onSubmit={event => { event.preventDefault(); if (url.trim()) void save({ url, key }); }}>
        <TextField label={t("ai.address")} value={url} onChange={event => setUrl(event.target.value)} placeholder={saved ?? "http://localhost:8080/v1"} spellCheck={false} />
        <TextField label={t("ai.keyMaybe")} type="password" autoComplete="off" value={key} onChange={event => setKey(event.target.value)} />
        <Press small type="submit" loading={busy} disabled={!url.trim()}>{t("con.connect")}</Press>
      </form>
      {problem && <p className="problem" role="alert">{explain(problem)}</p>}
      {saved && <button type="button" className="link" onClick={() => void save(null)}>{t("con.off")}</button>}
    </details>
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
