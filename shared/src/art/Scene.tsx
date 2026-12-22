import type { ReactNode } from "react";
import type { PlaceId } from "../core/levels";
import "./scene.css";

/** Flat colours only, on a 480 by 200 stage. Everything sits on the ground line at y=164. */
const SKY: Record<PlaceId, [sky: string, far: string, ground: string]> = {
  newyork: ["#ffd9a8", "#f5a88a", "#4a3a66"],
  fuji: ["#cfeaf5", "#a9d3e8", "#58a773"],
  shanghai: ["#ffcfc4", "#ee9d9d", "#2f6f8f"],
  istanbul: ["#ffe3b0", "#f7bd84", "#2c83a6"],
  berlin: ["#d8e8f0", "#a8c3d3", "#5d9a62"],
  madrid: ["#ffe08a", "#f9b661", "#c96a3f"],
  lisbon: ["#c9edf0", "#8fd0d8", "#d9824a"],
};

const WATER = new Set<PlaceId>(["shanghai", "istanbul"]);

const Windows = ({ x, y, cols, rows, fill = "#ffe08a", gap = 9 }: { x: number; y: number; cols: number; rows: number; fill?: string; gap?: number }) => (
  <g fill={fill}>
    {Array.from({ length: cols * rows }, (_, i) => (i * 7) % 5 === 3 ? null : <rect key={i} x={x + (i % cols) * gap} y={y + Math.floor(i / cols) * (gap + 2)} width="4" height="6" rx="1" />)}
  </g>
);

const Cloud = ({ x, y, s = 1, className = "scene-drift" }: { x: number; y: number; s?: number; className?: string }) => (
  <g className={className}><path transform={`translate(${x} ${y}) scale(${s})`} d="M6 16a8 8 0 011-16 11 11 0 0120-2 9 9 0 0114 6 6.5 6.5 0 010 12z" fill="#fff" /></g>
);

const Tree = ({ x, y = 164, fill = "#3f8a52" }: { x: number; y?: number; fill?: string }) => (
  <g><path d={`M${x} ${y}v-12`} stroke="#6b4530" strokeWidth="4" /><circle cx={x} cy={y - 20} r="12" fill={fill} /></g>
);

