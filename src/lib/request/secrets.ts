import { cutAddress, decodePart } from "./address";
import type { Draft, FormRow, Row } from "./types";

/** Stands where a secret was. The visitor types the secret again before the request is sent. */
export const MARK = "TYPE-AGAIN";

/** accessToken and access_token become access-token, so one rule fits all spellings. */
const words = (name: string) => name.replace(/([a-z\d])([A-Z])/g, "$1-$2").replace(/[\s_.[\]]+/g, "-").toLowerCase();

/** "pin" is a secret, but a "pincode" is where somebody lives in India. */
const SECRET_NAME = /(?:^|-)(?:authorization|auth|cookies?|token|jwt|secret|pass(?:word|wd|phrase|code)?|pwd|pin(?!-?code)|otp|cvv|cvc|credentials?|signature|sig|session-?(?:id|key|token)|csrf|xsrf|bearer)(?:-|$)|(?:token|secret|password)$|(?:^|-)(?:api|access|auth|app|client|subscription|service|account|functions|secret|consumer|master|admin|license|private|signing|encryption)-?key(?:-|$)|^key$/;

/** Lists of them. "max_tokens" is only a number that many AI services want. */
const SECRET_LIST = /^(?:(?:access|refresh|auth|api)-)?tokens$|(?:^|-)(?:secrets|passwords|(?:api|access|private)-?keys)$/;

/** Whether a header, query name or field usually holds something that nobody else should see. */
export function isSecretName(name: string): boolean {
  const plain = words(name.trim());
  return SECRET_NAME.test(plain) || SECRET_LIST.test(plain);
}

/** Keys and tokens with a well-known look, wherever they stand. */
const SECRET_SHAPES = [
  /\beyJ[\w-]{8,}\.[\w-]{8,}(?:\.[\w-]*)?/g,
  /\b(?:sk|pk|rk)[-_](?:live|test|proj|ant|or)?[-_]?[\w-]{16,}/g,
  /\bgh[pousr]_\w{20,}|\bgithub_pat_\w{20,}|\bglpat-[\w-]{16,}/g,
  /\bxox[a-z]-[\w-]{10,}/g,
  /\bAIza[\w-]{30,}/g,
  /\b(?:AKIA|ASIA)[A-Z\d]{16}\b/g,
  /\bya29\.[\w-]{20,}/g,
  /(?<=\/bot)\d{6,}:[\w-]{25,}/g,
  /(?<=hooks\.slack\.com\/(?:services|workflows)\/)[\w/-]{20,}/g,
  /(?<=discord(?:app)?\.com\/api\/webhooks\/)[\w/-]{20,}/g,
];

/** Decides what stands in the place of a secret. It gets the name of the field, or "" when only the look gave it away. */
export type Mark = (name: string) => string;
const mark: Mark = () => MARK;

/** Hides everything that looks like a key, whatever its name is. */
export const hideShapes = (text: string, by: Mark = mark) => SECRET_SHAPES.reduce((result, shape) => result.replace(shape, () => by("")), text);

/** Hides secret values inside a body. Works on the text itself, so it also helps when the JSON is broken. */
export function hideInText(text: string, by: Mark = mark): string {
  const json = text.replace(/("(?:[^"\\]|\\.)*")(\s*:\s*)("(?:[^"\\]|\\.)*"|-?\d[\d.eE+-]*|\[[^[\]{}]+\])/g, (whole, key: string, colon: string, value: string) => {
    const name = key.slice(1, -1);
    if (!isSecretName(name)) return whole;
    return `${key}${colon}${value.startsWith("[") ? `["${by(name)}"]` : `"${by(name)}"`}`;
  });
  const xml = json.replace(/<([\w:.-]+)([^<>]*)>([^<>]+)(?=<\/\1>)/g, (whole, tag: string, more: string) => (isSecretName(tag.replace(/^.*:/, "")) ? `<${tag}${more}>${by(tag)}` : whole));
  const form = xml.replace(/(^|&)([\w.%[\]-]+)=([^&\s]+)/g, (whole, start: string, name: string) => (isSecretName(decodePart(name)) ? `${start}${name}=${by(name)}` : whole));
  return hideShapes(form, by);
}

const hideValue = (name: string, value: string) => (value && isSecretName(name) ? MARK : hideShapes(value));

/** "Bearer abc" keeps its first word, so it is clear what belongs there. */
function hideHeader({ name, value }: Row): string {
  const scheme = /^(Bearer|Basic|Token|Bot|Digest|ApiKey)\s+\S/i.exec(value);
  return isSecretName(name) && scheme ? `${scheme[1]} ${MARK}` : hideValue(name, value);
}

export function hideInAddress(url: string): string {
  const { base, query, hash } = cutAddress(url);
  const safeBase = hideShapes(base.replace(/^([a-z][a-z\d+.-]*:\/\/)?[^/@]+@/i, (_, scheme = "") => `${scheme}`));
  const pairs = query.split("&").map((pair) => {
    const cut = pair.indexOf("=");
    return cut > 0 && cut < pair.length - 1 && isSecretName(decodePart(pair.slice(0, cut))) ? `${pair.slice(0, cut)}=${MARK}` : hideShapes(pair);
  });
  // The part after # never travels to the server, but some login pages put tokens there.
  return safeBase + (query ? `?${pairs.join("&")}` : "") + (/token|key|secret/i.test(hash) ? "" : hash);
}

/** A copy that can be saved or shared: no keys, tokens, passwords, cookies or files in it. */
export function hideSecrets(draft: Draft): Draft {
  const { auth, body } = draft;
  const row = <T extends Row>(item: T): T => ({ ...item, raw: undefined, value: hideValue(item.name, item.value) });
  return {
    ...draft,
    url: hideInAddress(draft.url),
    query: draft.query.filter((item) => !item.on).map(row),
    headers: draft.headers.map((item) => ({ ...item, value: hideHeader(item) })),
    auth: { ...auth, token: auth.token && MARK, password: auth.password && MARK, keyValue: auth.keyValue && MARK },
    body: { ...body, json: hideInText(body.json), raw: hideInText(body.raw), pairs: body.pairs.map(row), form: body.form.map((item): FormRow => ({ ...row(item), file: null })) },
  };
}

/** Where a secret still has to be typed again before this request can work. */
export function missingSecrets(draft: Draft): ("address" | "headers" | "auth" | "body")[] {
  const { auth, body } = draft;
  const has = (text: string) => text.includes(MARK);
  const inAuth = (auth.kind === "bearer" && has(auth.token)) || (auth.kind === "basic" && has(auth.password)) || (auth.kind === "key" && has(auth.keyValue));
  const inBody = { none: false, json: has(body.json), raw: has(body.raw), form: body.form.some((item) => item.on && has(item.value)), urlencoded: body.pairs.some((item) => item.on && has(item.value)) }[body.kind];
  return [
    ...(has(draft.url) ? (["address"] as const) : []),
    ...(draft.headers.some((item) => item.on && has(item.value)) ? (["headers"] as const) : []),
    ...(inAuth ? (["auth"] as const) : []),
    ...(inBody ? (["body"] as const) : []),
  ];
}
