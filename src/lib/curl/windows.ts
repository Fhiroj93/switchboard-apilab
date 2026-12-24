import { bad, good, placeOf, type Outcome } from "@/lib/outcome";
import type { ShellWord } from "./shell";

/** One letter after the first reading. `isBare` letters can still mean something, the others are only letters. */
interface Letter {
  sign: string;
  at: number;
  isBare: boolean;
}

/** On Windows special signs are hidden with ^, and ^ at the end of a line continues the command. */
export const isForWindows = (text: string) => /\^(?:"|\r?\n)/.test(text);

/** First reading, as cmd.exe does it: ^ hides the next sign, but not between plain quotes. */
function readCaret(text: string): Letter[] {
  const letters: Letter[] = [];
  let isQuoted = false;
  for (let at = 0; at < text.length; at++) {
    const sign = text[at];
    if (sign === '"') isQuoted = !isQuoted;
    if (sign !== "^" || isQuoted) {
      letters.push({ sign, at, isBare: true });
    } else if (text.startsWith("\\^\\", at + 1)) {
      // Browsers double every backslash when they copy a request. One of them is meant.
      letters.push({ sign: "\\", at, isBare: false });
      at += 3;
    } else {
      const lineEnd = /^\r?\n/.exec(text.slice(at + 1, at + 3));
      at += lineEnd ? lineEnd[0].length : 0;
      const next = /^(?:\r?\n|[^])/.exec(text.slice(at + 1, at + 3))?.[0];
      if (lineEnd && next !== "\n" && next !== "\r\n") continue;
      if (next) letters.push({ sign: next.at(-1)!, at, isBare: next === '"' || next === "\\" });
      at += next?.length ?? 0;
    }
  }
  return letters;
}

/** Second reading, as the program does it: only quotes are special, and backslashes only in front of a quote. */
export function splitWindows(source: string): Outcome<ShellWord[]> {
  const letters = readCaret(source);
  const words: ShellWord[] = [];
  let word: ShellWord | null = null;
  let quote: Letter | null = null;
  for (let i = 0; i < letters.length; i++) {
    const { sign, at, isBare } = letters[i];
    if (!quote && /\s/.test(sign)) {
      if (word) words.push(word);
      word = null;
      continue;
    }
    if (!word && isBare && /[|&<>]/.test(sign)) break;
    word ??= { text: "", start: at };
    if (sign === "\\" && isBare) {
      let end = i;
      while (letters[end]?.sign === "\\" && letters[end].isBare) end++;
      const isBeforeQuote = letters[end]?.sign === '"';
      const count = end - i;
      word.text += "\\".repeat(isBeforeQuote ? count >> 1 : count);
      if (isBeforeQuote && count % 2) word.text += '"';
      i = isBeforeQuote && count % 2 ? end : end - 1;
    } else if (sign === '"' && isBare) {
      if (quote && letters[i + 1]?.sign === '"') {
        word.text += '"';
        i++;
      } else quote = quote ? null : letters[i];
    } else word.text += sign;
  }
  if (quote) return bad("This quote is never closed.", { hint: "Maybe the end of the command was not copied.", ...placeOf(source, quote.at) });
  if (word) words.push(word);
  return good(words);
}
