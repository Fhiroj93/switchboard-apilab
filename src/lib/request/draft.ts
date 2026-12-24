import { rowsFromAddress } from "./address";
import { METHODS, newFormRow, newRow, NO_AUTH, NO_BODY, RAW_TYPES, type Auth, type AuthKind, type BodyDraft, type BodyKind, type Draft, type Method } from "./types";

/** The short way to write a request in data files. */
export interface Preset {
  method: Method;
  url: string;
  headers?: readonly (readonly [string, string])[];
  auth?: Partial<Auth>;
  json?: string;
}

export function makeDraft({ method, url, headers = [], auth, json }: Preset): Draft {
  return {
    method,
    url,
    query: rowsFromAddress(url, []),
    headers: headers.map(([name, value]) => newRow(name, value)),
    auth: { ...NO_AUTH, ...auth },
    body: json === undefined ? NO_BODY : { ...NO_BODY, kind: "json", json },
    route: "direct",
  };
}

/** Changes the address and brings the query table along. */
export const withUrl = (draft: Draft, url: string): Draft => ({ ...draft, url, query: rowsFromAddress(url, draft.query) });

type Line = [name: string, value: string, on?: 0];

/** A request as it is written into the history and into links. Empty parts are left out to keep it short. */
export interface Packed {
  m: Method;
  u: string;
  /** Query lines that are switched off. The others are part of the address. */
  q?: Line[];
  h?: Line[];
  a?: Partial<Auth>;
  b?: { k: BodyKind; t?: string; y?: string; l?: Line[]; /** Positions of lines that were files. */ f?: number[] };
  r?: 1;
}

const LONGEST_BODY = 40_000;
const line = ({ name, value, on }: { name: string; value: string; on: boolean }): Line => (on ? [name, value] : [name, value, 0]);

/** Packs a request. Hide its secrets first: this function writes down whatever it gets. */
export function packDraft(draft: Draft): Packed {
  const { auth, body } = draft;
  const lines = (list: { name: string; value: string; on: boolean }[]) => list.filter((row) => row.name || row.value).map(line);
  const off = lines(draft.query.filter((row) => !row.on));
  const headers = lines(draft.headers);
  const text = body.kind === "json" ? body.json : body.raw;
  const used: Partial<Auth> = { bearer: { token: auth.token }, basic: { user: auth.user, password: auth.password }, key: { keyName: auth.keyName, keyValue: auth.keyValue, keyIn: auth.keyIn }, none: {} }[auth.kind];
  return {
    m: draft.method,
    u: draft.url,
    ...(off.length ? { q: off } : {}),
    ...(headers.length ? { h: headers } : {}),
    ...(auth.kind !== "none" ? { a: { kind: auth.kind, ...used } } : {}),
    ...(body.kind === "json" || body.kind === "raw" ? { b: { k: body.kind, t: text.slice(0, LONGEST_BODY), ...(body.kind === "raw" ? { y: body.rawType } : {}) } } : {}),
    ...(body.kind === "urlencoded" ? { b: { k: body.kind, l: body.pairs.map(line) } } : {}),
    ...(body.kind === "form" ? { b: { k: body.kind, l: body.form.map((row) => line(row.isFile ? { ...row, value: row.fileName } : row)), f: body.form.flatMap((row, i) => (row.isFile ? [i] : [])) } } : {}),
    ...(draft.route === "relay" ? { r: 1 } : {}),
  };
}

const text = (value: unknown, longest = 20_000) => (typeof value === "string" ? value.slice(0, longest) : "");
const lines = (value: unknown): Line[] => (Array.isArray(value) ? value.slice(0, 100).filter(Array.isArray).map((item: unknown[]): Line => (item[2] === 0 ? [text(item[0]), text(item[1]), 0] : [text(item[0]), text(item[1])])) : []);
const rows = (value: unknown) => lines(value).map(([name, content, on]) => newRow(name, content, on !== 0));

/** Unpacks a request. The input may come from a link that a stranger made, so nothing in it is trusted. */
export function unpackDraft(value: unknown): Draft | null {
  if (!value || typeof value !== "object") return null;
  const packed = value as Record<string, unknown>;
  const method = METHODS.find((name) => name === packed.m);
  if (!method || typeof packed.u !== "string") return null;
  const url = text(packed.u, 8000);
  const auth = (packed.a ?? {}) as Record<string, unknown>;
  const authKind = (["bearer", "basic", "key"] satisfies AuthKind[]).find((kind) => kind === auth.kind) ?? "none";
  return {
    method,
    url,
    query: [...rowsFromAddress(url, []), ...rows(packed.q)],
    headers: rows(packed.h),
    auth: { kind: authKind, token: text(auth.token), user: text(auth.user), password: text(auth.password), keyName: text(auth.keyName) || NO_AUTH.keyName, keyValue: text(auth.keyValue), keyIn: auth.keyIn === "query" ? "query" : "header" },
    body: unpackBody(packed.b),
    route: packed.r === 1 ? "relay" : "direct",
  };
}

function unpackBody(value: unknown): BodyDraft {
  if (!value || typeof value !== "object") return NO_BODY;
  const { k, t, y, l, f } = value as Record<string, unknown>;
  if (k === "json") return { ...NO_BODY, kind: k, json: text(t, LONGEST_BODY) };
  if (k === "raw") return { ...NO_BODY, kind: k, raw: text(t, LONGEST_BODY), rawType: RAW_TYPES.find((type) => type === y) ?? "text/plain" };
  if (k === "urlencoded") return { ...NO_BODY, kind: k, pairs: rows(l) };
  if (k !== "form") return NO_BODY;
  const files = new Set(Array.isArray(f) ? f : []);
  return { ...NO_BODY, kind: k, form: rows(l).map((row, i) => (files.has(i) ? { ...newFormRow(row.name), on: row.on, isFile: true, fileName: row.value } : { ...row, isFile: false, file: null, fileName: "" })) };
}
