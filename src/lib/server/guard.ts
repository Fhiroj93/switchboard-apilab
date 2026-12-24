import { joinBytes } from "./frames";

/** Every call from our own page carries this. Other websites cannot add it without asking us first, and we never say yes. */
export const PAGE_HEADER = "x-switchboard";
/** The relay marks what it sends. If such a call comes back to it, someone is trying to make it call itself. */
export const RELAY_HEADER = "x-switchboard-relay";

/** True only for calls that our own page made in a browser. */
export function isFromOurPage(headers: Headers): boolean {
  if (headers.has(RELAY_HEADER) || headers.get(PAGE_HEADER) !== "1") return false;
  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = headers.get("origin");
  const host = headers.get("host");
  // Every browser sends Origin with a POST. Without it the call does not come from a page.
  try {
    return origin !== null && host !== null && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Reads at most `most` bytes. Returns null when there is more. */
export async function readAtMost(request: Request, most: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(request.headers.get("content-length") ?? 0) > most) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    for await (const part of request.body as unknown as AsyncIterable<Uint8Array>) {
      size += part.length;
      if (size > most) return null;
      parts.push(part);
    }
  }
  return joinBytes(parts);
}
