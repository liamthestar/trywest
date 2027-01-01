import type { BotLook } from "@west/shared/core/types";
import { memo, useId, type CSSProperties, type ReactNode } from "react";
import { CX, CY, drawBody, tone, type Body } from "../lib/body";

const drawn = new Map<string, Body>();
function bodyOf({ texture, shape, color }: BotLook, fine: boolean): Body {
  const key = [texture, shape, color, fine].join();
  let body = drawn.get(key);
  if (!body) {
    // Trying out every colour shouldn't fill the memory.
    if (drawn.size > 120) drawn.clear();
    drawn.set(key, (body = drawBody({ texture, shape, color }, fine)));
  }
  return body;
}

interface Props { look: BotLook; size?: number; name?: string; mood?: "idle" | "busy"; still?: boolean; className?: string }

/** A bot, drawn from its look. Without a name it's decoration. */
export const BotFace = memo(function BotFace({ look, size = 40, name, mood = "idle", still, className }: Props) {
  const id = useId(), fine = size >= 56, body = bodyOf(look, fine);
  const { texture } = look, { base, dark, light, top, side } = body, clip = texture === "knitted";
  // Dark bots get light features, so they can still be read.
  const ink = look.color === "coal" ? "#f6f1ea" : "#2a1a26";
  return (
    <svg className={["bot", className].filter(Boolean).join(" ")} data-mood={mood} data-texture={texture} data-still={still || undefined} viewBox="0 0 200 200" width={size} height={size} role={name ? "img" : undefined} aria-label={name} aria-hidden={name ? undefined : true} style={{ "--bot": base } as CSSProperties}>
      <defs>
        <radialGradient id={`${id}s`} cx=".36" cy=".26" r=".82"><stop offset="0" stopColor={tone(base, texture === "jelly" ? 0.6 : 0.34)} /><stop offset=".5" stopColor={base} /><stop offset="1" stopColor={tone(base, -0.26)} /></radialGradient>
        {clip && <clipPath id={`${id}c`}><path d={body.outline} /></clipPath>}
      </defs>
      <ellipse className="bot-shadow" cx={CX} cy="188" rx={side * 0.72} ry="6" />
      <g className="bot-body">
        <Behind extra={look.extra} top={top} side={side} base={base} dark={dark} />
        {texture === "regular" && <><path d={body.outline} fill={`url(#${id}s)`} /><ellipse cx={CX - side * 0.42} cy={top + 25} rx="17" ry="9" fill="#fff" opacity=".5" transform={`rotate(-28 ${CX - side * 0.42} ${top + 25})`} /></>}
        {texture === "jelly" && (
          <>
            <path d={body.outline} fill={`url(#${id}s)`} opacity=".82" stroke={tone(base, -0.18)} strokeWidth="2.5" strokeOpacity=".5" />
            <path d={body.outline} fill="none" stroke="#fff" strokeWidth="4" opacity=".38" transform={`translate(${CX * 0.09} ${CY * 0.09}) scale(.91)`} />
            <g fill="#fff"><circle cx="68" cy="146" r="6" opacity=".34" /><circle cx="136" cy="134" r="4" opacity=".4" /><circle cx="126" cy="154" r="7" opacity=".26" /><circle cx="82" cy="160" r="3" opacity=".4" /></g>
            <path d={`M${CX - side * 0.62} ${top + 42}Q${CX - side * 0.5} ${top + 14} ${CX - 8} ${top + 11}`} fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" opacity=".75" />
          </>
        )}
        <g clipPath={clip ? `url(#${id}c)` : undefined}>{body.pieces.map((piece, i) => <path key={i} d={piece.d} fill={piece.fill ?? "none"} stroke={piece.stroke} strokeWidth={piece.width} strokeLinecap="round" strokeLinejoin="round" opacity={piece.opacity} />)}</g>
        <Eyes eyes={look.eyes} ink={ink} dark={dark} />
        <Mouth mouth={look.mouth} ink={ink} />
        <Front extra={look.extra} one={look.eyes === "one"} top={top} light={light} ink={ink} />
      </g>
    </svg>
  );
});

const Y = CY - 8;
function Eyes({ eyes, ink, dark }: { eyes: BotLook["eyes"]; ink: string; dark: string }) {
  const pair = (draw: (x: number) => ReactNode) => <g className="bot-eyes">{[CX - 22, CX + 22].map(x => <g key={x}>{draw(x)}</g>)}</g>;
  if (eyes === "dots") return pair(x => <><ellipse cx={x} cy={Y} rx="7.5" ry="9" fill={ink} /><circle cx={x - 2.5} cy={Y - 3.5} r="2.6" fill={ink === "#2a1a26" ? "#fff" : "#2a1a26"} /></>);
  if (eyes === "wide") return pair(x => <><circle cx={x} cy={Y} r="16" fill="#fff" stroke={dark} strokeWidth="1.5" /><circle cx={x + (x < CX ? 3 : -3)} cy={Y + 1} r="8" fill="#2a1a26" /><circle cx={x + (x < CX ? 0 : -6)} cy={Y - 3} r="2.8" fill="#fff" /></>);
  if (eyes === "sleepy") return pair(x => <><circle cx={x} cy={Y} r="14.5" fill="#fff" stroke={dark} strokeWidth="1.5" /><circle cx={x} cy={Y + 5} r="6.5" fill="#2a1a26" /><path d={`M${x - 15.5} ${Y + 1}A15.5 15.5 0 0 1 ${x + 15.5} ${Y + 1}Z`} fill={dark} /></>);
  if (eyes === "happy") return <g fill="none" stroke={ink} strokeWidth="5.5" strokeLinecap="round">{[CX - 22, CX + 22].map(x => <path key={x} d={`M${x - 10} ${Y + 4}Q${x} ${Y - 13} ${x + 10} ${Y + 4}`} />)}</g>;
  return <g className="bot-eyes"><circle cx={CX} cy={Y - 3} r="24" fill="#fff" stroke={dark} strokeWidth="1.5" /><circle cx={CX} cy={Y - 1} r="12" fill="#2a1a26" /><circle cx={CX - 5} cy={Y - 7} r="4" fill="#fff" /></g>;
}

