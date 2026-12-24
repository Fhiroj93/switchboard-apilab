import { packDraft, unpackDraft } from "./draft";
import { hideSecrets } from "./secrets";
import type { Draft } from "./types";

const START = "#call=";

/** A link that opens Switchboard with this request. The request sits after the #, which no server ever sees. */
export function toLink(draft: Draft, page: string): string {
  const bytes = new TextEncoder().encode(JSON.stringify(packDraft(hideSecrets(draft))));
  const text = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
  return `${page}${START}${text.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
}

/** Reads the request out of a link. The relay stays off, because the visitor has to choose it. */
export function fromLink(hash: string): Draft | null {
  if (!hash.startsWith(START) || hash.length > 200_000) return null;
  try {
    const binary = atob(hash.slice(START.length).replaceAll("-", "+").replaceAll("_", "/"));
    const draft = unpackDraft(JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (letter) => letter.charCodeAt(0)))));
    return draft && { ...draft, route: "direct" };
  } catch {
    return null;
  }
}
