/** Answers of the practice API: always JSON, always open for every web page, never kept by a cache. */

const COMMON = {
  "access-control-allow-origin": "*",
  "access-control-expose-headers": "*",
  "timing-allow-origin": "*",
  "cache-control": "no-store",
};

export type Extra = Record<string, string>;

export const reply = (body: unknown, status = 200, headers: Extra = {}) =>
  new Response(`${JSON.stringify(body, null, 2)}\n`, { status, headers: { ...COMMON, "content-type": "application/json; charset=utf-8", ...headers } });

export const empty = (status: number, headers: Extra = {}) => new Response(null, { status, headers: { ...COMMON, ...headers } });

/** Every error has the same shape: a short name for programs and a sentence for people. */
export const problem = (status: number, error: string, message: string, more: Record<string, unknown> = {}, headers: Extra = {}) => reply({ error, message, ...more }, status, headers);

const LONGEST = 64 * 1024;

/** Reads a small body, or returns the answer that refuses it. */
export async function readBody(request: Request): Promise<{ bytes: Uint8Array<ArrayBuffer> } | { refusal: Response }> {
  const tooBig = () => ({ refusal: problem(413, "too_large", "The practice API reads up to 64 KB.") });
  if (Number(request.headers.get("content-length") ?? 0) > LONGEST) return tooBig();
  const parts: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    for await (const part of request.body as unknown as AsyncIterable<Uint8Array>) {
      size += part.length;
      if (size > LONGEST) return tooBig();
      parts.push(part);
    }
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return { bytes };
}
