/** Puts into plain words why JSON cannot be read at a certain spot. */

interface Where {
  inside: "object" | "array" | null;
  /** Positions of all brackets that are still open, outermost first. */
  openedAt: readonly number[];
  /** Documents that were complete before this. */
  roots: number;
}

interface Explanation {
  message: string;
  hint?: string;
  /** A better spot to point at than the one where reading stopped. */
  offset?: number;
}

const lineOf = (text: string, offset: number) => text.slice(0, offset).split("\n").length;
const quote = (text: string) => (text.length > 24 ? `${text.slice(0, 24)}…` : text);
const wordAt = (text: string, offset: number) => /^[\w$-]+/.exec(text.slice(offset, offset + 60))?.[0] ?? "";

const NAMES: Record<string, string> = {
  True: "In JSON it is written in small letters: true.",
  False: "In JSON it is written in small letters: false.",
  None: "That is Python. JSON calls it null.",
  undefined: "JSON has no undefined. Use null, or leave the key out.",
  NaN: "JSON has no NaN. Use null, or put it in quotes.",
  Infinity: "JSON has no Infinity. Use null, or put it in quotes.",
  nil: "JSON calls it null.",
  NULL: "In JSON it is written in small letters: null.",
};

export function explain(text: string, offset: number, expected: "value" | "key" | "colon" | "comma", where: Where): Explanation {
  const { inside, openedAt, roots } = where;
  const sign = text[offset];
  const code = text.charCodeAt(offset);
  const word = wordAt(text, offset);

  if (sign === undefined) return atTheEnd(text, openedAt, roots);
  if (sign === "/" && (text[offset + 1] === "/" || text[offset + 1] === "*")) return { message: "JSON has no comments.", hint: "Remove the comment. Some config files allow them, plain JSON does not." };
  if (sign === "'" || sign === "`") return { message: "JSON needs double quotes.", hint: `Replace ${sign} with ".` };
  if ("“”„«»‘’".includes(sign)) return { message: "These are curved quotes, from a document or a chat. JSON needs straight ones.", hint: 'Replace them with ".' };
  if (code === 0xa0 || code === 0xfeff || (code >= 0x2000 && code <= 0x200f)) {
    return { message: `There is an invisible character here (U+${code.toString(16).toUpperCase().padStart(4, "0")}).`, hint: "It often comes along when text is copied from a web page. Delete it and type a normal space." };
  }

  if (expected === "comma") return missingComma(text, offset, inside, openedAt, roots);
  if (expected === "colon") {
    if (sign === "=") return { message: "A key and its value are joined with a colon, not with an equals sign.", hint: 'Write "key": value.' };
    return { message: "A colon is missing after this key.", hint: 'Write "key": value.' };
  }
  if (expected === "key") return aboutKey(text, offset, sign, word);
  return aboutValue(text, offset, sign, word, code, inside);
}

function atTheEnd(text: string, openedAt: readonly number[], roots: number): Explanation {
  if (!openedAt.length) return { message: roots ? "The text ends here." : "There is no JSON here yet." };
  const last = openedAt[openedAt.length - 1];
  const sign = text[last];
  const count = openedAt.length === 1 ? "One bracket is" : `${openedAt.length} brackets are`;
  return { message: `The text ends too early. ${count} still open.`, hint: `The last one is the ${sign} on line ${lineOf(text, last)}. It needs a ${sign === "{" ? "}" : "]"}.` };
}

function missingComma(text: string, offset: number, inside: Where["inside"], openedAt: readonly number[], roots: number): Explanation {
  const sign = text[offset];
  if (sign === ",") return { message: "There is a comma after the last item.", hint: "JSON allows commas only between items. Remove this one." };
  if (inside === null) {
    return { message: roots ? "There is something after the end of the document." : "This cannot stand here.", hint: "If these are several documents, put each one on its own line." };
  }
  const opened = openedAt[openedAt.length - 1];
  if (sign === "}" || sign === "]") {
    const start = text[opened];
    return { message: `The ${start} from line ${lineOf(text, opened)} is closed with a ${sign}.`, hint: `It should be a ${start === "{" ? "}" : "]"}, or a bracket is missing before it.` };
  }
  if (sign === ":") return { message: inside === "array" ? "A list has no keys, so there can be no colon here." : "There is a second colon here.", hint: inside === "array" ? "Use { } instead of [ ] when you need names." : "If the colon belongs to the text, the text needs double quotes." };
  if (sign === ";") return { message: "Items are separated with a comma, not with a semicolon." };
  return { message: "A comma is missing before this.", hint: inside === "object" ? "Every key and value pair ends with a comma, except the last one." : "Every item in a list ends with a comma, except the last one." };
}

