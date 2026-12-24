import { good, type Outcome } from "@/lib/outcome";
import { rowsFromAddress } from "@/lib/request/address";
import { isBrowserOnly } from "@/lib/request/prepare";
import { METHODS, newFormRow, newRow, NO_AUTH, NO_BODY, RAW_TYPES, type Auth, type BodyDraft, type Draft } from "@/lib/request/types";
import { plural } from "@/lib/words";
import { parseCurl, type HttpRequest } from "./parse";

export const looksLikeCurl = (text: string) => /^\s*(?:\$\s+|>\s*)?(?:\S*[\\/])?curl(?:\.exe)?\s/i.test(text);

/** Turns a cURL command into a request on the desk, and says what could not come along. */
export function importCurl(command: string): Outcome<{ draft: Draft; remarks: string[] }> {
  const { value, trouble } = parseCurl(command);
  if (!value) return { trouble };
  const { request } = value;
  const remarks = [...value.remarks];
  const method = METHODS.find((name) => name === request.method);
  if (!method) remarks.push(`Switchboard has no key for ${request.method}, so it is set to GET.`);

  const { auth, headers, dropped, hadCookies } = sortHeaders(request);
  if (hadCookies) remarks.push("The cookies were left out. Switchboard never sends any.");
  if (dropped) remarks.push(`Left out ${plural(dropped, "header")} that browsers write by themselves.`);
  if (request.insecure) remarks.push("The command skips the check of the certificate (-k). That is not possible here, and you do not want it.");
  if (request.proxy) remarks.push(`The command goes through the proxy ${request.proxy}. This call will not.`);

  const type = headers.find(([name]) => name.toLowerCase() === "content-type")?.[1] ?? "";
  const { body, ownType } = readBody(request, type);
  if (request.body?.kind === "file") remarks.push(`The body comes from the file ${request.body.path}. Paste its content under Body.`);
  if (body.form.some((row) => row.isFile)) remarks.push("Choose the files again under Body. A web page cannot open them by their name.");

  const rows = headers.filter(([name]) => !(ownType && name.toLowerCase() === "content-type")).map(([name, content]) => newRow(name, content));
  return good({ draft: { method: method ?? "GET", url: request.url, query: rowsFromAddress(request.url, []), headers: rows, auth, body, route: "direct" }, remarks });
}

/** Logins move to Auth, where they are treated as secrets. Headers that only a browser may write are dropped. */
function sortHeaders({ headers, login }: HttpRequest) {
  let auth: Auth = login ? { ...NO_AUTH, kind: "basic", user: login[0], password: login[1] } : NO_AUTH;
  let hadCookies = false;
  let dropped = 0;
  const kept: [string, string][] = [];
  for (const [name, value] of headers) {
    const bearer = /^authorization$/i.test(name) && /^Bearer\s+(.+)$/i.exec(value);
    const basic = /^authorization$/i.test(name) && /^Basic\s+(\S+)$/i.exec(value);
    const pair = basic && readBasic(basic[1]);
    if (bearer) auth = { ...NO_AUTH, kind: "bearer", token: bearer[1] };
    else if (pair) auth = { ...NO_AUTH, kind: "basic", user: pair[0], password: pair[1] };
    else if (/^cookie$/i.test(name)) hadCookies = true;
    else if (isBrowserOnly(name)) dropped++;
    else kept.push([name, value]);
  }
  return { auth, headers: kept, dropped, hadCookies };
}

function readBasic(encoded: string): [string, string] | null {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(encoded), (letter) => letter.charCodeAt(0)));
    const cut = text.indexOf(":");
    return cut < 0 ? null : [text.slice(0, cut), text.slice(cut + 1)];
  } catch {
    return null;
  }
}

/** `ownType` is true when the kind of body already stands for the Content-Type. */
function readBody({ body }: HttpRequest, type: string): { body: BodyDraft; ownType: boolean } {
  if (!body || body.kind === "file") return { body: NO_BODY, ownType: false };
  if (body.kind === "parts") return { body: { ...NO_BODY, kind: "form", form: body.parts.map(({ name, value, isFile }) => ({ ...newFormRow(name, isFile ? "" : value), isFile, fileName: isFile ? (value.split(/[\\/]/).pop() ?? value) : "" })) }, ownType: true };
  if (body.kind === "form") return { body: { ...NO_BODY, kind: "urlencoded", pairs: body.pairs.map(([name, value]) => newRow(name, value)) }, ownType: /^application\/x-www-form-urlencoded$/i.test(type) };
  if (/[/+]json\b/i.test(type) || (!type && /^\s*[[{]/.test(body.text))) return { body: { ...NO_BODY, kind: "json", json: body.text }, ownType: /^application\/json$/i.test(type) };
  const known = RAW_TYPES.find((item) => item === type.split(";")[0].trim().toLowerCase());
  return { body: { ...NO_BODY, kind: "raw", raw: body.text, rawType: known ?? "text/plain" }, ownType: known === type.toLowerCase() };
}
