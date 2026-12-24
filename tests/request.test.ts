import { describe, expect, test } from "vitest";
import { addressFromRows, isLocalHost, readQuery, resolveAddress, rowsFromAddress } from "@/lib/request/address";
import { packDraft, unpackDraft } from "@/lib/request/draft";
import { isBrowserOnly, prepare, toBasic } from "@/lib/request/prepare";
import { hideInAddress, hideInText, hideSecrets, isSecretName, MARK, missingSecrets } from "@/lib/request/secrets";
import { fromLink, toLink } from "@/lib/request/share";
import { newFormRow, newRow, NO_AUTH, NO_BODY } from "@/lib/request/types";
import { draftOf, ORIGIN, ready } from "./helpers";

describe("address and query table", () => {
  test("reads names that repeat, empty values and odd encoding", () => {
    expect(readQuery("a=1&a=2&b=&c&d=a%20b+c&e=100%")).toEqual([
      { raw: "a=1", name: "a", value: "1" },
      { raw: "a=2", name: "a", value: "2" },
      { raw: "b=", name: "b", value: "" },
      { raw: "c", name: "c", value: "" },
      { raw: "d=a%20b+c", name: "d", value: "a b c" },
      { raw: "e=100%", name: "e", value: "100%" },
    ]);
  });

  test("the table and the address follow each other without changing what nobody touched", () => {
    const url = "https://a.b/x?q=a+b&n=%31&empty#top";
    const rows = rowsFromAddress(url, []);
    expect(addressFromRows(url, rows)).toBe(url);
    const edited = rows.map((row, i) => (i === 1 ? { ...row, value: "é & ü", raw: undefined } : row));
    expect(addressFromRows(url, edited)).toBe("https://a.b/x?q=a+b&n=%C3%A9%20%26%20%C3%BC&empty#top");
    expect(addressFromRows(url, [])).toBe("https://a.b/x#top");
  });

  test("lines that are off stay in the table, and the others keep their identity", () => {
    const rows = [newRow("a", "1"), newRow("off", "x", false), newRow("b", "2")];
    const after = rowsFromAddress("https://a.b?a=1&b=3&c=4", rows);
    expect(after.map(({ name, value, on }) => [name, value, on])).toEqual([["a", "1", true], ["off", "x", false], ["b", "3", true], ["c", "4", true]]);
    expect(after.slice(0, 3).map((row) => row.id)).toEqual(rows.map((row) => row.id));
  });

  test.each([
    ["api.example.com/x", "https://api.example.com/x"],
    ["localhost:3000/x", "http://localhost:3000/x"],
    ["192.168.0.4", "http://192.168.0.4/"],
    ["/api/practice/books", `${ORIGIN}/api/practice/books`],
    [" https://a.b/ü?q=日本#x ", "https://a.b/%C3%BC?q=%E6%97%A5%E6%9C%AC"],
  ])("completes %s", (typed, full) => expect(resolveAddress(typed, ORIGIN).value?.href).toBe(full));

  test.each(["", "books", "ftp://a.b", "ws://a.b", "https://", "https://a b.c/"])("explains %j", (typed) => expect(resolveAddress(typed, ORIGIN).trouble?.message).toBeTruthy());

  test("knows which machines only the visitor can reach", () => {
    for (const host of ["localhost", "api.localhost", "127.0.0.1", "[::1]", "10.1.2.3", "172.20.0.1", "printer.local"]) expect(isLocalHost(host), host).toBe(true);
    for (const host of ["example.com", "172.32.0.1", "11.0.0.1", "local.com"]) expect(isLocalHost(host), host).toBe(false);
  });
});

