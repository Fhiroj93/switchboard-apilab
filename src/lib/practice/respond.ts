import { PRACTICE } from "@/data/practice-books";
import { createRateLimiter } from "@/lib/server/rate-limit";
import { addBook, BOOK_METHODS, listBooks, oneBook, SHELF_METHODS } from "./books";
import { empty, problem, reply } from "./reply";
import { answerStatus, delay, echo, flaky, limited, signIn } from "./tools";

/** Plenty for a person, too little for a program that runs wild. */
const calls = createRateLimiter({ limit: 120, windowMs: 60_000 });

const ANY = "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS";
const READ = "GET, HEAD, OPTIONS";

/** The list that /api/practice shows. The README has the same one. */
const LINES = [
  ["GET", "/books", "A list of books. Query: genre, author, search, available, year, sort, page, limit."],
  ["POST", "/books", "Adds a book. Needs title, author and year as JSON."],
  ["GET", "/books/3", "One book."],
  ["PUT", "/books/3", "Replaces a book."],
  ["PATCH", "/books/3", "Changes some fields of a book."],
  ["DELETE", "/books/3", "Removes a book."],
  ["ANY", "/echo", "Sends back what you sent."],
  ["GET", "/headers", "Shows the headers that arrived."],
  ["GET", "/status/404", "Answers with the status you ask for, from 200 to 599."],
  ["GET", "/delay/2", "Answers after 0 to 5 seconds."],
  ["GET", "/auth/bearer", `Needs the token ${PRACTICE.token}. The token ${PRACTICE.guestToken} gets a 403.`],
  ["GET", "/auth/basic", `Needs the user ${PRACTICE.user} with the password ${PRACTICE.password}.`],
  ["GET", "/auth/key", `Needs the key ${PRACTICE.key} in the header X-API-Key or the query api_key.`],
  ["GET", "/limited", "Three calls in 20 seconds, then a 429."],
  ["GET", "/flaky", "Works about every second time."],
  ["GET", "/redirect", "Sends you on to a book."],
] as const;

/** The methods each address knows, or null when there is nothing at this address. */
function methodsOf([first, second, third]: readonly string[]): string | null {
  if (third !== undefined) return null;
  if (first === "books") return second === undefined ? SHELF_METHODS : BOOK_METHODS;
  if (first === "echo") return second === undefined ? ANY : null;
  if (first === "status") return second === undefined ? null : ANY;
  if (first === "delay" || first === "auth") return second === undefined ? null : READ;
  return first === undefined || (["headers", "limited", "flaky", "redirect"].includes(first) && second === undefined) ? READ : null;
}

/**
 * The practice API. It behaves like a real one, with errors, limits and all, but it has no memory:
 * nothing that one visitor sends is stored or shown to another.
 */
export async function respond(request: Request, path: readonly string[], visitor: string): Promise<Response> {
  const url = new URL(request.url);
  const allow = methodsOf(path);
  if (request.method === "OPTIONS") {
    return empty(204, { allow: allow ?? READ, "access-control-allow-methods": ANY, "access-control-allow-headers": request.headers.get("access-control-request-headers") ?? "*", "access-control-max-age": "600" });
  }
  const turn = calls(visitor);
  if (!turn.allowed) return problem(429, "too_many_requests", `That was a lot of calls. Wait ${turn.retryAfterSeconds} seconds.`, {}, { "retry-after": String(turn.retryAfterSeconds) });
  if (!allow) return problem(404, "not_found", `Nothing lives at ${url.pathname.slice(0, 120)}. See all addresses at /api/practice.`);
  if (!allow.split(", ").includes(request.method)) return problem(405, "method_not_allowed", `${request.method} does not work here. These do: ${allow}.`, {}, { allow });

  const [first, second] = path;
  const answer = await (async () => {
    switch (first) {
      case undefined:
        return reply({ name: "Switchboard practice API", about: "Made for learning. It keeps nothing, so you cannot break it.", lines: LINES.map(([method, where, what]) => ({ method, path: `/api/practice${where}`, what })) });
      case "books":
        return second !== undefined ? oneBook(request, second) : request.method === "POST" ? addBook(request) : listBooks(url);
      case "echo":
        return echo(request, url);
      case "status":
        return answerStatus(second);
      case "delay":
        return delay(second, request.signal);
      case "auth":
        return signIn(second, request, url);
      case "limited":
        return limited(visitor);
      case "flaky":
        return flaky();
      case "redirect":
        return empty(302, { location: "/api/practice/books/7" });
      default: {
        const { headers } = (await (await echo(request, url)).json()) as { headers: unknown };
        return reply({ headers });
      }
    }
  })();
  // HEAD is GET without the body.
  return request.method === "HEAD" ? new Response(null, answer) : answer;
}
