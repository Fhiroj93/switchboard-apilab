/** Geometry of the dial, in degrees. Angles count against the clock from three o'clock, as in mathematics. */

/** From the first hole to the last, as on every telephone: 1 to 9, then 0. */
export const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0] as const;
export type Digit = (typeof DIGITS)[number];

const FIRST = 35;
const GAP = 30;
/** The metal hook that stops the finger. */
export const STOP = -25;

/** 1 is the first hole and 0 the tenth. */
const place = (digit: Digit) => (digit === 0 ? 10 : digit);

export const angleOf = (digit: Digit) => FIRST + (place(digit) - 1) * GAP;
/** How far the dial turns until the finger reaches the hook. */
export const fullTurn = (digit: Digit) => angleOf(digit) - STOP;

/** The place of a hole on a circle, in SVG coordinates (y grows downwards). */
export function pointAt(degrees: number, radius: number): { x: number; y: number } {
  const radians = (degrees * Math.PI) / 180;
  return { x: round(Math.cos(radians) * radius), y: round(-Math.sin(radians) * radius) };
}
const round = (value: number) => Math.round(value * 1000) / 1000;

/** The angle between two directions, the short way round. Positive is with the clock. */
export function clockwise(from: number, to: number): number {
  const difference = (((from - to) % 360) + 360) % 360;
  return difference > 180 ? difference - 360 : difference;
}

/** Follows a finger: the dial goes only with the clock, and only as far as the hook. */
export const follow = (turned: number, step: number, digit: Digit) => Math.min(fullTurn(digit), Math.max(0, turned + step));

/** A finger that nearly reached the hook has dialled. */
export const hasDialled = (turned: number, digit: Digit) => turned >= fullTurn(digit) - 9;
