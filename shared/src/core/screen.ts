import type { Mood, Size } from "./types";

export const MOOD_WORDS: Record<Mood, string> = {
  kind: "Warm, plain and encouraging. No jokes at anyone's expense.",
  passive: "Passive-aggressive. Unfailingly polite, visibly disappointed. Compliments that aren't. \"No, it's fine. I'm sure the database loves strangers.\" Never raise your voice.",
  brutal: "Brutal. Short, blunt and funny. If it looks bad, say it looks bad. \"Crap\" is as strong as your language gets.",
};

export type Mark = "squiggle" | "underline" | "circle" | "arrow";
const MARKS: readonly Mark[] = ["squiggle", "underline", "circle", "arrow"];

/** A place on the screen, in thousandths of its width and height. */
export interface Box { left: number; top: number; right: number; bottom: number; /** Where its line of text ends, once it has been read. */ end?: number }
export interface Point { see: string; box: Box; mark: Mark; label: string; say: string; fix: string }
export interface ScreenAnswer {
  /** The question was about mail, the calendar, notes or tasks, so the chat should answer it. */
  accounts: boolean;
  say: string;
  points: Point[];
  tasks: { title: string; size: Size }[];
}

/** The largest picture that is sent, as base64. */
export const MAX_IMAGE = 1_600_000;
/** The longest thing said in one go. */
export const MAX_SPOKEN = 600;

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** Null when a place can't be used: not four numbers, off the screen, or so large that it points at nothing. */
export function readBox(value: unknown): Box | null {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(n => typeof n === "number" && Number.isFinite(n))) return null;
  const [a, b, c, d] = value.map(n => Math.min(1000, Math.max(0, n as number))) as [number, number, number, number];
  const box = { left: Math.min(b, d), top: Math.min(a, c), right: Math.max(b, d), bottom: Math.max(a, c) };
  const width = box.right - box.left, height = box.bottom - box.top;
  return width < 2 || height < 2 || width * height > 600_000 ? null : box;
}

export function readScreen(data: Record<string, unknown>, tasks: ScreenAnswer["tasks"]): ScreenAnswer | null {
  if (data.accounts === true) return { accounts: true, say: "", points: [], tasks: [] };
  const say = text(data.say, MAX_SPOKEN);
  if (!say) return null;
  const points = (Array.isArray(data.points) ? data.points : []).flatMap((item: unknown): Point[] => {
    const p = (typeof item === "object" && item !== null ? item : {}) as Record<string, unknown>;
    const box = readBox(p.box_2d), label = text(p.label, 60), line = text(p.say, 300);
    return box && (label || line) ? [{ see: text(p.see, 300), box, label, say: line || label, fix: text(p.fix, 1200), mark: MARKS.find(m => m === p.mark) ?? "underline" }] : [];
  });
  return { accounts: false, say, points: points.slice(0, 4), tasks };
}
