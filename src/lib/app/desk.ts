import { LINES, OWN_LINE } from "@/data/lines";
import { goTo } from "@/lib/browser";
import { importCurl } from "@/lib/curl/import";
import { addressFromRows, cutAddress } from "@/lib/request/address";
import { makeDraft, withUrl } from "@/lib/request/draft";
import type { Draft, Row } from "@/lib/request/types";
import { Store } from "@/lib/store";

/** The request that is being put together, and everything the page says about it. */

export const TABS = ["query", "headers", "auth", "body", "code"] as const;
export type Tab = (typeof TABS)[number];

/** A short message above the request. */
export interface Notice {
  tone: "plain" | "problem";
  text: string;
  more?: readonly string[];
}

export const draftStore = new Store<Draft>(makeDraft(LINES[0].preset));
export const tabStore = new Store<Tab>("query");
export const noticeStore = new Store<Notice | null>(null);

/** Opens a part of the request from somewhere else. On a phone it is further up, so it has to come into view. */
export function openTab(tab: Tab) {
  tabStore.write(tab);
  document.getElementById(`request-${tab}`)?.focus({ preventScroll: true });
  goTo(`request-${tab}`, "nearest");
}

/** Counts up whenever the visitor changes something. The site's own first call checks it, to stay out of the way. */
let touches = 0;
export const touched = () => touches;
export const touch = () => void touches++;

/** What the visitor typed before they tried a line of the board. */
let own: Draft | null = null;

/** The line on the board that belongs to a request. Its query does not matter, so wishes can be added. */
export function lineOf({ method, url }: Pick<Draft, "method" | "url">): string {
  const { base } = cutAddress(url.trim());
  return LINES.find(({ preset }) => preset.method === method && cutAddress(preset.url).base === base)?.id ?? OWN_LINE;
}

/** Changes the request by hand. */
export function edit(change: Partial<Draft>) {
  touch();
  noticeStore.write(null);
  draftStore.write({ ...draftStore.read(), ...change });
}

export const editUrl = (url: string) => edit(withUrl(draftStore.read(), url));

/** Changes the query table. The address always follows. */
export function editQuery(query: Row[]) {
  edit({ query, url: addressFromRows(draftStore.read().url, query) });
}

/** Puts another request on the desk and keeps the visitor's own one for later. */
export function lay(draft: Draft, { notice = null, keepCode = true }: { notice?: Notice | null; keepCode?: boolean } = {}) {
  touch();
  const before = draftStore.read();
  if (lineOf(before) === OWN_LINE && before.url.trim()) own = before;
  draftStore.write(draft);
  noticeStore.write(notice);
  if (!keepCode || tabStore.read() !== "code") tabStore.write(busiestTab(draft));
}

/** Where the interesting part of a request is. */
const busiestTab = ({ body, auth, headers }: Draft): Tab => (body.kind !== "none" ? "body" : auth.kind !== "none" ? "auth" : headers.length ? "headers" : "query");

/** Takes a line from the board. The last one brings back what the visitor had typed, or an empty address. */
export function pickLine(id: string) {
  const line = LINES.find((item) => item.id === id);
  if (line) lay(makeDraft(line.preset));
  else if (lineOf(draftStore.read()) !== OWN_LINE) lay(own ?? makeDraft({ method: "GET", url: "" }));
}

/** Puts a cURL command on the desk. When it cannot be read it stays in the address field, with the reason. */
export function takeCommand(command: string) {
  const { value, trouble } = importCurl(command);
  if (!value) {
    editUrl(command.trim());
    return noticeStore.write({ tone: "problem", text: `This cURL command cannot be read. ${trouble.message}`, more: trouble.hint ? [trouble.hint] : [] });
  }
  lay(value.draft, { notice: { tone: "plain", text: "Your cURL command is on the desk. Look at it, then press Send.", more: value.remarks } });
}