const PLACES: Record<PlaceId, ReactNode> = {
  newyork: (
    <>
      <Cloud x={60} y={34} /><Cloud x={350} y={26} s={0.8} />
      <g fill="#e08f86"><path d="M0 164V96h34v68zM150 164V84h30v80zM300 164V92h38v72zM430 164V80h50v84z" /></g>
      <g fill="#7a4d80">
        <path d="M44 164V70h40v94zM196 164V88h34v76zM356 164V74h36v90z" />
        <path d="M100 164V62h8V48h8V34h4V12h3v22h4v14h8v14h8v102z" fill="#5c3b75" />
        <path d="M246 164V72q0-26 16-44l3-14 3 14q16 18 16 44v92z" fill="#5c3b75" />
      </g>
      <Windows x={51} y={80} cols={3} rows={7} /><Windows x={107} y={72} cols={3} rows={8} /><Windows x={253} y={82} cols={3} rows={7} /><Windows x={363} y={84} cols={3} rows={7} /><Windows x={202} y={98} cols={3} rows={5} />
      <g fill="#4fa08a"><path d="M414 164v-14h22v14zM418 150l3-34h8l3 34z" /><circle cx="425" cy="110" r="5" /><path d="M429 118l9-22 4 2-7 23z" /><path d="M419 106l-3-7 5 3 1-7 3 6 3-6 1 7 5-3-3 7z" /></g>
      <path d="M437 96l3-11 5 10z" fill="#ffc928" />
      <g className="scene-ride"><path d="M0 178v-11h9l5-8h16l6 8h8v11z" fill="#ffc21a" /><path d="M16 161h6v6H12zM25 161h4l4 6h-8z" fill="#cfeaf5" /><g fill="#2a1430"><circle cx="11" cy="178" r="5" /><circle cx="34" cy="178" r="5" /><path d="M18 156h8v3h-8z" /></g></g>
    </>
  ),
  fuji: (
    <>
      <Cloud x={40} y={40} s={0.9} /><Cloud x={380} y={30} />
      <path d="M96 164L212 38q14-10 28 0l116 126z" fill="#6f8fc0" />
      <path d="M176 77l36-39q14-10 28 0l36 39-15-6-12 14-14-13-13 14-12-13-14 11z" fill="#fff" />
      <path d="M0 150q60-26 130 0t140-4 210 4v18H0z" fill="#7cc08a" />
      <g><path d="M52 164v-62M92 164v-62" stroke="#d9402f" strokeWidth="7" /><path d="M36 96q36 7 72 0l4-9q-40 8-80 0z" fill="#d9402f" /><path d="M44 116h56" stroke="#d9402f" strokeWidth="6" /></g>
      <g fill="#b2453c"><path d="M396 164v-18h44v18zM402 140v-14h32v14zM407 120v-12h22v12z" fill="#fff1dc" /><path d="M386 148q32-2 64 0l-12-12h-40zM392 128q26-2 52 0l-11-11h-30zM398 110q20-2 40 0l-14-12h-12zM416 98V82h4v16z" /></g>
      <g><path d="M330 164q2-24-10-38M326 142q10-8 16-18" stroke="#6b4530" strokeWidth="5" fill="none" strokeLinecap="round" /><g fill="#ff9db8"><circle cx="312" cy="122" r="13" /><circle cx="328" cy="112" r="15" /><circle cx="346" cy="122" r="13" /></g><g fill="#ffc4d4"><circle cx="322" cy="118" r="6" /><circle cx="342" cy="116" r="5" /></g></g>
      <g className="scene-ride scene-fast"><path d="M0 180q2-14 24-16h96v16z" fill="#fff" /><path d="M2 176h118v4H0z" fill="#2b6fd0" /><path d="M20 167h12v5H12z" fill="#2a1430" /><g fill="#8fb8d8">{[40, 54, 68, 82, 96].map(x => <rect key={x} x={x} y="167" width="9" height="5" rx="1" />)}</g></g>
    </>
  ),
  shanghai: (
    <>
      <Cloud x={70} y={28} s={0.9} /><Cloud x={330} y={40} />
      <g fill="#dd8b98"><path d="M0 156V104h28v52zM36 156V88h26v68zM400 156V96h30v60zM440 156V110h40v46z" /></g>
      <g><path d="M126 156l14-42h8l14 42h-8l-10-28-10 28z" fill="#a83c6c" /><circle cx="144" cy="104" r="17" fill="#e0457b" /><path d="M141 88V58h6v30z" fill="#a83c6c" /><circle cx="144" cy="56" r="9" fill="#e0457b" /><path d="M142.5 47V16h3v31z" fill="#a83c6c" /><path d="M128 104h32" stroke="#ff9db8" strokeWidth="3" /></g>
      <path d="M212 156V46q10-22 26-30 10 40 6 140z" fill="#4e6f9c" /><path d="M220 156V52q6-14 14-22" stroke="#86a8cf" strokeWidth="3" fill="none" />
      <path d="M262 156V50l12-14h20l10 14v106z" fill="#5c5f94" /><path d="M276 50h14v14h-14z" fill="#ffcfc4" />
      <path d="M320 156V74h6V60h6V48h5V34h4v14h5v12h6v14h6v82z" fill="#7c7fb0" />
      <Windows x={269} y={76} cols={3} rows={6} /><Windows x={327} y={82} cols={3} rows={6} />
      <g className="scene-ride scene-slow"><path d="M4 166h70l-10 14H16z" fill="#7a3b2a" /><path d="M20 163q-6-22 6-34 10 14 4 34zM36 163q-4-32 12-46 12 20 2 46z" fill="#d9402f" /><path d="M23 152h9M24 142h9M38 150h15M40 136h15" stroke="#a02c20" strokeWidth="2" /></g>
    </>
  ),
  istanbul: (
    <>
      <Cloud x={380} y={24} s={0.8} />
      <path d="M0 156v-22q50-16 100 0 60-20 130-4t130 0q60-14 120 4v22z" fill="#e89a6a" />
      <g fill="#8a4f6b">
        <path d="M168 156v-30h144v30z" /><path d="M196 126a44 40 0 0188 0z" /><path d="M172 128a18 16 0 0136 0zM272 128a18 16 0 0136 0z" /><path d="M238.5 88V72h3v16z" />
        <path d="M146 156V74l5-16 5 16v82zM324 156V74l5-16 5 16v82zM122 156V88l4-14 4 14v68zM350 156V88l4-14 4 14v68z" />
      </g>
      <g fill="#6d3a56"><path d="M143 92h16v4h-16zM321 92h16v4h-16zM119.5 104h13v4h-13zM347.5 104h13v4h-13z" /></g>
      <g fill="#ffd27a"><path d="M182 156v-14a5 5 0 0110 0v14zM206 156v-14a5 5 0 0110 0v14zM232 156v-18a8 8 0 0116 0v18zM264 156v-14a5 5 0 0110 0v14zM288 156v-14a5 5 0 0110 0v14z" /></g>
      <g className="scene-float"><path d="M58 30a20 20 0 0140 0q0 14-14 26H72Q58 44 58 30z" fill="#e0457b" /><path d="M71 11q-7 20 3 45h8q10-25 3-45z" fill="#ffc928" /><path d="M73 62h10v8H73zM74 56v6M82 56v6" stroke="#6b4530" strokeWidth="1.5" fill="#6b4530" /></g>
      <g className="scene-float scene-late"><path d="M404 66a15 15 0 0130 0q0 10-10 20h-10q-10-10-10-20z" fill="#12a5a0" /><path d="M415 90h8v6h-8zM416 86v4M422 86v4" stroke="#6b4530" strokeWidth="1.5" fill="#6b4530" /></g>
      <g className="scene-ride scene-slow"><path d="M0 168h84l-8 13H10z" fill="#fff" /><path d="M4 174h76l-2 4H7z" fill="#d9402f" /><path d="M14 158h52v10H14z" fill="#fff1dc" /><g fill="#2c83a6">{[19, 30, 41, 52].map(x => <rect key={x} x={x} y="160" width="7" height="5" rx="1" />)}</g><path d="M44 158v-12h9v12z" fill="#ffc21a" /></g>
    </>
  ),
  berlin: (
    <>
      <Cloud x={60} y={30} /><Cloud x={300} y={22} s={0.9} />
      <g fill="#b9cfdb"><path d="M0 164v-44h40v44zM52 164v-58h34v58zM410 164v-52h70v52z" /></g>
      <g><path d="M385 164l5-86h6l5 86z" fill="#8795a8" /><circle cx="393" cy="70" r="14" fill="#a7b6c8" /><path d="M380 68h26" stroke="#e5326a" strokeWidth="4" /><path d="M391.5 56V10h3v46z" fill="#8795a8" /><path d="M391.5 26h3v8h-3z" fill="#e5326a" /></g>
      <g fill="#e8c98d"><path d="M150 164V94h180v70h-14v-52h-14v52h-14v-52h-16v52h-14v-52h-20v52h-14v-52h-16v52h-14v-52h-14v52z" /><path d="M144 94V82h192v12zM170 82V70h140v12z" /></g>
      <path d="M150 104h180" stroke="#c9a562" strokeWidth="3" />
      <g fill="#4fa08a"><path d="M218 70v-8h44v8zM222 62l4-14h6l-2 14zM234 62l4-14h6l-2 14zM246 62l4-14h6l-2 14z" /><circle cx="240" cy="42" r="4" /></g>
      <Tree x={112} /><Tree x={136} fill="#4f9c5e" /><Tree x={352} /><Tree x={436} fill="#4f9c5e" />
      <g className="scene-ride"><path d="M0 180v-18q0-5 6-5h74q6 0 8 5l4 18z" fill="#ffd21f" /><g fill="#cfeaf5">{[6, 22, 38, 54].map(x => <rect key={x} x={x} y="161" width="13" height="8" rx="2" />)}<path d="M70 161h10l4 8H70z" /></g><g fill="#2a1430"><circle cx="18" cy="181" r="4" /><circle cx="70" cy="181" r="4" /></g><path d="M44 157v-7h8" stroke="#2a1430" strokeWidth="2" fill="none" /></g>
    </>
  ),
  madrid: (
    <>
      <Cloud x={300} y={26} s={0.8} />
      <path d="M0 164v-24q70-22 150-6t170-8 160 10v28z" fill="#e88f4a" />
      <g fill="#f3e2c4"><path d="M130 164v-46h220v46z" /><path d="M118 164V104h28v60zM334 164V104h28v60zM214 164V92h52v72z" /></g>
      <g fill="#6b7fa8"><path d="M112 106l20-26 20 26zM328 106l20-26 20 26zM206 94l34-24 34 24z" /><path d="M130.5 82V66h3v16zM346.5 82V66h3v16z" /></g>
      <g fill="#b9735a">{[158, 176, 194, 278, 296, 314].map(x => <path key={x} d={`M${x} 164v-30a5 5 0 0110 0v30z`} />)}<path d="M232 164v-26a8 8 0 0116 0v26z" /><circle cx="240" cy="108" r="6" /></g>
      <g><path d="M50 164v-34" stroke="#6b4530" strokeWidth="5" /><circle cx="50" cy="118" r="20" fill="#3f8a52" /><g fill="#e5326a"><circle cx="42" cy="114" r="4" /><circle cx="56" cy="108" r="4" /><circle cx="57" cy="124" r="4" /></g><path d="M58 164q14 2 18-14 3-10-6-12l-8 3 5 5q-2 6-9 8z" fill="#5b3a2c" /></g>
      <Tree x={404} /><Tree x={432} fill="#4f9c5e" />
      <g className="scene-ride"><path d="M0 178v-14q0-6 6-6h56q7 0 9 6l3 14z" fill="#e5326a" /><path d="M8 162h10v8H8zM23 162h10v8H23zM38 162h10v8H38zM53 162h8l4 8H53z" fill="#fff1dc" /><g fill="#2a1430"><circle cx="16" cy="179" r="5" /><circle cx="58" cy="179" r="5" /></g></g>
    </>
  ),
  lisbon: (
    <>
      <Cloud x={90} y={28} /><Cloud x={360} y={20} s={0.9} />
      <path d="M0 150h480v14H0z" fill="#3aa0b0" />
      <g stroke="#c93f2e" strokeWidth="5" fill="none"><path d="M0 128h480" /><path d="M96 164V46M108 164V46M372 164V46M384 164V46" /><path d="M0 104Q60 92 102 48q138 128 276 0 44 46 102 58" strokeWidth="3" /><path d="M96 70h12M96 94h12M372 70h12M372 94h12" strokeWidth="3" /></g>
      <g stroke="#c93f2e" strokeWidth="1.5">{[132, 160, 188, 216, 244, 272, 300, 328].map(x => { const t = (x - 102) / 276; return <path key={x} d={`M${x} 128V${(48 + 4 * 64 * t * (1 - t)).toFixed(1)}`} />; })}</g>
      <path d="M0 164v-6q90-18 200-2t280-6v14z" fill="#e9a35f" />
      <g><path d="M206 160v-30h22v30z" fill="#fff" /><path d="M202 132l15-14 15 14z" fill="#d9402f" /><path d="M230 160v-40h24v40z" fill="#ffd95a" /><path d="M226 122l16-15 16 15z" fill="#c2553a" /><path d="M256 160v-26h22v26z" fill="#8fd0d8" /><path d="M252 136l15-13 15 13z" fill="#d9402f" /><g fill="#5a7f94"><path d="M213 140h6v8h-6zM238 130h6v8h-6zM264 142h6v8h-6z" /></g></g>
      <g className="scene-ride"><path d="M0 180v-24h54v24z" fill="#ffc21a" /><path d="M-3 156h60l-4-6H1z" fill="#fff" /><g fill="#5a7f94">{[4, 17, 30, 43].map(x => <rect key={x} x={x} y="159" width="8" height="8" rx="1" />)}</g><path d="M0 172h54" stroke="#fff" strokeWidth="2.5" /><circle cx="14" cy="181" r="4" fill="#2a1430" /><circle cx="40" cy="181" r="4" fill="#2a1430" /><path d="M27 150l8-10" stroke="#2a1430" strokeWidth="2" /></g>
    </>
  ),
};

interface Props {
  place: PlaceId;
  /** Night, for the paywall and dark mode. */
  night?: boolean;
  /** Turns off moving parts, for small pictures shown many at a time. */
  still?: boolean;
  className?: string;
}

/** A place West has been, as a wide strip. Decoration only. */
export function Scene({ place, night = false, still = false, className }: Props) {
  const [sky, far, ground] = SKY[place];
  return (
    <svg className={["scene", className].filter(Boolean).join(" ")} data-still={still || undefined} viewBox="0 0 480 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <rect width="480" height="200" fill={sky} />
      <path d="M0 120q120-34 240 0t240 0v80H0z" fill={far} opacity=".55" />
      {WATER.has(place) && <path d="M0 156h480v30H0z" fill={ground} />}
      {PLACES[place]}
      <rect y="183" width="480" height="17" fill={ground} />
      {night && <rect width="480" height="200" fill="#1a1140" opacity=".52" style={{ mixBlendMode: "multiply" }} />}
    </svg>
  );
}
