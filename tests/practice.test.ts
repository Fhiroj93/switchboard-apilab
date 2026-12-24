import { describe, expect, test } from "vitest";
import { LESSONS } from "@/data/lessons";
import { LINES } from "@/data/lines";
import { makeDraft } from "@/lib/request/draft";
import type { LessonCall } from "@/lib/lessons/types";
import { respond } from "@/lib/practice/respond";
import { ORIGIN, ready } from "./helpers";

let visitor = 0;
const call = async (method: string, path: string, { body, headers = {}, who = `v${++visitor}` }: { body?: BodyInit; headers?: Record<string, string>; who?: string } = {}) => {
  const url = new URL(`/api/practice${path}`, ORIGIN);
  const response = await respond(new Request(url, { method, headers, body }), url.pathname.split("/").slice(3).map(decodeURIComponent).filter(Boolean), who);
  const text = await response.text();
  return { status: response.status, headers: response.headers, text, json: text ? (JSON.parse(text) as Record<string, unknown>) : null };
};
const json = (value: unknown) => ({ body: typeof value === "string" ? value : JSON.stringify(value), headers: { "content-type": "application/json" } });

describe("the library", () => {
  test("filters, sorts and cuts the list into pages", async () => {
    const first = await call("GET", "/books?genre=mystery&limit=2&sort=-year");
    expect(first.json).toMatchObject({ total: 3, page: 1, next: "/api/practice/books?genre=mystery&limit=2&sort=-year&page=2" });
    expect((first.json!.books as { year: number }[]).map((book) => book.year)).toEqual([2022, 2019]);
    expect(first.headers.get("link")).toContain('rel="next"');
    expect((await call("GET", "/books?genre=mystery&limit=2&page=2")).json).toMatchObject({ next: null, books: [{ id: 7 }] });
    expect((await call("GET", "/books?limit=many")).json).toMatchObject({ error: "bad_query" });
  });

  test("one book, no book, and something that is no number", async () => {
    expect((await call("GET", "/books/7")).json).toMatchObject({ id: 7, title: "The Operator Never Hangs Up" });
    expect((await call("GET", "/books/99")).status).toBe(404);
    expect((await call("GET", "/books/abc")).status).toBe(400);
    expect((await call("GET", "/books/7/pages")).status).toBe(404);
  });

  test("adding a book checks the type, the JSON and every field", async () => {
    const book = { title: "T", author: "A", year: 2026 };
    const good = await call("POST", "/books", json(book));
    expect(good).toMatchObject({ status: 201, json: { id: 13, ...book, genre: "unsorted" } });
    expect(good.headers.get("location")).toBe("/api/practice/books/13");
    expect((await call("POST", "/books", { body: JSON.stringify(book) })).status).toBe(415);
    expect((await call("POST", "/books", json('{\n  "title": "T"\n  "year": 1\n}'))).json).toMatchObject({ error: "bad_json", line: 3, column: 3, message: "A comma is missing before this." });
    expect((await call("POST", "/books", json(""))).json).toMatchObject({ error: "empty_body" });
    expect((await call("POST", "/books", json([])))).toMatchObject({ status: 422 });
    expect((await call("POST", "/books", json({ title: "", year: "2026" }))).json).toMatchObject({ message: "3 fields need a change.", fields: { author: expect.stringMatching(/^Missing/), year: expect.stringMatching(/without quotes/) } });
    expect((await call("POST", "/books", json({ ...book, title: "x".repeat(70_000) }))).status).toBe(413);
  });

  test("PUT needs everything, PATCH one field, DELETE nothing, and none of it is kept", async () => {
    expect((await call("PUT", "/books/3", json({ available: true }))).json).toMatchObject({ error: "invalid", hint: expect.stringMatching(/PATCH/) });
    expect((await call("PATCH", "/books/3", json({ available: true }))).json).toMatchObject({ id: 3, title: "How Bridges Sleep", available: true });
    expect((await call("PATCH", "/books/3", json({ colour: "red" }))).status).toBe(422);
    expect(await call("DELETE", "/books/3")).toMatchObject({ status: 204, text: "" });
    expect((await call("GET", "/books/3")).json).toMatchObject({ available: false });
    const wrong = await call("POST", "/books/3");
    expect(wrong.status).toBe(405);
    expect(wrong.headers.get("allow")).toContain("PATCH");
  });
});

