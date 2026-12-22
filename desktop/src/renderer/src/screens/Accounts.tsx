import { Press } from "@west/shared/ui/Press";
import { TextField } from "@west/shared/ui/uilib/text-field/text-field";
import { useEffect, useState, type ReactNode } from "react";
import type { AccountDetails, AccountId, Connections } from "../../../bridge";
import { useRequest, useWest } from "../lib/west";
import { Icon, type IconName } from "../parts/Icon";

/** Everything West may read, in one list. Each is connected and disconnected here. */
export function Accounts() {
  const { state, t, explain } = useWest();
  const [status, setStatus] = useState<Connections | null>(null);
  const [open, setOpen] = useState<AccountId | null>(null);
  const [doing, setDoing] = useState<AccountId | null>(null);
  /** Whose last try the problem belongs to, so it shows beside it. */
  const [tried, setTried] = useState<AccountId | null>(null);
  const [form, setForm] = useState<AccountDetails>({});
  const { problem, setProblem, send } = useRequest();
  const { health } = state.settings;
  useEffect(() => { void window.west.connections().then(setStatus); }, []);

  const connect = async (id: AccountId, details?: AccountDetails) => {
    setDoing(id);
    setTried(id);
    const next = await send(() => window.west.connectAccount(id, details));
    setDoing(null);
    if (next) { setStatus(next); setOpen(null); setForm({}); }
  };
  const field = (name: keyof AccountDetails) => ({ value: form[name] ?? "", onChange: (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value }) });
  const show = (id: AccountId) => { setProblem(null); setForm({}); setOpen(open === id ? null : id); };

  const row = (id: AccountId, icon: IconName, name: string, hint: string, on: boolean, details?: ReactNode) => {
    const off = health && (id === "notion" || id === "linear");
    const failed = problem && tried === id && <p className="problem" role="alert">{explain(problem)}</p>;
    return (
      <li key={id} className="account">
        <div className="account-line">
          <span className="account-icon"><Icon name={icon} /></span>
          <div><h2>{name}</h2><p className="quiet">{off ? t("con.health") : doing === id && !details ? t("con.waiting") : hint}</p></div>
          {on ? <><span className="tag account-on">{t("con.on")}</span><button className="link" onClick={() => void window.west.disconnectAccount(id).then(setStatus)}>{t("con.off")}</button></>
            : !off && <Press small look={open === id ? "plain" : "ink"} loading={doing === id && !details} aria-expanded={details ? open === id : undefined} onClick={() => (details ? show(id) : void connect(id))}>{open === id ? t("cancel") : t("con.connect")}</Press>}
        </div>
        {!on && open === id && details && <form className="account-form" onSubmit={event => { event.preventDefault(); void connect(id, form); }}>{details}{failed}<Press type="submit" loading={doing === id}>{t("con.connect")}</Press></form>}
        {!on && !details && failed}
      </li>
    );
  };
  if (!status) return <div className="page words"><h1>{t("con.title")}</h1></div>;
  return (
    <div className="page words">
      <header><h1>{t("con.title")}</h1><p className="quiet lead">{t("con.sub")}</p></header>
      <ul className="accounts">
        {status.gmail !== "off" && row("gmail", "mail", "Gmail", t("con.gmailHint"), status.gmail === "connected")}
        {row("email", "mail", t("con.email"), status.email ?? t("con.emailHint"), status.email !== null, <>
          <TextField label={t("con.address")} type="email" autoComplete="email" required autoFocus {...field("address")} />
          <TextField label={t("con.password")} type="password" autoComplete="off" required description={t("con.passwordHint")} {...field("password")} />
          <details><summary>{t("con.servers")}</summary><div className="account-pair"><TextField label={t("con.imap")} autoComplete="off" {...field("imap")} /><TextField label={t("con.smtp")} autoComplete="off" {...field("smtp")} /></div></details>
        </>)}
        {row("calendar", "calendar", t("con.calendar"), t("con.calendarHint"), status.calendar,
          <TextField label={t("con.link")} type="password" autoComplete="off" required autoFocus description={t("con.linkHint")} {...field("link")} />)}
        {row("notion", "page", "Notion", t("con.notionHint"), status.notion)}
        {row("linear", "issue", "Linear", t("con.linearHint"), status.linear)}
      </ul>
    </div>
  );
}
