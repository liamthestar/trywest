import { HEALTH_AI } from "@west/shared/core/health";
import { LEGAL_READY } from "@west/shared/core/owner";
import type { Settings } from "@west/shared/core/types";
import { Press } from "@west/shared/ui/Press";
import { Checkbox } from "@west/shared/ui/uilib/checkbox/checkbox";
import { Select } from "@west/shared/ui/uilib/select/select";
import { Switch } from "@west/shared/ui/uilib/switch/switch";
import { useEffect, useRef, useState } from "react";
import { useRequest, useWest } from "../lib/west";
import { AI_NAMES } from "../lib/ais";

const KEEP = [0, 7, 30, 90] as const;

/** What West keeps, what it sends, and how to delete it. */
export function Data() {
  const { state, lang, t, explain } = useWest();
  const { settings } = state;
  const [asking, setAsking] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { busy, problem, send } = useRequest();
  const set = (patch: Partial<Settings>) => window.west.act({ type: "settings", patch });
  useEffect(() => { if (asking) dialog.current?.showModal(); else dialog.current?.close(); }, [asking]);
  const ai = settings.provider === "west" ? t("ai.west") : AI_NAMES[settings.provider];
  const covered = (HEALTH_AI as readonly string[]).includes(settings.provider);
  const when = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  return (
    <>
      <section className="words data">
        <h2>{t("data.title")}</h2>
        <dl className="data-facts">
          <div><dt>{t("data.local")}</dt><dd>{t("data.localText")}</dd></div>
          <div><dt>{t("data.sent")}</dt><dd>{t("data.sentText", { name: ai })}</dd></div>
          <div><dt>{t("data.never")}</dt><dd>{t("data.neverText")}</dd></div>
        </dl>
        <Select label={t("data.keep")} value={String(settings.keepDays)} onValueChange={value => set({ keepDays: Number(value) })}
          options={KEEP.map(days => ({ value: String(days), label: days ? t("data.days", { n: days }) : t("data.forever") }))} />
        <details className="data-log">
          <summary>{t("data.log")}</summary>
          <p className="quiet">{t("data.logText")}</p>
          {state.log.length === 0 ? <p className="quiet">{t("data.logNone")}</p> : (
            <>
              <ul>{state.log.slice(-12).reverse().map((entry, i) => <li key={i}><span>{t(`log.${entry.what}`)}</span><span>{entry.where}</span><time className="quiet num">{when.format(entry.at)}</time></li>)}</ul>
              <Press small look="plain" onClick={() => void window.west.saveLog()}>{t("data.logSave")}</Press>
            </>
          )}
        </details>
        <div className="row"><Press small look="plain" className="danger" onClick={() => setAsking(true)}>{t("data.delete")}</Press>{LEGAL_READY && <><button className="link cap" onClick={() => window.west.openLegal("privacy")}>{t("legal.privacy")}</button><button className="link cap" onClick={() => window.west.openLegal("terms")}>{t("legal.terms")}</button></>}</div>
        <dialog ref={dialog} className="ask words" aria-labelledby="delete-title" onClose={() => setAsking(false)}>
          <h2 id="delete-title">{t("data.delete")}</h2>
          <p>{t("data.sure")}</p>
          {problem && <p className="problem" role="alert">{explain(problem)}</p>}
          <div className="row"><Press look="plain" autoFocus onClick={() => setAsking(false)}>{t("cancel")}</Press><Press className="danger" loading={busy} onClick={() => void send(() => window.west.deleteAll())}>{t("data.yes")}</Press></div>
        </dialog>
      </section>
      <section className="words health">
        <header><h2>{t("health.title")}</h2><Switch aria-label={t("health.title")} checked={settings.health} onCheckedChange={health => set({ health })} /></header>
        <p className="quiet">{t("health.text")}</p>
        {settings.health && (covered
          ? <Checkbox checked={settings.agreed} onCheckedChange={agreed => set({ agreed })}>{t("health.agree", { name: ai })}</Checkbox>
          : <p className="notice">{t("health.needKey")}</p>)}
        <p className="quiet small-print">{t("health.note")} {LEGAL_READY && <button className="link inline" onClick={() => window.west.openLegal("health")}>{t("health.more")}</button>}</p>
      </section>
    </>
  );
}
