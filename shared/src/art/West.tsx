import type { OutfitId } from "../core/types";
import ball from "./img/west-ball.webp";
import glasses from "./img/west-glasses.webp";
import headphones from "./img/west-headphones.webp";
import petals from "./img/west-petals.webp";
import sailor from "./img/west-sailor.webp";
import scarf from "./img/west-scarf.webp";
import shades from "./img/west-shades.webp";
import "./west.css";

export type WestMood = "happy" | "sleepy" | "cheer" | "focus" | "thinking" | "oops";

interface Props {
  mood?: WestMood;
  outfit?: OutfitId;
  size?: number;
  className?: string;
}

const OUTFITS: Partial<Record<OutfitId, string>> = { scarf, glasses, shades, headphones, sailor };
const INK = "#33200f";

/** The face is drawn on top of the rendered body, so it can blink and change. Eyes sit at 160,180 and 240,180. */
const dots = (dx = 0, dy = 0) => <>{[160, 240].map(x => <g key={x}><ellipse cx={x + dx} cy={180 + dy} rx="11.5" ry="16" /><circle cx={x + dx + 4} cy={173 + dy + dy / 3} r="4.2" fill="#fff" /></g>)}</>;
const lines = (d: string) => <path d={d} fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />;
const EYES: Record<WestMood, React.ReactNode> = {
  happy: dots(),
  thinking: dots(8, -8),
  cheer: lines("M144 184q16-22 32 0M224 184q16-22 32 0"),
  sleepy: lines("M144 178q16 15 32 0M224 178q16 15 32 0"),
  focus: <>{dots(0, 4)}{lines("M142 150l28 7M258 150l-28 7")}</>,
  oops: <>{dots(0, 2)}{lines("M142 152l26-8M258 152l-26-8")}</>,
};
const MOUTH: Record<WestMood, React.ReactNode> = {
  happy: lines("M179 214q21 19 42 0"),
  thinking: lines("M191 220h20"),
  cheer: <path d="M172 207h56q-3 36-28 36t-28-36z" fill="#8c2413" stroke={INK} strokeWidth="6" strokeLinejoin="round" />,
  sleepy: <ellipse cx="200" cy="220" rx="10" ry="8" fill="#8c2413" />,
  focus: lines("M183 220q17 7 34 0"),
  oops: lines("M181 226q19-16 38 0"),
};

/** West: a small sun on its way west. */
export function West({ mood = "happy", outfit = "none", size = 120, className }: Props) {
  const wearing = OUTFITS[outfit];
  return (
    <span className={["west", className].filter(Boolean).join(" ")} data-mood={mood} style={{ width: size, height: size }} aria-hidden="true">
      <span className="west-body">
        <img className="west-petals" src={petals} alt="" draggable={false} />
        <img src={ball} alt="" draggable={false} />
        <svg viewBox="0 0 400 400">
          <g fill="#ff6f52" opacity=".42"><ellipse cx="132" cy="212" rx="17" ry="11" /><ellipse cx="268" cy="212" rx="17" ry="11" /></g>
          <g className="west-eyes" fill={INK}>{EYES[mood]}</g>
          {MOUTH[mood]}
        </svg>
        {wearing && <img src={wearing} alt="" draggable={false} />}
      </span>
    </span>
  );
}
