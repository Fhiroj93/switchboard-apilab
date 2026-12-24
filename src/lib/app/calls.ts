import { callDirect } from "@/lib/call/direct";
import { readAnswer, type ReadAnswer } from "@/lib/call/kind";
import { callThroughRelay } from "@/lib/call/through-relay";
import type { Answer, Call, Failure, OnProgress, Result, StageName } from "@/lib/call/types";
import { looksLikeCurl } from "@/lib/curl/import";
import { exchange } from "@/lib/motion/exchange";
import { fromLink } from "@/lib/request/share";
import { prepare } from "@/lib/request/prepare";
import { missingSecrets } from "@/lib/request/secrets";
import { makeDraft } from "@/lib/request/draft";
import type { Draft } from "@/lib/request/types";
import { Store } from "@/lib/store";
import { draftStore, edit, lay, lineOf, noticeStore, pickLine, takeCommand, touched } from "./desk";
import { askForSecret, loadHistory, remember } from "./history";
import { judge, loadLessons } from "./lessons";

/** One call from the first ring to the last word. The board, the answer and the live text all follow this. */
export type CallState =
  | { phase: "idle" }
  | { phase: "calling"; call: Call; stage: StageName; times: Partial<Record<StageName, number>> }
  | { phase: "answered"; call: Call; answer: Answer; read: ReadAnswer }
  | { phase: "failed"; call: Call; failure: Failure };

export const callStore = new Store<CallState>({ phase: "idle" });

let count = 0;
let running: AbortController | null = null;

/** Makes the call that is on the desk. The plug travels at the same time, so it costs no time. */
export async function send({ isIntro = false } = {}): Promise<void> {
  if (callStore.read().phase === "calling") return;
  const draft = draftStore.read();
  if (looksLikeCurl(draft.url)) return takeCommand(draft.url);
  const missing = missingSecrets(draft);
  if (missing.length) return askForSecret(missing);
  const { value: request, trouble } = prepare(draft, location.origin);
  if (!request) return noticeStore.write({ tone: "problem", text: trouble.message, more: trouble.hint ? [trouble.hint] : [] });
  noticeStore.write(null);

  const call: Call = { id: ++count, line: lineOf(draft), route: draft.route, request, at: Date.now() };
  const stop = (running = new AbortController());
  callStore.write({ phase: "calling", call, stage: call.route === "relay" ? "find" : "wait", times: {} });
  const plugged = exchange.place(call.line, call.route);
  const onProgress: OnProgress = (stage, ms) => {
    const state = callStore.read();
    if (state.phase !== "calling" || state.call !== call) return;
    const times = ms === null ? state.times : { ...state.times, [stageBefore[stage]]: ms };
    callStore.write({ ...state, stage, times });
  };

  const result = await (call.route === "relay" ? callThroughRelay : callDirect)(request, stop.signal, onProgress);
  await plugged;
  await exchange.finish(result.answer ? (result.answer.status === 404 ? "ringing" : "answered") : result.failure.kind);
  running = null;
  finish(draft, call, result, isIntro);
}

const stageBefore: Record<StageName, StageName> = { find: "find", connect: "find", secure: "connect", wait: "secure", receive: "wait" };

function finish(draft: Draft, call: Call, { answer, failure }: Result, isIntro: boolean) {
  if (answer) callStore.write({ phase: "answered", call, answer, read: readAnswer(answer.bytes, answer.headers) });
  else callStore.write({ phase: "failed", call, failure });
  // The first call is made by the site itself, so it does not belong into the visitor's history.
  if (isIntro || failure?.kind === "stopped") return;
  remember(draft, call, answer ? { status: answer.status, ms: Math.round(answer.timing.total), size: answer.bytes.length } : { status: 0, failed: failure.title, ms: Date.now() - call.at, size: 0 });
  judge(call.request, answer?.status ?? 0);
}

export const hangUp = () => running?.abort();

/** Takes a line and calls it at once. While another call is running, that one is ended first. */
export async function callLine(id: string) {
  if (!(await quiet())) return;
  pickLine(id);
  if (draftStore.read().url.trim()) await send();
  else document.getElementById("address")?.focus();
}

export async function callThroughOurRelay() {
  edit({ route: "relay" });
  await send();
}

/** Calls an address of the practice API, for buttons outside the desk. */
export async function callPractice(path: string) {
  if (!(await quiet())) return;
  lay(makeDraft({ method: "GET", url: `/api/practice${path}` }));
  await send();
}

let wishes = 0;

/** Ends a running call and waits until the board has noticed. False when the visitor wished for something else meanwhile. */
async function quiet(): Promise<boolean> {
  const wish = ++wishes;
  if (callStore.read().phase === "calling") {
    hangUp();
    await new Promise<void>((done) => {
      const off = callStore.subscribe(() => {
        if (callStore.read().phase === "calling") return;
        off();
        done();
      });
    });
  }
  return wish === wishes;
}

/** Opens the request of a link like switchboard/#call=... It is shown, but never sent by itself. */
function openLink(): boolean {
  if (!location.hash.startsWith("#call=")) return false;
  const draft = fromLink(location.hash);
  history.replaceState(null, "", location.pathname + location.search);
  if (draft) lay(draft, { notice: { tone: "plain", text: "This request came with a link. Look at it before you send it." } });
  else noticeStore.write({ tone: "problem", text: "This link does not hold a request we can read. Maybe a part of it is missing." });
  return true;
}

/** Runs once when the page is ready. Returns a function that undoes it. */
export function start(): () => void {
  loadHistory();
  loadLessons();
  const came = openLink();
  const before = touched();
  // The site places one call by itself, so everybody sees what it does. Anyone who is quicker goes first.
  const intro = came ? 0 : window.setTimeout(() => {
    if (touched() === before && callStore.read().phase === "idle") void send({ isIntro: true });
  }, 900);
  window.addEventListener("hashchange", openLink);
  return () => {
    clearTimeout(intro);
    window.removeEventListener("hashchange", openLink);
    hangUp();
  };
}
