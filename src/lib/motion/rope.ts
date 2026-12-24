/** Physics of the cord. No browser in here, so it can be tested and reused. Units are pixels and seconds. */

export interface Point {
  x: number;
  y: number;
}

/** Where something is and which way it looks, in radians. 0 looks to the right, a quarter turn looks down. */
export interface Pose extends Point {
  angle: number;
}

/** What holds the cord. A cord without a held plug hangs from `start` and swings. */
export interface Holds {
  start: Point;
  /** The back end of the plug, as long as a hand or a socket holds it. */
  plug: Pose | null;
  /** A hook in the middle, for calls that go through the relay. */
  hook: Point | null;
  floor: number;
  /** The left edge of the board. A swinging plug bounces off it. */
  wall: number;
}

export const NODES = 26;
/** The node that lies on the hook. */
export const HOOK = 11;
export const STEP = 1 / 120;
const GRAVITY = 2400;
const ROUNDS = 16;
const DRAG = Math.exp(-1.5 * STEP);
/** While a loop falls open the cord moves as if it hung in honey, so it does not form the next one. */
const LIMP_DRAG = Math.exp(-14 * STEP);
const LIMP_STEPS = 24;
/** A plug that hangs freely stops swinging sooner than it would in real life, so the page can rest. */
const LOOSE_DRAG = Math.exp(-2.6 * STEP);
/** The plug is heavier than the cord, so it leads when it falls. */
const PLUG_MASS = 0.22;
/** From how far away the cord can be plucked. */
const REACH = 15;

/**
 * A chain of points that remember where they were (Verlet integration). The last two points are the back
 * and the tip of the plug, which is stiff.
 */
export class Rope {
  readonly x = new Float64Array(NODES + 1);
  readonly y = new Float64Array(NODES + 1);
  private readonly oldX = new Float64Array(NODES + 1);
  private readonly oldY = new Float64Array(NODES + 1);
  /** Length on both sides of the hook. Without a hook only the sum counts. */
  length: [number, number] = [120, 200];
  /** Fastest point during the last step, in pixels per second. */
  speed = 0;
  /** Steps that the cord stays limp, because there was a loop in it. */
  private limp = 0;

  constructor(public plugLength: number) {}

  /** Lays the cord down roughly where it will hang, without any swing in it. */
  lay({ start, plug, hook }: Holds) {
    const [first, second] = this.length;
    const end = plug ?? { x: start.x, y: start.y + first + second, angle: Math.PI / 2 };
    if (hook) {
      this.drape(0, HOOK, start, hook, first);
      this.drape(HOOK, NODES - 1, hook, end, second);
    } else this.drape(0, NODES - 1, start, end, first + second);
    this.put(NODES, end.x + Math.cos(end.angle) * this.plugLength, end.y + Math.sin(end.angle) * this.plugLength);
  }

  /** Puts the points `from` to `to` on two straight lines that meet at the lowest place the length allows. */
  private drape(from: number, to: number, a: Point, b: Point, length: number) {
    const x = (a.x + b.x) / 2;
    let y = Math.max(a.y, b.y);
    while (Math.hypot(x - a.x, y - a.y) + Math.hypot(b.x - x, b.y - y) < length && y < 5000) y += 2;
    const down = Math.hypot(x - a.x, y - a.y);
    const up = Math.hypot(b.x - x, b.y - y);
    for (let i = from; i <= to; i++) {
      const way = ((i - from) / (to - from)) * (down + up);
      const isDown = way <= down;
      const part = isDown ? way / (down || 1) : (way - down) / (up || 1);
      const [p, q] = isDown ? [a, { x, y }] : [{ x, y }, b];
      this.put(i, p.x + (q.x - p.x) * part, p.y + (q.y - p.y) * part);
    }
  }

