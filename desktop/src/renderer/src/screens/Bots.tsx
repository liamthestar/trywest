import { COLORS, MAX_BOT_NAME, MAX_BOTS, MAX_JOB, SHAPES, TEAM, TEAM_MAX, TEAM_MIN, TEXTURES, teamOf, type BotColor } from "@west/shared/core/bots";
import type { Bot, BotLook, ProviderId } from "@west/shared/core/types";
import { Press } from "@west/shared/ui/Press";
import { Select } from "@west/shared/ui/uilib/select/select";
import { TextField } from "@west/shared/ui/uilib/text-field/text-field";
import { Textarea } from "@west/shared/ui/uilib/textarea/textarea";
import { toast } from "@west/shared/ui/uilib/toast/toast";
import { useEffect, useState } from "react";
import { AI_NAMES, isReady, readyAis, useConnections, useModels } from "../lib/ais";
import { useWest } from "../lib/west";
import { BotFace } from "../parts/BotFace";
import { Icon } from "../parts/Icon";

type Draft = Omit<Bot, "createdAt">;
const COLOR_IDS = Object.keys(COLORS) as BotColor[];
/** How every new bot starts out. */
export const FIRST_LOOK: BotLook = { texture: "plain", shape: "round", color: "blue" };
const fresh = (): Draft => ({ id: crypto.randomUUID(), name: "", job: "", look: FIRST_LOOK, provider: null, model: "" });
const IDEAS = [
  { look: { texture: "plain", shape: "hexagon", color: "orange" }, name: "bots.idea1", text: "bots.idea1Text", job: "bots.job1" },
  { look: { texture: "plain", shape: "star", color: "pink" }, name: "bots.idea3", text: "bots.idea3Text", job: "bots.job3" },
] as const;

interface Props {
  /** The bot to change, when the person came here for that. */
  edit: string;
  talk: (thread: string, note?: "ready" | "saved") => void;
  /** Shows the bot being made in the menu too. */
  onLook: (look: BotLook | null) => void;
  go: (screen: "settings") => void;
}

