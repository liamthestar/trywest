import { Logo } from "@west/shared/art/Logo";
import { MAX_BOTS, TEAM, TEAM_MIN, teamOf } from "@west/shared/core/bots";
import type { BotLook } from "@west/shared/core/types";
import { Popover } from "@west/shared/ui/uilib/popover/popover";
import type { ReactNode } from "react";
import { useWest } from "../lib/west";
import { Stack } from "../screens/Bots";
import { BotFace } from "./BotFace";
import { Icon } from "./Icon";

interface Props {
  /** The chat that's open, or "" while another screen is. */
  thread: string;
  /** The bot being made, shown here as it changes. */
  making: BotLook | null;
  open: (thread: string) => void;
  onMake: () => void;
  onTeam: () => void;
  children: ReactNode;
}

/** Your bots, each with the last thing said in its chat. */
export function Sidebar({ thread, making, open, onMake, onTeam, children }: Props) {
  const { state, t } = useWest();
  const { bots, team } = state, full = bots.length >= MAX_BOTS;
  const last = (id: string) => state.chat.findLast(message => message.thread === id)?.text.replace(/\s+/g, " ");
  const row = (id: string, face: ReactNode, name: string, line: string) => (
    <li key={id}><button className="bot-row" aria-current={thread === id ? "page" : undefined} onClick={() => open(id)}>{face}<span><b>{name}</b><small>{line}</small></span></button></li>
  );
  const plus = <button className="round" aria-label={t("bots.make")} title={t("bots.make")} disabled={full && Boolean(team)}><Icon name="plus" size={20} /></button>;
  return (
    <nav className="nav words" aria-label={t("nav.bots")}>
      <header className="nav-top">
        <Logo bare size={26} />
        {bots.length >= TEAM_MIN && !team ? (
          <Popover placement="bottom-end" arrow={false} offset={8} className="menu" label={t("bots.make")} content={close => (
            <div className="menu-list">
              <button className="menu-item" disabled={full} onClick={() => { close(); onMake(); }}><Icon name="bots" size={19} /><span>{t("bots.make")}</span></button>
              <button className="menu-item" onClick={() => { close(); onTeam(); }}><Icon name="people" size={19} /><span>{t("team.make")}</span></button>
            </div>
          )}>{plus}</Popover>
        ) : bots.length > 0 && <button {...plus.props} disabled={full} onClick={onMake} />}
      </header>
      <ul className="bot-rows">
        {team && row(TEAM, <Stack bots={teamOf(state).slice(0, 4)} size={23} />, team.name || t("team.title"), last(TEAM) ?? new Intl.ListFormat(state.settings.lang).format(teamOf(state).map(bot => bot.name)))}
        {bots.map(bot => row(bot.id, <BotFace look={bot.look} size={44} still />, bot.name, last(bot.id) ?? (bot.job || t("bots.ready"))))}
        {making && <li><div className="bot-row" aria-current="true"><BotFace look={making} size={44} /><span><b>{t("bots.new")}</b></span></div></li>}
      </ul>
      {children}
    </nav>
  );
}