describe("the other lines", () => {
  test("echo shows what arrived, but nothing that the network added", async () => {
    const { json: seen } = await call("POST", "/echo?a=1&a=2", { ...json({ x: 1 }), headers: { "content-type": "application/json", "x-mine": "1", cookie: "sid=1", "x-forwarded-for": "1.2.3.4", "x-vercel-id": "x" } });
    expect(seen).toMatchObject({ method: "POST", query: { a: ["1", "2"] }, headers: { "x-mine": "1" }, body: '{"x":1}', json: { x: 1 } });
    expect(JSON.stringify(seen)).not.toMatch(/1\.2\.3\.4|sid=1|vercel/);
    const form = new FormData();
    form.append("name", "é");
    form.append("photo", new File(["12345"], "cat.png", { type: "image/png" }));
    expect((await call("POST", "/echo", { body: form })).json).toMatchObject({ form: { name: "é", photo: { file: "cat.png", bytes: 5 } } });
    const nothing = (await call("GET", "/headers", { headers: { "x-mine": "1" } })).json;
    expect(nothing).toEqual({ headers: { "x-mine": "1" } });
  });

  test("every status that has a body gets one", async () => {
    expect(await call("GET", "/status/418")).toMatchObject({ status: 418, json: { name: "I'm a teapot" } });
    expect(await call("GET", "/status/204")).toMatchObject({ status: 204, text: "" });
    expect((await call("GET", "/status/429")).headers.get("retry-after")).toBe("5");
    for (const code of ["99", "101", "600", "abc"]) expect((await call("GET", `/status/${code}`)).status, code).toBe(400);
  });

  test("three doors that open for the right key only", async () => {
    const auth = (path: string, value: string) => call("GET", path, { headers: { authorization: value } });
    expect((await call("GET", "/auth/bearer")).headers.get("www-authenticate")).toMatch(/^Bearer/);
    expect((await auth("/auth/bearer", "Bearer practice-token")).status).toBe(200);
    expect((await auth("/auth/bearer", "Bearer guest-token")).status).toBe(403);
    expect((await auth("/auth/bearer", "Bearer nope")).status).toBe(401);
    expect((await auth("/auth/basic", `Basic ${btoa("reader:open-sesame")}`)).status).toBe(200);
    expect((await auth("/auth/basic", "Basic %%%")).status).toBe(401);
    expect((await call("GET", "/auth/key?api_key=practice-key")).json).toMatchObject({ sentIn: "query" });
    expect((await call("GET", "/auth/key", { headers: { "x-api-key": "practice-key" } })).json).toMatchObject({ sentIn: "header" });
  });

  test("the busy line takes three calls from each visitor", async () => {
    const statuses = [];
    for (let i = 0; i < 4; i++) statuses.push((await call("GET", "/limited", { who: "busy" })).status);
    expect(statuses).toEqual([200, 200, 200, 429]);
    expect((await call("GET", "/limited", { who: "other" })).status).toBe(200);
  });

  test("HEAD and OPTIONS work everywhere, and any web page may call", async () => {
    const head = await call("HEAD", "/books");
    expect(head).toMatchObject({ status: 200, text: "" });
    expect(head.headers.get("x-total-count")).toBe("12");
    const options = await call("OPTIONS", "/books/3", { headers: { "access-control-request-headers": "x-a" } });
    expect(options.status).toBe(204);
    expect(Object.fromEntries(options.headers)).toMatchObject({ "access-control-allow-origin": "*", "access-control-allow-headers": "x-a", allow: "GET, HEAD, PUT, PATCH, DELETE, OPTIONS" });
    expect((await call("GET", "/nowhere")).json).toMatchObject({ error: "not_found" });
    expect((await call("GET", "")).json).toMatchObject({ name: "Switchboard practice API" });
  });

  test("a program that runs wild is stopped", async () => {
    let last = 0;
    for (let i = 0; i < 121; i++) last = (await call("GET", "/books/1", { who: "wild" })).status;
    expect(last).toBe(429);
  });
});

describe("the board and the lessons", () => {
  const expected: Record<string, number> = { books: 200, "new-book": 201, members: 401, "wrong-number": 404, busy: 200 };
  test.each(LINES.filter((line) => expected[line.id]))("the line $label answers as its name says", async ({ id, preset }) => {
    const { method, url, headers, body } = ready(makeDraft(preset));
    expect((await call(method, url.split("/api/practice")[1], { headers: Object.fromEntries(headers), body: body?.kind === "text" ? body.text : undefined })).status).toBe(expected[id]);
  });

  /** What a learner sends who does everything right, step by step. */
  const RIGHT: Record<string, [method: string, path: string, more?: { body?: string; headers?: Record<string, string> }][]> = {
    "first-call": [["GET", "/books/1"], ["GET", "/books/7"]],
    "ask-for-less": [["GET", "/books?limit=2"], ["GET", "/books?limit=2&genre=poetry"]],
    "send-something": [["POST", "/books", json({ title: "Tea at Midnight" })], ["POST", "/books", json({ title: "Tea", author: "Me", year: 2026 })]],
    "who-are-you": [["GET", "/auth/bearer"], ["GET", "/auth/bearer", { headers: { authorization: "Bearer practice-token" } }], ["GET", "/auth/bearer", { headers: { authorization: "Bearer guest-token" } }]],
    "change-and-remove": [["PATCH", "/books/3", json({ available: true })], ["PUT", "/books/3", json({ available: true })], ["DELETE", "/books/3"]],
    "bad-line": [["GET", "/delay/0"], ["GET", "/status/500"], ["GET", "/limited"]],
  };

  test.each(LESSONS)("lesson: $title", async ({ id, steps, start }) => {
    const seen = async ([method, path, more = {}]: (typeof RIGHT)[string][number], who?: string): Promise<LessonCall> => ({ method, url: new URL(`/api/practice${path}`, ORIGIN), headers: Object.entries(more.headers ?? {}), body: more.body ?? "", status: (await call(method, path, { ...more, who })).status });
    const right = RIGHT[id];
    expect(right).toHaveLength(steps.length);
    for (const [i, step] of steps.entries()) {
      const isBusy = right[i][1] === "/limited";
      if (isBusy) for (let turn = 0; turn < 3; turn++) expect(step.check(await seen(right[i], "learner"))).toMatch(/Once more/);
      expect(step.check(await seen(right[i], isBusy ? "learner" : undefined)), step.task).toBe(true);
      // Doing something else gets a hint, never a pass.
      expect(typeof step.check(await seen(["GET", "/nowhere"])), step.task).toBe("string");
    }
    // The request that is ready when the lesson opens belongs to its first step.
    const first = ready(makeDraft(start));
    expect(first.method).toBe(right[0][0]);
  });
});
