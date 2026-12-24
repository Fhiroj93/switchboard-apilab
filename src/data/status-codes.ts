/**
 * What the numbers mean, in plain words. To add a code, add one line here: the dial, the answer and the
 * practice API all read this list.
 */
export interface StatusCode {
  code: number;
  /** The official name. */
  name: string;
  /** What happened, in one sentence. */
  says: string;
  /** What to do next. */
  next: string;
  /** Shorter name for the flaps, which have 22 places. */
  short?: string;
}

export const STATUS_CODES: readonly StatusCode[] = [
  { code: 100, name: "Continue", says: "The server has read the start and waits for the rest.", next: "Nothing. Programs handle this one by themselves." },
  { code: 101, name: "Switching Protocols", says: "Both sides agree to speak another language, usually WebSocket.", next: "Nothing. It is how a chat or a live feed begins." },
  { code: 200, name: "OK", says: "It worked. The answer holds what you asked for.", next: "Read the body." },
  { code: 201, name: "Created", says: "It worked, and something new exists now.", next: "Look for the header location. It says where the new thing lives." },
  { code: 202, name: "Accepted", says: "The server took the job and will do it later.", next: "Ask again after a while. The body often says where." },
  { code: 204, name: "No Content", says: "It worked, and there is nothing to send back.", next: "Do not wait for a body. This is the usual answer after a delete." },
  { code: 206, name: "Partial Content", says: "You get the part you asked for, as with a paused download.", next: "Ask for the next part when you need it." },
  { code: 301, name: "Moved Permanently", says: "This address has moved for good.", next: "Use the new address from the header location." },
  { code: 302, name: "Found", says: "For now, the thing is at another address.", next: "Browsers follow the header location by themselves." },
  { code: 303, name: "See Other", says: "Done. The result is on another page.", next: "Get the address in the header location." },
  { code: 304, name: "Not Modified", says: "Nothing has changed since you last asked, so nothing is sent.", next: "Use the copy you already have." },
  { code: 307, name: "Temporary Redirect", says: "Ask the same thing at another address, just this once.", next: "Browsers follow it and keep the method." },
  { code: 308, name: "Permanent Redirect", says: "Ask the same thing at another address from now on.", next: "Change the address in your code." },
  { code: 400, name: "Bad Request", says: "The server cannot read your request.", next: "Look for a typing mistake, often in the JSON or the query." },
  { code: 401, name: "Unauthorized", says: "The server wants to know who you are.", next: "Add a token, a key or a login under Auth. If you did, it is wrong or too old." },
  { code: 402, name: "Payment Required", says: "This costs money, or your plan has run out.", next: "Look at your account with this service." },
  { code: 403, name: "Forbidden", says: "The server knows who you are, and the answer is still no.", next: "Ask for more rights. Signing in again does not help." },
  { code: 404, name: "Not Found", says: "The server works, but nothing lives at this address.", next: "Check the path and the number or name in it." },
  { code: 405, name: "Method Not Allowed", says: "The address is right, the method is not.", next: "The header allow lists the methods that work here." },
  { code: 406, name: "Not Acceptable", says: "The server cannot answer in the format you asked for.", next: "Change or remove your Accept header." },
  { code: 408, name: "Request Timeout", says: "Your request arrived too slowly, so the server stopped waiting.", next: "Send it again." },
  { code: 409, name: "Conflict", says: "Your change does not fit with what is there now.", next: "Get the newest version first, then change it again." },
  { code: 410, name: "Gone", says: "It was here once and will not come back.", next: "Remove this address from your code." },
  { code: 411, name: "Length Required", says: "The server wants to know the size of the body first.", next: "Send the header Content-Length. Most programs do that alone." },
  { code: 413, name: "Content Too Large", says: "What you sent is too big.", next: "Send less, or in several parts." },
  { code: 414, name: "URI Too Long", says: "The address is too long.", next: "Move the data from the query into a body and use POST." },
  { code: 415, name: "Unsupported Media Type", says: "The server does not read this kind of body.", next: "Set the right Content-Type. For JSON it is application/json.", short: "Unsupported Media" },
  { code: 418, name: "I'm a teapot", says: "A joke from 1998: a teapot cannot make coffee.", next: "Smile, and drink tea." },
  { code: 422, name: "Unprocessable Content", says: "The server can read your data, but something in it is wrong.", next: "Read the body. It usually names the field.", short: "Unprocessable" },
  { code: 425, name: "Too Early", says: "The server does not want to risk doing this twice.", next: "Send it again in a moment." },
  { code: 428, name: "Precondition Required", says: "The server wants proof that you saw the newest version.", next: "Send the header If-Match with the etag of what you read.", short: "Precondition Required" },
  { code: 429, name: "Too Many Requests", says: "You are calling too often.", next: "Wait. The header retry-after often says how many seconds." },
  { code: 431, name: "Request Header Fields Too Large", says: "Your headers are too long.", next: "A huge cookie or token is the usual reason.", short: "Headers Too Large" },
  { code: 451, name: "Unavailable For Legal Reasons", says: "A law or a court keeps this closed.", next: "Nothing you can change in the request.", short: "Legal Reasons" },
  { code: 500, name: "Internal Server Error", says: "Something broke inside the server.", next: "It is not your request alone. Try again, then tell the owner." },
  { code: 501, name: "Not Implemented", says: "The server has not learned to do this.", next: "Look in its documentation for another way." },
  { code: 502, name: "Bad Gateway", says: "The server in front got a broken answer from the one behind it.", next: "Wait a minute and try again." },
  { code: 503, name: "Service Unavailable", says: "The server is busy or being repaired.", next: "Try again later. The header retry-after may say when." },
  { code: 504, name: "Gateway Timeout", says: "The server in front waited too long for the one behind it.", next: "Try again, or ask for less at once." },
  { code: 507, name: "Insufficient Storage", says: "The server has no space left.", next: "Tell the owner.", short: "Insufficient Storage" },
  { code: 511, name: "Network Authentication Required", says: "The Wi-Fi you use wants you to sign in first.", next: "Open any page in your browser and sign in to the network.", short: "Sign In To Network" },
];

