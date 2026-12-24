import { describe, expect, test } from "vitest";
import { readAnswer } from "@/lib/call/kind";
import { explainStatus, flapText, STATUS_CODES } from "@/data/status-codes";
import { highlight } from "@/lib/text/highlight";

const read = (body: string | number[], type = "") => readAnswer(typeof body === "string" ? new TextEncoder().encode(body) : new Uint8Array(body), type ? [["Content-Type", type]] : []);

describe("what an answer is", () => {
  test("believes the content more than its label", () => {
    expect(read('{"a":1}', "application/json")).toMatchObject({ kind: "json", note: undefined });
    expect(read('{"a":1}', "text/plain")).toMatchObject({ kind: "json", note: expect.stringMatching(/header says text\/plain/) });
    expect(read("[not json", "text/plain").kind).toBe("text");
    expect(read("<!doctype html><title>Oops</title>", "application/json")).toMatchObject({ kind: "html", note: expect.stringMatching(/web page/) });
    expect(read("<rss></rss>", "application/rss+xml").kind).toBe("xml");
    expect(read("a,b\n1,2", "text/csv; charset=utf-8")).toMatchObject({ kind: "text", ending: "csv" });
    expect(read("").kind).toBe("empty");
  });

  test("knows pictures and files by their first bytes", () => {
    expect(read([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10], "text/html")).toMatchObject({ kind: "image", type: "image/png" });
    expect(read([0x25, 0x50, 0x44, 0x46, 45], "application/pdf")).toMatchObject({ kind: "binary", name: "PDF" });
    expect(read([1, 0, 2, 0, 3])).toMatchObject({ kind: "binary", ending: "bin" });
    // A drawing can hold scripts, so it stays text.
    expect(read("<svg onload='x()'></svg>", "image/svg+xml").kind).toBe("xml");
  });

  test("reads other alphabets, and a wrong name for one does no harm", () => {
    expect(read([0xe9], "text/plain; charset=iso-8859-1").text).toBe("é");
    expect(read("é", "text/plain; charset=klingon").text).toBe("é");
  });
});

describe("status codes", () => {
  test("every code can be explained, also one that nobody planned", () => {
    expect(explainStatus(404).name).toBe("Not Found");
    for (const code of [299, 444, 599, 700]) expect(explainStatus(code).says.length, String(code)).toBeGreaterThan(10);
    for (const { code } of STATUS_CODES) expect(flapText(code), String(code)).toMatch(/^[A-Z0-9 '·-]{1,22}$/);
  });
});

test("colouring never changes or loses a letter", () => {
  const lines = ['{"a\\"b": "c", "n": -1.5e3, "t": true}', "curl 'it'\\''s' \\", "<a href=\"x\">&amp;</a>", "const x = `y`; // no", "# python 'x'", "HTTP/1.1 200 OK", "", "   "];
  for (const line of lines) for (const language of ["json", "xml", "typescript", "python", "shell", "http", "text"] as const) expect(highlight(line, language).map(([text]) => text).join("")).toBe(line);
});
