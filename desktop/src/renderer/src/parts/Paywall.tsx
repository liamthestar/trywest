import { PLANS } from "@west/shared/core/plans";
import type { PlanId } from "@west/shared/core/types";
import { West } from "@west/shared/art/West";
import { Plans } from "@west/shared/ui/Plans";
import { Press } from "@west/shared/ui/Press";
import { useEffect, useRef, useState } from "react";
import { useWest } from "../lib/west";

/** The next plan up stands out, whichever one you are on. */
export function Paywall({ limitHit, onClose, onOwnAi }: { limitHit: boolean; onClose: () => void; onOwnAi: () => void }) {
  const { state, lang, t } = useWest();
  const [picked, setPicked] = useState<PlanId | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  const next = PLANS[Math.min(PLANS.findIndex(p => p.id === state.plan) + 1, PLANS.length - 1)]!;
  return (
    <dialog ref={box} className="paywall" onCancel={event => { event.preventDefault(); onClose(); }} aria-labelledby="paywall-title">
      <div className="paywall-body">
        <header>
          <West size={76} outfit={state.settings.outfit} />
          <div><h1 id="paywall-title">{t(limitHit ? "plan.limitHit" : "plan.title")}</h1><p>{t(limitHit ? "plan.limitSub" : "plan.sub")}</p></div>
          {limitHit && <Press look="plain" onClick={onOwnAi}>{t("plan.ownAi")}</Press>}
        </header>
        <Plans lang={lang} t={t} best={next.id} action={(plan, best) => (
          <Press wide look={best ? "ink" : "plain"} disabled={plan.id === state.plan || plan.price === 0} onClick={() => setPicked(plan.id)}>{plan.id === state.plan ? t("plan.current") : t("plan.pick", { plan: plan.name })}</Press>
        )} />
      </div>
      <button className="paywall-close" onClick={onClose}>{t("plan.later")}</button>
      <p role="status" className="told" data-shown={picked ? "" : undefined}>{picked && t("plan.soon")}</p>
    </dialog>
  );
}
