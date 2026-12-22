import { Logo } from "@west/shared/art/Logo";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSidekick } from "./lib/sidekick";
import { draw } from "./lib/draw";

const useSize = () => {
  const [size, setSize] = useState({ width: innerWidth, height: innerHeight });
  useEffect(() => {
    const measure = () => setSize({ width: innerWidth, height: innerHeight });
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, []);
  return size;
};

/** What West draws over the screen, and West himself beside the mouse. */
export function Marks() {
  const side = useSidekick();
  const size = useSize();
  const buddy = useRef<HTMLDivElement>(null);
  const points = side?.answer?.points;
  const drawn = useMemo(() => (points ?? []).map(point => ({ point, ...draw(point.box, point.mark, size) })), [points, size]);
  const talking = side?.status === "talking", step = side?.step ?? -1;
  // Every mark stays up once the talking is over.
  const shown = !side || !drawn.length ? 0 : talking ? step + 1 : side.status === "off" ? drawn.length : 0;
  const at = talking && step >= 0 ? drawn[step]?.spot : undefined;
  const goal = useRef<{ x: number; y: number } | undefined>(undefined);
  goal.current = at;

  useEffect(() => {
    let mouse: { x: number; y: number } | null = null, now: { x: number; y: number } | null = null, frame = 0;
    const stop = window.west.onSpot(spot => { mouse = spot; });
    const move = () => {
      frame = requestAnimationFrame(move);
      const to = goal.current ?? (mouse && { x: mouse.x + 20, y: mouse.y + 22 });
      if (!to || !buddy.current) return;
      const ease = goal.current ? 0.1 : 0.24;
      now = now ? { x: now.x + (to.x - now.x) * ease, y: now.y + (to.y - now.y) * ease } : to;
      buddy.current.style.transform = `translate(${now.x}px, ${now.y}px)`;
    };
    move();
    return () => { stop(); cancelAnimationFrame(frame); };
  }, []);

  return (
    <div className="marks" aria-hidden="true">
      <svg width={size.width} height={size.height}>
        {drawn.slice(0, shown).map(({ strokes }, i) => (
          <g key={`${side!.turn}-${i}`} data-now={(talking && i === step) || undefined}>
            {strokes.map((d, s) => [<path key={`b${s}`} className="mark-edge" d={d} pathLength={1} style={{ animationDelay: `${s * 340}ms` }} />, <path key={s} className="mark-ink" d={d} pathLength={1} style={{ animationDelay: `${s * 340}ms` }} />])}
          </g>
        ))}
      </svg>
      {drawn.slice(0, shown).map(({ point, label }, i) => point.label && <span key={`${side!.turn}-${i}`} className="mark-label" data-at={label.at} data-now={(talking && i === step) || undefined} style={{ left: label.x, top: label.y }}>{point.label}</span>)}
      <div ref={buddy} className="mouse-buddy" data-on={(side && side.status !== "off") || undefined} data-status={side?.status}><Logo bare hop={side?.status === "thinking"} size={22} /></div>
    </div>
  );
}
