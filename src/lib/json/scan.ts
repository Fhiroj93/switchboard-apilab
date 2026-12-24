import { bad, good, placeOf, type Outcome } from "@/lib/outcome";
import { explain } from "./explain";

export const Kind = { Object: 0, Array: 1, String: 2, Number: 3, True: 4, False: 5, Null: 6 } as const;

/**
 * A JSON document as flat lists instead of a tree of objects. Node 0 is the first value, and children
 * follow their parent directly. Everything points into the original text, so numbers and escapes stay
 * exactly as they were written. The lists are small enough to move between threads without copying.
 */
export interface FlatJson {
  text: string;
  count: number;
  kind: Uint8Array;
  /** Where the value starts and ends in the text. */
  start: Int32Array;
  end: Int32Array;
  /** Where the key starts and ends, with its quotes. -1 when there is none. */
  keyStart: Int32Array;
  keyEnd: Int32Array;
  parent: Int32Array;
  depth: Int32Array;
  /** The first node after this one and everything inside it. */
  next: Int32Array;
  /** Number of direct children. */
  size: Int32Array;
  /** More than one when the text is JSON Lines: several documents, one per line. */
  roots: number;
}

const SPACE = 32;
const isSpace = (code: number) => code === SPACE || code === 10 || code === 13 || code === 9;
const isDigit = (code: number) => code >= 48 && code <= 57;

/** Grows its lists as it goes, because nobody knows the number of nodes before reading them. */
class Builder {
  count = 0;
  private room = 1024;
  kind = new Uint8Array(this.room);
  start = new Int32Array(this.room);
  end = new Int32Array(this.room);
  keyStart = new Int32Array(this.room);
  keyEnd = new Int32Array(this.room);
  parent = new Int32Array(this.room);
  depth = new Int32Array(this.room);
  next = new Int32Array(this.room);
  size = new Int32Array(this.room);

  add(kind: number, start: number, parent: number, depth: number, keyStart: number, keyEnd: number) {
    if (this.count === this.room) this.grow();
    const i = this.count++;
    this.kind[i] = kind;
    this.start[i] = start;
    this.parent[i] = parent;
    this.depth[i] = depth;
    this.keyStart[i] = keyStart;
    this.keyEnd[i] = keyEnd;
    if (parent >= 0) this.size[parent]++;
    return i;
  }

  close(i: number, end: number) {
    this.end[i] = end;
    this.next[i] = this.count;
  }

  private grow() {
    this.room *= 2;
    const bigger = (list: Int32Array) => {
      const copy = new Int32Array(this.room);
      copy.set(list);
      return copy;
    };
    const kinds = new Uint8Array(this.room);
    kinds.set(this.kind);
    this.kind = kinds;
    for (const name of ["start", "end", "keyStart", "keyEnd", "parent", "depth", "next", "size"] as const) this[name] = bigger(this[name]);
  }
}

/** Reads a string and returns the position after its closing quote. A fault at position n comes back as -1 - n. */
function endOfString(text: string, from: number): number {
  for (let i = from + 1; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 34) return i + 1;
    if (code < SPACE) return -1 - i;
    if (code !== 92) continue;
    const letter = text[++i];
    if (letter === "u") {
      if (!/^[\da-f]{4}$/i.test(text.slice(i + 1, i + 5))) return -i;
      i += 4;
    } else if (letter === undefined || !'"\\/bfnrt'.includes(letter)) return -i;
  }
  return -1 - from;
}

/** Returns the position after a number, or -1 when it is not one that JSON allows. */
function endOfNumber(text: string, from: number): number {
  let at = from;
  const digits = () => {
    const first = at;
    while (isDigit(text.charCodeAt(at))) at++;
    return at > first;
  };
  if (text.charCodeAt(at) === 45) at++;
  if (text.charCodeAt(at) === 48) at++;
  else if (!digits()) return -1;
  if (text.charCodeAt(at) === 46) {
    at++;
    if (!digits()) return -1;
  }
  if ((text.charCodeAt(at) | 32) === 101) {
    at++;
    if (text.charCodeAt(at) === 43 || text.charCodeAt(at) === 45) at++;
    if (!digits()) return -1;
  }
  // A letter, digit, point or underscore right after it means that it was no number after all.
  const after = text.charCodeAt(at);
  const letter = after | 32;
  return isDigit(after) || after === 46 || after === 95 || (letter >= 97 && letter <= 122) ? -1 : at;
}

