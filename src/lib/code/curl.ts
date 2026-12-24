import { printAll } from "@/lib/json/print";
import { scan } from "@/lib/json/scan";
import type { Pair, Prepared } from "@/lib/request/prepare";
import { markOf, toPieces, type Piece } from "./mask";
import { headerValue, withoutHeader } from "./values";

export type Shell = "unix" | "windows";

/** In single quotes the shells of Mac and Linux change nothing. Only the quote itself needs a detour. */
const single = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

/**
 * The Windows command line reads a command twice: once by cmd.exe, once by the program. Every special sign
 * gets a ^ for the first reader, quotes and backslashes get a \\ for the second. The order matters.
 */
function forWindows(text: string, isLast: boolean): string {
  const forProgram = text.replace(isLast ? /(\\*)("|$)/g : /(\\*)(")/g, (_, slashes: string, end: string) => slashes + slashes + (end ? '\\"' : ""));
  return forProgram
    .replace(/[^\w\s\-:=+~'/.,?;()*`\\\u0080-\uffff]/g, "^$&")
    .replace(/%(?=[A-Za-z\d_])/g, "%^")
    .replace(/\r?\n/g, "^\n\n");
}

const SHELLS = {
  unix: { word: (pieces: Piece[]) => pieces.map((piece) => ("env" in piece ? `"$${piece.env}"` : single(piece.text))).join(""), next: " \\\n  " },
  windows: { word: (pieces: Piece[]) => `^"${pieces.map((piece, i) => ("env" in piece ? `%${piece.env}%` : forWindows(piece.text, i === pieces.length - 1))).join("")}^"`, next: " ^\n  " },
} as const;

/** One line is easier to read between all the ^ signs. JSON that has a mistake stays as it is. */
const onOneLine = (json: string) => {
  const { value } = scan(json);
  return value ? printAll(value, { indent: null }) : json;
};

/** JSON may write any letter as a number. That way it passes the code page of Windows unharmed. */
const spellOut = (json: string) => json.replace(/[\u0080-\ud7ff\ue002-\uffff]|[\ud800-\udfff]/g, (letter) => `\\u${letter.charCodeAt(0).toString(16).padStart(4, "0")}`);

/** Windows changes such letters when a command is pasted. JSON is safe, plain text and forms are not. */
export const losesLetters = ({ body }: Prepared) => (body?.kind === "text" && !/^\s*[[{]/.test(body.text) && /[^\0-\x7f]/.test(body.text)) || (body?.kind === "parts" && body.parts.some((part) => /[^\0-\x7f]/.test(part.name + part.value + (part.fileName ?? ""))));

/** curl reads , and ; after a file name as the start of something else, unless the name is in quotes. */
const fileWord = (name: string) => (/[,;"\\]/.test(name) ? `"${name.replace(/["\\]/g, "\\$&")}"` : name);

/** Encodes a form as browsers do, but keeps the marks where a secret will stand. */
const encodePair = ([name, value]: Pair) =>
  `${encodeForm(name)}=${toPieces(value)
    .map((piece) => ("env" in piece ? markOf(piece.env) : encodeForm(piece.text)))
    .join("")}`;
const encodeForm = (text: string) => new URLSearchParams([["", text]]).toString().slice(1);

/** The request as one command, with one option per line. */
export function writeCurl(request: Prepared, shell: Shell = "unix"): string {
  const { word, next } = SHELLS[shell];
  const say = (text: string) => word(toPieces(text));
  const { method, url, body } = request;
  const usual = body ? "POST" : "GET";
  // curl reads [1-3] and {a,b} in an address as a list of addresses, unless it is told not to.
  const words = ["curl", ...(method === "HEAD" ? ["--head"] : method === usual ? [] : [`--request ${method}`]), "--location", ...(/[[\]{}]/.test(url) ? ["--globoff"] : []), say(url)];
  const lines = [words.join(" ")];

  let { headers } = request;
  if (body?.kind === "pairs" && headerValue(request, "content-type") === "application/x-www-form-urlencoded") headers = withoutHeader(headers, "content-type");
  // A header without a value is written with a semicolon. With a colon curl would drop it.
  for (const [name, value] of headers) lines.push(`--header ${say(value ? `${name}: ${value}` : `${name};`)}`);
  if (body?.kind === "text") lines.push(`--data-raw ${say(shell === "windows" && /[/+]json\b/i.test(headerValue(request, "content-type")) ? spellOut(onOneLine(body.text)) : body.text)}`);
  if (body?.kind === "pairs") lines.push(`--data-raw ${say(body.pairs.map(encodePair).join("&"))}`);
  if (body?.kind === "parts") {
    for (const { name, value, file, fileName } of body.parts) lines.push(file === undefined ? `--form-string ${say(`${name}=${value}`)}` : `--form ${say(`${name}=@${fileWord(fileName ?? "")}`)}`);
  }
  return lines.join(next);
}
