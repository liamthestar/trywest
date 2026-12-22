/** Little suns that fly from a finished task to the points total. */
export function flyPoints(from: Element, count: number): void {
  const target = document.querySelector("[data-points]");
  if (!target || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const a = from.getBoundingClientRect(), b = target.getBoundingClientRect();
  const x = a.left + a.width / 2, y = a.top + a.height / 2;
  const dx = b.left + 18 - x, dy = b.top + b.height / 2 - y;
  for (let i = 0; i < count; i++) {
    const dot = document.createElement("i");
    dot.className = "flying";
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    document.body.append(dot);
    const angle = (i / count) * Math.PI * 2, burst = 26 + (i % 3) * 9;
    const bx = Math.cos(angle) * burst, by = Math.sin(angle) * burst;
    const flight = dot.animate([
      { transform: "translate(-50%, -50%) scale(.3)", easing: "cubic-bezier(.23, 1, .32, 1)" },
      { transform: `translate(calc(-50% + ${bx}px), calc(-50% + ${by}px)) scale(1.1)`, offset: 0.34, easing: "cubic-bezier(.6, 0, .4, 1)" },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.7)` },
    ], { duration: 760, delay: i * 38, fill: "both" });
    flight.onfinish = () => {
      dot.remove();
      target.animate([{ transform: "none" }, { transform: "scale(1.09)" }, { transform: "none" }], { duration: 170, easing: "cubic-bezier(.23, 1, .32, 1)" });
    };
  }
}
