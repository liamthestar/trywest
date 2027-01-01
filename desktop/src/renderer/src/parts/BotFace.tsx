import type { BotLook } from "@west/shared/core/types";
import { memo, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { C, outline, skin } from "../lib/body";

interface Props { look: BotLook; size?: number; name?: string; mood?: "idle" | "busy"; still?: boolean; blank?: boolean; className?: string }

/** A bot, drawn from its look. It glances around unless it's still. Without a name it's decoration, and a blank one has no eyes. */
export const BotFace = memo(function BotFace({ look, size = 40, name, mood = "idle", still, blank, className }: Props) {
  const id = useId(), svg = useRef<SVGSVGElement>(null), first = useRef(true);
  const { texture, shape, color } = look, now = skin(texture, color);
  // The old material stays underneath while the new one fades in.
  const [[before, shown], setSkins] = useState([now, now]);
  if (shown !== now) setSkins([shown, now]);

  // A new look makes it swell and blink.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (still || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    svg.current?.querySelector(".bot-pop")?.animate([{ transform: "none" }, { transform: "scale(1.13)", offset: 0.45 }, { transform: "none" }], { duration: 360, easing: "ease-in-out" });
    svg.current?.querySelector(".bot-lids")?.animate([{ transform: "none" }, { transform: "scaleY(.14)", offset: 0.5 }, { transform: "none" }], { duration: 200, delay: 190 });
  }, [texture, shape, color, still]);

  // Each look starts at its own moment, so a group doesn't move in step.
  const start = -(([...`${color}${shape}${texture}`].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) >>> 0) % 97) / 10;
  return (
    <svg ref={svg} className={["bot", className].filter(Boolean).join(" ")} data-mood={mood} data-still={still || undefined} viewBox="0 0 200 200" width={size} height={size} role={name ? "img" : undefined} aria-label={name} aria-hidden={name ? undefined : true} style={{ "--start": `${start}s` } as CSSProperties}>
      <clipPath id={id}><path className="bot-edge" d={outline(shape)} style={{ d: `path("${outline(shape)}")` } as CSSProperties} /></clipPath>
      <g className="bot-pop"><g className="bot-body">
        <g clipPath={`url(#${id})`}>
          {!still && <image href={before} width="200" height="200" preserveAspectRatio="none" />}
          <image key={now} className={still ? undefined : "bot-skin"} href={now} width="200" height="200" preserveAspectRatio="none" />
        </g>
        {!blank && <g className="bot-eyes"><g className="bot-lids" fill="#fff">{[-1, 1].map(side => <rect key={side} x={C + side * 23 - 10} y={C - 8} width="20" height="40" rx="10" />)}</g></g>}
      </g></g>
    </svg>
  );
});
