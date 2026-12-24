import type { Pose } from "./rope";

/** The way of the plug from one place to a socket: up and over, then straight in. */

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

/** Turns the short way round. */
const turn = (from: number, to: number, part: number) => {
  const difference = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + difference * part;
};

export interface Flight {
  /** Whole time in milliseconds. */
  ms: number;
  at: (ms: number) => Pose;
}

export interface FlightPlan {
  from: Pose;
  /** Where the plug sits in the socket. It always looks to the right. */
  to: Pose;
  /** How far it is pulled out of its old socket first. 0 when it was not plugged in. */
  pullOut: number;
  /** How far in front of the new socket the last push begins. */
  runUp: number;
}

const PULL_MS = 110;
const PUSH_MS = 90;

export function planFlight({ from, to, pullOut, runUp }: FlightPlan): Flight {
  const out: Pose = { ...from, x: from.x - Math.cos(from.angle) * pullOut, y: from.y - Math.sin(from.angle) * pullOut };
  const gate: Pose = { ...to, x: to.x - runUp };
  const far = Math.hypot(gate.x - out.x, gate.y - out.y);
  const pull = pullOut ? PULL_MS : 0;
  const glide = far < 4 ? 0 : clamp(190 + far * 0.36, 240, 520);
  // Two handles make the curve: it leaves a little upwards and arrives level with the socket.
  const lift = clamp(far * 0.3, 0, 90);
  const c1 = { x: out.x - clamp(far * 0.12, 0, 40), y: out.y - lift };
  const c2 = { x: gate.x - clamp(far * 0.34, 20, 150), y: gate.y - lift * 0.5 };

  return {
    ms: pull + glide + PUSH_MS,
    at(time) {
      // The clock of a frame can lie a moment before the start.
      const ms = Math.max(0, time);
      if (ms < pull) {
        const part = 1 - (1 - ms / pull) ** 2;
        return { x: from.x + (out.x - from.x) * part, y: from.y + (out.y - from.y) * part, angle: from.angle };
      }
      if (ms < pull + glide) {
        const part = smooth((ms - pull) / glide);
        const rest = 1 - part;
        const mix = (a: number, b: number, c: number, d: number) => rest ** 3 * a + 3 * rest * rest * part * b + 3 * rest * part * part * c + part ** 3 * d;
        // While it flies it leans into the direction of travel, and it is level again at the end.
        const lean = Math.sin(part * Math.PI) * clamp((gate.y - out.y) / 500, -0.35, 0.35);
        return { x: mix(out.x, c1.x, c2.x, gate.x), y: mix(out.y, c1.y, c2.y, gate.y), angle: turn(from.angle, to.angle, smooth(clamp(part * 1.35, 0, 1))) + lean };
      }
      const part = clamp((ms - pull - glide) / PUSH_MS, 0, 1);
      return { ...to, x: gate.x + (to.x - gate.x) * part * part };
    },
  };
}
