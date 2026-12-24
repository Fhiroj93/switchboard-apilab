import type { RelayLine } from "@/lib/call/types";
import { toLine } from "@/lib/server/frames";
import { isFromOurPage, readAtMost } from "@/lib/server/guard";
import { createRateLimiter, visitorAddress } from "@/lib/server/rate-limit";
import { LONGEST_REQUEST, readOrder, relay } from "@/lib/server/relay";

/** The relay gives up after 25 seconds. This is the last safety net of the hosting platform. */
export const maxDuration = 30;

const turns = createRateLimiter({ limit: 30, windowMs: 60_000 });

const HEADERS = {
  // Never the type of the foreign answer: opened on its own, this must not become a page.
  "content-type": "application/x-ndjson; charset=utf-8",
  "content-disposition": "attachment",
  // "no-transform" and the last header stop proxies from holding the lines back until the end.
  "cache-control": "no-store, no-transform",
  "x-accel-buffering": "no",
};

const refuse = (status: number, code: string, message: string, more: HeadersInit = {}) => new Response(toLine({ type: "failed", code, message } satisfies RelayLine), { status, headers: { ...HEADERS, ...more } });

/**
 * Passes one call on for a visitor whose browser is not allowed to make it. It works for our own page
 * only, reaches public addresses only, and forgets everything as soon as the answer is sent.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isFromOurPage(request.headers)) return refuse(403, "not-from-here", "The relay works for the Switchboard page only.");
  const turn = turns(visitorAddress(request.headers));
  if (!turn.allowed) return refuse(429, "busy", `The relay takes 30 calls a minute from each visitor. Try again in ${turn.retryAfterSeconds} seconds.`, { "retry-after": String(turn.retryAfterSeconds) });
  const bytes = await readAtMost(request, LONGEST_REQUEST + 64 * 1024);
  if (!bytes) return refuse(413, "too-big", "The relay takes requests up to 1 MB.");
  const order = readOrder(bytes);
  if (!order) return refuse(400, "unreadable", "The relay could not read this request.");
  return new Response(relay(order, request.signal), { headers: HEADERS });
}
