import { execFile, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { writeCode, type LanguageId } from "@/lib/code";
import type { Shell } from "@/lib/code/curl";
import { toBodyInit, type Prepared } from "@/lib/request/prepare";
import { newFormRow, newRow, NO_BODY, type Draft } from "@/lib/request/types";
import { draftOf, ready } from "./helpers";

/**
 * Generated code has to do what the button Send does. So these tests run it for real, with the real curl,
 * Node.js, axios and Python, and compare what arrives at a server. Programs that are not installed are skipped.
 */
interface Seen {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string;
}

let server: http.Server;
let base = "";
let last: Seen | null = null;
// Inside the project, so that Node.js finds axios.
const folder = mkdtempSync(path.join(process.cwd(), "node_modules", ".code-runs-"));

beforeAll(async () => {
  server = http.createServer((request, response) => {
    const parts: Buffer[] = [];
    request.on("data", (part: Buffer) => parts.push(part));
    request.on("end", () => {
      const body = Buffer.concat(parts).toString("utf8");
      last = { method: request.method!, url: request.url!, headers: request.headers as Record<string, string>, body };
      response.writeHead(200, { "content-type": "application/json" }).end('{"ok":true}');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  writeFileSync(path.join(folder, "cat, 1.png"), "not really a cat");
});
afterAll(() => {
  server.close();
  rmSync(folder, { recursive: true, force: true });
});

/** A form without the random border between its parts, and without details that every program writes in its own way. */
function simple({ method, url, headers, body }: Seen, names: string[]) {
  const border = /boundary="?([^";]+)/.exec(headers["content-type"] ?? "")?.[1];
  const parts = border
    ? body
        .split(`--${border}`)
        .slice(1, -1)
        .map((part) => ({ name: /name="([^"]*)"/.exec(part)?.[1], file: /filename="([^"]*)"/.exec(part)?.[1], content: part.slice(part.indexOf("\r\n\r\n") + 4, -2) }))
    : null;
  const type = (headers["content-type"] ?? "").split(";")[0];
  const [address, query] = url.split("?");
  // Programs may spell the same thing in two ways, such as [ and %5B. Servers read both alike.
  return { method, path: decodeURI(address), query: [...new URLSearchParams(query)], body: parts ?? (!body ? "" : type.endsWith("json") ? readJson(body) : type.endsWith("urlencoded") ? [...new URLSearchParams(body)] : body), type, headers: Object.fromEntries(names.map((name) => [name, headers[name.toLowerCase()]])) };
}

function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

const gitBash = ["C:/Program Files/Git/bin/bash.exe", "C:/Program Files/Git/usr/bin/bash.exe"].find((file) => spawnSync(file, ["-c", "curl --version"]).status === 0);
const bash = process.platform === "win32" ? gitBash : "bash";
const python = ["python3", "python"].find((name) => spawnSync(name, ["-c", "import requests"], { shell: false }).status === 0);

const run = (file: string, args: string[], env: Record<string, string> = {}) =>
  new Promise<string>((resolve, reject) => {
    execFile(file, args, { cwd: folder, timeout: 25_000, env: { ...process.env, PYTHONIOENCODING: "utf-8", MSYS_NO_PATHCONV: "1", MSYS2_ARG_CONV_EXCL: "*", ...env } }, (error, out, wrong) => (error ? reject(new Error(`${wrong}\n${out}`)) : resolve(out)));
  });

type Runner = [name: string, language: LanguageId, shell: Shell, isHere: boolean, go: (code: string, env?: Record<string, string>) => Promise<string>];
const asFile = (name: string, code: string) => {
  const file = path.join(folder, name);
  writeFileSync(file, code);
  return file;
};
const RUNNERS: Runner[] = [
  ["curl", "curl", "unix", Boolean(bash && spawnSync(bash, ["-c", "curl --version"]).status === 0), (code, env) => run(bash!, [asFile("call.sh", code)], env)],
  ["curl in the Windows command line", "curl", "windows", process.platform === "win32", (code, env) => runInCmd(code, env)],
  ["fetch", "fetch", "unix", true, (code, env) => run(process.execPath, [asFile("fetch.mjs", code)], env)],
  ["axios", "axios", "unix", true, (code, env) => run(process.execPath, [asFile("axios.mjs", code)], env)],
  ["Python", "python", "unix", Boolean(python), (code, env) => run(python!, [asFile("call.py", code)], env)],
];

/** Types the command into cmd.exe line by line, as somebody who pastes it does. */
const runInCmd = (code: string, env: Record<string, string> = {}) =>
  new Promise<string>((resolve, reject) => {
    const child = execFile("cmd.exe", ["/d", "/q", "/k", "chcp 65001 >nul"], { cwd: folder, timeout: 25_000, env: { ...process.env, ...env } }, (error, out, wrong) => (error && error.code !== 0 && !out.includes("ok") ? reject(new Error(`${wrong}\n${out}`)) : resolve(out)));
    child.stdin!.end(`${code.replaceAll("\n", "\r\n")}\r\nexit\r\n`);
  });

const signs = `it's "quoted" \\ back\\\\slash $HOME \`date\` %PATH% !x & | < > ^ * ? ~ # {a,b} [1-3] <b>`;
const letters = "é 日本 👋";
const post = (body: Partial<Draft["body"]>, headers: [string, string][] = []) => (url: string) => draftOf({ method: "POST", url, headers }, { body: { ...NO_BODY, ...body } });

type Case = [name: string, make: (url: string) => Draft, headers?: string[]];
const casesWith = (letters: string): Case[] => [
  ["a simple GET", (url) => draftOf({ url: `${url}/books?limit=2` })],
  ["names that repeat, empty values and odd signs in the query", (url) => draftOf({ url: `${url}/a b/ü?tag=1&tag=2&empty=&bare&q=it's "a" %20+$x&list=[1-3]&set={a,b}&p=100%25&日=本` })],
  ["headers with quotes, dollars and nothing in them", (url) => draftOf({ url, headers: [["X-Quote", `it's "a" \\ $HOME \`id\` %PATH% ^ & !!`], ["X-Empty", ""], ["If-None-Match", '"v1"']] }), ["X-Quote", "X-Empty", "If-None-Match"]],
  ["JSON with every kind of value", post({ kind: "json", json: JSON.stringify({ text: signs + letters, lines: "one\ntwo\r\n\ttab", "odd key": [1, -2.5, true, false, null, {}, []], empty: "" }, null, 2) })],
  ["JSON with numbers that computers round", post({ kind: "json", json: '{"id": 90071992547409931, "same": 1, "same": 2}' })],
  ["JSON with a mistake in it", post({ kind: "json", json: '{"open": "it\'s broken", \n' })],
  ["text over several lines", post({ kind: "raw", raw: `${signs}\n\nlast line\\`, rawType: "text/plain" })],
  ["text that starts like a file name", post({ kind: "raw", raw: "@/etc/passwd", rawType: "text/plain" })],
  ["a form in the address style", post({ kind: "urlencoded", pairs: [newRow("a", signs + letters), newRow("a", "2"), newRow("empty", ""), newRow("ü b", "1+1=2")] })],
  ["form data without a file", post({ kind: "form", form: [newFormRow("name", signs), newFormRow("name", "@again"), newFormRow("empty", "")] })],
  ["form data with a file", post({ kind: "form", form: [newFormRow("title", "<cat;type=x"), { ...newFormRow("photo"), isFile: true, file: new File(["not really a cat"], "cat, 1.png") }] })],
  ["PUT", (url) => draftOf({ method: "PUT", url, json: '{"a":1}' })],
  ["PATCH", (url) => draftOf({ method: "PATCH", url, json: "[1]" })],
  ["DELETE", (url) => draftOf({ method: "DELETE", url })],
  ["OPTIONS", (url) => draftOf({ method: "OPTIONS", url })],
  ["HEAD", (url) => draftOf({ method: "HEAD", url })],
  ["POST without a body", (url) => draftOf({ method: "POST", url })],
  ["a login with odd letters", (url) => draftOf({ url, auth: { kind: "basic", user: "Zoë", password: `p'a"s$s:%x` } }), ["Authorization"]],
];

const FOREIGN: Case[] = [
  ["text in several languages", post({ kind: "raw", raw: letters, rawType: "text/plain" })],
  ["form data in several languages", post({ kind: "form", form: [newFormRow("name", letters)] })],
];

/** On Windows, curl gets its words through a code page that knows few letters. The page says so next to the code. */
function casesFor(language: LanguageId, shell: Shell): Case[] {
  if (language !== "curl" || process.platform !== "win32") return [...casesWith(letters), ...FOREIGN];
  return casesWith(shell === "windows" ? letters : "");
}

/** What the page itself sends. */
async function asThePage(request: Prepared): Promise<Seen> {
  await fetch(request.url, { method: request.method, headers: request.headers, body: toBodyInit(request.body) });
  return last!;
}

describe.each(RUNNERS)("%s", (_, language, shell, isHere, go) => {
  test.skipIf(!isHere).each(casesFor(language, shell))("sends %s like the page does", { timeout: 40_000 }, async (_name, make, headers = []) => {
    const request = ready(make(base));
    const wanted = simple(await asThePage(request), headers);
    last = null;
    const { code } = writeCode(request, { language, shell, hide: false, reading: "json" });
    const printed = await go(code);
    expect(last, `${code}\n\n${printed}`).not.toBeNull();
    const got = simple(last!, headers);
    if (wanted.type === "" && got.method !== "GET") got.type = "";
    expect(got, code).toEqual(wanted);
    if (language !== "curl") expect(printed).toMatch(/^200/);
  });

  test.skipIf(!isHere)("takes secrets from the environment", { timeout: 40_000 }, async () => {
    const secret = "s3cret.Value-42";
    const request = ready(draftOf({ method: "POST", url: `${base}/x?api_key=${secret}&q=1`, headers: [["X-Auth-Token", secret]], auth: { kind: "bearer", token: secret }, json: `{"user":"me","password":"${secret}"}` }));
    const wanted = simple(await asThePage(request), ["Authorization", "X-Auth-Token"]);
    const { code, secrets } = writeCode(request, { language, shell, hide: true, reading: "json" });
    expect(code).not.toContain(secret);
    expect(secrets).toEqual(["AUTH_TOKEN", "API_TOKEN", "API_KEY", "PASSWORD"]);
    await go(code, Object.fromEntries(secrets.map((name) => [name, secret])));
    expect(simple(last!, ["Authorization", "X-Auth-Token"]), code).toEqual(wanted);
  });
});