describe("preparing a request", () => {
  test("adds the login, the key and the Content-Type", () => {
    expect(ready(draftOf({ url: "a.b", auth: { kind: "bearer", token: " Bearer abc " } })).headers).toEqual([["Authorization", "Bearer abc"]]);
    expect(ready(draftOf({ url: "a.b", auth: { kind: "basic", user: "ü", password: "p:x" } })).headers).toEqual([["Authorization", toBasic("ü", "p:x")]]);
    expect(ready(draftOf({ url: "a.b/?x=1", auth: { kind: "key", keyIn: "query", keyName: "k", keyValue: "a&b" } })).url).toBe("https://a.b/?x=1&k=a%26b");
    expect(ready(draftOf({ method: "POST", url: "a.b", json: "{}" }))).toMatchObject({ headers: [["Content-Type", "application/json"]], body: { kind: "text", text: "{}" } });
    expect(ready(draftOf({ method: "POST", url: "a.b", json: "{}", headers: [["content-type", "application/vnd.api+json"]] })).headers).toEqual([["content-type", "application/vnd.api+json"]]);
  });

  test("moves a login out of the address and keeps the body of a GET at home", () => {
    const login = ready(draftOf({ url: "https://me:p%40ss@a.b/x" }));
    expect(login).toMatchObject({ url: "https://a.b/x", headers: [["Authorization", toBasic("me", "p@ss")]] });
    expect(ready(draftOf({ url: "https://100%:zz@a.b" })).headers).toEqual([["Authorization", toBasic("100%", "zz")]]);
    const get = ready(draftOf({ url: "a.b", json: "{}" }));
    expect(get.body).toBeNull();
    expect(get.headers).toEqual([]);
    expect(get.notes[0]).toMatch(/without a body/);
  });

  test("stops requests that cannot work, and says why", () => {
    const wrong = (headers: [string, string][]) => prepare(draftOf({ url: "a.b", headers }), ORIGIN).trouble?.message;
    expect(wrong([["My Header", "x"]])).toMatch(/cannot be the name/);
    expect(wrong([["X-Name", "a\nX-Evil: 1"]])).toMatch(/line break/);
    expect(wrong([["X-Name", "日本"]])).toMatch(/cannot carry the letter 日/);
    const form = draftOf({ method: "POST", url: "a.b" }, { body: { ...NO_BODY, kind: "form", form: [{ ...newFormRow("photo"), isFile: true, fileName: "cat.jpg" }] } });
    expect(prepare(form, ORIGIN).trouble?.message).toBe('Choose the file for "photo" again.');
  });

  test("lines that are off or have no name are not sent", () => {
    const draft = draftOf({ method: "POST", url: "a.b" }, { headers: [newRow("A", "1", false), newRow("", "x"), newRow("B", " 2 ")], body: { ...NO_BODY, kind: "urlencoded", pairs: [newRow("a", "1"), newRow("a", "2"), newRow("b", "3", false)] } });
    expect(ready(draft)).toMatchObject({ headers: [["B", "2"], ["Content-Type", "application/x-www-form-urlencoded"]], body: { pairs: [["a", "1"], ["a", "2"]] } });
  });

  test("knows the headers that a web page cannot set", () => {
    expect(["Cookie", "host", "Sec-Fetch-Mode", "Origin"].every(isBrowserOnly)).toBe(true);
    expect(["Accept", "X-Host", "Authorization"].some(isBrowserOnly)).toBe(false);
  });
});

