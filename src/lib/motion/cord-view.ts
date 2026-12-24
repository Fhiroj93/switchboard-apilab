import type { Point, Pose } from "./rope";
import { NODES, pathThrough, type Rope } from "./rope";

/** Sizes of the plug in pixels, from the back end of the cord to the tip. */
export const PLUG = { relief: 24, barrel: 60, collar: 9, tip: 36 } as const;
const SHOULDER = PLUG.relief + PLUG.barrel + PLUG.collar;
export const PLUG_LENGTH = SHOULDER + PLUG.tip;
/** The collar stops at the rim of the socket, this far from its middle. */
const RIM = 13;
/** From how far away a socket catches the plug. */
const REACH = 58;

/** Finds the parts of the board and draws the cord. Everything about elements and pixels is in here. */
export class CordView {
  readonly jacks = new Map<string, Point & { element: HTMLElement }>();
  start: Point = { x: 0, y: 0 };
  /** The hook of the relay. Small screens have no room for it, there the cord goes straight. */
  hook: Point | null = null;
  floor = 0;
  /** How far the board is away from the left edge of the page. */
  left = 0;
  scale = 1;
  private box: DOMRect;
  private path = "";
  private isLit = false;
  private readonly lines: SVGPathElement[];
  private readonly pulse: SVGPathElement;
  private readonly plug: SVGGElement;
  private readonly tip: SVGGElement;

  constructor(readonly root: HTMLElement) {
    this.lines = [...root.querySelectorAll<SVGPathElement>("[data-cord]")];
    this.pulse = root.querySelector<SVGPathElement>("[data-pulse]")!;
    this.plug = root.querySelector<SVGGElement>("[data-plug]")!;
    this.tip = root.querySelector<SVGGElement>("[data-tip]")!;
    this.box = root.getBoundingClientRect();
    this.measure();
  }

  /** Reads all places again, for example after the window changed its size. */
  measure() {
    this.box = this.root.getBoundingClientRect();
    this.scale = Number(getComputedStyle(this.root).getPropertyValue("--cord")) || 1;
    this.start = this.middle(this.root.querySelector("[data-gland]")!);
    const hook = this.root.querySelector("[data-hook]")!;
    this.hook = hook.getBoundingClientRect().width ? this.middle(hook) : null;
    this.floor = this.box.height - 18 * this.scale;
    this.left = this.box.left;
    this.jacks.clear();
    for (const element of this.root.querySelectorAll<HTMLElement>("[data-jack]")) this.jacks.set(element.dataset.jack!, { ...this.middle(element), element });
  }

  /** Where the back end of the plug is when it sits in a socket. */
  seat({ x, y }: Point): Pose {
    return { x: x - (RIM + SHOULDER) * this.scale, y, angle: 0 };
  }

  /** The same place seen from the pointer. */
  toBoard(event: { clientX: number; clientY: number }): Point {
    const box = this.root.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  /** The socket that the tip of the plug points at, if it is close enough. */
  nearest({ x, y, angle }: Pose): string | null {
    let best: string | null = null;
    let distance = REACH;
    for (const [id, jack] of this.jacks) {
      const far = Math.hypot(jack.x - x - Math.cos(angle) * PLUG_LENGTH * this.scale, jack.y - y - Math.sin(angle) * PLUG_LENGTH * this.scale);
      if (far < distance) [best, distance] = [id, far];
    }
    return best;
  }

  /** Lights the rim of one socket and turns the others off. */
  mark(name: "plugged" | "near", id: string | null) {
    for (const [key, { element }] of this.jacks) {
      if (key === id) element.dataset[name] = "";
      else delete element.dataset[name];
    }
  }

  draw(rope: Rope, jack: Point | null) {
    this.path = pathThrough(rope.x, rope.y, NODES);
    for (const line of this.lines) line.setAttribute("d", this.path);
    if (this.isLit) this.pulse.setAttribute("d", this.path);
    const { x, y, angle } = rope.plugPose();
    this.plug.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${((angle * 180) / Math.PI).toFixed(2)}) scale(${this.scale})`);
    // Inside a socket the tip disappears: only the part in front of the hole is drawn.
    const room = jack && Math.abs(jack.y - y) < 3 && Math.abs(angle) < 0.1 ? (jack.x - x) / this.scale - SHOULDER : PLUG.tip;
    this.tip.setAttribute("transform", `translate(${SHOULDER} 0) scale(${Math.min(1, Math.max(0, room / PLUG.tip)).toFixed(3)} 1)`);
  }

  /** Shows the light that runs through the cord. `at` goes from 0 (you) to 1 (the plug), null hides it. */
  drawPulse(at: number | null) {
    if (this.isLit !== (at !== null)) {
      this.isLit = at !== null;
      this.pulse.style.opacity = this.isLit ? "1" : "0";
      this.pulse.setAttribute("d", this.path);
    }
    if (at !== null) this.pulse.setAttribute("stroke-dashoffset", (12 - at * 112).toFixed(2));
  }

  private middle(element: Element): Point {
    const { left, top, width, height } = element.getBoundingClientRect();
    return { x: left - this.box.left + width / 2, y: top - this.box.top + height / 2 };
  }
}
