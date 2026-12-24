import type { Pair, Prepared } from "@/lib/request/prepare";
import type { Reading } from "./javascript";
import { toPieces } from "./mask";
import { headerValue, jsonOf, literal, withoutHeader, type Dialect } from "./values";

/** Text in quotes looks the same in JSON and in Python. */
const quote = (text: string) => JSON.stringify(text);
const KNOWN = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

const say = (text: string) =>
  toPieces(text)
    .map((piece) => ("env" in piece ? `os.environ["${piece.env}"]` : quote(piece.text)))
    .join(" + ");
const dialect: Dialect = { key: quote, text: say, words: ["True", "False", "None"], step: "    " };

const joinTwice = (pairs: readonly Pair[]): Pair[] => {
  const result = new Map<string, Pair>();
  for (const [name, value] of pairs) {
    const before = result.get(name.toLowerCase());
    result.set(name.toLowerCase(), before ? [before[0], `${before[1]}, ${value}`] : [name, value]);
  }
  return [...result.values()];
};

export function writePython(request: Prepared, reading: Reading): string {
  const { method, body } = request;
  let { headers } = request;
  const options: string[] = [];
  const tuples = (pairs: readonly Pair[]) => `[\n${pairs.map(([name, value]) => `        (${quote(name)}, ${say(value)}),`).join("\n")}\n    ]`;

  if (body?.kind === "text") {
    const json = jsonOf(request);
    if (json) {
      // json= sets this header as well.
      if (headerValue(request, "content-type") === "application/json") headers = withoutHeader(headers, "content-type");
      options.push(`json=${literal(json, 0, "    ", dialect)}`);
    } else options.push(toPieces(body.text).length > 1 ? `data=(${say(body.text)}).encode()` : `data=${say(body.text)}.encode()`);
  }
  if (body?.kind === "pairs") {
    if (headerValue(request, "content-type") === "application/x-www-form-urlencoded") headers = withoutHeader(headers, "content-type");
    options.push(`data=${tuples(body.pairs)}`);
  }
  if (body?.kind === "parts") {
    // Text fields are written as (None, text). With data= alone, requests would not send form data.
    options.push(`files=[\n${body.parts.map(({ name, value, file, fileName = "" }) => `        (${quote(name)}, ${file === undefined ? `(None, ${say(value)})` : `open(${quote(fileName)}, "rb")`}),`).join("\n")}\n    ]`);
  }
  if (headers.length) options.unshift(`headers={\n${joinTwice(headers).map(([name, value]) => `        ${quote(name)}: ${say(value)},`).join("\n")}\n    }`);
  if (method === "HEAD") options.push("allow_redirects=True");
  // Without a limit, requests waits for ever when the server does not answer.
  options.push("timeout=30");

  const call = KNOWN.has(method) ? `requests.${method.toLowerCase()}(` : `requests.request(\n    ${quote(method)},`;
  const code = `response = ${call}\n    ${[say(request.url), ...options].join(",\n    ")},\n)`;
  const read = reading === "none" ? [] : [`print(response.${reading === "json" ? "json()" : "text"})`];
  return `${code.includes("os.environ[") ? "import os\n\n" : ""}import requests\n\n${[code, "print(response.status_code)", ...read].join("\n")}`;
}
