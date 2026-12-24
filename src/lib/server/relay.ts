import type { RelayLine } from "@/lib/call/types";
import { METHODS } from "@/lib/request/types";
import { toLine, unpack } from "./frames";
import { RELAY_HEADER } from "./guard";
import { safeFetch, SafeFetchError, type SafeFetchOptions } from "./safe-fetch";

export const LONGEST_REQUEST = 1024 * 1024;
const LONGEST_ANSWER = 4 * 1024 * 1024;
const LONGEST_WAIT_MS = 25_000;
const MOST_HEADERS = 60;
const AGENT = "Switchboard-Relay/1.0";

export interface RelayOrder {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: Buffer | null;
}

/**
 * Never passed on: headers that belong to the connection, headers that say who somebody is on another
 * site (cookies), and headers that could make this server look like something it is not.
 */
const HELD_BACK = /^(?:host|connection|keep-alive|proxy-.*|te|trailer|transfer-encoding|upgrade|expect|content-length|accept-encoding|cookie2?|origin|referer|via|forwarded|x-forwarded-.*|x-real-ip|x-vercel-.*|cf-.*|true-client-ip|sec-.*|x-switchboard.*|x-middleware-.*)$/i;
export const isHeldBack = (name: string) => HELD_BACK.test(name);

/** Checks what the page sent, piece by piece. Anything unexpected makes the whole order invalid. */
export function readOrder(bytes: Uint8Array): RelayOrder | null {
  const frame = unpack(bytes);
  const head = frame?.head as Partial<Record<"method" | "url" | "headers", unknown>> | null;
  if (!frame || !head || typeof head !== "object") return null;
  const { method, url, headers } = head;
  if (typeof method !== "string" || !(METHODS as readonly string[]).includes(method)) return null;
  if (typeof url !== "string" || url.length > 8192) return null;
  if (!Array.isArray(headers) || headers.length > MOST_HEADERS) return null;
  const kept: Record<string, string> = {};
  for (const pair of headers as unknown[]) {
    if (!Array.isArray(pair) || typeof pair[0] !== "string" || typeof pair[1] !== "string") return null;
    const [name, value] = pair as [string, string];
    if (!/^[!#$%&'*+.^_`|~\da-z-]{1,200}$/i.test(name) || /[^\t\x20-\x7e\x80-\xff]/.test(value) || value.length > 16_384) return null;
    if (!isHeldBack(name)) kept[name.toLowerCase()] = value;
  }
  const hasBody = method !== "GET" && method !== "HEAD" && frame.body.length > 0;
  return { method, url, headers: kept, body: hasBody ? Buffer.from(frame.body) : null };
}

/** Makes the call and reports every step the moment it happens. Nothing is logged and nothing is kept. */
export function relay(order: RelayOrder, visitorLeft: AbortSignal, options: Pick<SafeFetchOptions, "isAllowed" | "allowAnyPort" | "timeoutMs"> = {}): ReadableStream<Uint8Array> {
  const stop = new AbortController();
  let isOpen = true;
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (bytes: Uint8Array) => {
        if (!isOpen) return;
        try {
          controller.enqueue(bytes);
        } catch {
          isOpen = false;
        }
      };
      const say = (line: RelayLine) => write(toLine(line));
      try {
        const answer = await safeFetch(order.url, {
          timeoutMs: LONGEST_WAIT_MS,
          ...options,
          method: order.method,
          headers: { "user-agent": AGENT, accept: "*/*", ...order.headers, [RELAY_HEADER]: "1" },
          body: order.body ?? undefined,
          maxBytes: LONGEST_ANSWER,
          signal: AbortSignal.any([visitorLeft, stop.signal]),
          onStage: (stage, ms) => say({ type: "stage", stage, ms: round(ms) }),
          onRedirect: (status) => say({ type: "redirect", status }),
        });
        const { dns, connect, tls, firstByte, download, total } = answer.timing;
        const headers = Object.entries(answer.headers).map(([name, value]): [string, string] => [name, value]);
        say({
          type: "answer",
          status: answer.status,
          url: answer.url,
          redirected: answer.redirects.length > 0,
          headers: [...headers, ...answer.setCookies.map((cookie): [string, string] => ["set-cookie", cookie])],
          truncated: answer.truncated,
          timing: { find: round(dns), connect: round(connect), ...(tls ? { secure: round(tls) } : {}), wait: round(firstByte), receive: round(download), total: round(total) },
        });
        write(answer.body);
      } catch (error) {
        const known = error instanceof SafeFetchError ? error : new SafeFetchError("network");
        say({ type: "failed", code: known.code, message: known.message });
      }
      if (isOpen) controller.close();
      isOpen = false;
    },
    cancel() {
      isOpen = false;
      stop.abort();
    },
  });
}

const round = (ms: number) => Math.round(ms * 10) / 10;
