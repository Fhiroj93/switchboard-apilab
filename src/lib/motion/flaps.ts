import { everyFrame, prefersCalm } from "./spring";

/** The order of the leaves on every wheel, as on a departure board. */
const RING = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-.";
const LEAF_MS = 70;

/** The leaves that pass before `letter` arrives. */
export function leavesTo(letter: string, count: number): string[] {
  const end = Math.max(0, RING.indexOf(letter));
  return Array.from({ length: count }, (_, i) => RING.at((end - count + 1 + i) % RING.length)!);
}

/** A big tile has two halves and two leaves that fall. A small one is a single face that changes its letter. */
class Tile {
  /** Leaves that still have to fall. The first one is falling now. */
  private left: string[] = [];
  private began = 0;
  /** The leaf that is written on the falling parts. */
  private written = "";
  private readonly faces: readonly HTMLElement[];

  constructor(
    private readonly parts: readonly HTMLElement[],
    private shown: string,
    private wanted = shown,
  ) {
    this.faces = parts.map((part) => (part.firstElementChild as HTMLElement | null) ?? part);
  }

  /** Goes on to another letter. A leaf that is falling already lands first. */
  go(letter: string, leaves: number, now: number) {
    if (letter === this.wanted) return;
    this.wanted = letter;
    if (!this.left.length) this.began = now;
    this.left = [...this.left.slice(0, 1), ...leavesTo(letter, leaves)];
  }

  jump(letter: string) {
    this.wanted = letter;
    this.left = [];
    this.land(letter);
  }

  /** Draws one frame. Returns false when the right letter is there. */
  move(now: number): boolean {
    if (!this.left.length) return false;
    // After a slow frame several leaves have fallen. Only the last one is worth drawing.
    const fallen = Math.min(this.left.length, Math.floor(Math.max(0, now - this.began) / LEAF_MS));
    if (fallen > 0) {
      this.land(this.left[fallen - 1]);
      this.left = this.left.slice(fallen);
      this.began += fallen * LEAF_MS;
    }
    if (this.left.length && this.parts.length > 1) this.fall(this.left[0], Math.max(0, now - this.began) / LEAF_MS);
    return this.left.length > 0;
  }

  private land(letter: string) {
    this.shown = letter;
    this.written = "";
    const [, , falling, landing] = this.parts;
    for (const face of this.faces.slice(0, 2)) face.textContent = letter;
    if (falling) falling.style.transform = landing.style.transform = "";
  }

  /** The upper half of the old letter falls first, then the lower half of the new one lands on the old. */
  private fall(letter: string, part: number) {
    const [top, , falling, landing] = this.faces;
    if (this.written !== letter) {
      this.written = top.textContent = landing.textContent = letter;
      falling.textContent = this.shown;
    }
    const isLanding = part >= 0.5;
    const down = isLanding ? (2 - 2 * part) ** 2 : (2 * part) ** 2;
    this.parts[2].style.transform = isLanding ? "" : `rotateX(${(-90 * down).toFixed(1)}deg)`;
    this.parts[3].style.transform = isLanding ? `rotateX(${(90 * down).toFixed(1)}deg)` : "";
  }
}

/** One row of flaps. When a new text comes while the leaves still fall, they go on to the new one. */
export class FlapRow {
  private readonly tiles: readonly Tile[];
  private stopLoop: (() => void) | null = null;

  constructor(
    elements: readonly HTMLElement[],
    text: string,
    /** How many leaves fall on the tile at place `i`. */
    private readonly leaves: (i: number) => number,
  ) {
    this.tiles = elements.map((element, i) => new Tile([...element.children] as HTMLElement[], text[i] ?? " "));
  }

  show(text: string) {
    if (prefersCalm() || document.hidden) {
      this.stopLoop?.();
      this.stopLoop = null;
      return this.tiles.forEach((tile, i) => tile.jump(text[i] ?? " "));
    }
    const now = performance.now();
    this.tiles.forEach((tile, i) => tile.go(text[i] ?? " ", this.leaves(i), now));
    this.stopLoop ??= everyFrame((_, time) => {
      let isMoving = false;
      for (const tile of this.tiles) isMoving = tile.move(time) || isMoving;
      if (!isMoving) this.stopLoop = null;
      return isMoving;
    });
  }
}