export interface StatusClass {
  digit: number;
  /** What all codes with this first digit have in common. */
  says: string;
  /** Who has to do something now. */
  who: string;
  /** The same in a few words, for the middle of the dial. */
  card: readonly [string, string];
}

export const STATUS_CLASSES: readonly StatusClass[] = [
  { digit: 1, says: "Wait, I am still talking.", who: "Nobody has to do anything.", card: ["Wait", "more will follow"] },
  { digit: 2, says: "It worked.", who: "Nobody has to do anything.", card: ["Done", "nobody has to act"] },
  { digit: 3, says: "Look somewhere else.", who: "Your program follows the new address.", card: ["Moved", "your program follows"] },
  { digit: 4, says: "Something is wrong with your request.", who: "You can fix it.", card: ["You", "can fix this"] },
  { digit: 5, says: "Something is wrong on their side.", who: "The owner of the server has to fix it.", card: ["They", "have to fix this"] },
];

const byCode = new Map(STATUS_CODES.map((item) => [item.code, item]));

export const statusClass = (code: number): StatusClass | undefined => STATUS_CLASSES.find((item) => item.digit === Math.floor(code / 100));

/** Every number gets an explanation, also the ones that only one company uses. */
export function explainStatus(code: number): StatusCode {
  const known = byCode.get(code);
  if (known) return known;
  const family = statusClass(code);
  return { code, name: "", says: family ? `${family.says} This number is not a standard one, so only its first digit has a meaning.` : "This is not a status code. They go from 100 to 599.", next: family ? "Look in the documentation of this API." : "" };
}

/** What the row of small flaps shows. */
export const flapText = (code: number) => {
  const { short, name } = explainStatus(code);
  return (short ?? name).replace(/[^\w ]/g, "").toUpperCase();
};
