import { useState, type ReactNode } from "react";
import { BUDDY_OWN_AI_HOURS, PLANS, REPLY_TOKENS, type Plan } from "../core/plans";
import type { Lang, PlanId } from "../core/types";
import { compact, type Key, type Values } from "../i18n/index";
import { Roll, TextMorph } from "./uilib/motion";
import { SegmentedControl } from "./uilib/segmented-control/segmented-control";
import "./plans.css";

interface Props {
  lang: Lang;
  t: (key: Key, values?: Values) => string;
  /** The plan that stands out. */
  best: PlanId;
  /** The button on each card. */
  action: (plan: Plan, best: boolean) => ReactNode;
}

const times = (now: number, before: number) => Math.round((now / before) * 10) / 10;
const Tick = () => <svg className="tick" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3.2 8.6l3 3 6.6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** A value next to the one it replaces, so each step up shows what it changes. */
function Step({ label, tag, before, now, extra }: { label: string; tag?: string; before?: string; now: string; extra?: string }) {
  return (
    <div className={tag ? "step tagged" : "step"}>
      <dt>{label}{tag && <small>{tag}</small>}</dt>
      <dd className="num">
        {before && before !== now && <span className="was" aria-hidden="true">{before}<svg viewBox="0 0 16 16" width="13" height="13"><path d="M3 8h9.5M9 4.5L12.5 8 9 11.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span>}
        <b><span className="sr">{now}</span><Roll text={now} /></b>
      </dd>
      {extra && <dd className="extra num">{extra}</dd>}
    </div>
  );
}

/** Every plan next to the one below it, then all of them side by side. */
export function Plans({ lang, t, best, action }: Props) {
  const [ai, setAi] = useState<"west" | "own">("west");
  const own = ai === "own";
  const number = new Intl.NumberFormat(lang);
  const hours = (n: number) => t("plan.h", { n });
  const length = (minutes: number) => (minutes < 60 ? t("plan.min", { n: minutes }) : hours(minutes / 60));
  const tokens = (plan: Plan) => (own ? t("plan.noLimit") : compact(lang, plan.tokens));
  const replies = (plan: Plan) => Math.round(plan.tokens / REPLY_TOKENS);
  const perDay = t("plan.perDay", { n: hours(BUDDY_OWN_AI_HOURS) });
  const rows: [string, (plan: Plan) => ReactNode, string?][] = [
    [t("plan.ai"), tokens],
    ...(own ? [] : [[t("plan.repliesRow"), (plan: Plan) => number.format(replies(plan))] as [string, (plan: Plan) => ReactNode]]),
    [t("plan.meet"), plan => length(plan.meetingMinutes)],
    [t("plan.budRow"), plan => hours(plan.buddyHours), t("call.early")],
    [t("plan.budOwn"), () => perDay, t("call.early")],
    ...(["plan.ownFree", "plan.f1", "plan.f2", "plan.f3"] as const).map((key): [string, () => ReactNode] => [t(key), () => <><Tick /><span className="sr">{t("plan.yes")}</span></>]),
  ];
  return (
    <div className="plans-all">
      <SegmentedControl className="plans-ai" label={t("plan.who")} value={ai} onValueChange={setAi} options={[{ value: "west", label: t("plan.west") }, { value: "own", label: t("plan.own") }]} />
      <ol className="tiers">
        {PLANS.map((plan, i) => {
          const below = PLANS[i - 1];
          return (
            <li key={plan.id} className={plan.id === best ? "tier best" : "tier"}>
              <div className="tier-top">
                <h3>{plan.name}</h3>
                {below && <span className="jump num"><TextMorph text={own ? t("plan.timesMeet", { n: times(plan.meetingMinutes, below.meetingMinutes) }) : t("plan.times", { n: times(plan.tokens, below.tokens) })} /></span>}
              </div>
              <p className="tier-for">{t(`plan.${plan.id}`)}</p>
              <p className="tier-price num"><b>${plan.price}</b> {t("plan.month")}</p>
              <div className="tier-go">{action(plan, plan.id === best)}</div>
              <div className="tier-steps">
                <p className="tier-more">{below ? t("plan.more", { n: plan.price - below.price, plan: below.name }) : t("plan.start")}</p>
                <dl>
                  <Step label={t("plan.ai")} before={below && tokens(below)} now={tokens(plan)} />
                  <Step label={t("plan.meet")} before={below && length(below.meetingMinutes)} now={length(plan.meetingMinutes)} />
                  <Step label={t("plan.bud")} tag={t("call.early")} before={below && hours(below.buddyHours)} now={hours(plan.buddyHours)} extra={own ? perDay : undefined} />
                </dl>
              </div>
              <ul className="tier-has">
                {below ? <li><Tick />{t("plan.all", { plan: below.name })}</li> : (["plan.f1", "plan.f2", "plan.f3"] as const).map(key => <li key={key}><Tick />{t(key)}</li>)}
                <li><Tick />{own ? t("plan.ownReplies") : t("plan.replies", { n: replies(plan) })}</li>
              </ul>
            </li>
          );
        })}
      </ol>
      <table className="side" aria-label={t("plan.compare")}>
        <thead>
          <tr><th scope="col">{t("plan.compare")}</th>{PLANS.map(plan => <th scope="col" key={plan.id} className={plan.id === best ? "best" : undefined}>{plan.name}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(([label, value, tag]) => (
            <tr key={label}><th scope="row">{label}{tag && <small>{tag}</small>}</th>{PLANS.map(plan => <td key={plan.id} className={plan.id === best ? "num best" : "num"}>{value(plan)}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <p className="plans-tax">{t("plan.tax")}</p>
    </div>
  );
}