function aboutKey(text: string, offset: number, sign: string, word: string): Explanation {
  if (sign === "," || sign === ";") return { message: "There is one comma too many here.", hint: "Remove it." };
  if (sign === "}" || sign === "]") return { message: sign === "}" ? "A key was expected, but the object ends here." : "This ] has no [ that belongs to it.", hint: "Look for a comma too many just before it." };
  if (sign === '"' || code32(text, offset)) return unfinished(text, offset);
  if (sign === "\\") return badEscape(text, offset);
  if (word) return { message: `The key ${quote(word)} needs double quotes.`, hint: `Write "${quote(word)}".` };
  return { message: `A key in double quotes was expected here, not ${sign}.` };
}

function aboutValue(text: string, offset: number, sign: string, word: string, code: number, inside: Where["inside"]): Explanation {
  if (sign === "\\") return badEscape(text, offset);
  if (sign === '"' || code < 32) return unfinished(text, offset);
  if (sign === "," || sign === ":" || sign === "}" || sign === "]") {
    if (sign === ",") return { message: "A value is missing before this comma.", hint: inside === "object" ? "A key needs a value. Use null when there is none." : "Remove the comma, or use null for an empty place." };
    if (sign === ":") return { message: "There is one colon too many here." };
    return { message: "A value is missing here.", hint: "Use null when there is none." };
  }
  if (sign === "+") return { message: "A number cannot start with a plus sign.", hint: "Remove the plus." };
  if (sign === ".") return { message: "A number cannot start with a point.", hint: "Write 0.5 instead of .5." };
  if (/[-\d]/.test(sign)) return aboutNumber(text, offset);
  const known = NAMES[word];
  if (known) return { message: `${word} is not JSON.`, hint: known };
  if (sign === "<") return { message: "This looks like HTML or XML, not JSON.", hint: "A server often answers with an error page instead of data. Look at the status of the request." };
  if (word) return { message: `Text needs double quotes around it.`, hint: `Write "${quote(word)}", or use true, false or null.` };
  return { message: `${sign} cannot stand here.`, hint: "A value is text in double quotes, a number, true, false, null, a list or an object." };
}

function aboutNumber(text: string, offset: number): Explanation {
  const number = /^-?[\w.+-]*/.exec(text.slice(offset, offset + 60))?.[0] ?? "";
  if (/^-?0x/i.test(number)) return { message: "JSON has only decimal numbers.", hint: `Write ${Number(number) || "the decimal value"}, or put it in quotes.` };
  if (/^-?0\d/.test(number)) return { message: "A number cannot start with a zero.", hint: `Write ${number.replace(/^(-?)0+(?=\d)/, "$1")}, or put it in quotes if the zeros matter, as in a phone number.` };
  if (/\.(?!\d)/.test(number)) return { message: "There has to be a digit after the point.", hint: "Write 5.0 or 5." };
  if (number.includes("_")) return { message: "Numbers cannot have an underscore in them.", hint: `Write ${number.replaceAll("_", "")}.` };
  if (/^-(?!\d)/.test(number)) return { message: /^-Inf/.test(number) ? "JSON has no Infinity." : "There has to be a digit after the minus sign." };
  return { message: `${quote(number)} is not a number JSON can read.`, hint: "Put it in double quotes if it is text, as in a date or a version." };
}

const code32 = (text: string, offset: number) => text.charCodeAt(offset) < 32;

/** A string that is never closed, or that runs over the end of its line. */
function unfinished(text: string, offset: number): Explanation {
  const code = text.charCodeAt(offset);
  if (code === 10 || code === 13) return { message: "The text in quotes does not end on this line.", hint: "Close it with a double quote. A line break inside text is written as \\n." };
  if (code === 9) return { message: "There is a real tab inside text in quotes.", hint: "Write it as \\t." };
  if (code < 32) return { message: "There is a control character inside text in quotes.", hint: `Write it as \\u${code.toString(16).padStart(4, "0")}.` };
  return { message: "This text is never closed.", hint: 'Add a " at its end.' };
}

function badEscape(text: string, offset: number): Explanation {
  const next = text[offset + 1] ?? "";
  if (next === "u") return { message: "\\u needs four digits or letters from a to f after it.", hint: "For example \\u00e9 for é." };
  return { message: `JSON does not know \\${next}.`, hint: "For a real backslash, as in a Windows path, write two: \\\\." };
}
