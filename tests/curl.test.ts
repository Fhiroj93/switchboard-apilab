import { describe, expect, test } from "vitest";
import { writeCode } from "@/lib/code";
import { importCurl, looksLikeCurl } from "@/lib/curl/import";
import { splitCommand } from "@/lib/curl/shell";
import { prepare } from "@/lib/request/prepare";
import { ORIGIN, ready } from "./helpers";

const words = (text: string) => splitCommand(text).value?.map((word) => word.text);
const take = (command: string) => {
  const { value, trouble } = importCurl(command);
  if (!value) throw new Error(trouble.message);
  return value;
};
const plain = (command: string) => {
  const { method, url, headers, body } = ready(take(command).draft);
  return { method, url, headers, body };
};

describe("reading a command like a shell", () => {
  test("quotes, line ends and escapes", () => {
    expect(words("curl 'a b' \\\n  -H \"x: \\\"y\\\"\" c\\ d")).toEqual(["curl", "a b", "-H", 'x: "y"', "c d"]);
    expect(words("curl $'it\\'s\\n\\u00e9' 'it'\\''s'")).toEqual(["curl", "it's\né", "it's"]);
  });

  test("the way of Windows, as browsers copy it and as curl reads it", () => {
    expect(words('curl ^"https://a.b/?a=1^&b=^%^20^" ^\r\n  -H ^"accept: ^\\^"x^\\^" c:^\\^\\d^" -d ^"a^\r\n\r\nb^"')).toEqual(["curl", "https://a.b/?a=1&b=%20", "-H", 'accept: "x" c:\\d', "-d", "a\nb"]);
    expect(words('curl "a^b" ^\n -d "{\\"a\\":\\"c:\\\\d\\"}" "" & del x')).toEqual(["curl", "a^b", "-d", '{"a":"c:\\\\d"}', ""]);
    expect(splitCommand('curl ^\n -d "x').trouble).toMatchObject({ line: 2, column: 5 });
  });

  test("knows a cURL command from an address", () => {
    for (const text of ["curl a.b", "  $ curl -X POST a.b", "curl.exe a.b", "/usr/bin/curl a.b"]) expect(looksLikeCurl(text), text).toBe(true);
    for (const text of ["https://curl.se/docs", "curl", "curling.org"]) expect(looksLikeCurl(text), text).toBe(false);
  });
});

describe("bringing a command to the desk", () => {
  test("method, address, headers and body find their places", () => {
    expect(plain(`curl -X PUT 'https://a.b/x?q=1' -H 'X-Trace: 7' --json '{"a":1}'`)).toEqual({
      method: "PUT",
      url: "https://a.b/x?q=1",
      headers: [["X-Trace", "7"], ["Accept", "application/json"], ["Content-Type", "application/json"]],
      body: { kind: "text", text: '{"a":1}' },
    });
    expect(plain("curl -G a.b -d q=tea --data-urlencode 'c=a b'")).toMatchObject({ method: "GET", url: "http://a.b/?q=tea&c=a%20b", body: null });
    expect(plain("curl a.b -d 'x=1&x=2'")).toMatchObject({ method: "POST", body: { kind: "pairs", pairs: [["x", "1"], ["x", "2"]] } });
    expect(plain("curl a.b -d '{\n  \"a\": 1\n}' -H 'content-type: application/json'").body).toEqual({ kind: "text", text: '{\n  "a": 1\n}' });
  });

  test("logins move to Auth, cookies and browser headers stay behind", () => {
    const { draft, remarks } = take("curl https://a.b -H 'authorization: Bearer abc' -H 'cookie: sid=1' -H 'sec-fetch-mode: cors' -H 'referer: https://x.y' -H 'x-a: 1'");
    expect(draft.auth).toMatchObject({ kind: "bearer", token: "abc" });
    expect(draft.headers.map((row) => row.name)).toEqual(["x-a"]);
    expect(remarks).toEqual([expect.stringMatching(/cookies were left out/), expect.stringMatching(/2 headers/)]);
    expect(take("curl -u me:pa:ss a.b").draft.auth).toMatchObject({ kind: "basic", user: "me", password: "pa:ss" });
    expect(take(`curl a.b -H 'Authorization: Basic ${btoa("me:pw")}'`).draft.auth).toMatchObject({ kind: "basic", user: "me", password: "pw" });
  });

  test("files have to be chosen again", () => {
    const { draft, remarks } = take("curl a.b -F name=Asha -F 'photo=@/home/me/cat.jpg;type=image/jpeg'");
    expect(draft.body.form.map(({ name, value, isFile, fileName }) => [name, value, isFile, fileName])).toEqual([["name", "Asha", false, ""], ["photo", "", true, "cat.jpg"]]);
    expect(remarks[0]).toMatch(/Choose the files again/);
    expect(prepare(draft, ORIGIN).trouble?.message).toMatch(/Choose the file for "photo" again/);
  });

  test("says what is wrong or was left out", () => {
    expect(importCurl("curl -H").trouble?.message).toMatch(/needs a value/);
    expect(importCurl("curl -s").trouble?.message).toMatch(/no address/);
    expect(importCurl("curl a.b -d 'x").trouble).toMatchObject({ message: expect.stringMatching(/never closed/), line: 1, column: 13 });
    expect(take("curl a.b --cert x.pem -k").remarks).toEqual([expect.stringMatching(/--cert/), expect.stringMatching(/certificate/)]);
    expect(take("curl -X PURGE a.b").draft.method).toBe("GET");
  });

  test("what we write, we can read again, for both kinds of command line", () => {
    const nasty = `it's "quoted" \\ back\\\\ $HOME %PATH% !x & | < > ^ {a,b} [1-3]\nsecond line`;
    for (const shell of ["unix", "windows"] as const) {
      const first = ready(take("curl -X PATCH 'https://a.b/x?set={a}&q=%20' -H 'X-Empty;' -H 'X-Q: \"v\"'").draft);
      const request = { ...first, headers: [...first.headers, ["Content-Type", "text/plain"] as [string, string]], body: { kind: "text", text: nasty } as const };
      const { code } = writeCode(request, { language: "curl", shell, hide: false, reading: "json" });
      expect(plain(code), code).toEqual({ method: "PATCH", url: request.url, headers: request.headers, body: request.body });
    }
  });
});
