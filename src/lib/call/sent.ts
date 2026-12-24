import type { Prepared } from "@/lib/request/prepare";
import { hideInAddress, isSecretName, MARK } from "@/lib/request/secrets";
import type { Route } from "@/lib/request/types";
import { isBrowserOnly } from "@/lib/request/prepare";

/** Shows the start of a secret, so it can be recognised but not copied from a picture of the screen. */
const cover = (value: string) => {
  const [, scheme = "", secret] = /^((?:Bearer|Basic)\s+)?(.*)$/i.exec(value)!;
  return `${scheme}${secret.slice(0, 4)}… (${secret.length} letters, covered)`;
};

/** The request as the message that travels: first line, headers, an empty line, the body. */
export function writeSent(request: Prepared, route: Route): string {
  const url = new URL(hideInAddress(request.url));
  const headers = request.headers.filter(([name]) => route === "relay" || !isBrowserOnly(name)).map(([name, value]) => `${name}: ${isSecretName(name) ? cover(value) : value}`);
  const { body } = request;
  const text = !body
    ? ""
    : body.kind === "text"
      ? body.text
      : body.kind === "pairs"
        ? new URLSearchParams(body.pairs).toString()
        : body.parts.map((part) => `[part "${part.name}"] ${part.file ? `file ${part.fileName}, ${part.file.size} bytes` : part.value}`).join("\n");
  const target = `${url.pathname}${url.search}`.replaceAll(MARK, "(covered)");
  return [`${request.method} ${target} HTTP/1.1`, `Host: ${url.host}`, ...headers, ...(text ? ["", text] : [])].join("\n");
}
