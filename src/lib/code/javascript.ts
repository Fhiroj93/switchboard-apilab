import type { Prepared } from "@/lib/request/prepare";
import { toPieces } from "./mask";
import { headerValue, isUnique, jsonOf, literal, withoutHeader, type Dialect } from "./values";

const quote = (text: string) => JSON.stringify(text);
const key = (name: string) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : quote(name));

/** A text in code. Secrets come from the environment. */
const say = (text: string) =>
  toPieces(text)
    .map((piece) => ("env" in piece ? `process.env.${piece.env}` : quote(piece.text)))
    .join(" + ");
const dialect: Dialect = { key, text: say, words: ["true", "false", "null"], step: "  " };

/** How the answer is read. It depends on what came back the last time. */
export type Reading = "json" | "text" | "none";

/** The body in code, with the lines that have to stand before the call and the headers that stay. */
function writeBody(request: Prepared) {
  const { body, headers } = request;
  const before: string[] = [];
  const imports: string[] = [];
  if (!body) return { code: "", isJson: false, before, imports, headers };
  if (body.kind === "parts") {
    before.push("const form = new FormData();");
    if (body.parts.some((part) => part.file !== undefined)) imports.push('import { openAsBlob } from "node:fs";');
    for (const { name, value, file, fileName = "" } of body.parts) before.push(file === undefined ? `form.append(${quote(name)}, ${say(value)});` : `form.append(${quote(name)}, await openAsBlob(${quote(fileName)}), ${quote(fileName)});`);
    return { code: "form", isJson: false, before, imports, headers };
  }
  if (body.kind === "pairs") {
    // A list instead of an object, because a form may have the same name twice.
    const code = `new URLSearchParams([\n${body.pairs.map(([name, value]) => `    [${quote(name)}, ${say(value)}],`).join("\n")}\n  ])`;
    return { code, isJson: false, before, imports, headers: headerValue(request, "content-type") === "application/x-www-form-urlencoded" ? withoutHeader(headers, "content-type") : headers };
  }
  const json = jsonOf(request);
  return json ? { code: literal(json, 0, "  ", dialect), isJson: true, before, imports, headers } : { code: say(body.text), isJson: false, before, imports, headers };
}

/** An object is easier to read. Only headers that stand twice need a list. */
function writeHeaders(headers: Prepared["headers"]): string {
  if (isUnique(headers)) return `{\n${headers.map(([name, value]) => `    ${key(name)}: ${say(value)},`).join("\n")}\n  }`;
  return `[\n${headers.map(([name, value]) => `    [${quote(name)}, ${say(value)}],`).join("\n")}\n  ]`;
}

const blocks = (...parts: string[][]) =>
  parts
    .filter((part) => part.length)
    .map((part) => part.join("\n"))
    .join("\n\n");

export function writeFetch(request: Prepared, reading: Reading): string {
  const { code, isJson, before, imports, headers } = writeBody(request);
  const options: string[] = [];
  if (request.method !== "GET") options.push(`  method: ${quote(request.method)},`);
  if (headers.length) options.push(`  headers: ${writeHeaders(headers)},`);
  if (code) options.push(`  body: ${isJson ? `JSON.stringify(${code})` : code},`);
  const call = `const response = await fetch(${say(request.url)}${options.length ? `, {\n${options.join("\n")}\n}` : ""});`;
  const read = reading === "none" ? [] : [`console.log(await response.${reading}());`];
  return blocks(imports, before, [call, "console.log(response.status);", ...read]);
}

export function writeAxios(request: Prepared, reading: Reading): string {
  const { code, isJson, before, imports, headers } = writeBody(request);
  const options = [`  method: ${quote(request.method)},`, `  url: ${say(request.url)},`];
  // axios takes headers as an object. The same name twice is joined with a comma, which means the same.
  const joined = new Map<string, string>();
  for (const [name, value] of headers) {
    const known = [...joined.keys()].find((item) => item.toLowerCase() === name.toLowerCase());
    joined.set(known ?? name, known ? `${joined.get(known)}, ${value}` : value);
  }
  if (joined.size) options.push(`  headers: ${writeHeaders([...joined])},`);
  if (code) options.push(`  data: ${code},`);
  // axios would pack JSON text into quotes once more when it cannot read it.
  if (request.body?.kind === "text" && !isJson) options.push("  transformRequest: (data) => data,");
  // Without this line axios throws an error for 404 and the like instead of showing the answer.
  options.push("  validateStatus: () => true,");
  const read = reading === "none" ? [] : ["console.log(response.data);"];
  return blocks(['import axios from "axios";', ...imports], before, [`const response = await axios({\n${options.join("\n")}\n});`, "console.log(response.status);", ...read]);
}
