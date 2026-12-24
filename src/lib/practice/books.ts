import { BOOKS, GENRES, type Book } from "@/data/practice-books";
import { scan } from "@/lib/json/scan";
import { empty, problem, readBody, reply } from "./reply";

type Fields = Omit<Book, "id">;
type Wrong = Record<string, string>;

const NOT_KEPT = "This is a practice library. It answers like a real one but keeps nothing, so the next call finds the same 12 books.";
const NOTE = { "x-practice-note": "Nothing is stored. Every call finds the same 12 books." };
const BASE = "/api/practice/books";
export const SHELF_METHODS = "GET, HEAD, POST, OPTIONS";
export const BOOK_METHODS = "GET, HEAD, PUT, PATCH, DELETE, OPTIONS";

/** Reads a whole number from the query. Returns a message when it is something else. */
function whole(query: URLSearchParams, name: string, fallback: number, least: number, most: number): number | string {
  const text = query.get(name);
  if (text === null || text === "") return fallback;
  const value = Number(text);
  return Number.isInteger(value) && value >= least && value <= most ? value : `${name} must be a whole number from ${least} to ${most}. You sent: ${text.slice(0, 40)}`;
}

const SORTS = ["title", "author", "year", "pages"] as const;

export function listBooks(url: URL): Response {
  const query = url.searchParams;
  const limit = whole(query, "limit", 5, 1, 12);
  const page = whole(query, "page", 1, 1, 1000);
  const year = whole(query, "year", 0, 0, 3000);
  const wrong = [limit, page, year].find((value) => typeof value === "string");
  if (typeof limit === "string" || typeof page === "string" || typeof year === "string") return problem(400, "bad_query", String(wrong));

  const sort = query.get("sort") ?? "";
  const key = SORTS.find((name) => name === sort.replace(/^-/, ""));
  if (sort && !key) return problem(400, "bad_query", `sort can be ${SORTS.join(", ")}, or the same with a minus in front for the other direction.`);

  const text = (name: string) => (query.get(name) ?? "").trim().toLowerCase();
  const found = BOOKS.filter(
    (book) =>
      (!text("genre") || book.genre === text("genre")) &&
      (!text("author") || book.author.toLowerCase().includes(text("author"))) &&
      (!text("search") || `${book.title} ${book.author}`.toLowerCase().includes(text("search"))) &&
      (!text("available") || String(book.available) === text("available")) &&
      (!year || book.year === year),
  );
  if (key) found.sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (sort.startsWith("-") ? -1 : 1));

  const from = (page - 1) * limit;
  const next = new URL(url);
  next.searchParams.set("page", String(page + 1));
  const nextPath = from + limit < found.length ? `${BASE}?${next.searchParams}` : null;
  return reply({ books: found.slice(from, from + limit), page, limit, total: found.length, next: nextPath }, 200, {
    "x-total-count": String(found.length),
    ...(nextPath ? { link: `<${url.origin}${nextPath}>; rel="next"` } : {}),
  });
}

const RULES: Record<keyof Fields, (value: unknown) => string | null> = {
  title: (value) => (typeof value === "string" && value.trim() && value.length <= 120 ? null : "Text, from 1 to 120 letters."),
  author: (value) => (typeof value === "string" && value.trim() && value.length <= 80 ? null : "Text, from 1 to 80 letters."),
  year: (value) => (Number.isInteger(value) && (value as number) >= 1450 && (value as number) <= 2100 ? null : "A whole number from 1450 to 2100, without quotes."),
  genre: (value) => (typeof value === "string" && /^[a-z -]{2,30}$/i.test(value) ? null : `One word, for example ${GENRES.slice(0, 3).join(", ")}.`),
  pages: (value) => (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 20_000 ? null : "A whole number from 1 to 20000, without quotes."),
  available: (value) => (typeof value === "boolean" ? null : "true or false, without quotes."),
};
const NEEDED = ["title", "author", "year"] as const;
const USUAL: Fields = { title: "", author: "", year: 0, genre: "unsorted", pages: 1, available: true };

