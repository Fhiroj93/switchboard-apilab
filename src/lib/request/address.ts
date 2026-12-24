import { bad, good, type Outcome } from "@/lib/outcome";
import { newId, type Row } from "./types";

/** Cuts an address into its parts without changing a letter of what was typed. */
export function cutAddress(url: string) {
  const hashAt = url.indexOf("#");
  const hash = hashAt < 0 ? "" : url.slice(hashAt);
  const rest = hashAt < 0 ? url : url.slice(0, hashAt);
  const at = rest.indexOf("?");
  return { base: at < 0 ? rest : rest.slice(0, at), query: at < 0 ? "" : rest.slice(at + 1), hash };
}

/** Text that is not valid percent-encoding stays as it is. */
export function decodePart(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Reads %20 and + in a query as people mean them. */
const decode = (text: string) => decodePart(text.replaceAll("+", " "));

/** Encodes only what would break the address, so it stays readable. */
export const encodePart = (text: string) => encodeURIComponent(text.toWellFormed()).replace(/%(?:2C|3A|2F|40|24|5B|5D)/g, (code) => decodeURIComponent(code));

/** The query of an address as names and values. */
export function readQuery(query: string): { raw: string; name: string; value: string }[] {
  return query
    .split("&")
    .filter(Boolean)
    .map((raw) => {
      const cut = raw.indexOf("=");
      return { raw, name: decode(cut < 0 ? raw : raw.slice(0, cut)), value: cut < 0 ? "" : decode(raw.slice(cut + 1)) };
    });
}

/**
 * The table after the address was edited. Lines keep their place and identity, so the focus does not
 * jump, and lines that are switched off survive although the address does not show them.
 */
export function rowsFromAddress(url: string, before: readonly Row[]): Row[] {
  const parts = readQuery(cutAddress(url).query);
  const rows: Row[] = [];
  for (const row of before) {
    if (!row.on) rows.push(row);
    else {
      const next = parts.shift();
      if (next) rows.push(next.raw === row.raw ? row : { ...row, ...next });
    }
  }
  return [...rows, ...parts.map((part) => ({ id: newId(), on: true, ...part }))];
}

const writeRow = (row: Row) => row.raw ?? (row.value === "" ? `${encodePart(row.name)}=` : `${encodePart(row.name)}=${encodePart(row.value)}`);

/** The address after the table was edited. Lines nobody touched keep their exact spelling. */
export function addressFromRows(url: string, rows: readonly Row[]): string {
  const { base, hash } = cutAddress(url);
  const query = rows.filter((row) => row.on && (row.name || row.value)).map(writeRow);
  return base + (query.length ? `?${query.join("&")}` : "") + hash;
}

/** This computer, or a machine on the same private network. Only the visitor's own browser can reach it. */
export function isLocalHost(host: string): boolean {
  const name = host.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  return /^(?:localhost|.+\.localhost|.+\.local|127\.\d+\.\d+\.\d+|0\.0\.0\.0|::1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(name);
}

/** Turns what was typed into a full address. `origin` completes addresses that start with a slash. */
export function resolveAddress(text: string, origin: string): Outcome<URL> {
  const typed = text.trim();
  if (!typed) return bad("Type an address first.", { hint: "For example api.example.com/books, or pick a line from the board." });
  const scheme = /^([a-z][a-z\d+.-]*):\/\//i.exec(typed)?.[1].toLowerCase();
  if (scheme && scheme !== "http" && scheme !== "https") {
    return bad(`Switchboard calls http and https addresses, not ${scheme}.`, { hint: scheme.startsWith("ws") ? "WebSockets keep a line open, which is a different kind of call." : undefined });
  }
  const host = /^[^/?#]*/.exec(typed)![0].replace(/^.*@/, "").replace(/:\d+$/, "");
  const full = scheme ? typed : typed.startsWith("/") ? origin + typed : `${isLocalHost(host) ? "http" : "https"}://${typed}`;
  let url: URL;
  try {
    url = new URL(full);
  } catch {
    return bad("This address cannot be read.", { hint: "Check it for spaces and missing signs. It should look like https://api.example.com/books." });
  }
  if (!scheme && !typed.startsWith("/") && !url.hostname.includes(".") && !isLocalHost(url.hostname)) {
    return bad(`"${url.hostname}" is not a full address.`, { hint: "It needs a host with a dot in it, such as api.example.com." });
  }
  url.hash = "";
  return good(url);
}
