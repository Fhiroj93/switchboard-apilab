import { bad, good, type Outcome } from "@/lib/outcome";
import { decodePart, encodePart, resolveAddress } from "./address";
import { hasNoBody, type Auth, type Draft, type Method, type Row } from "./types";

export type Pair = [name: string, value: string];
export interface Part {
  name: string;
  value: string;
  /** Set when this part is a file. */
  file?: File | null;
  fileName?: string;
}

export type PreparedBody = { kind: "text"; text: string } | { kind: "pairs"; pairs: Pair[] } | { kind: "parts"; parts: Part[] };

/** A request with every detail decided. Sending it and writing code for it both start here, so they always agree. */
export interface Prepared {
  method: Method;
  /** A full address, encoded the way browsers do it. */
  url: string;
  headers: Pair[];
  body: PreparedBody | null;
  /** Things that were left out or changed, in words for the visitor. */
  notes: string[];
}

const TOKEN = /^[!#$%&'*+.^_`|~\da-z-]+$/i;
export const isHeaderName = (name: string) => TOKEN.test(name);

const wide = (text: string) => [...text].find((letter) => letter.codePointAt(0)! > 255);

function checkHeader(name: string, value: string): Outcome<Pair> {
  if (!isHeaderName(name)) {
    return bad(`"${name}" cannot be the name of a header.`, { hint: /\s/.test(name) ? "Header names have no spaces. Use a dash instead." : "Use letters, digits and dashes." });
  }
  if (/[\r\n\0]/.test(value)) return bad(`The value of ${name} has a line break in it.`, { hint: "A header is always one line." });
  const letter = wide(value);
  if (letter) return bad(`The header ${name} cannot carry the letter ${letter}.`, { hint: "Headers know only simple letters. Many APIs accept it percent-encoded." });
  return good([name, value]);
}

/** UTF-8 first, so names and passwords in any language work. */
export function toBasic(user: string, password: string): string {
  const bytes = new TextEncoder().encode(`${user}:${password}`);
  return `Basic ${btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))}`;
}

const isUsed = (row: Row) => row.on && row.name.trim() !== "";
const named = (headers: readonly Pair[], name: string) => headers.findIndex(([key]) => key.toLowerCase() === name.toLowerCase());

/** The header that the chosen way of signing in adds, if any. */
function authHeader(auth: Auth): Pair | null {
  if (auth.kind === "bearer" && auth.token.trim()) return ["Authorization", `Bearer ${auth.token.trim().replace(/^Bearer\s+/i, "")}`];
  if (auth.kind === "basic" && (auth.user || auth.password)) return ["Authorization", toBasic(auth.user, auth.password)];
  if (auth.kind === "key" && auth.keyIn === "header" && auth.keyName.trim() && auth.keyValue.trim()) return [auth.keyName.trim(), auth.keyValue.trim()];
  return null;
}

function prepareBody(draft: Draft): { body: PreparedBody | null; type: string } {
  const { kind, json, raw, rawType, pairs, form } = draft.body;
  if (kind === "json" && json.trim()) return { body: { kind: "text", text: json.toWellFormed() }, type: "application/json" };
  if (kind === "raw" && raw) return { body: { kind: "text", text: raw.toWellFormed() }, type: rawType };
  if (kind === "urlencoded" && pairs.some(isUsed)) return { body: { kind: "pairs", pairs: pairs.filter(isUsed).map(({ name, value }): Pair => [name, value]) }, type: "application/x-www-form-urlencoded" };
  if (kind === "form" && form.some(isUsed)) {
    return { body: { kind: "parts", parts: form.filter(isUsed).map((row): Part => (row.isFile ? { name: row.name, value: "", file: row.file, fileName: row.file?.name ?? row.fileName } : { name: row.name, value: row.value })) }, type: "" };
  }
  return { body: null, type: "" };
}

/** Works out exactly what will be sent, or says what is still wrong with the request. */
export function prepare(draft: Draft, origin: string): Outcome<Prepared> {
  const { value: url, trouble } = resolveAddress(draft.url, origin);
  if (!url) return { trouble };
  const notes: string[] = [];
  let { auth } = draft;

  // Browsers refuse addresses with a login in them, so it moves to where it belongs.
  if (url.username || url.password) {
    if (auth.kind === "none") auth = { ...auth, kind: "basic", user: decodePart(url.username), password: decodePart(url.password) };
    url.username = "";
    url.password = "";
    notes.push("The login in the address was sent as Basic auth. Browsers do not allow it inside an address.");
  }
  if (auth.kind === "key" && auth.keyIn === "query" && auth.keyName.trim() && auth.keyValue.trim()) {
    url.search += `${url.search ? "&" : "?"}${encodePart(auth.keyName.trim())}=${encodePart(auth.keyValue.trim())}`;
  }

  const headers: Pair[] = [];
  for (const row of draft.headers.filter(isUsed)) {
    const checked = checkHeader(row.name.trim(), row.value.trim());
    if (!checked.value) return { trouble: checked.trouble };
    headers.push(checked.value);
  }
  const signed = authHeader(auth);
  if (signed) {
    const checked = checkHeader(...signed);
    if (!checked.value) return { trouble: checked.trouble };
    const typed = named(headers, signed[0]);
    if (typed >= 0) {
      headers.splice(typed, 1);
      notes.push(`${signed[0]} is set twice. The one from Auth was sent.`);
    }
    headers.push(signed);
  }

  let { body, type } = prepareBody(draft);
  if (body && hasNoBody(draft.method)) {
    notes.push(`${draft.method} requests are sent without a body, so yours stayed here. Pick POST, PUT or PATCH to send it.`);
    body = null;
    type = "";
  }
  if (body?.kind === "parts") {
    const lost = body.parts.find((part) => part.file === null);
    if (lost) return bad(`Choose the file for "${lost.name}" ${lost.fileName ? "again" : "first"}.`, { hint: lost.fileName ? "Files are not kept in the history." : "Or switch this line off." });
    const typed = named(headers, "content-type");
    if (typed >= 0) {
      headers.splice(typed, 1);
      notes.push("Your Content-Type was left out. For form data the browser writes it, because it has to name the border between the parts.");
    }
  } else if (body && type && named(headers, "content-type") < 0) headers.push(["Content-Type", type]);

  return good({ method: draft.method, url: url.href, headers, body, notes });
}

/** The body in the form that fetch takes. */
export function toBodyInit(body: PreparedBody | null): BodyInit | undefined {
  if (!body) return undefined;
  if (body.kind === "text") return body.text;
  if (body.kind === "pairs") return new URLSearchParams(body.pairs);
  const form = new FormData();
  for (const { name, value, file, fileName } of body.parts) {
    if (file) form.append(name, file, fileName);
    else form.append(name, value);
  }
  return form;
}

/** Headers that browsers write themselves. A web page cannot set them, so a direct call goes out without them. */
const BROWSER_ONLY = /^(?:accept-charset|accept-encoding|access-control-request-.*|connection|content-length|cookie2?|date|dnt|expect|host|keep-alive|origin|referer|te|trailer|transfer-encoding|upgrade|via|proxy-.*|sec-.*)$/i;
export const isBrowserOnly = (name: string) => BROWSER_ONLY.test(name);
