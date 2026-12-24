import { childrenOf, keyOf, readString } from "@/lib/json/print";
import { Kind, scan, type FlatJson } from "@/lib/json/scan";
import type { Pair, Prepared } from "@/lib/request/prepare";

export const headerValue = ({ headers }: Pick<Prepared, "headers">, name: string) => headers.find(([key]) => key.toLowerCase() === name)?.[1] ?? "";
export const withoutHeader = (headers: readonly Pair[], name: string) => headers.filter(([key]) => key.toLowerCase() !== name);

/**
 * The body as JSON that can be written as a value in code. Returns null when that would change it: numbers
 * that JavaScript rounds, a key that stands twice, or the special key __proto__. Such a body stays text.
 */
export function jsonOf(request: Prepared): FlatJson | null {
  if (request.body?.kind !== "text" || !/[/+]json\b/i.test(headerValue(request, "content-type"))) return null;
  const doc = scan(request.body.text).value;
  if (!doc || doc.roots !== 1 || doc.kind[0] > Kind.Array) return null;
  for (let node = 0; node < doc.count; node++) {
    if (doc.kind[node] === Kind.Number && !isExact(doc.text.slice(doc.start[node], doc.end[node]))) return null;
    if (doc.kind[node] !== Kind.Object) continue;
    const keys = childrenOf(doc, node).map((child) => keyOf(doc, child));
    if (keys.includes("__proto__") || new Set(keys).size !== keys.length) return null;
  }
  return doc;
}

function isExact(raw: string): boolean {
  const value = Number(raw);
  if (/^-?\d+$/.test(raw)) return Number.isSafeInteger(value) && raw !== "-0";
  return Number.isFinite(value) && raw.replace(/e.*$/i, "").replace(/\D/g, "").replace(/^0+/, "").length <= 15;
}

export interface Dialect {
  key: (key: string) => string;
  text: (text: string) => string;
  words: readonly [yes: string, no: string, none: string];
  step: string;
}

/** Writes JSON as a value in the source code of another language. */
export function literal(doc: FlatJson, node: number, pad: string, dialect: Dialect): string {
  const kind = doc.kind[node];
  const { words, step } = dialect;
  if (kind === Kind.String) return dialect.text(readString(doc, doc.start[node], doc.end[node]));
  if (kind === Kind.True) return words[0];
  if (kind === Kind.False) return words[1];
  if (kind === Kind.Null) return words[2];
  if (kind === Kind.Number) return doc.text.slice(doc.start[node], doc.end[node]);
  const [open, close] = kind === Kind.Object ? "{}" : "[]";
  const inner = pad + step;
  const items = childrenOf(doc, node).map((child) => `${inner}${kind === Kind.Object ? `${dialect.key(keyOf(doc, child))}: ` : ""}${literal(doc, child, inner, dialect)},`);
  return items.length ? `${open}\n${items.join("\n")}\n${pad}${close}` : open + close;
}

export const isUnique = (pairs: readonly Pair[]) => new Set(pairs.map(([name]) => name.toLowerCase())).size === pairs.length;
