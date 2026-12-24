import { beforeEach, describe, expect, test, vi } from "vitest";
import { callLine, callStore, hangUp } from "@/lib/app/calls";
import { flapWords, SMALL_FLAPS } from "@/lib/app/flap-words";
import { draftStore, edit, editQuery, editUrl, lineOf, noticeStore, pickLine, tabStore, takeCommand } from "@/lib/app/desk";
import { forgetAll, historyStore, loadHistory, packForHistory, remember, reopen } from "@/lib/app/history";
import { judge, lessonStore, loadLessons, openLesson } from "@/lib/app/lessons";
import { writeSent } from "@/lib/call/sent";
import { FAILURE_KINDS } from "@/lib/call/types";
import { angleOf, clockwise, DIGITS, follow, fullTurn, hasDialled, pointAt } from "@/lib/dial/turn";
import { NO_AUTH, newRow } from "@/lib/request/types";
import { draftOf, ready } from "./helpers";

const saved = new Map<string, string>();
beforeEach(() => {
  saved.clear();
  vi.stubGlobal("localStorage", { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value), removeItem: (key: string) => void saved.delete(key) });
  forgetAll();
  pickLine("books");
});

const callOf = (draft = draftOf({ url: "https://a.b" }), id = 1) => ({ id, line: "own", route: draft.route, request: ready(draft), at: 1_700_000_000_000 });

describe("the desk", () => {
  test("knows which line a request belongs to, whatever its query is", () => {
    expect(lineOf({ method: "GET", url: "/api/practice/books?limit=5" })).toBe("books");
    expect(lineOf({ method: "POST", url: "/api/practice/books" })).toBe("new-book");
    expect(lineOf({ method: "GET", url: "/api/practice/books/7" })).toBe("own");
    expect(lineOf({ method: "GET", url: " https://api.open-meteo.com/v1/forecast?latitude=1" })).toBe("weather");
  });

  test("keeps the own request while lines are tried out", () => {
    editUrl("https://my.api/x");
    edit({ method: "PATCH" });
    pickLine("members");
    pickLine("slow");
    pickLine("own");
    expect(draftStore.read()).toMatchObject({ method: "PATCH", url: "https://my.api/x" });
  });

  test("address and query table always say the same", () => {
    editUrl("/x?a=1&b=2");
    editQuery(draftStore.read().query.map((row) => (row.name === "a" ? { ...row, on: false } : { ...row, value: "3 4", raw: undefined })));
    expect(draftStore.read().url).toBe("/x?b=3%204");
    expect(draftStore.read().query.map(({ name, on }) => [name, on])).toEqual([["a", false], ["b", true]]);
  });

  test("a cURL command opens the tab that matters, a broken one stays where it is", () => {
    takeCommand(`curl https://a.b -d '{"a":1}' -H 'content-type: application/json'`);
    expect(tabStore.read()).toBe("body");
    expect(noticeStore.read()?.tone).toBe("plain");
    takeCommand("curl 'https://a.b");
    expect(draftStore.read().url).toBe("curl 'https://a.b");
    expect(noticeStore.read()).toMatchObject({ tone: "problem", text: expect.stringMatching(/never closed/) });
  });
});

test("the line that was clicked last wins", async () => {
  vi.stubGlobal("location", { origin: "https://switchboard.example", protocol: "https:" });
  vi.stubGlobal("fetch", (_: string, { signal }: RequestInit) => new Promise((_done, fail) => signal!.addEventListener("abort", () => fail(signal!.reason as Error))));
  void callLine("slow");
  await vi.waitFor(() => expect(callStore.read()).toMatchObject({ phase: "calling", call: { line: "slow" } }));
  void callLine("members");
  void callLine("busy");
  await vi.waitFor(() => expect(callStore.read()).toMatchObject({ phase: "calling", call: { line: "busy" } }));
  expect(lineOf(draftStore.read())).toBe("busy");
  hangUp();
  await vi.waitFor(() => expect(callStore.read()).toMatchObject({ phase: "failed", failure: { kind: "stopped" } }));
  expect(historyStore.read()).toEqual([]);
});

