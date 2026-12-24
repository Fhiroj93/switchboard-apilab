import type { Call } from "@/lib/call/types";
import { packDraft, unpackDraft, type Packed } from "@/lib/request/draft";
import { hideSecrets, MARK, missingSecrets } from "@/lib/request/secrets";
import type { Draft, Route } from "@/lib/request/types";
import { Store } from "@/lib/store";
import { lay, noticeStore, tabStore } from "./desk";

/** Earlier calls, kept in this browser only. Secrets are taken out before anything is written. */

export interface Entry {
  id: string;
  at: number;
  /** 0 when no answer came. */
  status: number;
  /** Why there was no answer. */
  failed?: string;
  ms: number;
  size: number;
  call: Packed;
}

const KEY = "switchboard.history";
const MOST = 60;
/** Longer bodies are left out, because browsers give a page only a few megabytes. */
const LONGEST = 12_000;

const none: readonly Entry[] = [];
export const historyStore = new Store<readonly Entry[]>(none);

const isEntry = (value: unknown): value is Entry => {
  const entry = value as Entry | null;
  return typeof entry === "object" && entry !== null && typeof entry.id === "string" && typeof entry.at === "number" && typeof entry.status === "number" && typeof entry.ms === "number" && typeof entry.size === "number" && unpackDraft(entry.call) !== null;
};

/** Reads what is saved. Broken or foreign data is ignored. Called once, when the page is ready. */
export function loadHistory() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(saved)) historyStore.write(saved.filter(isEntry).slice(0, MOST));
  } catch {
    // Storage is blocked or its content is broken. The history then lives until the page is closed.
  }
}

function save(entries: readonly Entry[]) {
  historyStore.write(entries);
  try {
    if (entries.length) localStorage.setItem(KEY, JSON.stringify(entries));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is full or blocked. The list on the page still works.
  }
}

/** Packs a request for the history: without secrets, and without a very long body. */
export function packForHistory(draft: Draft): Packed {
  const packed = packDraft(hideSecrets(draft));
  if (packed.b && JSON.stringify(packed.b).length > LONGEST) return { ...packed, b: { k: packed.b.k } };
  return packed;
}

export function remember(draft: Draft, { id, at }: Call, result: Pick<Entry, "status" | "failed" | "ms" | "size">) {
  const entry: Entry = { id: `${at}-${id}`, at, ...result, call: packForHistory(draft) };
  save([entry, ...historyStore.read()].slice(0, MOST));
}

export const forget = (id: string) => save(historyStore.read().filter((entry) => entry.id !== id));
export const forgetAll = () => save(none);

/** Puts an earlier request back on the desk. */
export function reopen(entry: Entry) {
  const draft = unpackDraft(entry.call);
  if (!draft) return;
  const missing = missingSecrets(draft);
  lay(draft, { notice: missing.length ? { tone: "plain", text: `The history never keeps secrets. Type yours again where it says ${MARK}.` } : null });
  if (missing.length) showMissing(missing);
}

/** Opens the place where a secret has to be typed again. */
export function showMissing([first]: ReturnType<typeof missingSecrets>) {
  tabStore.write(first === "address" ? "query" : first);
}

export function askForSecret(missing: ReturnType<typeof missingSecrets>) {
  showMissing(missing);
  noticeStore.write({ tone: "problem", text: `One thing is missing. Type your secret where it says ${MARK}, then send again.` });
}

export const routeOf = ({ call }: Entry): Route => (call.r === 1 ? "relay" : "direct");
