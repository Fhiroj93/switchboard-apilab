import http from "node:http";
import type { AddressInfo } from "node:net";
import zlib from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRateLimiter, visitorAddress } from "@/lib/server/rate-limit";
import { isPublicAddress, parsePublicUrl, safeFetch } from "@/lib/server/safe-fetch";

let server: http.Server;
let base = "";
const seen: { url?: string; method?: string; headers: http.IncomingHttpHeaders }[] = [];
const local = { isAllowed: () => true, allowAnyPort: true };

beforeAll(async () => {
  server = http.createServer((request, response) => {
    seen.push({ url: request.url, method: request.method, headers: request.headers });
    if (request.url === "/gzip") response.writeHead(200, { "content-encoding": "gzip" }).end(zlib.gzipSync("hello gzip"));
    else if (request.url === "/br") response.writeHead(200, { "content-encoding": "br" }).end(zlib.brotliCompressSync("hello br"));
    else if (request.url === "/bomb") response.writeHead(200, { "content-encoding": "gzip" }).end(zlib.gzipSync(Buffer.alloc(20_000_000)));
    else if (request.url === "/loop") response.writeHead(302, { location: "/loop" }).end();
    else if (request.url === "/away") response.writeHead(302, { location: "http://localhost:1/x" }).end();
    else if (request.url === "/inside") response.writeHead(302, { location: "http://169.254.169.254/latest" }).end();
    else if (request.url === "/post") response.writeHead(303, { location: "/ok" }).end();
    else if (request.url === "/slow") setTimeout(() => response.end("late"), 3000);
    else response.writeHead(200, { "content-type": "text/plain", "set-cookie": ["a=1", "b=2"] }).end("ok");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

describe("which addresses are public", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.31.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::", "::7f00:1", "fc00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "0:0:0:0:0:ffff:a00:1", "64:ff9b::a00:1", "2002:7f00:1::", "not-an-ip"])("blocks %s", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });
  it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"])("allows %s", (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });
});

describe("reading an address a visitor typed", () => {
  it("adds https and removes the fragment", () => {
    expect(parsePublicUrl(" example.com/page#top ").href).toBe("https://example.com/page");
  });
  it.each(["ftp://example.com", "file:///etc/passwd", "javascript:alert(1)", "http://user:pass@example.com", "https://example.com:8080", "example", "http://", ""])("rejects %s", (value) => {
    expect(() => parsePublicUrl(value)).toThrow();
  });
  it.each(["http://localhost", "http://printer.local", "http://db.internal"])("refuses the private name %s", (value) => {
    expect(() => parsePublicUrl(value)).toThrow();
  });
});

describe("fetching", () => {
  it.each(["http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://169.254.169.254/latest/meta-data"])("never opens %s", async (url) => {
    await expect(safeFetch(url)).rejects.toMatchObject({ code: "blocked-address" });
  });
  it("blocks a public name that resolves to a private address", async () => {
    await expect(safeFetch("http://localtest.me/", { timeoutMs: 8000 })).rejects.toMatchObject({ code: expect.stringMatching(/blocked-address|not-found/) });
  });
  it("blocks a redirect into the private network", async () => {
    await expect(safeFetch(`${base}/inside`, { allowAnyPort: true, isAllowed: (address) => address === "127.0.0.1" })).rejects.toMatchObject({ code: "blocked-address" });
  });
  it("decompresses gzip and brotli", async () => {
    expect((await safeFetch(`${base}/gzip`, local)).body.toString()).toBe("hello gzip");
    expect((await safeFetch(`${base}/br`, local)).body.toString()).toBe("hello br");
  });
  it("stops at the size limit even when the download is tiny", async () => {
    const result = await safeFetch(`${base}/bomb`, { ...local, maxBytes: 100_000 });
    expect(result.truncated).toBe(true);
    expect(result.body.length).toBe(100_000);
  });
  it("gives up on endless redirects and slow servers", async () => {
    await expect(safeFetch(`${base}/loop`, local)).rejects.toMatchObject({ code: "too-many-redirects" });
    await expect(safeFetch(`${base}/slow`, { ...local, timeoutMs: 200 })).rejects.toMatchObject({ code: "timeout" });
  });
  it("drops credentials when it is redirected to another site", async () => {
    await safeFetch(`${base}/away`, { ...local, headers: { authorization: "Bearer x" } }).catch(() => {});
    expect(seen.find((request) => request.url === "/x")).toBeUndefined();
  });
  it("changes POST to GET after a 303 and reports timing, cookies and redirects", async () => {
    const result = await safeFetch(`${base}/post`, { ...local, method: "POST", body: "a=1" });
    expect(seen.at(-1)).toMatchObject({ url: "/ok", method: "GET" });
    expect(result).toMatchObject({ status: 200, setCookies: ["a=1", "b=2"], redirects: [{ status: 303 }] });
    expect(result.timing.total).toBeGreaterThan(0);
  });
  it("explains a name that does not exist", async () => {
    await expect(safeFetch("https://this-name-does-not-exist-4821.com", { timeoutMs: 8000 })).rejects.toMatchObject({ code: "not-found" });
  });
});

describe("rate limit", () => {
  it("allows the limit, then asks the visitor to wait, then recovers", () => {
    const check = createRateLimiter({ limit: 2, windowMs: 1000 });
    expect(check("a", 0).allowed).toBe(true);
    expect(check("a", 100).allowed).toBe(true);
    expect(check("a", 200)).toMatchObject({ allowed: false, remaining: 0, retryAfterSeconds: 1 });
    expect(check("b", 200).allowed).toBe(true);
    expect(check("a", 1001).allowed).toBe(true);
  });
  it("reads the first forwarded address", () => {
    expect(visitorAddress(new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }))).toBe("1.2.3.4");
  });
});
