import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";

/**
 * Fetches a public web address on behalf of a visitor without letting them reach private systems.
 *
 * Without these checks, someone could ask the server to open http://169.254.169.254 or http://localhost
 * and read things that are only reachable from inside the hosting network (known as SSRF).
 *
 * - Only http and https on the standard ports.
 * - The name is resolved once, every address is checked, and the connection uses that same checked address.
 * - Each redirect goes through all the checks again.
 * - Limits on time, size (after decompression) and number of redirects.
 */

export type SafeFetchCode =
  | "invalid-url"
  | "blocked-address"
  | "not-found"
  | "refused"
  | "timeout"
  | "certificate"
  | "too-many-redirects"
  | "network";

const MESSAGES: Record<SafeFetchCode, string> = {
  "invalid-url": "That does not look like a public web address.",
  "blocked-address": "That address points to a private network, so we will not open it.",
  "not-found": "We could not find that website. Check the spelling of the address.",
  refused: "The website refused the connection.",
  timeout: "The website took too long to answer.",
  certificate: "The website has a problem with its security certificate.",
  "too-many-redirects": "The website keeps redirecting and never reaches a page.",
  network: "The connection to the website failed.",
};

export class SafeFetchError extends Error {
  constructor(
    readonly code: SafeFetchCode,
    readonly detail?: string,
  ) {
    super(MESSAGES[code]);
    this.name = "SafeFetchError";
  }
}

const blocked = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(address, prefix, "ipv4");
}
for (const [address, prefix] of [
  ["::", 96],
  ["64:ff9b::", 96],
  ["64:ff9b:1::", 48],
  ["100::", 64],
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(address, prefix, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  if (family !== 6) return false;
  // IPv4 addresses can be written inside IPv6 ones, such as ::ffff:127.0.0.1 or ::ffff:7f00:1.
  const mapped = address.toLowerCase().match(/^(?:0*:)*:?ffff:(?:0+:)?(.+)$/);
  if (mapped) {
    if (net.isIPv4(mapped[1])) return !blocked.check(mapped[1], "ipv4");
    const parts = mapped[1].split(":").map((part) => parseInt(part, 16));
    if (parts.length === 2 && parts.every((part) => part >= 0 && part <= 0xffff)) {
      const ipv4 = [parts[0] >> 8, parts[0] & 255, parts[1] >> 8, parts[1] & 255].join(".");
      return !blocked.check(ipv4, "ipv4");
    }
    return false;
  }
  return !blocked.check(address, "ipv6");
}

export function parsePublicUrl(input: string): URL {
  const trimmed = input.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    throw new SafeFetchError("invalid-url");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new SafeFetchError("invalid-url");
  if (url.username || url.password) throw new SafeFetchError("invalid-url");
  if (url.port && url.port !== "80" && url.port !== "443") throw new SafeFetchError("invalid-url", "Only ports 80 and 443 are allowed.");
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!net.isIP(host) && !/^(?=.{1,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z0-9-]{2,63}$/i.test(host)) {
    throw new SafeFetchError("invalid-url");
  }
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp)$/i.test(host)) throw new SafeFetchError("blocked-address");
  url.hash = "";
  return url;
}

export interface Timing {
  dns: number;
  connect: number;
  tls: number;
  firstByte: number;
  download: number;
  total: number;
}

export interface SafeResponse {
  url: string;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  setCookies: string[];
  body: Buffer;
  /** True when the page was larger than the limit and only the start was kept. */
  truncated: boolean;
  /** Size on the wire, before decompression. */
  transferBytes: number;
  redirects: { url: string; status: number }[];
  address: string;
  httpVersion: string;
  timing: Timing;
}

/** The steps of a call, in the order they happen. Each one is reported when it is over. */
export type Stage = "find" | "connect" | "secure" | "wait";

