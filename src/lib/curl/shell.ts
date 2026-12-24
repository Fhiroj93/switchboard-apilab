import { bad, good, placeOf, type Outcome } from "@/lib/outcome";
import { isForWindows, splitWindows } from "./windows";

export interface ShellWord {
  text: string;
  start: number;
}

const codes: Readonly<Record<string, string>> = { n: "\n", t: "\t", r: "\r", "\\": "\\", "'": "'", '"': '"', "?": "?", a: "\x07", b: "\b", e: "\x1b", f: "\f", v: "\v" };

/** Reads the inside of $'...', where a backslash starts a code as in C. Returns the text and where it ends. */
function readAnsi(text: string, from: number): { value: string; end: number } | null {
  let value = "";
  for (let at = from; at < text.length; at++) {
    if (text[at] === "'") return { value, end: at + 1 };
    if (text[at] !== "\\") {
      value += text[at];
      continue;
    }
    const number = /^(?:x([\da-f]{1,2})|u([\da-f]{1,4})|U([\da-f]{1,8})|([0-7]{1,3}))/i.exec(text.slice(at + 1, at + 11));
    if (number) {
      value += String.fromCodePoint(number[4] ? parseInt(number[4], 8) : parseInt(number[1] ?? number[2] ?? number[3], 16));
      at += number[0].length;
    } else {
      at++;
      value += codes[text[at]] ?? `\\${text[at] ?? ""}`;
    }
  }
  return null;
}

/** Splits a command into words in the way a shell does it, with all kinds of quotes. */
export function splitCommand(text: string): Outcome<ShellWord[]> {
  if (isForWindows(text)) return splitWindows(text);
  const words: ShellWord[] = [];
  let word: string | null = null;
  let start = 0;
  const put = (part: string) => {
    if (word === null) word = "";
    word += part;
  };
  for (let at = 0; at < text.length; ) {
    const sign = text[at];
    if (word === null) start = at;
    if (/\s/.test(sign) || /^(?:\\|`)[ \t]*\r?\n/.test(text.slice(at, at + 12))) {
      // A backslash at the end of a line continues the command. So does a backtick in PowerShell.
      if (word !== null) words.push({ text: word, start });
      word = null;
      at += /\s/.test(sign) ? 1 : /^.[ \t]*\r?\n/.exec(text.slice(at, at + 12))![0].length;
    } else if (sign === "'" || (sign === "$" && text[at + 1] === "'")) {
      const ansi = sign === "$";
      const from = at + (ansi ? 2 : 1);
      const plain = text.indexOf("'", from);
      const read = ansi ? readAnsi(text, from) : plain < 0 ? null : { value: text.slice(from, plain), end: plain + 1 };
      if (!read) return bad("This quote is never closed.", { hint: "Maybe the end of the command was not copied.", ...placeOf(text, at) });
      put(read.value);
      at = read.end;
    } else if (sign === '"') {
      let value = "";
      let end = at + 1;
      for (; end < text.length && text[end] !== '"'; end++) {
        if (text[end] === "\\" && /["\\$`\n]/.test(text[end + 1] ?? "")) {
          end++;
          if (text[end] !== "\n") value += text[end];
        } else value += text[end];
      }
      if (end >= text.length) return bad("This quote is never closed.", { hint: "Maybe the end of the command was not copied.", ...placeOf(text, at) });
      put(value);
      at = end + 1;
    } else if (sign === "\\") {
      put(text[at + 1] ?? "");
      at += 2;
    } else if (word === null && /^(?:[|;&>]|\d>)/.test(text.slice(at, at + 2))) {
      // Whatever comes after a pipe or a redirect is another program's business.
      break;
    } else {
      put(sign);
      at++;
    }
  }
  if (word !== null) words.push({ text: word, start });
  return good(words);
}
