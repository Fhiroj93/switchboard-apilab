import { PRACTICE } from "./practice-books";
import type { Lesson, LessonCall } from "@/lib/lessons/types";

const at = (call: LessonCall) => call.url.pathname.replace(/^\/api\/practice/, "").replace(/\/$/, "");
const isPractice = (call: LessonCall) => call.url.pathname.startsWith("/api/practice");
const HOME = "This step needs the practice API. Its address starts with /api/practice.";

/** Six lessons with real calls. Each hint answers the mistake that people usually make there. */
export const LESSONS: readonly Lesson[] = [
  {
    id: "first-call",
    title: "Your first call",
    story: "An API is a program that answers questions from other programs. A call needs an address and a method. GET means: please give me this.",
    start: { method: "GET", url: "/api/practice/books/1" },
    steps: [
      { task: "Press Send.", check: (call) => (!isPractice(call) ? HOME : call.status === 200 ? true : "Not yet. The address should end in /books/1.") },
      {
        task: "Now ask for book 7: change the number at the end of the address, then send again.",
        check: (call) => (at(call) === "/books/7" && call.status === 200 ? true : call.status === 404 ? "This library has only 12 books, so 7 works and 70 does not." : /^\/books\/\d+$/.test(at(call)) ? "That worked, but it was another book. Try the number 7." : "Keep the address as it was and change only the last number to 7."),
      },
    ],
    done: "One address, one thing. Most APIs work like this: /books/7 is book 7, /users/7 would be user 7.",
  },
  {
    id: "ask-for-less",
    title: "Ask for exactly what you want",
    story: "After a ? you can add wishes to an address, as name=value pairs with & between them. This part is called the query.",
    start: { method: "GET", url: "/api/practice/books" },
    steps: [
      {
        task: "Get only 2 books. Open Query, type the name limit and the value 2, then send.",
        check: (call) => (at(call) !== "/books" ? "Stay at /api/practice/books for this step." : call.status === 400 ? "The server did not like the value. limit takes a number from 1 to 12." : call.url.searchParams.get("limit") === "2" ? true : call.url.searchParams.has("limit") ? "Close. Set limit to 2." : "The address has no limit yet. The name goes left, the value goes right."),
      },
      {
        task: "Keep the limit and add a second wish: genre with the value poetry.",
        check: (call) => (call.url.searchParams.get("genre")?.toLowerCase() === "poetry" ? (call.url.searchParams.get("limit") === "2" ? true : "That works. Now keep limit=2 as well, so that both stand in the address.") : call.url.searchParams.has("genre") ? "The genre should be poetry." : "Add a new line in Query: genre on the left, poetry on the right."),
      },
    ],
    done: "Look at the address: ?limit=2&genre=poetry. The table and the address always say the same.",
  },
  {
    id: "send-something",
    title: "Send something",
    story: "POST hands something in. The data travels in the body, almost always as JSON: names in double quotes, a colon, a value.",
    start: { method: "POST", url: "/api/practice/books", json: '{\n  "title": "Tea at Midnight"\n}' },
    steps: [
      { task: "Send this book as it is. Something is missing, and the answer tells you what.", check: (call) => (call.status === 422 ? true : call.status === 400 ? "The JSON has a typing mistake. The body of the answer names the line." : call.status === 201 ? "You were too fast: that book was complete. Take one field away and look at the answer." : "Send it with POST to /api/practice/books.") },
      { task: "Open Body, add the fields that are missing, and send again.", check: (call) => (call.status === 201 ? true : call.status === 422 ? "Read the list of fields in the answer. author is text in quotes, year is a number without quotes." : call.status === 400 ? "Nearly. Look for a missing comma between two lines, or a comma too many at the end." : call.status === 415 ? "The Content-Type has to be application/json. Remove your own Content-Type header." : "Use POST and the address /api/practice/books.") },
    ],
    done: "201 means created. In the headers of the answer, location says where the new book would live. 422 means: I can read it, but something in it is wrong.",
  },
  {
    id: "who-are-you",
    title: "Show who you are",
    story: "Many APIs want to know who is calling. You prove it with a token, a long password for programs. It travels in the header Authorization.",
    start: { method: "GET", url: "/api/practice/auth/bearer" },
    steps: [
      { task: "Knock without a token first. Press Send.", check: (call) => (call.status === 401 ? true : "Send it to /api/practice/auth/bearer without any token.") },
      { task: `Open Auth, choose Bearer token, type ${PRACTICE.token} and send.`, check: (call) => (at(call) === "/auth/bearer" && call.status === 200 ? true : call.status === 401 ? (call.headers.some(([name]) => name.toLowerCase() === "authorization") ? `The token is not right. It is ${PRACTICE.token}, all in small letters.` : "The call went out without a token. Did you choose Bearer token under Auth?") : "Keep the address /api/practice/auth/bearer.") },
      { task: `Now try the token of a guest: ${PRACTICE.guestToken}.`, check: (call) => (call.status === 403 ? true : call.status === 200 ? "That was the member again. Change the token to guest-token." : `Use exactly this token: ${PRACTICE.guestToken}`) },
    ],
    done: "401 asks: who are you? 403 says: I know who you are, and you may not come in. Keep real tokens secret, like passwords.",
  },
  {
    id: "change-and-remove",
    title: "Change it, remove it",
    story: "PATCH changes only the fields you send. PUT replaces the whole thing. DELETE removes it. The practice library keeps nothing, so you cannot break it.",
    start: { method: "PATCH", url: "/api/practice/books/3", json: '{\n  "available": true\n}' },
    steps: [
      { task: "Book 3 is back on the shelf. Send this PATCH.", check: (call) => (call.method === "PATCH" && call.status === 200 ? true : call.method !== "PATCH" ? "Choose the key PATCH." : "Send it to /api/practice/books/3 with one field in the body.") },
      { task: "Press the key PUT and send the same body again.", check: (call) => (call.method !== "PUT" ? "Press the key PUT first." : call.status === 422 ? true : call.status === 200 ? "You sent a whole book, so PUT was happy. Send only one field to see the difference." : "Send it to /api/practice/books/3.") },
      { task: "Now remove the book: press DELETE and send.", check: (call) => (call.method !== "DELETE" ? "Press the key DELETE first." : call.status === 204 ? true : "The address should be /api/practice/books/3.") },
    ],
    done: "PUT refused because a book needs a title, an author and a year. DELETE answered 204: it worked, and there is nothing to send back.",
  },
  {
    id: "bad-line",
    title: "When the line is bad",
    story: "Real APIs are slow, break, or tell you to calm down. Good programs expect that. The first digit of the status says whose turn it is.",
    start: { method: "GET", url: "/api/practice/delay/2" },
    steps: [
      { task: "Call this slow line and look at the time it takes.", check: (call) => (at(call).startsWith("/delay") && call.status === 200 ? true : "Call /api/practice/delay/2.") },
      { task: "Change the address to /api/practice/status/500 and send.", check: (call) => (call.status === 500 ? true : "The address should end in /status/500.") },
      { task: "Call /api/practice/limited again and again, until it has enough of you.", check: (call) => (call.status === 429 ? true : at(call) === "/limited" ? "Once more. It allows three calls in 20 seconds." : "The address is /api/practice/limited.") },
    ],
    done: "4 at the start: look at your request. 5: it is their problem, try later. 429: wait as long as the header retry-after says.",
  },
];
