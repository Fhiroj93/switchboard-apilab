/**
 * How the page and the relay talk to each other: lines of JSON first, then the raw bytes of the body.
 * Bytes travel as they are, so nothing grows by a third as it would with Base64.
 */

const encoder = new TextEncoder();
export const toLine = (value: unknown) => encoder.encode(`${JSON.stringify(value)}\n`);

/** One line of JSON and the bytes that belong to it. */
export function pack(head: unknown, body: Uint8Array | null): Uint8Array<ArrayBuffer> {
  const line = toLine(head);
  const all = new Uint8Array(line.length + (body?.length ?? 0));
  all.set(line);
  if (body) all.set(body, line.length);
  return all;
}

/** The opposite of `pack`. Returns null when the first line is not JSON. */
export function unpack(bytes: Uint8Array): { head: unknown; body: Uint8Array } | null {
  const end = bytes.indexOf(10);
  if (end < 0) return null;
  try {
    return { head: JSON.parse(new TextDecoder().decode(bytes.subarray(0, end))) as unknown, body: bytes.subarray(end + 1) };
  } catch {
    return null;
  }
}

/**
 * Reads lines as they arrive. As soon as `isLast` says so, everything after that line is the body and is
 * returned as bytes. The body is empty when no such line comes.
 */
export async function readFrames<T>(stream: ReadableStream<Uint8Array>, onLine: (value: T) => void, isLast: (value: T) => boolean): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  const body: Uint8Array[] = [];
  let open = new Uint8Array(0);
  let inBody = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (inBody) {
      body.push(value);
      continue;
    }
    const joined = new Uint8Array(open.length + value.length);
    joined.set(open);
    joined.set(value, open.length);
    open = joined;
    for (let end = open.indexOf(10); end >= 0 && !inBody; end = open.indexOf(10)) {
      const item = JSON.parse(new TextDecoder().decode(open.subarray(0, end))) as T;
      open = open.subarray(end + 1);
      onLine(item);
      if (isLast(item)) {
        inBody = true;
        body.push(open);
      }
    }
  }
  return joinBytes(body);
}

export function joinBytes(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}