/**
 * Reads JSON without recursion, so a document can be nested as deep as it likes. Several documents after
 * each other are accepted when each starts on its own line (JSON Lines).
 */
export function scan(text: string): Outcome<FlatJson> {
  const nodes = new Builder();
  const open: number[] = [];
  let at = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let roots = 0;
  /** Where the last finished document ended. */
  let rootEnd = 0;
  const fail = (offset: number, expected: "value" | "key" | "colon" | "comma") => {
    const lastOpen = open[open.length - 1];
    const { message, hint, offset: exact } = explain(text, offset, expected, { inside: lastOpen === undefined ? null : nodes.kind[lastOpen] === Kind.Object ? "object" : "array", openedAt: open.map((i) => nodes.start[i]), roots });
    return bad<FlatJson>(message, { hint, ...placeOf(text, exact ?? offset) });
  };

  for (;;) {
    while (isSpace(text.charCodeAt(at))) at++;
    const parent = open.length ? open[open.length - 1] : -1;
    if (parent < 0 && roots > 0) {
      if (at >= text.length) break;
      if (!text.slice(rootEnd, at).includes("\n")) return fail(at, "comma");
    }

    // Inside an object every value has a key first.
    let keyStart = -1;
    let keyEnd = -1;
    if (parent >= 0 && nodes.kind[parent] === Kind.Object) {
      if (text.charCodeAt(at) !== 34) return fail(at, "key");
      const end = endOfString(text, at);
      if (end < 0) return fail(-1 - end, "key");
      keyStart = at;
      keyEnd = at = end;
      while (isSpace(text.charCodeAt(at))) at++;
      if (text.charCodeAt(at) !== 58) return fail(at, "colon");
      at++;
      while (isSpace(text.charCodeAt(at))) at++;
    }

    const code = text.charCodeAt(at);
    if (code === 123 || code === 91) {
      const node = nodes.add(code === 123 ? Kind.Object : Kind.Array, at, parent, open.length, keyStart, keyEnd);
      at++;
      while (isSpace(text.charCodeAt(at))) at++;
      if (text.charCodeAt(at) !== (code === 123 ? 125 : 93)) {
        open.push(node);
        if (at >= text.length) return fail(at, code === 123 ? "key" : "value");
        continue;
      }
      nodes.close(node, ++at);
    } else if (code === 34) {
      const end = endOfString(text, at);
      if (end < 0) return fail(-1 - end, "value");
      nodes.close(nodes.add(Kind.String, at, parent, open.length, keyStart, keyEnd), end);
      at = end;
    } else if (code === 45 || isDigit(code)) {
      const end = endOfNumber(text, at);
      if (end < 0) return fail(at, "value");
      nodes.close(nodes.add(Kind.Number, at, parent, open.length, keyStart, keyEnd), end);
      at = end;
    } else {
      const word = text.startsWith("true", at) ? "true" : text.startsWith("false", at) ? "false" : text.startsWith("null", at) ? "null" : "";
      if (!word || /[\w$]/.test(text[at + word.length] ?? "")) return fail(at, "value");
      nodes.close(nodes.add(word === "true" ? Kind.True : word === "false" ? Kind.False : Kind.Null, at, parent, open.length, keyStart, keyEnd), at + word.length);
      at += word.length;
    }

    // After a value: a comma, or one or more closing brackets.
    for (;;) {
      if (!open.length) {
        roots++;
        rootEnd = at;
        break;
      }
      while (isSpace(text.charCodeAt(at))) at++;
      const container = open[open.length - 1];
      const isObject = nodes.kind[container] === Kind.Object;
      const sign = text.charCodeAt(at);
      if (sign === 44) {
        const comma = at++;
        while (isSpace(text.charCodeAt(at))) at++;
        const following = text.charCodeAt(at);
        if (following === 125 || following === 93) return fail(comma, "comma");
        break;
      }
      if (sign !== (isObject ? 125 : 93)) return fail(at, "comma");
      open.pop();
      nodes.close(container, ++at);
    }
  }

  const { count } = nodes;
  const cut = (list: Int32Array) => list.slice(0, count);
  return good({
    text,
    count,
    roots,
    kind: nodes.kind.slice(0, count),
    start: cut(nodes.start),
    end: cut(nodes.end),
    keyStart: cut(nodes.keyStart),
    keyEnd: cut(nodes.keyEnd),
    parent: cut(nodes.parent),
    depth: cut(nodes.depth),
    next: cut(nodes.next),
    size: cut(nodes.size),
  });
}
