/**
 * Headers that people meet often. `values` are offered while typing, `says` explains the header where an
 * answer has it. To teach Switchboard another one, add a line.
 */
export interface KnownHeader {
  name: string;
  says: string;
  /** Offered in the request. Headers without it only appear in answers. */
  values?: readonly string[];
}

export const KNOWN_HEADERS: readonly KnownHeader[] = [
  { name: "Accept", says: "The formats you want to get back.", values: ["application/json", "text/html", "application/xml", "*/*"] },
  { name: "Accept-Language", says: "The languages you prefer.", values: ["en", "hi", "te", "en-IN"] },
  { name: "Authorization", says: "Proves who you are.", values: ["Bearer "] },
  { name: "Cache-Control", says: "How long a copy may be kept.", values: ["no-cache", "no-store", "max-age=60"] },
  { name: "Content-Type", says: "The format of the body.", values: ["application/json", "application/x-www-form-urlencoded", "text/plain", "application/xml"] },
  { name: "If-Match", says: "Change it only if it is still this version.", values: [] },
  { name: "If-None-Match", says: "Send it only if it has changed since this version.", values: [] },
  { name: "Idempotency-Key", says: "Makes sure the same order is not carried out twice.", values: [] },
  { name: "Prefer", says: "A wish about the answer.", values: ["return=representation", "return=minimal"] },
  { name: "Range", says: "Asks for one part only.", values: ["bytes=0-1023"] },
  { name: "User-Agent", says: "The name of the program that calls.", values: [] },
  { name: "X-API-Key", says: "A key that says which customer is calling.", values: [] },
  { name: "X-Requested-With", says: "Tells some servers that a script is calling.", values: ["XMLHttpRequest"] },
  { name: "Access-Control-Allow-Origin", says: "The web pages that may read this answer." },
  { name: "Access-Control-Expose-Headers", says: "The headers that scripts of other sites may read." },
  { name: "Age", says: "How many seconds this copy has been kept on the way." },
  { name: "Allow", says: "The methods that work at this address." },
  { name: "Content-Encoding", says: "How the body was squeezed to travel faster." },
  { name: "Content-Length", says: "The size of the body in bytes." },
  { name: "Content-Security-Policy", says: "What a page may load. It protects against foreign scripts." },
  { name: "Date", says: "When the server wrote the answer." },
  { name: "ETag", says: "A name for this exact version of the content." },
  { name: "Expires", says: "Until when a copy is fresh." },
  { name: "Last-Modified", says: "When the content last changed." },
  { name: "Link", says: "Related addresses, often the next page of a list." },
  { name: "Location", says: "Where to go next, or where the new thing lives." },
  { name: "Retry-After", says: "How many seconds to wait before calling again." },
  { name: "Server", says: "The program that answered." },
  { name: "Set-Cookie", says: "Asks the browser to remember something. Switchboard does not." },
  { name: "Strict-Transport-Security", says: "Tells browsers to use only the secure address." },
  { name: "Transfer-Encoding", says: "How the body is cut into pieces on the way." },
  { name: "Vary", says: "Which request headers change this answer." },
  { name: "WWW-Authenticate", says: "How the server wants you to sign in." },
  { name: "X-Content-Type-Options", says: "Tells browsers to trust the Content-Type and not to guess." },
  { name: "X-Frame-Options", says: "Whether other sites may show this page inside theirs." },
  { name: "X-Powered-By", says: "The software behind the server. Many owners hide it." },
  { name: "X-Practice-Note", says: "A message from the practice API to you." },
  { name: "X-RateLimit-Limit", says: "How many calls you may make." },
  { name: "X-RateLimit-Remaining", says: "How many calls you have left." },
  { name: "X-RateLimit-Reset", says: "When you get new calls." },
  { name: "X-Total-Count", says: "How many results there are on all pages." },
];

const byName = new Map(KNOWN_HEADERS.map((header) => [header.name.toLowerCase(), header]));
export const knownHeader = (name: string) => byName.get(name.trim().toLowerCase());
