/** Something a tool could not do, in words that help a visitor to fix it. */
export interface Trouble {
  message: string;
  /** What to try next. */
  hint?: string;
  /** Where it is in the input. Both count from 1. */
  line?: number;
  column?: number;
}

/** What every converter returns: a value, or the reason why there is none. */
export type Outcome<T> = { value: T; trouble?: undefined } | { value?: undefined; trouble: Trouble };

export const good = <T,>(value: T): Outcome<T> => ({ value });
export const bad = <T,>(message: string, more: Omit<Trouble, "message"> = {}): Outcome<T> => ({ trouble: { message, ...more } });

/** Turns a position in a text into a line and a column, both counted from 1. */
export function placeOf(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, offset);
  const lastBreak = before.lastIndexOf("\n");
  return { line: before.split("\n").length, column: offset - lastBreak };
}

/** The other way round. Used to put the cursor where the trouble is. */
export function offsetOf(text: string, line: number, column = 1): number {
  let start = 0;
  for (let i = 1; i < line; i++) {
    const next = text.indexOf("\n", start);
    if (next === -1) break;
    start = next + 1;
  }
  return Math.min(text.length, start + column - 1);
}
