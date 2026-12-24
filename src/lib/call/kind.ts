import type { Pair } from "@/lib/request/prepare";

/** How an answer can be shown. */
export type AnswerKind = "empty" | "json" | "xml" | "html" | "text" | "image" | "binary";

export const headerOf = (headers: readonly Pair[], name: string) => headers.find(([key]) => key.toLowerCase() === name)?.[1];

const SIGNS: readonly (readonly [hex: string, type: string, name: string, ending: string])[] = [
  ["89504e47", "image/png", "PNG picture", "png"],
  ["ffd8ff", "image/jpeg", "JPEG picture", "jpg"],
  ["47494638", "image/gif", "GIF picture", "gif"],
  ["25504446", "application/pdf", "PDF", "pdf"],
  ["504b0304", "application/zip", "ZIP file", "zip"],
  ["1f8b08", "application/gzip", "gzip file", "gz"],
];

const hexOf = (bytes: Uint8Array) => Array.from(bytes.subarray(0, 12), (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Says what a file is by its first bytes, because its header can be wrong. */
function sniff(bytes: Uint8Array) {
  const hex = hexOf(bytes);
  if (hex.startsWith("52494646") && hex.slice(16) === "57454250") return { type: "image/webp", name: "WebP picture", ending: "webp" };
  const found = SIGNS.find(([start]) => hex.startsWith(start));
  return found && { type: found[1], name: found[2], ending: found[3] };
}

/** Text has no zero bytes and almost no control characters. */
function isText(bytes: Uint8Array): boolean {
  let odd = 0;
  const part = bytes.subarray(0, 4000);
  for (const byte of part) {
    if (byte === 0) return false;
    if (byte < 32 && byte !== 9 && byte !== 10 && byte !== 13 && byte !== 27) odd++;
  }
  return odd <= part.length / 100;
}

export interface ReadAnswer {
  kind: AnswerKind;
  /** Without the charset: "application/json". */
  type: string;
  text: string;
  /** Said to the visitor when the header and the content do not fit. */
  note?: string;
  /** For files: what it is and how to call it. */
  name?: string;
  ending: string;
}

export function readAnswer(bytes: Uint8Array, headers: readonly Pair[]): ReadAnswer {
  const header = headerOf(headers, "content-type") ?? "";
  const type = header.split(";")[0].trim().toLowerCase();
  if (!bytes.length) return { kind: "empty", type, text: "", ending: "txt" };

  const file = sniff(bytes);
  if (file?.type.startsWith("image/")) return { kind: "image", type: file.type, text: "", name: file.name, ending: file.ending };
  const isWide = /charset="?utf-16/i.test(header);
  if (file || (!isWide && !isText(bytes))) return { kind: "binary", type, text: "", name: file?.name ?? "file", ending: file?.ending ?? "bin" };

  const text = decode(bytes, /charset="?([^\s";]+)/i.exec(header)?.[1]);
  const start = text.slice(0, 200).trimStart();
  const saysJson = /[/+]json\b|ndjson|jsonl/.test(type);
  if (saysJson) return { kind: start.startsWith("<") ? "html" : "json", type, text, ending: "json", note: start.startsWith("<") ? "The header says JSON, but this is a web page. Many servers send one when something goes wrong." : undefined };
  if (/^(?:<!doctype html|<html|<head|<body)/i.test(start) || type === "text/html") return { kind: "html", type, text, ending: "html" };
  if (/[/+]xml\b/.test(type) || start.startsWith("<?xml") || type === "image/svg+xml") return { kind: "xml", type, text, ending: type === "image/svg+xml" ? "svg" : "xml" };
  if (/^[[{]/.test(start) && isWholeJson(text)) return { kind: "json", type, text, ending: "json", note: type ? `The header says ${type}, but this is JSON.` : "The server did not say what this is. It is JSON." };
  return { kind: "text", type, text, ending: type === "text/csv" ? "csv" : "txt" };
}

function decode(bytes: Uint8Array, charset = "utf-8"): string {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

function isWholeJson(text: string): boolean {
  if (text.length > 2_000_000) return /[}\]]\s*$/.test(text.slice(-40));
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}
