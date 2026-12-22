import { useState, type CSSProperties } from "react";
import type { PlaceId } from "../core/levels";
import berlin from "./img/berlin.webp";
import fuji from "./img/fuji.webp";
import istanbul from "./img/istanbul.webp";
import lisbon from "./img/lisbon.webp";
import madrid from "./img/madrid.webp";
import newyork from "./img/newyork.webp";
import shanghai from "./img/shanghai.webp";
import rideBerlin from "./img/ride-berlin.webp";
import rideFuji from "./img/ride-fuji.webp";
import rideIstanbul from "./img/ride-istanbul.webp";
import rideLisbon from "./img/ride-lisbon.webp";
import rideNewyork from "./img/ride-newyork.webp";
import rideShanghai from "./img/ride-shanghai.webp";
import "./city.css";

/** Outlines are measured on the original 1800 wide artwork. `top` is where the picture was cropped. */
type Shape = number[];
const box = (left: number, right: number, top = 0): Shape => [left, top, right, top, right, 1300, left, 1300];

interface View {
  src: string;
  height: number;
  top: number;
  /** Back to front. Each part is cut from the same picture and rises on its own, front parts first. */
  parts: Shape[];
  /** What drives past, how wide it is next to the city, and how long a crossing takes. */
  ride?: { src: string; width: number; seconds: number };
  air?: "petals" | "birds";
}

const VIEWS: Record<PlaceId, View> = {
  newyork: {
    src: newyork, height: 1082, top: 47, air: "birds", ride: { src: rideNewyork, width: 7.5, seconds: 8 },
    parts: [
      box(1320, 1505), box(1020, 1160), box(1160, 1332, 580), box(1508, 1775, 540), box(815, 1026, 660), box(655, 762, 760),
      [700, 1300, 700, 915, 755, 915, 757, 868, 770, 868, 770, 803, 817, 803, 817, 868, 840, 868, 887, 903, 887, 950, 916, 950, 916, 868, 960, 868, 960, 935, 1012, 935, 1012, 890, 1103, 878, 1103, 816, 1152, 816, 1152, 890, 1217, 893, 1228, 930, 1228, 858, 1267, 860, 1270, 898, 1302, 898, 1307, 945, 1330, 945, 1380, 930, 1380, 864, 1427, 864, 1427, 930, 1512, 938, 1545, 958, 1582, 933, 1683, 928, 1683, 868, 1727, 868, 1727, 933, 1775, 933, 1775, 1300],
      [484, 1300, 484, 1104, 522, 1090, 528, 935, 538, 560, 577, 560, 632, 640, 664, 730, 664, 1040, 706, 1108, 706, 1300],
    ],
  },
  fuji: {
    src: fuji, height: 720, top: 282, air: "petals", ride: { src: rideFuji, width: 46, seconds: 11 },
    parts: [
      box(835, 1775),
      box(575, 858), box(0, 577, 690),
    ],
  },
  istanbul: {
    src: istanbul, height: 890, top: 210, air: "birds", ride: { src: rideIstanbul, width: 20, seconds: 16 },
    parts: [
      box(1504, 1582), box(1424, 1486), box(812, 876), box(902, 962), box(738, 792, 640), box(1700, 1762, 640),
      [738, 1300, 738, 940, 820, 900, 870, 860, 955, 830, 955, 790, 1050, 640, 1160, 560, 1185, 485, 1218, 485, 1240, 560, 1350, 640, 1435, 790, 1435, 830, 1510, 860, 1575, 850, 1700, 930, 1790, 930, 1790, 1300],
      box(262, 738, 770), box(0, 268),
    ],
  },
  shanghai: {
    src: shanghai, height: 1100, top: 18, ride: { src: rideShanghai, width: 17, seconds: 18 },
    parts: [
      box(1425, 1560), box(1245, 1378), box(955, 1100, 780), box(1550, 1800, 620), box(1056, 1240),
      [1140, 1300, 1140, 1010, 1200, 985, 1250, 965, 1420, 965, 1440, 1000, 1550, 985, 1550, 940, 1800, 940, 1800, 1300],
      [0, 1300, 0, 700, 960, 700, 960, 900, 1100, 960, 1100, 1300],
    ],
  },
  berlin: {
    src: berlin, height: 1154, top: 6, ride: { src: rideBerlin, width: 29, seconds: 12 },
    parts: [
      box(690, 816),
      [0, 1300, 0, 900, 195, 640, 330, 560, 495, 390, 550, 390, 640, 520, 690, 650, 690, 1300],
      [822, 300, 1800, 300, 1800, 1300, 800, 1300, 800, 900, 822, 900],
    ],
  },
  lisbon: {
    src: lisbon, height: 743, top: 279, air: "birds", ride: { src: rideLisbon, width: 8.5, seconds: 14 },
    parts: [
      [0, 0, 1092, 0, 1092, 800, 1240, 860, 1240, 1300, 0, 1300],
      [1092, 1300, 1092, 800, 1250, 778, 1375, 790, 1375, 480, 1420, 350, 1700, 350, 1795, 500, 1795, 1300],
    ],
  },
  madrid: {
    src: madrid, height: 711, top: 294, air: "birds",
    parts: [box(1400, 1800), [1200, 1300, 1200, 640, 1285, 420, 1392, 420, 1426, 600, 1426, 1300], box(636, 1220, 500), box(0, 645, 480)],
  },
};

