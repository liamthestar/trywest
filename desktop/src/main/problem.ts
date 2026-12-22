import type { Problem, Result } from "../bridge";

export class WestError extends Error {
  constructor(readonly problem: Problem, detail?: unknown) {
    super(problem.code, { cause: detail });
  }
}

/** Runs work for a window and turns any failure into something it can show. */
export async function attempt<T>(fallback: Problem["code"], work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof WestError) return { ok: false, problem: error.problem };
    // undici reports every network failure as a TypeError.
    const offline = error instanceof TypeError && error.message === "fetch failed";
    console.error(`[west] ${fallback}:`, error instanceof Error ? error.message : error);
    return { ok: false, problem: { code: offline ? "offline" : fallback } };
  }
}