function Mouth({ mouth, ink }: { mouth: BotLook["mouth"]; ink: string }) {
  const y = CY + 20, stroke = { fill: "none", stroke: ink, strokeWidth: 5, strokeLinecap: "round" as const };
  if (mouth === "smile") return <path d={`M${CX - 13} ${y}Q${CX} ${y + 14} ${CX + 13} ${y}`} {...stroke} />;
  if (mouth === "small") return <path d={`M${CX - 5} ${y + 3}Q${CX} ${y + 8} ${CX + 5} ${y + 3}`} {...stroke} />;
  if (mouth === "flat") return <path d={`M${CX - 11} ${y + 4}H${CX + 11}`} {...stroke} />;
  if (mouth === "open") return <><path d={`M${CX - 15} ${y - 1}H${CX + 15}Q${CX + 14} ${y + 18} ${CX} ${y + 18}T${CX - 15} ${y - 1}Z`} fill="#4a1426" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" /><path d={`M${CX - 8} ${y + 14}Q${CX} ${y + 5} ${CX + 8} ${y + 14}Q${CX} ${y + 19} ${CX - 8} ${y + 14}Z`} fill="#f2788a" /></>;
  return <><path d={`M${CX + 1} ${y + 7}V${y + 14}a6.5 6.5 0 0 0 13 0V${y + 2}Z`} fill="#f2788a" stroke="#b8455c" strokeWidth="1.5" /><path d={`M${CX - 14} ${y}Q${CX} ${y + 14} ${CX + 15} ${y - 1}`} {...stroke} /></>;
}

interface ExtraProps { extra: BotLook["extra"]; top: number; side: number; base: string; dark: string }
/** What sits behind the head. */
function Behind({ extra, top, side, base, dark }: ExtraProps) {
  const x = Math.min(side * 0.6, 38);
  if (extra === "ears") return <>{[-1, 1].map(way => <g key={way} transform={`translate(${CX + way * x} ${top + 17}) rotate(${way * 20}) scale(${way} 1)`}><path d="M-19 10Q-15 -32 4 -37Q20 -24 21 14Z" fill={tone(base, -0.14)} /><path d="M-9 8Q-7 -18 4 -23Q12 -14 12 10Z" fill={tone(base, 0.42)} /></g>)}</>;
  if (extra === "horns") return <>{[-1, 1].map(way => <path key={way} transform={`translate(${CX + way * x} ${top + 15}) scale(${way} 1)`} d="M-13 6Q-10 -20 14 -33Q8 -12 15 8Z" fill="#f7ecd6" stroke="#cbb58d" strokeWidth="2" strokeLinejoin="round" />)}</>;
  if (extra === "antenna") return <><path d={`M${CX} ${top + 12}Q${CX - 5} ${top - 10} ${CX + 5} ${top - 24}`} fill="none" stroke={dark} strokeWidth="5" strokeLinecap="round" /><circle className="bot-light" cx={CX + 5} cy={top - 28} r="9" fill="#ff5d5d" /><circle cx={CX + 2} cy={top - 31} r="2.8" fill="#fff" opacity=".8" /></>;
  return null;
}
/** What sits on top of everything. */
function Front({ extra, one, top, light, ink }: { extra: BotLook["extra"]; one: boolean; top: number; light: string; ink: string }) {
  if (extra === "leaf") return <g className="bot-leaf"><path d={`M${CX} ${top + 8}Q${CX - 2} ${top - 6} ${CX + 2} ${top - 13}`} fill="none" stroke="#3f7a35" strokeWidth="4.5" strokeLinecap="round" /><path d={`M${CX + 2} ${top - 12}Q${CX + 8} ${top - 35} ${CX + 36} ${top - 29}Q${CX + 29} ${top - 7} ${CX + 2} ${top - 12}Z`} fill="#62ad4c" /><path d={`M${CX + 2} ${top - 12}Q${CX - 9} ${top - 29} ${CX - 27} ${top - 21}Q${CX - 19} ${top - 6} ${CX + 2} ${top - 12}Z`} fill="#7cc463" /></g>;
  if (extra === "glasses" && one) return <g fill={light} fillOpacity=".22" stroke={ink} strokeWidth="4.5"><circle cx={CX} cy={Y - 3} r="29" /><path d={`M${CX + 29} ${Y}q7 22 -2 44`} fill="none" strokeWidth="2.5" /></g>;
  if (extra === "glasses") return <g fill={light} fillOpacity=".22" stroke={ink} strokeWidth="4.5">{[CX - 22, CX + 22].map(x => <circle key={x} cx={x} cy={Y} r="19.5" />)}<path d={`M${CX - 3} ${Y - 2}Q${CX} ${Y - 6} ${CX + 3} ${Y - 2}`} fill="none" /></g>;
  return null;
}