const percent = (n: number) => `${Math.round(n * 1000) / 10}%`;
const outline = (view: View, shape: Shape) => {
  const points: string[] = [];
  for (let i = 0; i < shape.length; i += 2) points.push(`${percent(shape[i]! / 1800)} ${percent(Math.min(1, Math.max(0, (shape[i + 1]! - view.top) / view.height)))}`);
  return `polygon(${points.join(",")})`;
};
/** How far a part has to sink to be out of sight, so short parts do not start from far below. */
const sink = (view: View, shape: Shape) => percent(1.02 - Math.max(0, (Math.min(...shape.filter((_, i) => i % 2)) - view.top) / view.height));

function Art({ place, still, leaving }: { place: PlaceId; still?: boolean; leaving?: boolean }) {
  const view = VIEWS[place], count = view.parts.length;
  // Once every part has arrived they become one picture, so soft edges are not painted twice where parts overlap.
  const [whole, setWhole] = useState(false);
  return (
    <div className="city-art" data-still={still || whole || undefined} data-leaving={leaving || undefined} style={{ "--ratio": 1800 / view.height } as CSSProperties}>
      {still || whole
        ? <img src={view.src} alt="" draggable={false} />
        : view.parts.map((shape, i) => <img key={i} src={view.src} alt="" draggable={false} onAnimationEnd={!leaving && i === 0 ? () => setWhole(true) : undefined} style={{ clipPath: outline(view, shape), "--sink": sink(view, shape), "--i": leaving ? i : count - 1 - i } as CSSProperties} />)}
    </div>
  );
}

const Air = ({ kind }: { kind: "petals" | "birds" }) => (
  <div className={`city-air ${kind}`}>
    {kind === "petals"
      ? Array.from({ length: 16 }, (_, i) => <i key={i} style={{ left: `${(i * 37 + 8) % 100}%`, animationDuration: `${6 + ((i * 7) % 5)}s`, animationDelay: `${-((i * 13) % 11)}s`, scale: `${0.6 + (i % 3) * 0.25}` }} />)
      : [0, 1, 2].map(i => <svg key={i} viewBox="0 0 24 10" style={{ top: `${12 + i * 9}%`, width: 15 - i * 3, animationDelay: `${i * 1.3}s`, animationDuration: `${17 + i * 2}s` }}><path d="M1 3Q7 0 12 7 17 0 23 3" /></svg>)}
  </div>
);

interface Props {
  place: PlaceId;
  /** Draws the city as it is, without rising or anything moving. */
  still?: boolean;
  /** How much of the width the city may take, in percent. */
  span?: number;
  night?: boolean;
  className?: string;
}

/** A small city on a thin line. When the place changes, one sinks away and the next rises part by part. */
export function City({ place, still, span = 100, night, className }: Props) {
  const [shown, setShown] = useState<{ place: PlaceId; before: PlaceId | null; turn: number }>({ place, before: null, turn: 0 });
  if (shown.place !== place) setShown({ place, before: shown.place, turn: shown.turn + 1 });
  const view = VIEWS[place];
  return (
    <div className={["city", className].filter(Boolean).join(" ")} data-night={night || undefined} style={{ "--span": span } as CSSProperties} aria-hidden="true">
      {shown.before && !still && <Art key={`${shown.before}${shown.turn - 1}`} place={shown.before} leaving />}
      {!still && view.air && <Air kind={view.air} />}
      <Art key={`${place}${shown.turn}`} place={place} still={still} />
      {!still && view.ride && (
        <img key={`ride${shown.turn}`} className="city-ride" src={view.ride.src} alt="" draggable={false}
          style={{ width: `calc(var(--art) * ${view.ride.width / 100})`, animationDuration: `${view.ride.seconds}s` }} />
      )}
    </div>
  );
}
