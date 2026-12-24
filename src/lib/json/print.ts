import { Kind, type FlatJson } from "./scan";

export interface PrintOptions {
  /** One step of indentation, or null for one single line. */
  indent: string | null;
  /** Sorts the keys of every object. */
  sort?: boolean;
}

/** Reads a key or string without its quotes. */
export const readString = (doc: FlatJson, start: number, end: number): string => {
  const raw = doc.text.slice(start, end);
  return raw.includes("\\") ? (JSON.parse(raw) as string) : raw.slice(1, -1);
};

export const keyOf = (doc: FlatJson, node: number) => readString(doc, doc.keyStart[node], doc.keyEnd[node]);

export function childrenOf(doc: FlatJson, node: number): number[] {
  const list: number[] = [];
  for (let child = node + 1; child < doc.next[node]; child = doc.next[child]) list.push(child);
  return list;
}

/** 1 before 2 before 10, and capital letters next to small ones. */
const collator = new Intl.Collator("en", { numeric: true });

function sorted(doc: FlatJson, node: number) {
  return childrenOf(doc, node)
    .map((child) => ({ child, key: keyOf(doc, child) }))
    .sort((a, b) => collator.compare(a.key, b.key) || (a.key < b.key ? -1 : a.key > b.key ? 1 : a.child - b.child))
    .map(({ child }) => child);
}

/**
 * Collects text as character codes. For millions of short pieces this is many times faster than joining
 * strings, because nothing has to be allocated for each piece.
 */
class Writer {
  private codes = new Uint16Array(1 << 16);
  private length = 0;

  /** Copies a part of a longer text. */
  copy(text: string, from: number, to: number) {
    this.reserve(to - from);
    const { codes } = this;
    let at = this.length;
    for (let i = from; i < to; i++) codes[at++] = text.charCodeAt(i);
    this.length = at;
  }

  put(text: string) {
    this.copy(text, 0, text.length);
  }

  toString() {
    return new TextDecoder("utf-16le").decode(this.codes.subarray(0, this.length));
  }

  private reserve(more: number) {
    if (this.length + more <= this.codes.length) return;
    const bigger = new Uint16Array(Math.max(this.codes.length * 2, this.length + more));
    bigger.set(this.codes.subarray(0, this.length));
    this.codes = bigger;
  }
}

/** Writes a node and everything in it. Text and numbers are taken over letter by letter. */
export function print(doc: FlatJson, root: number, { indent, sort = false }: PrintOptions): string {
  const { text, kind, start, end, keyStart, keyEnd, size, next } = doc;
  const out = new Writer();
  const colon = indent === null ? ":" : ": ";
  const breaks: string[] = [];
  const newline = (depth: number) => (indent === null ? "" : (breaks[depth] ??= `\n${indent.repeat(depth)}`));

  // A stack instead of recursion, so depth does not matter. `queue` is only needed when the order changes.
  const stack: { node: number; child: number; queue: number[] | null; empty: boolean }[] = [];
  const write = (node: number) => {
    if (keyStart[node] >= 0 && stack.length) {
      out.copy(text, keyStart[node], keyEnd[node]);
      out.put(colon);
    }
    const isObject = kind[node] === Kind.Object;
    if (kind[node] > Kind.Array) out.copy(text, start[node], end[node]);
    else if (!size[node]) out.put(isObject ? "{}" : "[]");
    else {
      out.put(isObject ? "{" : "[");
      const queue = sort && isObject ? sorted(doc, node).reverse() : null;
      stack.push({ node, child: queue ? queue.pop()! : node + 1, queue, empty: true });
    }
  };

  write(root);
  while (stack.length) {
    const level = stack[stack.length - 1];
    const { node, child, queue } = level;
    if (child < 0 || child >= next[node]) {
      stack.pop();
      out.put(newline(stack.length));
      out.put(kind[node] === Kind.Object ? "}" : "]");
      continue;
    }
    if (!level.empty) out.put(",");
    level.empty = false;
    out.put(newline(stack.length));
    level.child = queue ? (queue.pop() ?? -1) : next[child];
    write(child);
  }
  return out.toString();
}

/** The numbers of the top level nodes. Only JSON Lines has more than one. */
export function rootsOf(doc: FlatJson): number[] {
  const list: number[] = [];
  for (let node = 0; node < doc.count; node = doc.next[node]) list.push(node);
  return list;
}

export const printAll = (doc: FlatJson, options: PrintOptions) => rootsOf(doc).map((root) => print(doc, root, options)).join("\n");

/** Turns a node into a normal JavaScript value. */
export const valueOf = (doc: FlatJson, node = 0): unknown => JSON.parse(doc.text.slice(doc.start[node], doc.end[node]));
