import { isLocalHost } from "@/lib/request/address";
import { isBrowserOnly, toBodyInit, type Prepared } from "@/lib/request/prepare";
import { joinBytes } from "@/lib/server/frames";
import { blocked, insecure, local, offline, stopped, timedOut, unreachable } from "./failures";
import type { Failure, OnProgress, Result, Timing } from "./types";

export const WAIT_SECONDS = 30;
/** Browsers can hold more, but nobody reads more. */
export const LONGEST = 25 * 1024 * 1024;

/** The rules for a direct call: no cookies, no address of this page, nothing from a cache. */
const RULES: RequestInit = { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", redirect: "follow" };

/** Sends a request straight from the browser to the API. Our server never hears of it. */
export async function callDirect(request: Prepared, stop: AbortSignal, onProgress: OnProgress): Promise<Result> {
  const url = new URL(request.url);
  if (url.protocol === "http:" && location.protocol === "https:" && !isLocalHost(url.hostname)) return { failure: insecure(url.host) };

  const late = AbortSignal.timeout(WAIT_SECONDS * 1000);
  const began = performance.now();
  try {
    onProgress("wait", null);
    const response = await fetch(request.url, {
      ...RULES,
      method: request.method,
      headers: request.headers.filter(([name]) => !isBrowserOnly(name)),
      body: toBodyInit(request.body),
      signal: AbortSignal.any([stop, late]),
    });
    const answered = performance.now();
    onProgress("receive", answered - began);
    const { bytes, truncated } = await readAll(response);
    const ended = performance.now();
    return {
      answer: { status: response.status, url: response.url || request.url, redirected: response.redirected, headers: [...response.headers], bytes, truncated, timing: await measure(request.url, began, answered, ended) },
    };
  } catch {
    if (stop.aborted) return { failure: stopped() };
    if (late.aborted) return { failure: timedOut(WAIT_SECONDS, !isLocalHost(url.hostname)) };
    return { failure: await findReason(url) };
  }
}

async function readAll(response: Response) {
  if (!response.body) return { bytes: new Uint8Array(0), truncated: false };
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return { bytes: joinBytes(parts), truncated: false };
    parts.push(value);
    size += value.length;
    if (size <= LONGEST) continue;
    await reader.cancel();
    return { bytes: joinBytes(parts).slice(0, LONGEST), truncated: true };
  }
}

/** Browsers do not tell a page why a call failed. One quiet knock at the front door shows if anyone is at home. */
async function findReason(url: URL): Promise<Failure> {
  if (!navigator.onLine) return offline();
  if (isLocalHost(url.hostname)) return local(location.origin);
  if (url.origin === location.origin) return unreachable(url.host);
  try {
    await fetch(`${url.origin}/`, { ...RULES, mode: "no-cors", method: "HEAD", signal: AbortSignal.timeout(6000) });
    return blocked(url.host);
  } catch {
    return unreachable(url.host);
  }
}

/** The browser's own measurements, as far as it shares them. For other sites it often tells only the total. */
async function measure(url: string, began: number, answered: number, ended: number): Promise<Timing> {
  const simple: Timing = { wait: answered - began, receive: ended - answered, total: ended - began, by: "browser" };
  // The entry is written right after the last byte, in a task of its own.
  await new Promise((resolve) => setTimeout(resolve, 0));
  const entries = performance.getEntriesByName(url, "resource") as PerformanceResourceTiming[];
  const entry = entries.findLast((item) => item.startTime >= began - 2);
  performance.clearResourceTimings();
  if (!entry || !entry.requestStart || !entry.responseStart) return simple;
  const secure = entry.secureConnectionStart > 0 ? entry.connectEnd - entry.secureConnectionStart : 0;
  const isNew = entry.connectEnd > entry.connectStart;
  return {
    // An open line is used again, so there is nothing to find or connect the second time.
    ...(isNew ? { find: entry.domainLookupEnd - entry.domainLookupStart, connect: entry.connectEnd - entry.connectStart - secure } : {}),
    ...(isNew && secure ? { secure } : {}),
    wait: entry.responseStart - (isNew ? entry.connectEnd : entry.startTime),
    receive: entry.responseEnd - entry.responseStart,
    total: entry.responseEnd - entry.startTime,
    by: "browser",
  };
}
