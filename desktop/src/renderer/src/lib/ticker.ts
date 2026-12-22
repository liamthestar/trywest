import { useEffect, useRef, useState } from "react";

/** Counts from the old number to the new one. */
export function useTicker(value: number, delay = 0): number {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now() + (value > from && !still ? delay : 0), length = still ? 0 : 420;
    let frame = requestAnimationFrame(function step(now) {
      const part = length ? Math.min(Math.max((now - start) / length, 0), 1) : 1;
      current.current = Math.round(from + (value - from) * part);
      setShown(current.current);
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, delay]);
  return shown;
}
