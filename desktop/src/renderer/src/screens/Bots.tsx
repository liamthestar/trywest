import { COLORS, EXTRAS, EYES, MAX_BOT_NAME, MAX_BOTS, MAX_JOB, MOUTHS, SHAPES, TEAM, TEAM_MAX, TEAM_MIN, TEXTURES, teamOf, type BotColor } from "@west/shared/core/bots";
import type { Bot, BotLook, ProviderId } from "@west/shared/core/types";
import { Press } from "@west/shared/ui/Press";
import { Select } from "@west/shared/ui/uilib/select/select";
import { TextField } from "@west/shared/ui/uilib/text-field/text-field";
import { Textarea } from "@west/shared/ui/uilib/textarea/textarea";
import { useEffect, useRef, useState } from "react";
import { AI_NAMES, isReady, readyAis, useConnections, useModels } from "../lib/ais";
import { useWest } from "../lib/west";
import { BotFace } from "../parts/BotFace";
import { Icon } from "../parts/Icon";

type Draft = Omit<Bot, "createdAt">;
const COLOR_IDS = Object.keys(COLORS) as BotColor[];
const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const surprise = (): BotLook => ({ texture: any(TEXTURES), shape: any(SHAPES), color: any(COLOR_IDS), eyes: any(EYES), mouth: any(MOUTHS), extra: any(EXTRAS) });
const fresh = (): Draft => ({ id: crypto.randomUUID(), name: "", job: "", look: { texture: "fluffy", shape: "round", color: "sun", eyes: "dots", mouth: "smile", extra: "none" }, provider: null, model: "" });
/** The three on the first page, who show what's possible. */
const CAST: BotLook[] = [
  { texture: "crinkly", shape: "square", color: "pink", eyes: "sleepy", mouth: "flat", extra: "horns" },
  { texture: "fluffy", shape: "round", color: "sky", eyes: "wide", mouth: "open", extra: "none" },
  { texture: "jelly", shape: "pear", color: "mint", eyes: "one", mouth: "smile", extra: "leaf" },
];