  /** Lets it swing until it is quiet, without showing it. */
  settle(holds: Holds, seconds = 4) {
    for (let time = 0; time < seconds; time += STEP) this.step(holds);
    for (let i = 0; i <= NODES; i++) this.put(i, this.x[i], this.y[i]);
    this.speed = 0;
  }

  /** Gives a point a push, in pixels per second. */
  push(i: number, x: number, y: number) {
    this.oldX[i] -= x * STEP;
    this.oldY[i] -= y * STEP;
  }

  /** Pushes the cord where something touches it. Returns whether it was near enough. */
  pluck({ x, y }: Point, by: Point): boolean {
    const i = this.x.findIndex((place, node) => node > 1 && node < NODES - 2 && Math.hypot(place - x, this.y[node] - y) <= REACH);
    if (i < 0) return false;
    const most = (speed: number) => Math.max(-500, Math.min(500, speed));
    this.push(i, most(by.x * 40), most(by.y * 40));
    return true;
  }

  step(holds: Holds) {
    const { x, y, oldX, oldY } = this;
    let fastest = 0;
    // A stiff cord would keep a loop for ever. A limp one falls open by itself.
    this.limp = this.hasLoop() ? LIMP_STEPS : Math.max(0, this.limp - 1);
    const drag = this.limp ? LIMP_DRAG : holds.plug ? DRAG : LOOSE_DRAG;
    for (let i = 0; i <= NODES; i++) {
      const moveX = (x[i] - oldX[i]) * drag;
      const moveY = (y[i] - oldY[i]) * drag;
      oldX[i] = x[i];
      oldY[i] = y[i];
      x[i] += moveX;
      y[i] += moveY + GRAVITY * STEP * STEP;
    }
    const isHeld = holds.plug !== null;
    const [first, second] = this.length;
    const whole = (first + second) / (NODES - 1);
    const before = holds.hook ? first / HOOK : whole;
    const after = holds.hook ? second / (NODES - 1 - HOOK) : whole;
    this.hold(holds, before, after);
    const stiffness = this.limp ? 0 : 0.42;
    for (let round = 0; round < ROUNDS; round++) {
      for (let i = 0; i < NODES - 1; i++) this.link(i, i + 1, i < HOOK ? before : after, 1);
      // A thick cord does not bend sharply: points two apart keep some distance.
      for (let i = 0; i < NODES - 2; i++) this.stiffen(i, i + 2, (i < HOOK ? before : after) * 1.86, stiffness);
      if (!isHeld) {
        this.link(NODES - 1, NODES, this.plugLength, 1);
        this.stiffen(NODES - 3, NODES, after * 2 * 0.94 + this.plugLength * 0.97, 0.3);
      }
      this.hold(holds, before, after);
    }
    for (let i = 0; i <= NODES; i++) {
      if (y[i] > holds.floor && !(isHeld && i >= NODES - 2)) {
        y[i] = holds.floor;
        oldX[i] = x[i] - (x[i] - oldX[i]) * 0.5;
      }
      if (x[i] < holds.wall && !isHeld) {
        oldX[i] = holds.wall + (x[i] - oldX[i]) * 0.4;
        x[i] = holds.wall;
      }
      fastest = Math.max(fastest, Math.abs(x[i] - oldX[i]) + Math.abs(y[i] - oldY[i]));
    }
    this.speed = fastest / STEP;
  }

  /** The direction of the plug, whoever holds it. */
  plugPose(): Pose {
    const back = NODES - 1;
    return { x: this.x[back], y: this.y[back], angle: Math.atan2(this.y[NODES] - this.y[back], this.x[NODES] - this.x[back]) };
  }

  /** Whoever walks along a hanging cord turns by half a circle at most. In a loop it is a whole one. */
  hasLoop(): boolean {
    const { x, y } = this;
    let before = Math.PI / 2;
    let turned = 0;
    let least = 0;
    let most = 0;
    for (let i = 1; i < NODES - 1; i++) {
      const now = Math.atan2(y[i + 1] - y[i], x[i + 1] - x[i]);
      const step = now - before;
      turned += step - Math.round(step / (2 * Math.PI)) * 2 * Math.PI;
      before = now;
      least = Math.min(least, turned);
      most = Math.max(most, turned);
    }
    return most - least > Math.PI * 1.45;
  }

