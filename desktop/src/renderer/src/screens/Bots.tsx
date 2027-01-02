import { COLORS, MAX_BOT_NAME, MAX_JOB, SHAPES, TEAM, TEAM_MAX, TEAM_MIN, TEXTURES, type BotColor } from "@west/shared/core/bots";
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
  /** The bot to change. Anything else makes a new one. */
  edit: string;
  talk: (thread: string, note?: "ready" | "saved") => void;
  /** Shows the bot being made beside the others. */
  onLook: (look: BotLook | null) => void;
  /** Missing while there is no bot to go back to. */
  done?: () => void;
  removed: () => void;
  go: (screen: "settings") => void;
}

export function Maker({ edit, ...props }: Props) {
  const { state } = useWest();
  const [start] = useState<Draft>(() => state.bots.find(bot => bot.id === edit) ?? fresh());
  return <Editor start={start} isNew={start.id !== edit} {...props} />;
}

/** A few bots, close together. */
export const Stack = ({ bots, size }: { bots: readonly Bot[]; size: number }) => <span className="stack" style={{ "--size": `${size}px` } as React.CSSProperties}>{bots.map(bot => <BotFace key={bot.id} look={bot.look} size={size} still />)}</span>;

export function TeamMaker({ talk, done }: { talk: (thread: string) => void; done: () => void }) {
  const { state, t } = useWest();
  const [name, setName] = useState(state.team?.name ?? "");
  const [chosen, setChosen] = useState<string[]>(state.team?.bots ?? []);
  const toggle = (id: string) => setChosen(now => (now.includes(id) ? now.filter(other => other !== id) : [...now, id]));
  return (
    <form className="page team-form words" onSubmit={event => { event.preventDefault(); window.west.act({ type: "team/save", name, bots: chosen }); talk(TEAM); }}>
      <div><h1>{t("team.who")}</h1><p className="quiet">{t("team.pick", { from: TEAM_MIN, to: TEAM_MAX })}</p></div>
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

interface EditorProps extends Omit<Props, "edit"> { start: Draft; isNew: boolean }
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