/** Reads a book from a JSON body, or explains why it cannot. */
async function readBook(request: Request, isWhole: boolean): Promise<{ fields: Partial<Fields> } | { refusal: Response }> {
  const type = request.headers.get("content-type") ?? "";
  if (!/[/+]json\b/i.test(type)) {
    return { refusal: problem(415, "unsupported_media_type", type ? `This address reads JSON. You sent: ${type.slice(0, 80)}` : "This address reads JSON. Your request does not say what it sends.", { fix: "Set the header Content-Type to application/json." }, { "accept-post": "application/json" }) };
  }
  const body = await readBody(request);
  if ("refusal" in body) return body;
  const text = new TextDecoder().decode(body.bytes);
  if (!text.trim()) return { refusal: problem(400, "empty_body", "The body is empty. Send a book as JSON.", { example: { title: "My first book", author: "You", year: 2026 } }) };
  const { trouble } = scan(text);
  if (trouble) return { refusal: problem(400, "bad_json", trouble.message, { line: trouble.line, column: trouble.column, ...(trouble.hint ? { hint: trouble.hint } : {}) }) };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { refusal: problem(400, "bad_json", "Send one JSON object, not several.") };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return { refusal: problem(422, "invalid", "A book is one JSON object: { ... }.") };

  const given = value as Record<string, unknown>;
  const wrong: Wrong = {};
  const fields: Record<string, unknown> = {};
  for (const name of Object.keys(RULES) as (keyof Fields)[]) {
    if (given[name] === undefined) {
      if (isWhole && (NEEDED as readonly string[]).includes(name)) wrong[name] = `Missing. ${RULES[name](undefined)}`;
      continue;
    }
    const message = RULES[name](given[name]);
    if (message) wrong[name] = message;
    else fields[name] = given[name];
  }
  const count = Object.keys(wrong).length;
  if (count) return { refusal: problem(422, "invalid", count === 1 ? "One field needs a change." : `${count} fields need a change.`, { fields: wrong }) };
  return { fields };
}

export async function addBook(request: Request): Promise<Response> {
  const read = await readBook(request, true);
  if ("refusal" in read) return read.refusal;
  const id = BOOKS.length + 1;
  return reply({ id, ...USUAL, ...read.fields, note: NOT_KEPT }, 201, { location: `${BASE}/${id}`, ...NOTE });
}

export async function oneBook(request: Request, idText: string): Promise<Response> {
  if (!/^\d{1,9}$/.test(idText)) return problem(400, "bad_id", `A book is called by its number, for example ${BASE}/3. You sent: ${idText.slice(0, 40)}`);
  const book = BOOKS.find((item) => item.id === Number(idText));
  if (!book) return problem(404, "not_found", `There is no book ${idText}. This library has the books 1 to ${BOOKS.length}.`);
  // Only the methods in BOOK_METHODS get this far, so the last one is DELETE.
  switch (request.method) {
    case "GET":
    case "HEAD":
      return reply(book, 200, { etag: `"book-${book.id}-v1"` });
    case "PUT": {
      const read = await readBook(request, true);
      if (!("refusal" in read)) return reply({ id: book.id, ...USUAL, ...read.fields, note: NOT_KEPT }, 200, NOTE);
      return read.refusal.status === 422 ? withHint(read.refusal, "PUT replaces the whole book, so it needs title, author and year. To change one field, use PATCH.") : read.refusal;
    }
    case "PATCH": {
      const read = await readBook(request, false);
      if ("refusal" in read) return read.refusal;
      if (!Object.keys(read.fields).length) return problem(422, "nothing_to_change", `Send at least one of these: ${Object.keys(RULES).join(", ")}.`);
      return reply({ ...book, ...read.fields, note: NOT_KEPT }, 200, NOTE);
    }
    default:
      return empty(204, NOTE);
  }
}

async function withHint(refusal: Response, hint: string): Promise<Response> {
  const body = (await refusal.json()) as Record<string, unknown>;
  return reply({ ...body, hint }, refusal.status);
}
