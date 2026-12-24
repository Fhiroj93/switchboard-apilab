import { toBodyInit, type Prepared } from "@/lib/request/prepare";
import { pack, readFrames } from "@/lib/server/frames";
import { PAGE_HEADER } from "@/lib/server/guard";
import { fromRelay, offline, stopped } from "./failures";
import type { OnProgress, RelayLine, Result } from "./types";

/** The relay itself gives up after 25 seconds. This is for the case that the relay does not answer at all. */
const WAIT_MS = 32_000;

/** Sends a request to the relay on our server, which makes the call and reports every step live. */
export async function callThroughRelay(request: Prepared, stop: AbortSignal, onProgress: OnProgress): Promise<Result> {
  const { host } = new URL(request.url);
  try {
    // The browser builds the body, so that forms get their borders and their Content-Type.
    const written = new Response(toBodyInit(request.body));
    const body = request.body ? new Uint8Array(await written.arrayBuffer()) : null;
    const type = written.headers.get("content-type");
    const headers = request.body?.kind === "parts" && type ? [...request.headers, ["Content-Type", type]] : request.headers;

    onProgress("find", null);
    const response = await fetch("/api/relay", {
      method: "POST",
      headers: { "content-type": "application/octet-stream", [PAGE_HEADER]: "1" },
      body: pack({ method: request.method, url: request.url, headers }, body),
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.any([stop, AbortSignal.timeout(WAIT_MS)]),
    });
    // The firewall of the host stands in front of the relay and answers in plain text, not in our lines.
    if (response.status === 429 && !response.headers.get("content-type")?.startsWith("application/x-ndjson")) {
      return { failure: fromRelay("busy", host, "The relay takes 30 calls a minute from each visitor. Try again in a minute.") };
    }
    if (!response.body) return { failure: fromRelay("", host, "") };

    const seen: { last?: Extract<RelayLine, { type: "answer" | "failed" }> } = {};
    const bytes = await readFrames<RelayLine>(
      response.body,
      (line) => {
        if (line.type === "stage") onProgress(after[line.stage], line.ms);
        else if (line.type === "redirect") onProgress("find", null);
        else seen.last = line;
      },
      (line) => line.type === "answer",
    );
    const { last } = seen;
    if (!last) return { failure: fromRelay("", host, "The relay stopped in the middle of the call. Try it again.") };
    if (last.type === "failed") return { failure: fromRelay(last.code, host, last.message) };
    const { status, url, redirected, truncated, timing } = last;
    return { answer: { status, url, redirected, headers: last.headers, bytes, truncated, timing: { ...timing, by: "relay" } } };
  } catch {
    if (stop.aborted) return { failure: stopped() };
    if (!navigator.onLine) return { failure: offline() };
    return { failure: fromRelay("", host, "") };
  }
}

/** When one step is over, the next one begins. */
const after = { find: "connect", connect: "secure", secure: "wait", wait: "receive" } as const;
