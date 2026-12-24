import { bad, good, placeOf, type Outcome } from "@/lib/outcome";
import { splitCommand } from "./shell";

export interface FormPart {
  name: string;
  value: string;
  /** The value is the path of a file. */
  isFile: boolean;
}

export type Body = { kind: "text"; text: string } | { kind: "form"; pairs: [string, string][] } | { kind: "parts"; parts: FormPart[] } | { kind: "file"; path: string };

export interface HttpRequest {
  method: string;
  url: string;
  headers: [string, string][];
  body: Body | null;
  /** Name and password for Basic login. */
  login: [string, string] | null;
  follow: boolean;
  insecure: boolean;
  /** In seconds. */
  timeout: number | null;
  proxy: string | null;
}

export interface ParsedCurl {
  request: HttpRequest;
  /** What had to be left out, in words for the visitor. */
  remarks: string[];
}

/** Short names of the options that curl knows, and whether a value follows. */
const short: Readonly<Record<string, string>> = { X: "request", H: "header", d: "data", F: "form", u: "user", A: "user-agent", e: "referer", b: "cookie", G: "get", I: "head", k: "insecure", L: "location", s: "silent", S: "show-error", v: "verbose", i: "include", o: "output", O: "remote-name", m: "max-time", x: "proxy", T: "upload-file", f: "fail", w: "write-out", c: "cookie-jar", N: "no-buffer", n: "netrc", r: "range", E: "cert", g: "globoff", Z: "parallel", "#": "progress-bar", "4": "ipv4", "6": "ipv6", "0": "http1.0" };
const withValue = new Set("request header data data-ascii data-raw data-binary data-urlencode json form form-string user user-agent referer cookie output max-time connect-timeout proxy upload-file write-out cookie-jar range cert key cacert capath resolve url retry retry-delay retry-max-time oauth2-bearer aws-sigv4 interface limit-rate max-redirs ciphers proxy-user noproxy cert-type key-type pass connect-to dns-servers request-target tls-max".split(" "));
/** They change what you see in the terminal, not what is sent. */
const harmless = new Set("silent show-error verbose include output remote-name fail fail-with-body write-out compressed no-buffer globoff progress-bar http1.1 http1.0 http2 http3 ipv4 ipv6 tlsv1.2 tlsv1.3 parallel remote-header-name no-progress-meter create-dirs cookie-jar path-as-is".split(" "));

const has = (headers: readonly [string, string][], name: string) => headers.some(([key]) => key.toLowerCase() === name);

function readPart(text: string, isPlain: boolean): FormPart {
  const cut = text.indexOf("=");
  const name = text.slice(0, cut < 0 ? undefined : cut);
  const value = cut < 0 ? "" : text.slice(cut + 1);
  const isFile = !isPlain && /^[@<]/.test(value);
  return { name, value: isPlain ? value : value.replace(/^[@<]/, "").replace(/;(?:type|filename)=.*$/, "").replace(/^"(.*)"$/, "$1"), isFile };
}

/** --data-urlencode takes "name=text to encode", "=text" or just "text". */
function encodeData(text: string): string {
  const cut = text.indexOf("=");
  return cut < 0 ? encodeURIComponent(text) : `${cut ? `${text.slice(0, cut)}=` : ""}${encodeURIComponent(text.slice(cut + 1))}`;
}