  private put(i: number, x: number, y: number) {
    this.x[i] = this.oldX[i] = x;
    this.y[i] = this.oldY[i] = y;
  }

  /** Points that are not free: the way out of the panel, the hook, and the plug in a hand. */
  private hold({ start, plug, hook }: Holds, before: number, after: number) {
    const fix = (i: number, x: number, y: number) => {
      this.x[i] = x;
      this.y[i] = y;
    };
    fix(0, start.x, start.y);
    fix(1, start.x, start.y + before);
    if (hook) fix(HOOK, hook.x, hook.y);
    if (!plug) return;
    const back = NODES - 1;
    const [cos, sin] = [Math.cos(plug.angle), Math.sin(plug.angle)];
    fix(NODES, plug.x + cos * this.plugLength, plug.y + sin * this.plugLength);
    fix(back, plug.x, plug.y);
    fix(back - 1, plug.x - cos * after, plug.y - sin * after);
  }

  /** Keeps two neighbours at their distance. */
  private link(a: number, b: number, rest: number, strength: number) {
    const { x, y } = this;
    const dx = x[b] - x[a];
    const dy = y[b] - y[a];
    const distance = Math.hypot(dx, dy) || 0.001;
    const massA = a >= NODES - 1 ? PLUG_MASS : 1;
    const massB = b >= NODES - 1 ? PLUG_MASS : 1;
    const pull = ((distance - rest) / distance) * (strength / (massA + massB));
    x[a] += dx * pull * massA;
    y[a] += dy * pull * massA;
    x[b] -= dx * pull * massB;
    y[b] -= dy * pull * massB;
  }

  private stiffen(a: number, b: number, least: number, strength: number) {
    if (Math.hypot(this.x[b] - this.x[a], this.y[b] - this.y[a]) < least) this.link(a, b, least, strength);
  }
}

/** Length of half a parabola that is `wide` and `deep`. */
function arc(wide: number, deep: number): number {
  if (wide < 1) return deep;
  if (deep < 1) return wide;
  return Math.sqrt(wide * wide + 4 * deep * deep) / 2 + ((wide * wide) / (4 * deep)) * Math.asinh((2 * deep) / wide);
}

/** How long a cord between two points has to be so that it hangs down to `bottom`. */
export function lengthBetween(a: Point, b: Point, bottom: number): number {
  const wide = Math.abs(b.x - a.x);
  const deepA = Math.max(12, bottom - a.y);
  const deepB = Math.max(12, bottom - b.y);
  // The lowest point lies nearer to the higher end the deeper the other end hangs.
  const share = Math.sqrt(deepA) / (Math.sqrt(deepA) + Math.sqrt(deepB));
  return arc(wide * share, deepA) + arc(wide * (1 - share), deepB);
}

const near = (value: number) => Math.round(value * 10) / 10;

/** A smooth SVG path through the points of the cord (Catmull-Rom curves written as Bézier curves). */
export function pathThrough(x: ArrayLike<number>, y: ArrayLike<number>, count: number): string {
  let path = `M${near(x[0])} ${near(y[0])}`;
  for (let i = 0; i < count - 1; i++) {
    const before = Math.max(0, i - 1);
    const after = Math.min(count - 1, i + 2);
    path += `C${near(x[i] + (x[i + 1] - x[before]) / 6)} ${near(y[i] + (y[i + 1] - y[before]) / 6)} ${near(x[i + 1] - (x[after] - x[i]) / 6)} ${near(y[i + 1] - (y[after] - y[i]) / 6)} ${near(x[i + 1])} ${near(y[i + 1])}`;
  }
  return path;
}
