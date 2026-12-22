import type { OutfitId } from "../core/types";
import "./west.css";

export type WestMood = "happy" | "sleepy" | "cheer" | "focus" | "thinking" | "oops";

interface Props {
  mood?: WestMood;
  outfit?: OutfitId;
  size?: number;
  className?: string;
}

const INK = "#3b1130";

/** Chunky flames around the body. They are petals, not rays. */
const PETALS = Array.from({ length: 9 }, (_, i) => i * 40);

const EYES: Record<WestMood, React.ReactNode> = {
  happy: <><ellipse cx="47" cy="57" rx="4.6" ry="6.2" /><ellipse cx="73" cy="57" rx="4.6" ry="6.2" /><g fill="#fff"><circle cx="48.8" cy="54.4" r="1.7" /><circle cx="74.8" cy="54.4" r="1.7" /></g></>,
  thinking: <><ellipse cx="50" cy="55" rx="4.6" ry="6.2" /><ellipse cx="76" cy="55" rx="4.6" ry="6.2" /><g fill="#fff"><circle cx="52.4" cy="51.8" r="1.7" /><circle cx="78.4" cy="51.8" r="1.7" /></g></>,
  cheer: <g fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round"><path d="M41 59q6-9 12 0M67 59q6-9 12 0" /></g>,
  sleepy: <g fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round"><path d="M41 57q6 6 12 0M67 57q6 6 12 0" /></g>,
  focus: <><ellipse cx="47" cy="58" rx="4.6" ry="5.4" /><ellipse cx="73" cy="58" rx="4.6" ry="5.4" /><g fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round"><path d="M40 48l11 3M80 48l-11 3" /></g></>,
  oops: <><circle cx="47" cy="57" r="4.4" /><circle cx="73" cy="57" r="4.4" /><g fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round"><path d="M40 47l10-3M80 47l-10-3" /></g></>,
};

const MOUTH: Record<WestMood, React.ReactNode> = {
  happy: <path d="M51 69q9 9 18 0" fill="none" />,
  thinking: <path d="M57 71h8" fill="none" />,
  cheer: <path d="M49 67h22q-1 14-11 14t-11-14z" fill="#8e1642" strokeLinejoin="round" />,
  sleepy: <ellipse cx="60" cy="71" rx="4" ry="3" fill="#8e1642" />,
  focus: <path d="M53 71q7 3 14 0" fill="none" />,
  oops: <path d="M52 73q8-7 16 0" fill="none" />,
};

function Outfit({ id }: { id: OutfitId }) {
  const line = { stroke: INK, strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" } as const;
  switch (id) {
    case "none": return null;
    case "scarf":
      return <g {...line}><path d="M31 82q29 17 58 0l3 9q-32 18-64 0z" fill="#12a5a0" /><path d="M76 92l12-4 6 22-12 4z" fill="#0c8c88" /><path d="M85 104l6-2" fill="none" /></g>;
    case "glasses":
      return <g {...line} fill="rgb(255 255 255 / .35)"><circle cx="47" cy="57" r="11" /><circle cx="73" cy="57" r="11" /><path d="M58 56h4M36 55l-7-3M84 55l7-3" fill="none" /></g>;
    case "shades":
      return <g {...line}><path d="M33 50h54l-2 10q-2 8-11 8t-11-8l-1-3h-4l-1 3q-2 8-11 8t-11-8z" fill={INK} /><path d="M40 55l5-1M67 55l5-1" stroke="#fff" /></g>;
    case "headphones":
      return <g {...line}><path d="M26 58a34 34 0 0168 0" fill="none" strokeWidth="6" /><rect x="19" y="54" width="13" height="22" rx="6" fill="#e5326a" /><rect x="88" y="54" width="13" height="22" rx="6" fill="#e5326a" /></g>;
    case "sailor":
      return <g {...line}><path d="M35 32q-6-16 25-16t25 16z" fill="#fff" /><path d="M31 31h58v8H31z" fill="#2b5fc4" /><path d="M85 39q10 4 12 14" fill="none" stroke="#2b5fc4" /></g>;
  }
}

/** West: a small sun on its way west. */
export function West({ mood = "happy", outfit = "none", size = 120, className }: Props) {
  return (
    <svg className={["west", className].filter(Boolean).join(" ")} data-mood={mood} viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
      <g className="west-body">
        <g className="west-petals" fill="#ff9d1f" stroke={INK} strokeWidth="3" strokeLinejoin="round">
          {PETALS.map(angle => <path key={angle} d="M47 26q2-16 17-21-2 12 9 21z" transform={`rotate(${angle} 60 60)`} />)}
        </g>
        <circle cx="60" cy="60" r="36" fill="#ffc928" stroke={INK} strokeWidth="3" />
        <path d="M89 74a32.5 32.5 0 01-55 5q26 12 55-5z" fill="#ffad1f" />
        <g fill="#ff7f6b"><ellipse cx="37" cy="68" rx="5" ry="3.6" /><ellipse cx="83" cy="68" rx="5" ry="3.6" /></g>
        <g className="west-eyes" fill={INK}>{EYES[mood]}</g>
        <g stroke={INK} strokeWidth="3.6" strokeLinecap="round">{MOUTH[mood]}</g>
        <Outfit id={outfit} />
      </g>
    </svg>
  );
}
