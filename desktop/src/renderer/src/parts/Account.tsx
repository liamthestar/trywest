import { PLANS, planFor } from "@west/shared/core/plans";
import { usageThisMonth } from "@west/shared/core/usage";
import { Popover } from "@west/shared/ui/uilib/popover/popover";
import type { ReactNode } from "react";
import type { ScreenId } from "../Main";
import { useNow, useWest } from "../lib/west";
import { Icon, type IconName } from "./Icon";
import { UpdateNow, UpdateReady } from "./Update";

interface Props { go: (screen: ScreenId) => void; seePlans: () => void; old: (() => void) | null }

/** You, at the bottom of the bots. Everything that isn't a bot is in here. */
export function Account({ go, seePlans, old }: Props) {
  const { state, t } = useWest();
  const now = useNow();
  const { plan, settings } = state, name = settings.name.trim() || t("nav.you");
  const usage = usageThisMonth(state.usage, plan, now), used = Math.min(100, Math.round((usage.west / usage.limit) * 100));
  const next = PLANS[PLANS.findIndex(one => one.id === plan) + 1];
  const waiting = state.drafts.filter(draft => draft.status === "waiting").length;
  const initials = name.split(/\s+/).slice(0, 2).map(part => [...part][0]).join("").toLocaleUpperCase(settings.lang);

  const item = (icon: IconName, label: string, pick: () => void, end?: ReactNode) => <button className="menu-item" onClick={pick}><Icon name={icon} size={19} /><span>{label}</span>{end}</button>;
  return (
    <div className="account-bar">
      <Popover placement="top-start" arrow={false} offset={8} className="menu" label={name} content={close => {
        const to = (screen: ScreenId) => () => { close(); go(screen); };
        return (
          <div className="menu-list">
            <UpdateReady />
            {item("usage", planFor(plan).name, to("usage"), <small className="num">{t("usage.used", { n: used })}</small>)}
            {next && item("upgrade", t("plan.up", { plan: next.name }), () => { close(); seePlans(); })}
            <hr />
            {item("settings", t("nav.settings"), to("settings"))}
            <Popover placement="right-end" arrow={false} offset={12} className="menu" label={t("nav.more")} content={
              <div className="menu-list">
                {item("today", t("nav.today"), to("today"))}
                {item("mail", t("nav.mail"), to("mail"), waiting > 0 && <em className="num">{waiting}</em>)}
                {item("meetings", t("nav.meetings"), to("meetings"))}
                {item("accounts", t("nav.connect"), to("accounts"))}
                {old && item("chat", t("nav.old"), () => { close(); old(); })}
              </div>
            }>
              <button className="menu-item"><Icon name="more" size={19} /><span>{t("nav.more")}</span>{waiting > 0 && <em className="num">{waiting}</em>}<Icon name="right" size={16} /></button>
            </Popover>
          </div>
        );
      }}>
        <button className="you-button"><i aria-hidden="true">{initials}</i><span>{name}</span>{waiting > 0 && <em className="num" title={t("nudge.drafts", { n: waiting })}>{waiting}</em>}</button>
      </Popover>
      <UpdateNow />
    </div>
  );
}