describe("secrets", () => {
  test("knows them by name in every spelling", () => {
    for (const name of ["Authorization", "cookie", "X-API-Key", "api_key", "apiKey", "accessToken", "client_secret", "password", "user_password", "key", "sig", "refresh-token", "x-auth-token", "sessionId", "user[password]", "tokens", "apiKeys"]) expect(isSecretName(name), name).toBe(true);
    for (const name of ["author", "keyword", "monkey", "pincode", "pin_code", "title", "max_tokens", "sort_key", "passenger", "Content-Type"]) expect(isSecretName(name), name).toBe(false);
  });

  test("hides them in addresses, also inside the path", () => {
    expect(hideInAddress("https://me:pw@a.b/x?api_key=abc&q=1&empty=")).toBe(`https://a.b/x?api_key=${MARK}&q=1&empty=`);
    expect(hideInAddress("https://api.telegram.org/bot123456789:AAEhBOweik6ad9r_QXMENQjcrGbqCr4K-bc/getMe")).toBe(`https://api.telegram.org/bot${MARK}/getMe`);
    expect(hideInAddress("https://a.b/cb#access_token=abc")).toBe("https://a.b/cb");
    expect(hideInAddress("a.b/x?user%5Bpassword%5D=abc")).toBe(`a.b/x?user%5Bpassword%5D=${MARK}`);
  });

  test("hides them in bodies, also when the JSON is broken", () => {
    expect(hideInText('{"user":"a","password": "p\\"w", "deep":{"api_key":12345}, "note":"password",')).toBe(`{"user":"a","password": "${MARK}", "deep":{"api_key":"${MARK}"}, "note":"password",`);
    expect(hideInText('{"max_tokens": 5, "tokens": ["a", "b"], "tags": ["c"]}')).toBe(`{"max_tokens": 5, "tokens": ["${MARK}"], "tags": ["c"]}`);
    expect(hideInText("<login><user>a</user><Password>b</Password></login>")).toBe(`<login><user>a</user><Password>${MARK}</Password></login>`);
    expect(hideInText("grant_type=x&client_secret=abc")).toBe(`grant_type=x&client_secret=${MARK}`);
    // Put together here, so that no scanner takes this made-up token for a real one.
    expect(hideInText(`token is ${"ghp_"}${"abcdefghijklmnopqrstuvwxyz"}0123456789`)).toBe(`token is ${MARK}`);
  });

  const secret = "s3cr3t-value-42";
  const full = draftOf(
    { method: "POST", url: `https://a.b/x?token=${secret}&q=tea`, headers: [["Authorization", `Bearer ${secret}`], ["Cookie", `sid=${secret}`], ["X-Trace", "1"]], auth: { kind: "basic", user: "me", password: secret, token: secret, keyValue: secret } },
    { body: { kind: "json", json: `{"password":"${secret}"}`, raw: `password=${secret}`, rawType: "text/plain", pairs: [newRow("client_secret", secret)], form: [{ ...newFormRow("api_key", secret) }] } },
  );

  test("nothing secret is left in the history or in a link", () => {
    const kept = JSON.stringify(packDraft(hideSecrets(full)));
    expect(kept).not.toContain(secret);
    expect(kept).toContain("tea");
    const hash = new URL(toLink(full, "https://s.example/")).hash;
    expect(atob(hash.slice(6).replaceAll("-", "+").replaceAll("_", "/"))).not.toContain(secret);
    expect(JSON.stringify(hideSecrets(full))).not.toContain(secret);
  });

  test("says where a secret has to be typed again", () => {
    expect(missingSecrets(hideSecrets(full))).toEqual(["address", "headers", "auth", "body"]);
    expect(missingSecrets(full)).toEqual([]);
    expect(missingSecrets(hideSecrets(draftOf({ url: "a.b" }, { auth: NO_AUTH })))).toEqual([]);
  });
});

describe("links and the history", () => {
  test("a request comes back as it was", () => {
    const draft = draftOf({ method: "PATCH", url: "https://a.b/ü?x=1&x=2", headers: [["X-Name", "é"]], json: '{"a": "日本 👋"}' });
    const back = fromLink(new URL(toLink(draft, "https://s.example/")).hash)!;
    expect(ready(back)).toEqual(ready(draft));
  });

  test("a link cannot switch the relay on, and broken links are ignored", () => {
    expect(fromLink(new URL(toLink({ ...draftOf({ url: "a.b" }), route: "relay" }, "https://s.example/")).hash)?.route).toBe("direct");
    for (const hash of ["", "#call=", "#call=%%%", "#call=e30", `#call=${btoa('{"m":"STEAL","u":"a.b"}')}`, `#call=${btoa('{"m":"GET","u":5}')}`]) expect(fromLink(hash), hash).toBeNull();
  });

  test("input from strangers is cut down to what fits", () => {
    const draft = unpackDraft({ m: "GET", u: "a.b", h: [["a", 1], "x", null, ["b", "2", 0]], a: { kind: "evil", token: {} }, b: { k: "form", l: [["f", "cat.png"]], f: [0] } })!;
    expect(draft.headers.map(({ name, value, on }) => [name, value, on])).toEqual([["a", "", true], ["b", "2", false]]);
    expect(draft.auth.kind).toBe("none");
    expect(draft.body.form[0]).toMatchObject({ isFile: true, file: null, fileName: "cat.png" });
  });
});
