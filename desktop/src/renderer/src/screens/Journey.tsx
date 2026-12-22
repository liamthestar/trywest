import { levelFor, pointsAt, STOPS, unlocked } from "@west/shared/core/levels";
import { City } from "@west/shared/art/City";
import type { SoundId } from "@west/shared/core/types";
import { play } from "@west/shared/ui/sound";
import { useWest } from "../lib/west";
import { Icon } from "../parts/Icon";

const SOUNDS: SoundId[] = ["off", "pop", "marimba", "bell"];

export function Journey() {
  const { state, t } = useWest();
  const { level, next, into, span } = levelFor(state.points);
  const open = unlocked(state.points);
  const lap = Math.floor((level - 1) / STOPS.length) * STOPS.length;
  const whereFor = (id: SoundId) => STOPS.find(stop => stop.reward?.id === id)?.place;
  // The trip runs right to left, so the furthest place is on the left.
  const stops = STOPS.map((stop, i) => ({ ...stop, level: lap + i + 1 })).reverse();
  return (
    <div className="page words">
      <header className="page-head"><h1>{t("journey.title")}</h1><p className="quiet num">{t("journey.next", { n: span - into, place: `place.${next}` })}</p></header>
      <ol className="stops" tabIndex={0} aria-label={t("journey.title")}>
        {stops.map(stop => {
          const here = stop.level === level, reached = stop.level <= level;
          return (
            <li key={stop.place} data-here={here || undefined} data-reached={reached || undefined} ref={here ? node => node?.scrollIntoView({ inline: "center", block: "nearest" }) : undefined}>
              <div className="stop-view"><City place={stop.place} still={!here} span={88} />{!reached && <span className="stop-lock"><Icon name="lock" size={16} /></span>}</div>
              <h3>{t(`place.${stop.place}`)}</h3>
              <p className="quiet num">{here ? t("journey.here") : t("journey.at", { n: pointsAt(stop.level) })}</p>
            </li>
          );
        })}
      </ol>
      <section className="choices">
        <h2>{t("journey.sounds")}</h2>
        <div className="sounds">
          {SOUNDS.map(id => {
            const has = open.sounds.includes(id), place = whereFor(id);
            return (
              <button key={id} aria-pressed={state.settings.sound === id} disabled={!has} onClick={() => { window.west.act({ type: "settings", patch: { sound: id } }); play(id); }}>
                <b>{t(`sound.${id}`)}</b>{!has && place && <small className="quiet">{t("journey.locked", { place: `place.${place}` })}</small>}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