describe("the history", () => {
  const secret = "very-secret-value";
  const draft = draftOf({ method: "POST", url: `https://a.b/x?api_key=${secret}&q=tea`, json: `{"password":"${secret}","tea":"masala"}` }, { auth: { ...NO_AUTH, kind: "bearer", token: secret }, headers: [newRow("Cookie", secret), newRow("X-Trace", "7")] });

  test("never holds a secret, survives a new visit and opens again", () => {
    remember(draft, callOf(draft), { status: 200, ms: 12, size: 3 });
    const text = saved.get("switchboard.history")!;
    expect(text).not.toContain(secret);
    expect(text).toMatch(/masala.*X-Trace|X-Trace.*masala/);
    historyStore.write([]);
    loadHistory();
    expect(historyStore.read()).toHaveLength(1);
    reopen(historyStore.read()[0]);
    expect(draftStore.read()).toMatchObject({ method: "POST", auth: { kind: "bearer", token: "TYPE-AGAIN" } });
    expect(noticeStore.read()?.text).toMatch(/never keeps secrets/);
  });

  test("holds 60 calls, leaves out huge bodies and ignores what is broken", () => {
    for (let i = 0; i < 70; i++) remember(draft, callOf(draft, i), { status: 200, ms: 1, size: 1 });
    expect(historyStore.read()).toHaveLength(60);
    expect(JSON.stringify(packForHistory(draftOf({ method: "POST", url: "https://a.b", json: `"${"x".repeat(20_000)}"` }))).length).toBeLessThan(200);
    for (const broken of ["{", "7", '[1,null,{"id":"x"}]', '[{"id":"x","at":1,"status":200,"ms":1,"size":1,"call":{"m":"HACK","u":"x"}}]']) {
      saved.set("switchboard.history", broken);
      historyStore.write([]);
      loadHistory();
      expect(historyStore.read(), broken).toEqual([]);
    }
  });
});

test("a lesson moves on with the right call and gives a hint for a wrong one", () => {
  openLesson("first-call");
  judge(ready(draftOf({ url: "/api/practice/nowhere" })), 404);
  expect(lessonStore.read()).toMatchObject({ step: 0, hint: expect.any(String) });
  judge(ready(draftOf({ url: "/api/practice/books/1" })), 200);
  expect(lessonStore.read()).toMatchObject({ step: 1, hint: null, done: [] });
  judge(ready(draftOf({ url: "/api/practice/books/7" })), 200);
  expect(lessonStore.read()).toMatchObject({ step: 2, done: ["first-call"] });
  // The finished lesson stays open, and further calls do no harm.
  judge(ready(draftOf({ url: "/api/practice/books/7" })), 200);
  expect(lessonStore.read().step).toBe(2);
  lessonStore.write({ id: null, step: 0, hint: null, done: [] });
  loadLessons();
  expect(lessonStore.read().done).toEqual(["first-call"]);
});

test("what was sent is shown like it travels, with secrets covered", () => {
  const sent = writeSent(ready(draftOf({ method: "POST", url: "https://a.b/x?token=abcdefgh&q=1", json: '{"a":1}' }, { auth: { ...NO_AUTH, kind: "bearer", token: "abcdefghijkl" } })), "direct");
  expect(sent).toBe("POST /x?token=(covered)&q=1 HTTP/1.1\nHost: a.b\nAuthorization: Bearer abcd… (12 letters, covered)\nContent-Type: application/json\n\n{\"a\":1}");
});

describe("the flaps", () => {
  test("have room for every ending", () => {
    const call = callOf();
    for (const kind of FAILURE_KINDS) {
      const [big, small] = flapWords({ phase: "failed", call, failure: { kind, title: "", message: "", canRelay: false } });
      expect(big).toBe("---");
      expect(small.length).toBeLessThanOrEqual(SMALL_FLAPS);
    }
  });
});

describe("the dial", () => {
  test("has ten holes that turn to the hook, 0 furthest", () => {
    expect(DIGITS.map(fullTurn)).toEqual([60, 90, 120, 150, 180, 210, 240, 270, 300, 330]);
    expect(pointAt(angleOf(4), 10)).toEqual({ x: -5.736, y: -8.192 });
  });
  test("follows the finger with the clock only, and not past the hook", () => {
    expect(clockwise(10, 350)).toBe(20);
    expect(clockwise(350, 10)).toBe(-20);
    expect(follow(50, 30, 1)).toBe(60);
    expect(follow(5, -30, 1)).toBe(0);
    expect(hasDialled(52, 1)).toBe(true);
    expect(hasDialled(45, 1)).toBe(false);
  });
});