export function Bots({ edit, talk, onLook, go }: Props) {
  const { state, t } = useWest();
  const { bots, settings } = state, team = teamOf(state);
  const [chosen, setEditing] = useState<Draft | null>(() => bots.find(bot => bot.id === edit) ?? null);
  const [first] = useState(fresh);
  const [teaming, setTeaming] = useState(false);
  // With no bots there's nothing to list, so this is where the first one is made.
  const editing = chosen ?? (bots.length === 0 ? first : null);

  if (editing) return <Editor key={editing.id} start={editing} isNew={!bots.some(bot => bot.id === editing.id)} done={bots.length === 0 ? undefined : edit ? () => talk(edit) : () => setEditing(null)} removed={() => setEditing(null)} talk={talk} onLook={onLook} go={go} />;
  return (
    <div className="page words">
      <header className="page-head"><h1>{t("nav.bots")}</h1>{bots.length < MAX_BOTS && <Press small onClick={() => setEditing(fresh())}>{t("bots.make")}</Press>}</header>
      <ul className="bot-grid">
        {bots.map(bot => (
          <li key={bot.id} className="bot-card" style={{ "--bot": COLORS[bot.look.color] } as React.CSSProperties}>
            <button className="bot-open" onClick={() => talk(bot.id)}>
              <BotFace look={bot.look} size={124} />
              <b>{bot.name}</b>
              <span>{bot.job || t("bots.noJob")}</span>
              <small>{AI_NAMES[(!settings.health && bot.provider) || settings.provider]}</small>
            </button>
            <button className="tool bot-edit" title={t("bots.edit", { name: bot.name })} aria-label={t("bots.edit", { name: bot.name })} onClick={() => setEditing(bot)}><Icon name="edit" size={18} /></button>
          </li>
        ))}
      </ul>
      {/* One bot isn't a team, so this waits for the second. */}
      {bots.length >= TEAM_MIN && (
        <section className="team">
          {teaming ? <TeamForm done={() => setTeaming(false)} /> : (
            <div className="team-line">
              <Stack bots={team.length ? team : bots.slice(0, 3)} size={52} />
              <div><h2>{state.team ? state.team.name || t("team.title") : t("team.ask")}</h2><p className="quiet">{state.team ? new Intl.ListFormat(settings.lang).format(team.map(bot => bot.name)) : t("team.hint")}</p></div>
              {state.team ? <><button className="link" onClick={() => setTeaming(true)}>{t("team.change")}</button><Press small onClick={() => talk(TEAM)}>{t("team.talk")}</Press></> : <Press small onClick={() => setTeaming(true)}>{t("team.make")}</Press>}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/** A few bots, close together. */
export const Stack = ({ bots, size }: { bots: readonly Bot[]; size: number }) => <span className="stack" style={{ "--size": `${size}px` } as React.CSSProperties}>{bots.map(bot => <BotFace key={bot.id} look={bot.look} size={size} still />)}</span>;

function TeamForm({ done }: { done: () => void }) {
  const { state, t } = useWest();
  const [name, setName] = useState(state.team?.name ?? "");
  const [chosen, setChosen] = useState<string[]>(state.team?.bots ?? []);
  const toggle = (id: string) => setChosen(now => (now.includes(id) ? now.filter(other => other !== id) : [...now, id]));
  return (
    <form className="team-form" onSubmit={event => { event.preventDefault(); window.west.act({ type: "team/save", name, bots: chosen }); done(); }}>
      <div><h2>{t("team.who")}</h2><p className="quiet">{t("team.pick", { from: TEAM_MIN, to: TEAM_MAX })}</p></div>
      <ul>{state.bots.map(bot => {
        const on = chosen.includes(bot.id);
        return <li key={bot.id}><button type="button" aria-pressed={on} disabled={!on && chosen.length >= TEAM_MAX} onClick={() => toggle(bot.id)}><BotFace look={bot.look} size={64} still /><span>{bot.name}</span>{on && <i><Icon name="check" size={14} /></i>}</button></li>;
      })}</ul>
      <TextField label={t("team.name")} value={name} maxLength={40} onChange={event => setName(event.target.value)} />
      <div className="row">
        <Press small type="submit" disabled={chosen.length < TEAM_MIN}>{t("ai.save")}</Press>
        <button type="button" className="link" onClick={done}>{t("cancel")}</button>
        {state.team && <button type="button" className="link" onClick={() => { window.west.act({ type: "team/remove" }); done(); }}>{t("team.remove")}</button>}
      </div>
    </form>
  );
}

interface EditorProps extends Pick<Props, "talk" | "onLook" | "go"> { start: Draft; isNew: boolean; done?: () => void; removed: () => void }
function Editor({ start, isNew, done, removed, talk, onLook, go }: EditorProps) {
  const { state, t } = useWest();
  const [bot, setBot] = useState<Draft>(start);
  const [more, setMore] = useState(false);
  const [sure, setSure] = useState(false);
  const { look } = bot, { health, provider: wests } = state.settings;
  const { status } = useConnections();
  const models = useModels(bot.provider ?? "west", bot.provider !== null && isReady(bot.provider, status));
  const set = (patch: Partial<Draft>) => setBot(now => ({ ...now, ...patch }));
  const ready = bot.name.trim() !== "";
  const ais = [...new Set([...readyAis(status), ...(bot.provider ? [bot.provider] : [])])];
  useEffect(() => onLook(look), [look, onLook]);
  useEffect(() => () => onLook(null), [onLook]);

  const save = () => {
    if (!ready) return;
    window.west.act({ type: "bot/save", bot });
    // A chat with messages in it has no room for the note.
    if (!isNew && state.chat.some(message => message.thread === bot.id)) toast(t("bots.saved"));
    talk(bot.id, isNew ? "ready" : "saved");
  };
  const row = <K extends keyof BotLook>(part: K, options: readonly BotLook[K][], tile: (option: BotLook[K]) => React.ReactNode, name: (option: BotLook[K]) => string) => (
    <div className={`pick pick-${part}`} role="group" aria-label={t(`bots.${part}`)}>
      {options.map(option => <button key={option} type="button" aria-pressed={look[part] === option} aria-label={name(option)} title={name(option)} onClick={() => set({ look: { ...look, [part]: option } })}>{tile(option)}</button>)}
    </div>
  );

  return (
    <form className="maker words" onSubmit={event => { event.preventDefault(); save(); }}>
      <header className="maker-head"><BotFace look={look} size={26} still /><h1>{t(isNew ? "bots.new" : "bots.editBot")}</h1>{done && <button type="button" className="link" onClick={done}>{t("cancel")}</button>}</header>
      <div className="maker-main">
        <BotFace look={look} size={148} name={bot.name.trim() || t("bots.new")} />
        {row("color", COLOR_IDS, color => <i style={{ background: COLORS[color], color: COLORS[color] }} />, color => t(`color.${color}`))}
        {row("shape", SHAPES, shape => <BotFace look={{ texture: "plain", shape, color: look.color }} size={39} still />, shape => t(`shape.${shape}`))}
        {row("texture", TEXTURES, texture => <><i><BotFace look={{ texture, shape: "round", color: look.color }} size={48} still blank /></i><span>{t(`texture.${texture}`)}</span></>, texture => t(`texture.${texture}`))}
        <div className="maker-name">
          <TextField label={t("bots.name")} placeholder={t("bots.new")} value={bot.name} maxLength={MAX_BOT_NAME} onChange={event => set({ name: event.target.value })} autoComplete="off" />
          <button type="button" className="maker-more" aria-expanded={more} onClick={() => setMore(!more)}>{t("bots.more")}<Icon name="plus" size={15} /></button>
        </div>
        {more && (
          <div className="maker-extra">
            <Textarea label={t("bots.job")} description={t("bots.jobHint")} value={bot.job} maxLength={MAX_JOB} minRows={3} maxRows={8} onChange={event => set({ job: event.target.value })} />
            {!bot.job && <div className="row">{(["bots.job1", "bots.job2", "bots.job3"] as const).map(key => <button key={key} type="button" className="idea" onClick={() => set({ job: t(key) })}>{t(key)}</button>)}</div>}
            {!health && (
              <>
                <Select label={t("bots.ai")} value={bot.provider ?? "same"} onValueChange={value => set({ provider: value === "same" ? null : (value as ProviderId), model: "" })}
                  options={[{ value: "same", label: t("bots.same"), description: AI_NAMES[wests] }, ...ais.map(id => ({ value: id, label: id === "west" ? t("ai.west") : AI_NAMES[id] }))]} />
                {models.length > 1 && <Select label={t("ai.model")} value={models.some(model => model.id === bot.model) ? bot.model : "auto"} onValueChange={value => set({ model: value === "auto" ? "" : value })} options={[{ value: "auto", label: t("ai.auto") }, ...models.map(model => ({ value: model.id, label: model.name }))]} />}
                <button type="button" className="link" onClick={() => go("settings")}>{t("bots.moreAi")}</button>
              </>
            )}
          </div>
        )}
        <Press type="submit" disabled={!ready}>{t(isNew ? "bots.start" : "bots.save")}</Press>
        {!isNew && (sure
          ? <div className="maker-remove"><p>{t("bots.sure", { name: start.name })}</p><div className="row"><Press small type="button" className="danger" look="plain" onClick={() => { window.west.act({ type: "bot/remove", id: bot.id }); removed(); }}>{t("bots.remove")}</Press><button type="button" className="link" onClick={() => setSure(false)}>{t("cancel")}</button></div></div>
          : <button type="button" className="link" onClick={() => setSure(true)}>{t("bots.remove")}</button>)}
      </div>
      {isNew && (
        <section className="maker-ideas">
          <h2>{t("bots.ideas")}</h2>
          <div>{IDEAS.map(idea => (
            <button key={idea.name} type="button" onClick={event => { event.currentTarget.closest(".screen")?.scrollTo({ top: 0, behavior: "smooth" }); set({ name: t(idea.name), job: t(idea.job), look: idea.look }); setMore(true); }}>
              <BotFace look={idea.look} size={62} /><span><b>{t(idea.name)}</b>{t(idea.text)}</span>
            </button>
          ))}</div>
        </section>
      )}
    </form>
  );
}
