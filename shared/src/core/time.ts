/** Local calendar date, as 2026-12-22. */
export function dayKey(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Whole calendar days between two moments. */
export function daysBetween(from: number, to: number): number {
  const a = new Date(from), b = new Date(to);
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000);
}

export type PartOfDay = "morning" | "afternoon" | "evening";
export function partOfDay(at: number): PartOfDay {
  const hour = new Date(at).getHours();
  return hour >= 4 && hour < 12 ? "morning" : hour >= 12 && hour < 17 ? "afternoon" : "evening";
}
