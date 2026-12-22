import { compact } from "@west/shared/i18n/index";
import { levelFor } from "@west/shared/core/levels";
import { planFor, PLANS } from "@west/shared/core/plans";
import type { PlanId } from "@west/shared/core/types";
import { Scene } from "@west/shared/art/Scene";
import { West } from "@west/shared/art/West";
import { Press } from "@west/shared/ui/Press";
import { useEffect, useRef, useState } from "react";
import { useWest } from "../lib/west";
import { Icon } from "./Icon";

/** The same world, after dark. */
export function Paywall({ limitHit, onClose, onOwnAi }: { limitHit: boolean; onClose: () => void; onOwnAi: () => void }) {
  const { state, lang, t } = useWest();
  const [picked, setPicked] = useState<PlanId>(state.plan === "free" ? "gotit" : state.plan);
  const [told, setTold] = useState(false);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  const plan = planFor(picked);
  const length = (minutes: number) => (minutes < 60 ? t("plan.min", { n: minutes }) : t("plan.hours", { n: minutes / 60 }));
  const perks = [t("plan.tokens", { n: compact(lang, plan.tokens) }), t("plan.meeting", { n: length(plan.meetingMinutes) }), ...(plan.buddyHours ? [t("plan.buddy", { n: t("plan.hours", { n: plan.buddyHours }) })] : [])];
  return (
    <dialog ref={box} className="paywall" onCancel={event => { event.preventDefault(); onClose(); }} aria-labelledby="paywall-title">
      <div className="stars" aria-hidden="true">{Array.from({ length: 40 }, (_, i) => <i key={i} style={{ left: `${(i * 37 + 11) % 100}%`, top: `${(i * 53) % (Math.abs(((i * 37 + 11) % 100) - 50) < 40 ? 13 : 62)}%`, scale: `${0.5 + (i % 4) * 0.3}` }} />)}</div>
      <div className="paywall-scene"><Scene place={levelFor(state.points).next} night /></div>
      <div className="paywall-body">
        <header>
          <West size={104} outfit={state.settings.outfit} />
          <div><h1 id="paywall-title">{t(limitHit ? "plan.limitHit" : "plan.title")}</h1><p>{t(limitHit ? "plan.limitSub" : "plan.sub")}</p></div>
        </header>
        <div className="plans" role="radiogroup" aria-label={t("plan.see")}>
          {PLANS.map(p => (
            <label key={p.id} className="plan">
              <input type="radio" name="plan" checked={picked === p.id} onChange={() => { setPicked(p.id); setTold(false); }} />
              <span className="plan-name">{p.name}{state.plan === p.id && <small>{t("plan.current")}</small>}</span>
              <span className="plan-for">{t(`plan.${p.id}`)}</span>
              <span className="plan-price num"><b>${p.price}</b> {t("plan.month")}</span>
            </label>
          ))}
        </div>
        <ul className="perks" key={picked}>{perks.map(perk => <li key={perk}><Icon name="today" size={18} />{perk}</li>)}</ul>
        <div className="paywall-go">
          {told ? <p role="status" className="told">{t("plan.soon")}</p> : <Press look="sun" wide disabled={picked === state.plan} onClick={() => setTold(true)}>{picked === state.plan ? t("plan.current") : t("plan.pick", { plan: plan.name })}</Press>}
          <div className="row">
            {limitHit && <button className="link" onClick={onOwnAi}>{t("plan.ownAi")}</button>}
            <button className="link" onClick={onClose}>{t("plan.later")}</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