function splitForm(text: string): [string, string][] | null {
  if (!text || /[\s{}[\]<>"]/.test(text)) return null;
  const read = (part: string) => decodeURIComponent(part.replaceAll("+", " "));
  try {
    return text.split("&").map((pair) => {
      const cut = pair.indexOf("=");
      if (cut < 1) throw new Error("not a pair");
      return [read(pair.slice(0, cut)), read(pair.slice(cut + 1))];
    });
  } catch {
    return null;
  }
}

/** Reads a curl command as curl itself would, and says what it left out. */
export function parseCurl(source: string): Outcome<ParsedCurl> {
  const { value: words, trouble } = splitCommand(source.trim());
  if (!words) return { trouble };
  const begin = words.findIndex(({ text }) => /(^|[\\/])curl(\.exe)?$/i.test(text));
  if (/^\s*(?:Invoke-(?:WebRequest|RestMethod)|\$session|iwr\b)/i.test(source)) return bad("This is PowerShell, not cURL.", { hint: 'In the browser tools, right-click the request and choose "Copy as cURL (bash)".' });
  if (begin < 0) return bad("There is no curl command in this text.", { hint: "It starts with the word curl. In the browser tools, right-click a request and choose Copy as cURL." });

  const remarks: string[] = [];
  const request: HttpRequest = { method: "", url: "", headers: [], body: null, login: null, follow: false, insecure: false, timeout: null, proxy: null };
  const data: string[] = [];
  const parts: FormPart[] = [];
  let file: string | null = null;
  let asQuery = false;
  let isRaw = false;
  const fail = (message: string, start: number, hint?: string) => bad<ParsedCurl>(message, { hint, ...placeOf(source.trim(), start) });

  const options: Record<string, (value: string) => void> = {
    request: (value) => (request.method = value.toUpperCase()),
    header: (value) => {
      const cut = value.search(/[:;]/);
      if (cut > 0 && (value[cut] === ";" || value.slice(cut + 1).trim())) request.headers.push([value.slice(0, cut).trim(), value.slice(cut + 1).trim()]);
    },
    data: (value) => {
      if (value.startsWith("@")) file = value.slice(1);
      else data.push(value);
    },
    "data-raw": (value) => {
      isRaw = true;
      data.push(value);
    },
    "data-binary": (value) => {
      isRaw = true;
      if (value.startsWith("@")) file = value.slice(1);
      else data.push(value);
    },
    "data-urlencode": (value) => data.push(encodeData(value)),
    json: (value) => {
      isRaw = true;
      if (value.startsWith("@")) file = value.slice(1);
      else data.push(value);
      if (!has(request.headers, "content-type")) request.headers.push(["Content-Type", "application/json"]);
      if (!has(request.headers, "accept")) request.headers.push(["Accept", "application/json"]);
    },
    form: (value) => parts.push(readPart(value, false)),
    "form-string": (value) => parts.push(readPart(value, true)),
    user: (value) => {
      const cut = value.indexOf(":");
      request.login = cut < 0 ? [value, ""] : [value.slice(0, cut), value.slice(cut + 1)];
    },
    "user-agent": (value) => request.headers.push(["User-Agent", value]),
    referer: (value) => request.headers.push(["Referer", value]),
    cookie: (value) => (value.includes("=") ? request.headers.push(["Cookie", value]) : remarks.push(`The cookies come from the file ${value}, which only curl can read.`)),
    "oauth2-bearer": (value) => request.headers.push(["Authorization", `Bearer ${value}`]),
    range: (value) => request.headers.push(["Range", `bytes=${value}`]),
    get: () => (asQuery = true),
    head: () => (request.method ||= "HEAD"),
    insecure: () => (request.insecure = true),
    location: () => (request.follow = true),
    "max-time": (value) => (request.timeout = Number(value) || null),
    "connect-timeout": (value) => (request.timeout ??= Number(value) || null),
    proxy: (value) => (request.proxy = value),
    "upload-file": (value) => {
      file = value;
      request.method ||= "PUT";
    },
    url: (value) => (request.url = value),
  };
  options["data-ascii"] = options.data;

  for (let i = begin + 1; i < words.length; i++) {
    const { text, start } = words[i];
    const asks: { name: string; value?: string }[] = [];
    if (text.startsWith("--") && text.length > 2) {
      const cut = text.indexOf("=");
      asks.push(cut > 0 && withValue.has(text.slice(2, cut)) ? { name: text.slice(2, cut), value: text.slice(cut + 1) } : { name: text.slice(2) });
    } else if (/^-[^-]/.test(text)) {
      // Several short options can share one dash: -sSL, and a value can stick to its letter: -XPOST.
      for (let j = 1; j < text.length; j++) {
        const name = short[text[j]] ?? text[j];
        if (withValue.has(name) && j + 1 < text.length) {
          asks.push({ name, value: text.slice(j + 1) });
          break;
        }
        asks.push({ name });
      }
    } else {
      if (request.url) remarks.push(`This command calls a second address, ${text.slice(0, 60)}. Only the first one is here.`);
      else request.url = text;
      continue;
    }
    for (const { name, value } of asks) {
      if (withValue.has(name) && value === undefined && i + 1 >= words.length) return fail(`${text} needs a value after it.`, start, "Maybe the end of the command was not copied.");
      const given = withValue.has(name) ? (value ?? words[++i].text) : "";
      if (options[name]) options[name](given);
      else if (!harmless.has(name)) remarks.push(`The option ${name.length > 1 ? "--" : "-"}${name} has no match here, so it was left out.`);
    }
  }

  if (!request.url) return bad("There is no address in this command.", { hint: "Maybe the end of it was not copied." });
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(request.url)) request.url = `http://${request.url}`;
  const joined = data.join("&");
  if (asQuery && joined) request.url += (request.url.includes("?") ? "&" : "?") + joined;
  else if (parts.length) request.body = { kind: "parts", parts };
  else if (file !== null) request.body = { kind: "file", path: file };
  else if (data.length) {
    const type = request.headers.find(([name]) => name.toLowerCase() === "content-type")?.[1] ?? "";
    const pairs = !type || type.includes("x-www-form-urlencoded") ? splitForm(joined) : null;
    if (!type && !isRaw && !pairs) remarks.push("curl sends this body as a form, although it does not look like one. For JSON, add the header Content-Type: application/json.");
    if (!type) request.headers.push(["Content-Type", "application/x-www-form-urlencoded"]);
    request.body = pairs ? { kind: "form", pairs } : { kind: "text", text: joined };
  }
  request.method ||= request.body ? "POST" : "GET";
  return good({ request, remarks });
}