export interface SafeFetchOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: Buffer | string;
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  signal?: AbortSignal;
  /** Called live, whenever a step is over. `ms` is how long it took. */
  onStage?: (stage: Stage, ms: number) => void;
  onRedirect?: (status: number, to: string) => void;
  /** Replaced only in tests, which need to reach a server on this machine. */
  isAllowed?: (address: string) => boolean;
  /** Replaced only in tests. */
  allowAnyPort?: boolean;
}

function toSafeError(error: unknown): SafeFetchError {
  if (error instanceof SafeFetchError) return error;
  const { code = "", message = "" } = (error ?? {}) as { code?: string; message?: string };
  if (["ENOTFOUND", "EAI_AGAIN", "ENODATA"].includes(code)) return new SafeFetchError("not-found", code);
  if (["ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH", "EPIPE"].includes(code)) return new SafeFetchError("refused", code);
  if (["ETIMEDOUT", "ESOCKETTIMEDOUT", "ABORT_ERR"].includes(code)) return new SafeFetchError("timeout", code);
  if (/CERT|SSL|TLS|ALTNAME|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(`${code} ${message}`)) return new SafeFetchError("certificate", code);
  return new SafeFetchError("network", code || message);
}

function once(url: URL, options: SafeFetchOptions, deadline: number): Promise<SafeResponse> {
  const isAllowed = options.isAllowed ?? isPublicAddress;
  const maxBytes = options.maxBytes ?? 3 * 1024 * 1024;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && !isAllowed(host)) return Promise.reject(new SafeFetchError("blocked-address"));

  return new Promise((resolve, reject) => {
    const started = performance.now();
    const marks = { dns: 0, connect: 0, tls: 0, firstByte: 0 };
    let address = net.isIP(host) ? host : "";
    let finished = false;
    const finish = (action: () => void) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onAbort);
      action();
    };
    const fail = (error: unknown) =>
      finish(() => {
        request.destroy();
        reject(toSafeError(error));
      });

    // Node connects to the exact address this function returns, so it cannot change after the check.
    const lookup: net.LookupFunction = (hostname, lookupOptions, callback) => {
      dns.lookup(hostname, { all: true, verbatim: false }, (error, found) => {
        marks.dns = performance.now() - started;
        if (error) return callback(error, "", 4);
        if (!found.length || found.some((entry) => !isAllowed(entry.address))) {
          return callback(new SafeFetchError("blocked-address") as NodeJS.ErrnoException, "", 4);
        }
        address = found[0].address;
        options.onStage?.("find", marks.dns);
        if ((lookupOptions as { all?: boolean }).all) {
          (callback as unknown as (error: null, addresses: dns.LookupAddress[]) => void)(null, [found[0]]);
        } else callback(null, found[0].address, found[0].family);
      });
    };

    const request = (url.protocol === "https:" ? https : http).request(url, {
      method: options.method ?? "GET",
      headers: { "accept-encoding": "gzip, deflate, br", ...options.headers, ...(options.body && { "content-length": String(Buffer.byteLength(options.body)) }) },
      lookup,
      agent: false,
    });
    const timer = setTimeout(() => fail(new SafeFetchError("timeout")), Math.max(1, deadline - Date.now()));
    const onAbort = () => fail(new SafeFetchError("timeout"));
    options.signal?.addEventListener("abort", onAbort, { once: true });

    request.on("socket", (socket) => {
      socket.once("connect", () => {
        marks.connect = performance.now() - started;
        options.onStage?.("connect", marks.connect - marks.dns);
      });
      socket.once("secureConnect", () => {
        marks.tls = performance.now() - started;
        options.onStage?.("secure", marks.tls - marks.connect);
      });
    });
    request.on("error", fail);
    request.on("response", (response) => {
      marks.firstByte = performance.now() - started;
      options.onStage?.("wait", marks.firstByte - (marks.tls || marks.connect));
      let transferBytes = 0;
      response.on("data", (chunk: Buffer) => (transferBytes += chunk.length));

      const encoding = String(response.headers["content-encoding"] ?? "").toLowerCase();
      const lenient = { finishFlush: zlib.constants.Z_SYNC_FLUSH };
      const decoder =
        encoding === "br"
          ? zlib.createBrotliDecompress({ finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH })
          : encoding === "gzip" || encoding === "x-gzip"
            ? zlib.createGunzip(lenient)
            : encoding === "deflate"
              ? zlib.createInflate(lenient)
              : null;
      const source: NodeJS.ReadableStream = decoder ? response.pipe(decoder) : response;
      const chunks: Buffer[] = [];
      let size = 0;

      const done = (truncated: boolean) =>
        finish(() => {
          const total = performance.now() - started;
          const { "set-cookie": setCookies = [], ...rest } = response.headers;
          const connected = marks.connect || marks.dns;
          resolve({
            url: url.href,
            status: response.statusCode ?? 0,
            statusText: response.statusMessage ?? "",
            headers: Object.fromEntries(Object.entries(rest).map(([name, value]) => [name, Array.isArray(value) ? value.join(", ") : (value ?? "")])),
            setCookies,
            body: Buffer.concat(chunks).subarray(0, maxBytes),
            truncated,
            transferBytes,
            redirects: [],
            address,
            httpVersion: response.httpVersion,
            timing: {
              dns: marks.dns,
              connect: Math.max(0, connected - marks.dns),
              tls: marks.tls ? Math.max(0, marks.tls - connected) : 0,
              firstByte: Math.max(0, marks.firstByte - (marks.tls || connected)),
              download: Math.max(0, total - marks.firstByte),
              total,
            },
          });
          if (truncated) request.destroy();
        });

      source.on("data", (chunk: Buffer) => {
        if (finished) return;
        chunks.push(chunk);
        size += chunk.length;
        if (size > maxBytes) done(true);
      });
      source.on("end", () => done(false));
      source.on("error", fail);
      response.on("error", fail);
      response.on("aborted", () => (chunks.length ? done(true) : fail(new SafeFetchError("network"))));
    });
    if (options.body) request.write(options.body);
    request.end();
  });
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
/** Everything else may be a secret, whatever its name is, and stays behind when another site takes over. */
const HARMLESS = /^(?:accept|accept-language|content-type|user-agent|x-switchboard-relay)$/i;

