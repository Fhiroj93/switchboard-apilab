import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { POST } from "@/app/api/relay/route";
import { callThroughRelay } from "@/lib/call/through-relay";
import type { RelayLine, StageName } from "@/lib/call/types";
import { newFormRow, NO_BODY } from "@/lib/request/types";
import { pack, readFrames } from "@/lib/server/frames";
import { readOrder, relay } from "@/lib/server/relay";
import { safeFetch } from "@/lib/server/safe-fetch";
import { draftOf, ready } from "./helpers";

interface Seen {
  method?: string;
  url?: string;
  headers: http.IncomingHttpHeaders;
  body: string;
}
let base = "";
let other = "";
const servers: http.Server[] = [];
const seen: Seen[] = [];
const local = { isAllowed: () => true, allowAnyPort: true };
const PICTURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 10, 0, 255, 10, 123, 125]);

beforeAll(async () => {
  const listen = async () => {
    const server = http.createServer(async (request, response) => {
      let body = "";
      for await (const part of request) body += part;
      seen.push({ method: request.method, url: request.url, headers: request.headers, body });
      if (request.url === "/picture") response.writeHead(200, { "content-type": "image/png", "set-cookie": ["a=1", "b=2"], "x-kind": "é" }).end(PICTURE);
      else if (request.url === "/away") response.writeHead(307, { location: `${other}/landed` }).end();
      else if (request.url === "/moved") response.writeHead(303, { location: "/landed" }).end();
      else if (request.url === "/big") response.writeHead(200).end(Buffer.alloc(5 * 1024 * 1024, "x"));
      else if (request.url === "/never") return;
      else response.writeHead(200, { "content-type": "text/plain" }).end("ok");
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };
  base = await listen();
  other = await listen();
});
afterAll(() => servers.forEach((server) => (server.closeAllConnections(), server.close())));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The words of the relay and the body that follows them. */
async function hear(stream: ReadableStream<Uint8Array>) {
  const lines: RelayLine[] = [];
  const bytes = await readFrames<RelayLine>(stream, (line) => lines.push(line), (line) => line.type === "answer");
  return { lines, bytes, last: lines.at(-1)! };
}
const order = (url: string, more: Partial<{ method: string; headers: [string, string][]; body: string }> = {}) =>
  readOrder(pack({ method: more.method ?? "GET", url, headers: more.headers ?? [] }, more.body === undefined ? null : new TextEncoder().encode(more.body)))!;
const pass = (...from: Parameters<typeof order>) => hear(relay(order(...from), new AbortController().signal, local));

describe("passing a call on", () => {
  test("tells every step, then the answer, then the bytes as they came", async () => {
    const { lines, bytes, last } = await pass(`${base}/picture`);
    expect(lines.map((line) => (line.type === "stage" ? line.stage : line.type))).toEqual(["connect", "wait", "answer"]);
    expect(last).toMatchObject({ status: 200, redirected: false, truncated: false });
    expect(last.type === "answer" && last.headers).toEqual(expect.arrayContaining([["content-type", "image/png"], ["set-cookie", "a=1"], ["set-cookie", "b=2"]]));
    expect(Buffer.from(bytes)).toEqual(PICTURE);
  });

  test("holds back cookies, forged senders and everything that belongs to our own page", async () => {
    await pass(`${base}/headers`, {
      method: "POST",
      body: '{"a":1}',
      headers: [["Authorization", "Bearer x"], ["X-Mine", "1"], ["Cookie", "sid=1"], ["Host", "bank.example"], ["X-Forwarded-For", "1.2.3.4"], ["Origin", "https://bank.example"], ["Sec-Fetch-Site", "none"], ["X-Switchboard", "1"], ["Content-Length", "9999"], ["Content-Type", "application/json"]],
    });
    const { headers, body, method } = seen.at(-1)!;
    expect({ method, body }).toEqual({ method: "POST", body: '{"a":1}' });
    expect(Object.keys(headers).sort()).toEqual(["accept", "accept-encoding", "authorization", "connection", "content-length", "content-type", "host", "user-agent", "x-mine", "x-switchboard-relay"]);
    expect(headers).toMatchObject({ host: new URL(base).host, "content-length": "7", "user-agent": "Switchboard-Relay/1.0" });
  });

  test("a POST that is sent on with 303 becomes a GET without a body and without its headers", async () => {
    const { last } = await pass(`${base}/moved`, { method: "POST", headers: [["content-type", "application/json"], ["x-kept", "1"]], body: "{}" });
    expect(last).toMatchObject({ status: 200, redirected: true });
    expect(seen.at(-1)).toMatchObject({ method: "GET", url: "/landed", body: "", headers: { "x-kept": "1" } });
    expect(seen.at(-1)!.headers).not.toHaveProperty("content-type");
    expect(seen.at(-1)!.headers).not.toHaveProperty("content-length");
  });

  test("on a redirect to another site only harmless headers go along", async () => {
    const { lines, last } = await pass(`${base}/away`, { headers: [["Authorization", "Bearer x"], ["X-Api-Key", "k"], ["X-Shop-Login", "l"], ["Accept-Language", "de"]] });
    expect(lines).toContainEqual({ type: "redirect", status: 307 });
    expect(last).toMatchObject({ redirected: true, url: `${other}/landed` });
    expect(Object.keys(seen.at(-1)!.headers).sort()).toEqual(["accept", "accept-encoding", "accept-language", "connection", "host", "user-agent", "x-switchboard-relay"]);
  });

  test("stops at 4 MB, after the time limit and when the visitor hangs up", async () => {
    const { last, bytes } = await pass(`${base}/big`);
    expect(last).toMatchObject({ truncated: true });
    expect(bytes.length).toBe(4 * 1024 * 1024);
    expect((await hear(relay(order(`${base}/never`), new AbortController().signal, { ...local, timeoutMs: 150 }))).last).toMatchObject({ type: "failed", code: "timeout" });
    const visitor = new AbortController();
    setTimeout(() => visitor.abort(), 100);
    expect((await hear(relay(order(`${base}/never`), visitor.signal, local))).last).toMatchObject({ type: "failed" });
  });

  test("an order with anything odd in it is no order", () => {
    const say = (head: unknown) => readOrder(pack(head, null));
    const good = { method: "GET", url: "https://a.b", headers: [] };
    expect(say(good)).toMatchObject({ method: "GET", body: null });
    for (const change of [{ method: "CONNECT" }, { method: "get" }, { method: 1 }, { url: 5 }, { url: `https://a.b/${"x".repeat(9000)}` }, { headers: {} }, { headers: [["a"]] }, { headers: [["a b", "1"]] }, { headers: [["a", "1\r\nhost: x"]] }, { headers: [["a", "日本"]] }, { headers: Array(61).fill(["a", "1"]) }]) {
      expect(say({ ...good, ...change }), JSON.stringify(change).slice(0, 80)).toBeNull();
    }
    for (const head of [null, 1, "x", []]) expect(say(head)).toBeNull();
    expect(readOrder(new TextEncoder().encode("no line end"))).toBeNull();
    expect(readOrder(new TextEncoder().encode("{oops\nbody"))).toBeNull();
  });

  test("nothing is written to a log, also when it fails", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((name) => vi.spyOn(console, name));
    await pass(`${base}/headers`, { headers: [["Authorization", "Bearer secret"]] });
    await pass("http://127.0.0.1:1/", { headers: [["Authorization", "Bearer secret"]] });
    for (const log of logs) expect(log).not.toHaveBeenCalled();
  });
});

describe("POST /api/relay", () => {
  let visitor = 0;
  const ours = { "x-switchboard": "1", origin: "https://switchboard.test", host: "switchboard.test", "sec-fetch-site": "same-origin" };
  const call = (url = "http://127.0.0.1/", headers: Record<string, string> = {}, body: BodyInit = pack({ method: "GET", url, headers: [] }, null)) =>
    POST(new Request("https://switchboard.test/api/relay", { method: "POST", headers: { ...ours, "x-real-ip": `r${visitor}`, ...headers }, body }));
  const answer = async (response: Response) => ({ status: response.status, ...(await hear(response.body!)).last });

  test("works for our own page only", async () => {
    visitor++;
    const wrongs: Record<string, string>[] = [{ origin: "https://evil.example" }, { origin: "null" }, { origin: "" }, { "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "same-site" }, { "x-switchboard": "" }, { "x-switchboard-relay": "1" }, { host: "other.example" }];
    for (const wrong of wrongs) {
      expect(await answer(await call(undefined, wrong)), JSON.stringify(wrong)).toMatchObject({ status: 403, code: "not-from-here" });
    }
    // A stranger cannot make themselves at home by claiming another host in front of the server.
    expect((await call(undefined, { origin: "https://evil.example", "x-forwarded-host": "evil.example" })).status).toBe(403);
    expect((await call()).status).toBe(200);
  });

  test.each(["http://127.0.0.1/", "http://localhost:4106/", "http://[::1]/", "http://169.254.169.254/latest/meta-data", "http://2130706433/", "http://192.168.1.1/", "https://printer.local/", "https://example.com:22/", "file:///etc/passwd", "ftp://example.com/", "https://me:pw@example.com/"])("never opens %s", async (url) => {
    visitor++;
    expect(await answer(await call(url))).toMatchObject({ type: "failed", code: expect.stringMatching(/^(?:blocked-address|invalid-url)$/) });
  });

  test("answers as a download that no browser would show as a page", async () => {
    visitor++;
    const { headers } = await call();
    expect(Object.fromEntries(headers)).toMatchObject({ "content-type": "application/x-ndjson; charset=utf-8", "content-disposition": "attachment", "cache-control": "no-store, no-transform" });
    expect(headers.has("access-control-allow-origin")).toBe(false);
  });

  test("refuses what is too big or unreadable, and takes 30 calls a minute", async () => {
    visitor++;
    expect(await answer(await call(undefined, {}, new Uint8Array(1024 * 1024 + 70 * 1024)))).toMatchObject({ status: 413, code: "too-big" });
    expect(await answer(await call(undefined, {}, "hello"))).toMatchObject({ status: 400, code: "unreadable" });
    let last = await call();
    for (let i = 0; i < 28; i++) last = await call();
    expect(last.status).toBe(429);
    expect(last.headers.get("retry-after")).toMatch(/^\d+$/);
    visitor++;
    expect((await call()).status).toBe(200);
  });
});

describe("the page and the relay together", () => {
  test("a form with a file arrives whole, and the page hears every step", async () => {
    vi.stubGlobal("location", { origin: "https://switchboard.test" });
    vi.stubGlobal("fetch", async (_: string, { body }: { body: Uint8Array }) => new Response(relay(readOrder(body)!, new AbortController().signal, local)));
    const file = new File(["12345"], "cat.txt", { type: "text/plain" });
    const request = ready(draftOf({ method: "POST", url: `${base}/form` }, { body: { ...NO_BODY, kind: "form", form: [newFormRow("name", "é"), { ...newFormRow("photo"), isFile: true, file, fileName: file.name }] } }));
    const steps: [StageName, number | null][] = [];
    const { answer } = await callThroughRelay(request, new AbortController().signal, (stage, ms) => steps.push([stage, ms]));
    expect(answer).toMatchObject({ status: 200, timing: { by: "relay" } });
    expect(new TextDecoder().decode(answer!.bytes)).toBe("ok");
    expect(steps.map(([stage]) => stage)).toEqual(["find", "secure", "receive"]);
    const { headers, body } = seen.at(-1)!;
    const border = /boundary=(.+)$/.exec(headers["content-type"]!)![1];
    expect(body).toContain(`--${border}`);
    expect(body).toMatch(/filename="cat\.txt"[\s\S]*12345/);
  });

  test("a visitor stopped by the firewall or by the relay hears why", async () => {
    const send = async (answer: Response) => {
      vi.stubGlobal("fetch", async () => answer);
      return (await callThroughRelay(ready(draftOf({ url: "https://a.b" })), new AbortController().signal, () => {})).failure;
    };
    // This is how Vercel's firewall answers.
    expect(await send(new Response("Too Many Requests\n\nToo Many Requests\nbom1::x-1", { status: 429, headers: { "content-type": "text/plain; charset=utf-8" } }))).toMatchObject({ kind: "busy", message: expect.stringContaining("Try again in a minute") });
    // The relay itself knows the exact time, and its own words are kept.
    expect(await send(new Response('{"type":"failed","code":"busy","message":"Try again in 7 seconds."}\n', { status: 429, headers: { "content-type": "application/x-ndjson; charset=utf-8" } }))).toMatchObject({ kind: "busy", message: "Try again in 7 seconds." });
  });

  test("a relay that breaks off is explained", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("fetch", async () => new Response('{"type":"stage","stage":"find","ms":1}\n'));
    expect((await callThroughRelay(ready(draftOf({ url: "https://a.b" })), new AbortController().signal, () => {})).failure?.message).toMatch(/stopped in the middle/);
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("x")));
    expect((await callThroughRelay(ready(draftOf({ url: "https://a.b" })), new AbortController().signal, () => {})).failure?.kind).toBe("relay");
  });
});

test("safeFetch keeps headers on the same site and reports each step", async () => {
  const steps: string[] = [];
  await safeFetch(`${base}/away`, { ...local, headers: { authorization: "x", accept: "text/plain" }, onStage: (stage) => steps.push(stage), onRedirect: (status, to) => steps.push(`${status} ${new URL(to).pathname}`) });
  expect(steps).toEqual(["connect", "wait", "307 /landed", "connect", "wait"]);
  expect(seen.at(-1)!.headers).toMatchObject({ accept: "text/plain" });
  expect(seen.at(-1)!.headers.authorization).toBeUndefined();
});
