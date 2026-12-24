import type { CordView } from "./cord-view";
import type { Point } from "./rope";

/** What the visitor does with the cord. All places are places on the board. */
export interface Hand {
  take: (at: Point) => void;
  move: (at: Point) => void;
  letGo: () => void;
  /** The mouse ran over the board. `by` is how far since the last time. */
  brush: (at: Point, by: Point) => void;
}

/** Follows the pointer: it can take the plug, carry it, let it go and pluck the cord. */
export function followHand(view: CordView, hand: Hand, signal: AbortSignal) {
  const handle = view.root.querySelector<SVGElement>("[data-plug]")!;
  let isHeld = false;
  const letGo = () => {
    if (!isHeld) return;
    isHeld = false;
    hand.letGo();
  };

  handle.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      isHeld = true;
      hand.take(view.toBoard(event));
    },
    { signal },
  );
  handle.addEventListener("pointermove", (event) => isHeld && hand.move(view.toBoard(event)), { signal });
  handle.addEventListener("pointerup", letGo, { signal });
  handle.addEventListener("pointercancel", letGo, { signal });
  view.root.addEventListener(
    "pointermove",
    (event) => {
      const by = { x: event.movementX, y: event.movementY };
      const speed = Math.hypot(by.x, by.y);
      if (isHeld || event.pointerType !== "mouse" || speed < 3 || speed > 120) return;
      hand.brush(view.toBoard(event), by);
    },
    { signal, passive: true },
  );
}
