import { setTimeout as wait } from "node:timers/promises";
import { PRACTICE } from "@/data/practice-books";
import { explainStatus } from "@/data/status-codes";
import { createRateLimiter } from "@/lib/server/rate-limit";
import { empty, problem, readBody, reply } from "./reply";

/** Added on the way by browsers, proxies and the hosting platform. Nobody typed them, and some name the visitor's address. */
const NOT_TYPED = /^(?:x-(?:vercel|forwarded|real|matched|invoke|middleware|nextjs|now)-?.*|forwarded|via|cdn-loop|cf-.*|true-client-ip|traceparent|tracestate|cookie|connection|host)$/i;
const typedHeaders = (headers: Headers) => Object.fromEntries([...headers].filter(([name]) => !NOT_TYPED.test(name)));

/** Names that appear twice become a list, so that nothing gets lost. */
function group(pairs: Iterable<[string, unknown]>): Record<string, unknown> {
  const result = new Map<string, unknown[]>();
  for (const [name, value] of pairs) result.set(name, [...(result.get(name) ?? []), value]);
  return Object.fromEntries([...result].map(([name, values]) => [name, values.length === 1 ? values[0] : values]));
}

/** Sends back what arrived. The best way to see what a program really sends. */
export async function echo(request: Request, url: URL): Promise<Response> {
  const body = await readBody(request);
  if ("refusal" in body) return body.refusal;
  const type = request.headers.get("content-type") ?? "";
  const answer: Record<string, unknown> = { method: request.method, path: url.pathname, query: group(url.searchParams), headers: typedHeaders(request.headers) };
  if (body.bytes.length) {
    const text = new TextDecoder().decode(body.bytes);
    answer.bytes = body.bytes.length;
    if (/^(?:multipart\/form-data|application\/x-www-form-urlencoded)/i.test(type)) {
      try {
        const form = await new Response(body.bytes, { headers: { "content-type": type } }).formData();
        answer.form = group([...form].map(([name, value]) => [name, typeof value === "string" ? value : { file: value.name, type: value.type, bytes: value.size }]));
      } catch {
        answer.body = text;
      }
    } else {
      answer.body = text;
      try {
        answer.json = JSON.parse(text) as unknown;
      } catch {
        // Not JSON. The text above says it all.
      }
    }
  }
  return reply(answer);
}

export function answerStatus(codeText: string): Response {
  const code = Number(codeText);
  if (!/^\d{3}$/.test(codeText) || code < 200 || code > 599) {
    return problem(400, "bad_code", codeText.startsWith("1") ? "Codes that start with 1 are only a sign between programs. No page can show them." : "Ask for a number from 200 to 599, for example /status/404.");
  }
  const { name, says, next } = explainStatus(code);
  // These three never have a body.
  if (code === 204 || code === 205 || code === 304) return empty(code);
  const extra: Record<string, string> = code === 401 ? { "www-authenticate": 'Bearer realm="practice"' } : code === 429 || code === 503 ? { "retry-after": "5" } : code === 405 ? { allow: "GET, HEAD, OPTIONS" } : {};
  return reply({ status: code, name: name || "Not a standard code", says, next }, code, extra);
}

export async function delay(secondsText: string, signal: AbortSignal): Promise<Response> {
  const seconds = Number(secondsText);
  if (!(seconds >= 0 && seconds <= 5)) return problem(400, "bad_delay", "Ask for 0 to 5 seconds, for example /delay/2.");
  try {
    await wait(seconds * 1000, undefined, { signal });
  } catch {
    // The visitor hung up. Nobody reads this answer.
  }
  return reply({ waited: seconds, message: seconds ? "Sorry to keep you waiting. This line is slow on purpose." : "That was quick." });
}

export function signIn(way: string, request: Request, url: URL): Response {
  const given = request.headers.get("authorization") ?? "";
  if (way === "bearer") {
    const token = /^Bearer\s+(.+)$/i.exec(given)?.[1].trim();
    if (token === PRACTICE.token) return reply({ message: "Welcome back. The members' room is open.", member: { name: "Practice Reader", since: 2026 }, room: ["rare books", "quiet desks", "tea"] });
    if (token === PRACTICE.guestToken) return problem(403, "forbidden", "We know this token. It belongs to a guest, and guests may not come in here.");
    return problem(401, "unauthorized", token ? "This token is not known here." : "This room is for members. Send the header Authorization with a Bearer token.", { try: `Bearer ${PRACTICE.token}` }, { "www-authenticate": 'Bearer realm="practice"' });
  }
  if (way === "basic") {
    const [user, password] = readBasic(given);
    if (user === PRACTICE.user && password === PRACTICE.password) return reply({ message: `Hello, ${user}. Name and password are right.` });
    return problem(401, "unauthorized", given ? "The name or the password is wrong." : "Send a name and a password.", { try: { user: PRACTICE.user, password: PRACTICE.password } }, { "www-authenticate": 'Basic realm="practice", charset="UTF-8"' });
  }
  if (way === "key") {
    const key = request.headers.get("x-api-key") ?? url.searchParams.get("api_key");
    if (key === PRACTICE.key) return reply({ message: "The key fits.", sentIn: request.headers.has("x-api-key") ? "header" : "query" });
    return problem(401, "unauthorized", key ? "This key does not fit." : "Send a key in the header X-API-Key, or in the query as api_key.", { try: PRACTICE.key });
  }
  return problem(404, "not_found", "There are three doors: /auth/bearer, /auth/basic and /auth/key.");
}

function readBasic(header: string): [string, string] {
  const encoded = /^Basic\s+([A-Za-z\d+/=]+)$/i.exec(header)?.[1];
  if (!encoded) return ["", ""];
  const text = Buffer.from(encoded, "base64").toString("utf8");
  const cut = text.indexOf(":");
  return cut < 0 ? [text, ""] : [text.slice(0, cut), text.slice(cut + 1)];
}

const CALLS = 3;
const SECONDS = 20;
const fewCalls = createRateLimiter({ limit: CALLS, windowMs: SECONDS * 1000 });

/** Three calls, then a pause. Only the times of these calls are kept, in memory, until the pause is over. */
export function limited(visitor: string): Response {
  const { allowed, remaining, retryAfterSeconds } = fewCalls(visitor);
  const headers = { "x-ratelimit-limit": String(CALLS), "x-ratelimit-remaining": String(remaining) };
  if (allowed) return reply({ message: remaining ? `You can call ${remaining} more ${remaining === 1 ? "time" : "times"} before this line gets busy.` : "That was the last free call. The next one gets a 429.", remaining }, 200, headers);
  return problem(429, "too_many_requests", `The line is busy. Wait ${retryAfterSeconds} seconds and call again.`, { retryAfter: retryAfterSeconds }, { ...headers, "retry-after": String(retryAfterSeconds) });
}

/** Fails about every second time, like a bad line. Programs should simply try again. */
export const flaky = (luck = Math.random()): Response => (luck < 0.5 ? problem(503, "bad_line", "Crackle. Please call again.", {}, { "retry-after": "1" }) : reply({ message: "This time it worked. Call again and it may not." }));