export async function safeFetch(input: string | URL, options: SafeFetchOptions = {}): Promise<SafeResponse> {
  const deadline = Date.now() + (options.timeoutMs ?? 10_000);
  const parse = (value: string) => (options.allowAnyPort ? new URL(value) : parsePublicUrl(value));
  let url = parse(typeof input === "string" ? input : input.href);
  let current = options;
  const redirects: SafeResponse["redirects"] = [];

  for (;;) {
    const response = await once(url, current, deadline);
    const location = response.headers.location;
    if (!REDIRECTS.has(response.status) || !location || options.maxRedirects === 0) return { ...response, redirects };
    redirects.push({ url: url.href, status: response.status });
    if (redirects.length > (options.maxRedirects ?? 5)) throw new SafeFetchError("too-many-redirects");

    let next: URL;
    try {
      next = parse(new URL(location, url).href);
    } catch (error) {
      throw error instanceof SafeFetchError ? error : new SafeFetchError("invalid-url");
    }
    if (next.origin !== url.origin && current.headers) {
      // Never pass a visitor's credentials on to a different site.
      current = { ...current, headers: Object.fromEntries(Object.entries(current.headers).filter(([name]) => HARMLESS.test(name))) };
    }
    const method = (current.method ?? "GET").toUpperCase();
    if (response.status === 303 || ((response.status === 301 || response.status === 302) && method === "POST")) {
      const headers = Object.entries(current.headers ?? {}).filter(([name]) => !/^content-/i.test(name));
      current = { ...current, method: method === "HEAD" ? "HEAD" : "GET", headers: Object.fromEntries(headers), body: undefined };
    }
    options.onRedirect?.(response.status, next.href);
    url = next;
  }
}
