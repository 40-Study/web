export type InteractionKind = "move" | "press";

/**
 * Subscribes to mouse/keyboard/touch activity. "press" events (click, key, wheel, touch) are counted
 * as interactions; "move" is throttled and only proves the student is actively at the screen.
 */
export function subscribeInteractions(
  onInteraction: (kind: InteractionKind) => void,
  now: () => number = () => performance.now()
): () => void {
  if (typeof window === "undefined") return () => {};
  let lastMove = -Infinity;
  const press = () => onInteraction("press");
  const move = () => {
    const t = now();
    if (t - lastMove < 250) return;
    lastMove = t;
    onInteraction("move");
  };
  const options = { passive: true } as const;
  window.addEventListener("pointerdown", press, options);
  window.addEventListener("keydown", press, options);
  window.addEventListener("wheel", press, options);
  window.addEventListener("touchstart", press, options);
  window.addEventListener("pointermove", move, options);
  return () => {
    window.removeEventListener("pointerdown", press);
    window.removeEventListener("keydown", press);
    window.removeEventListener("wheel", press);
    window.removeEventListener("touchstart", press);
    window.removeEventListener("pointermove", move);
  };
}
