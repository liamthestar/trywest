import { levelFor } from "@west/shared/core/levels";
import { Roll } from "@west/shared/ui/uilib/motion";
import { useTicker } from "../lib/ticker";
import { useWest } from "../lib/west";

/** The total that finished tasks fly to. */
export function Points() {
  const { state, t } = useWest();
  const shown = useTicker(state.points, 620);
  const { level, into, span } = levelFor(state.points);
  return (
    <div className="points" data-points>
      <i className="coin" aria-hidden="true" />
      <div>
        <strong><Roll text={t("points", { n: shown })} align="start" /></strong>
        <span className="quiet">{t("level.level", { n: level })}</span>
      </div>
      <div className="points-bar" aria-hidden="true"><i style={{ transform: `scaleX(${into / span})` }} /></div>
    </div>
  );
}