export function Bots({ talk, go }: { talk: (thread: string) => void; go: (screen: "settings") => void }) {
  const { state, t } = useWest();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [teaming, setTeaming] = useState(false);
  const { bots, settings } = state, team = teamOf(state);

  if (editing) return <Editor key={editing.id} start={editing} isNew={!bots.some(bot => bot.id === editing.id)} done={() => setEditing(null)} talk={talk} go={go} />;
  if (bots.length === 0) return (
    <div className="page bots-first words">
      <div className="bots-cast" aria-hidden="true">{CAST.map((look, i) => <BotFace key={i} look={look} size={i === 1 ? 210 : 158} />)}</div>
      <h1>{t("bots.first")}</h1>
      <p className="quiet">{t("bots.firstText")}</p>
      <Press onClick={() => setEditing(fresh())}>{t("bots.make")}</Press>
    </div>
  );
  return (
    <div className="page words">
      <header className="page-head"><h1>{t("nav.bots")}</h1>{bots.length < MAX_BOTS && <Press small onClick={() => setEditing({ ...fresh(), look: surprise() })}>{t("bots.make")}</Press>}</header>
      <ul className="bot-grid">
        {bots.map(bot => (
          <li key={bot.id} className="bot-card" style={{ "--bot": COLORS[bot.look.color] } as React.CSSProperties}>
            <button className="bot-open" onClick={() => talk(bot.id)}>
              <BotFace look={bot.look} size={124} still />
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

function Editor({ start, isNew, done, talk, go }: { start: Draft; isNew: boolean; done: () => void; talk: (thread: string) => void; go: (screen: "settings") => void }) {
  const { state, t } = useWest();
  const [bot, setBot] = useState<Draft>(start);
  const [sure, setSure] = useState(false);
  const { look } = bot, { health, provider: wests } = state.settings;
  const { status } = useConnections();
  const models = useModels(bot.provider ?? "west", bot.provider !== null && isReady(bot.provider, status));
  const set = (patch: Partial<Draft>) => setBot(now => ({ ...now, ...patch }));
  const wear = (patch: Partial<BotLook>) => setBot(now => ({ ...now, look: { ...now.look, ...patch } }));
  const ready = bot.name.trim() !== "";
  const ais = [...new Set([...readyAis(status), ...(bot.provider ? [bot.provider] : [])])];

  // The stage hops when something changes.
  const stage = useRef<HTMLDivElement>(null), first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) stage.current?.animate([{ transform: "scale(.94, 1.05)" }, { transform: "scale(1.04, .97)" }, { transform: "none" }], { duration: 320, easing: "ease-out" });
  }, [look]);

  const pick = <K extends keyof BotLook>(part: K, options: readonly BotLook[K][], label: string, tile: (option: BotLook[K]) => React.ReactNode, name: (option: BotLook[K]) => string, kind = "") => (
    <fieldset className={`pick ${kind}`}>
      <legend>{label}</legend>
      <div>{options.map(option => <button key={option} type="button" aria-pressed={look[part] === option} aria-label={name(option)} title={name(option)} onClick={() => wear({ [part]: option } as Partial<BotLook>)}>{tile(option)}</button>)}</div>
    </fieldset>
  );
  const face = (patch: Partial<BotLook>, size = 52) => <BotFace look={{ ...look, ...patch }} size={size} still />;

  return (
    <form className="maker words" onSubmit={event => { event.preventDefault(); if (!ready) return; window.west.act({ type: "bot/save", bot }); if (isNew) talk(bot.id); else done(); }}>
      <div className="maker-stage" style={{ "--bot": COLORS[look.color] } as React.CSSProperties}>
        <button type="button" className="link maker-back" onClick={done}>{t("start.back")}</button>
        <div ref={stage}><BotFace look={look} size={280} name={bot.name || t("bots.new")} /></div>
        <p className="maker-name">{bot.name.trim() || t("bots.new")}</p>
        <Press small look="plain" type="button" onClick={() => set({ look: surprise() })}><span className="with-icon"><Icon name="dice" size={17} />{t("bots.surprise")}</span></Press>
      </div>
      <div className="maker-side">
        <div className="maker-scroll">
          {pick("texture", TEXTURES, t("bots.texture"), texture => <>{face({ texture }, 62)}<span>{t(`texture.${texture}`)}</span></>, texture => t(`texture.${texture}`), "named")}
          {pick("color", COLOR_IDS, t("bots.color"), color => <i style={{ background: COLORS[color] }} />, color => t(`color.${color}`), "swatches")}
          {pick("shape", SHAPES, t("bots.shape"), shape => face({ shape }), shape => t(`shape.${shape}`))}
          {pick("eyes", EYES, t("bots.eyes"), eyes => face({ eyes }), eyes => t(`eyes.${eyes}`), "close")}
          {pick("mouth", MOUTHS, t("bots.mouth"), mouth => face({ mouth }), mouth => t(`mouth.${mouth}`), "close low")}
          {pick("extra", EXTRAS, t("bots.extra"), extra => face({ extra }), extra => t(`extra.${extra}`))}
          <TextField label={t("bots.name")} value={bot.name} maxLength={MAX_BOT_NAME} onChange={event => set({ name: event.target.value })} autoComplete="off" />
          <div className="maker-job">
            <Textarea label={t("bots.job")} description={t("bots.jobHint")} value={bot.job} maxLength={MAX_JOB} minRows={3} maxRows={8} onChange={event => set({ job: event.target.value })} />
            {!bot.job && <div className="row">{(["bots.job1", "bots.job2", "bots.job3"] as const).map(key => <button key={key} type="button" className="idea" onClick={() => set({ job: t(key) })}>{t(key)}</button>)}</div>}
          </div>
          {!health && (
            <div className="maker-ai">
              <Select label={t("bots.ai")} value={bot.provider ?? "same"} onValueChange={value => set({ provider: value === "same" ? null : (value as ProviderId), model: "" })}
                options={[{ value: "same", label: t("bots.same"), description: AI_NAMES[wests] }, ...ais.map(id => ({ value: id, label: id === "west" ? t("ai.west") : AI_NAMES[id] }))]} />
              {models.length > 1 && <Select label={t("ai.model")} value={models.some(model => model.id === bot.model) ? bot.model : "auto"} onValueChange={value => set({ model: value === "auto" ? "" : value })} options={[{ value: "auto", label: t("ai.auto") }, ...models.map(model => ({ value: model.id, label: model.name }))]} />}
              <button type="button" className="link" onClick={() => go("settings")}>{t("bots.moreAi")}</button>
            </div>
          )}
          {!isNew && (sure
            ? <div className="maker-remove"><p>{t("bots.sure", { name: start.name })}</p><div className="row"><Press small type="button" className="danger" look="plain" onClick={() => { window.west.act({ type: "bot/remove", id: bot.id }); done(); }}>{t("bots.remove")}</Press><button type="button" className="link" onClick={() => setSure(false)}>{t("cancel")}</button></div></div>
            : <button type="button" className="link maker-delete" onClick={() => setSure(true)}>{t("bots.remove")}</button>)}
        </div>
        <footer><Press wide type="submit" disabled={!ready}>{isNew ? t("bots.create") : t("ai.save")}</Press></footer>
      </div>
    </form>
  );
}
