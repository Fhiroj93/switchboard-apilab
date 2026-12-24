/** What the visitor is putting together. Everything here is plain data, so it can be saved, compared and tested. */

export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;
export type Method = (typeof METHODS)[number];

/** One line in a table of names and values. */
export interface Row {
  id: string;
  /** Lines that are switched off stay in the table but are not sent. */
  on: boolean;
  name: string;
  value: string;
  /** Only for the query: the exact text in the address, kept until this line is edited in the table. */
  raw?: string;
}

/** One line of a form. It holds text or a file. */
export interface FormRow extends Row {
  isFile: boolean;
  /** Lives in memory only. It is never saved. */
  file: File | null;
  fileName: string;
}

export type AuthKind = "none" | "bearer" | "basic" | "key";
export interface Auth {
  kind: AuthKind;
  token: string;
  user: string;
  password: string;
  keyName: string;
  keyValue: string;
  keyIn: "header" | "query";
}

export type BodyKind = "none" | "json" | "form" | "urlencoded" | "raw";
export interface BodyDraft {
  kind: BodyKind;
  json: string;
  form: FormRow[];
  pairs: Row[];
  raw: string;
  rawType: string;
}

/** Straight from the browser, or through the relay on our server. */
export type Route = "direct" | "relay";

export interface Draft {
  method: Method;
  url: string;
  query: Row[];
  headers: Row[];
  auth: Auth;
  body: BodyDraft;
  route: Route;
}

let count = 0;
/** Names a new line in a table. Call it from event handlers and plain code, not while rendering. */
export const newId = () => `r${++count}`;

export const newRow = (name = "", value = "", on = true): Row => ({ id: newId(), on, name, value });
export const newFormRow = (name = "", value = ""): FormRow => ({ ...newRow(name, value), isFile: false, file: null, fileName: "" });

export const NO_AUTH: Auth = { kind: "none", token: "", user: "", password: "", keyName: "X-API-Key", keyValue: "", keyIn: "header" };
export const NO_BODY: BodyDraft = { kind: "none", json: "", form: [], pairs: [], raw: "", rawType: "text/plain" };

export const RAW_TYPES = ["text/plain", "application/xml", "text/html", "text/csv", "application/graphql"] as const;

/** Methods that browsers never send with a body. */
export const hasNoBody = (method: Method) => method === "GET" || method === "HEAD";
