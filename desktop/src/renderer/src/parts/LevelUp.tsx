import { levelFor, STOPS } from "@west/shared/core/levels";
import { Scene } from "@west/shared/art/Scene";
import { West } from "@west/shared/art/West";
import { Press } from "@west/shared/ui/Press";
import { useEffect, useRef } from "react";
import { play } from "@west/shared/ui/sound";
import { useWest } from "../lib/west";

const PAPER = ["#d9245d", "#ffc928", "#0b9a94", "#2b6fd0", "#ff9d1f"];

/** Arriving somewhere new. Shows once per level. */
export function LevelUp() {
  const { state, t } = useWest();
  const { level, place } = levelFor(state.points);
  const box = useRef<HTMLDialogElement>(null);
  const open = level > state.celebrated;
  const reward = level <= STOPS.length ? STOPS[level - 1]!.reward : null;
  useEffect(() => {
    if (!open) return;
    // The points land first.
    const timer = setTimeout(() => { box.current?.showModal(); play(state.settings.sound === "off" ? "off" : "marimba"); }, 1100);
    return () => clearTimeout(timer);
  }, [open, state.settings.sound]);
  if (!open) return null;
  const close = () => { box.current?.close(); window.west.act({ type: "level/celebrated" }); };
  const wear = () => {
    if (reward) window.west.act({ type: "settings", patch: reward.kind === "outfit" ? { outfit: reward.id } : { sound: reward.id } });
    close();
  };
  return (
    <dialog ref={box} className="levelup" onCancel={event => { event.preventDefault(); close(); }}>
      <div className="levelup-scene"><Scene place={place} /></div>
      <div className="confetti" aria-hidden="true">{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 29) % 100}%`, background: PAPER[i % PAPER.length], animationDelay: `${(i * 137) % 700}ms`, animationDuration: `${1700 + ((i * 211) % 1100)}ms`, rotate: `${(i * 47) % 360}deg` }} />)}</div>
      <West className="levelup-west" size={190} mood="cheer" outfit={reward?.kind === "outfit" ? reward.id : state.settings.outfit} />
      <div className="levelup-words">
        <p className="tag">{t("level.level", { n: level })}</p>
        <h1>{t("level.title", { place: `place.${place}` })}</h1>
        {reward && <p>{t("level.reward", { reward: `${reward.kind}.${reward.id}` })}</p>}
        <div className="row">
          {reward ? <><Press onClick={wear}>{t(reward.kind === "outfit" ? "level.wear" : "level.use")}</Press><Press look="plain" onClick={close}>{t("level.go")}</Press></> : <Press onClick={close}>{t("level.go")}</Press>}
        </div>
      </div>
    </dialog>
  );
}
