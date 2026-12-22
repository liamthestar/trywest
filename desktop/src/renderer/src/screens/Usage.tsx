import { compact } from "@west/shared/i18n/index";
import { usageThisMonth } from "@west/shared/core/usage";
import { planFor } from "@west/shared/core/plans";
import { Press } from "@west/shared/ui/Press";
import { useState } from "react";
import { useBuddy } from "../lib/buddy";
import { useNow, useWest } from "../lib/west";

const FEATURES = ["chat", "screen", "mail", "notes", "reply"] as const;

export function Usage({ seePlans }: { seePlans: () => void }) {
  const { state, lang, t } = useWest();
  const now = useNow();
  const { time, say } = useBuddy();
  const usage = usageThisMonth(state.usage, state.plan, now);
  const [shown, setShown] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const total = FEATURES.reduce((sum, feature) => sum + usage.byFeature[feature], 0);
  const most = Math.max(...FEATURES.map(feature => usage.byFeature[feature]), 1);
  const tallest = Math.max(...usage.byDay.map(day => day.west + day.own), 1);
  const month = new Date(now);
  const date = (day: number) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "short" }).format(new Date(month.getFullYear(), month.getMonth(), day));
  const full = (n: number) => new Intl.NumberFormat(lang).format(n);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const active = shown === null ? null : usage.byDay[shown - 1];

  return (
    <div className="page words">
      <header className="page-head"><h1>{t("usage.title")}</h1><p className="quiet">{t("usage.resets")}</p></header>
      <section className="tank">
        <div className="tank-words">
          <p className="tank-left">{t("usage.left", { n: compact(lang, usage.left) })}</p>
          <p className="quiet">{t("usage.of", { n: compact(lang, usage.limit) })} · {planFor(state.plan).name}</p>
        </div>
        <div className="tank-bar" role="meter" aria-label={t("usage.title")} aria-valuemin={0} aria-valuemax={usage.limit} aria-valuenow={Math.min(usage.west, usage.limit)} data-low={usage.left < usage.limit * 0.15 || undefined}><i style={{ transform: `scaleX(${usage.left / usage.limit})` }} /></div>
        <div className="row"><p className="quiet">{t("usage.ownNote")}</p>{state.plan !== "workaholic" && <Press small onClick={seePlans}>{t("plan.see")}</Press>}</div>
      </section>
      {time && (
        <section className="tank buddy">
          <p className="tank-left">{t("buddy.left", { n: say(time.limit - time.used) })}</p>
          <div className="tank-bar" role="meter" aria-label={t("plan.bud")} aria-valuemin={0} aria-valuemax={time.limit} aria-valuenow={time.used} aria-valuetext={t("buddy.used", { used: say(time.used), n: say(time.limit) })} data-low={time.used > time.limit * 0.85 || undefined}><i style={{ transform: `scaleX(${1 - time.used / time.limit})` }} /></div>
          <p className="quiet">{t("buddy.used", { used: say(time.used), n: say(time.limit) })}{time.extra > 0 && <> · {t("buddy.extra", { n: say(time.extra) })}</>}</p>
        </section>
      )}
      {total === 0 ? <p className="quiet usage-none">{t("usage.none")}</p> : (
        <>
          <section>
            <h2>{t("usage.what")}</h2>
            <ul className="uses">{FEATURES.map(feature => (
              <li key={feature}><span>{t(`usage.${feature}`)}</span><span className="uses-track"><i style={{ width: `${(usage.byFeature[feature] / most) * 100}%` }} /></span><b className="num">{compact(lang, usage.byFeature[feature])}</b></li>
            ))}</ul>
          </section>
          <section className="days-chart">
            <div className="page-head">
              <h2>{t("usage.days")}</h2>
              <p className="legend"><span><i className="west-key" />{t("usage.west")}</span><span><i className="own-key" />{t("usage.own")}</span></p>
            </div>
            {table ? (
              <table><thead><tr><th scope="col">{t("usage.days")}</th><th scope="col">{t("usage.west")}</th><th scope="col">{t("usage.own")}</th></tr></thead>
                <tbody>{usage.byDay.filter(day => day.west + day.own > 0).map(day => <tr key={day.day}><th scope="row">{date(day.day)}</th><td className="num">{full(day.west)}</td><td className="num">{full(day.own)}</td></tr>)}</tbody></table>
            ) : (
              <div className="plot" onPointerLeave={() => setShown(null)}>
                <span className="plot-top num" aria-hidden="true">{compact(lang, tallest)}</span>
                <div className="plot-days" role="img" aria-label={`${t("usage.days")}: ${full(total)}`}>
                  {Array.from({ length: daysInMonth }, (_, i) => {
                    const day = usage.byDay[i];
                    return (
                      <div key={i} className="plot-day" data-on={shown === i + 1 || undefined} onPointerEnter={() => setShown(day ? i + 1 : null)}>
                        {day && day.own > 0 && <i className="own-key" style={{ height: `${(day.own / tallest) * 100}%` }} />}
                        {day && day.west > 0 && <i className="west-key" style={{ height: `${(day.west / tallest) * 100}%` }} />}
                      </div>
                    );
                  })}
                </div>
                <div className="plot-axis quiet num" aria-hidden="true"><span>{date(1)}</span><span>{date(daysInMonth)}</span></div>
                {active && (
                  <div className="plot-tip" style={{ left: `${((shown! - 0.5) / daysInMonth) * 100}%` }}>
                    <b>{date(active.day)}</b>
                    <span><i className="west-key" />{t("usage.west")} <b className="num">{full(active.west)}</b></span>
                    <span><i className="own-key" />{t("usage.own")} <b className="num">{full(active.own)}</b></span>
                  </div>
                )}
              </div>
            )}
            <label className="table-switch"><input type="checkbox" checked={table} onChange={event => setTable(event.target.checked)} />{t("usage.table")}</label>
          </section>
        </>
      )}
    </div>
  );
}
