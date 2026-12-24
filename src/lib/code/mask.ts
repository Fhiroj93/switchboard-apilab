import type { Pair, Prepared } from "@/lib/request/prepare";
import { cutAddress } from "@/lib/request/address";
import { hideInText, hideShapes, isSecretName } from "@/lib/request/secrets";

/** Two signs that no keyboard has. Between them stands the name of an environment variable. */
const OPEN = "\ue000";
const CLOSE = "\ue001";

export const markOf = (env: string) => OPEN + env + CLOSE;

/** A text cut into parts that are written out and parts that come from the environment. */
export type Piece = { text: string } | { env: string };

export const toPieces = (text: string): Piece[] =>
  text
    .split(/(\ue000\w+\ue001)/)
    .filter((part, i, all) => part || all.length === 1)
    .map((part) => (part.startsWith(OPEN) ? { env: part.slice(1, -1) } : { text: part }));

/** Puts the names of environment variables where the secrets were, so that the code can be shown to others. */
export function maskSecrets(request: Prepared): { request: Prepared; names: string[] } {
  const names: string[] = [];
  const mark = (name: string) => {
    const wanted = name.replace(/([a-z\d])([A-Z])/g, "$1_$2").toUpperCase().replace(/[^A-Z\d]+/g, "_").replace(/^X_|^_+|_+$/g, "").replace(/^(?=\d)/, "V") || "SECRET";
    let free = wanted;
    for (let i = 2; names.includes(free); i++) free = `${wanted}_${i}`;
    names.push(free);
    return markOf(free);
  };
  const value = ([name, content]: Pair): Pair => [name, content && isSecretName(name) ? mark(name) : hideShapes(content, mark)];

  const headers = request.headers.map(([name, content]): Pair => {
    const scheme = /^(Bearer|Basic|Token|Bot)\s+\S/i.exec(content);
    if (scheme && isSecretName(name)) return [name, `${scheme[1]} ${mark(/^authorization$/i.test(name) ? (/^basic$/i.test(scheme[1]) ? "API_LOGIN" : "API_TOKEN") : name)}`];
    return value([name, content]);
  });
  const { base, query } = cutAddress(request.url);
  const pairs = query.split("&").map((pair) => {
    const cut = pair.indexOf("=");
    return cut > 0 && cut < pair.length - 1 && isSecretName(pair.slice(0, cut)) ? `${pair.slice(0, cut)}=${mark(pair.slice(0, cut))}` : hideShapes(pair, mark);
  });
  const url = hideShapes(base, mark) + (query ? `?${pairs.join("&")}` : "");

  let { body } = request;
  if (body?.kind === "text") body = { ...body, text: hideInText(body.text, mark) };
  else if (body?.kind === "pairs") body = { ...body, pairs: body.pairs.map(value) };
  else if (body?.kind === "parts") body = { ...body, parts: body.parts.map((part) => ({ ...part, value: value([part.name, part.value])[1] })) };
  return { request: { ...request, url, headers, body }, names };
}
