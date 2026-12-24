import type { Pair, Prepared } from "@/lib/request/prepare";
import type { Route } from "@/lib/request/types";

/** The parts of a call that can be measured, in milliseconds. */
export interface Timing {
  find?: number;
  connect?: number;
  secure?: number;
  wait: number;
  receive: number;
  total: number;
  /** Who held the watch. */
  by: "browser" | "relay";
}
export type StageName = "find" | "connect" | "secure" | "wait" | "receive";

export interface Answer {
  status: number;
  /** The address that answered in the end, after redirects. */
  url: string;
  redirected: boolean;
  headers: Pair[];
  bytes: Uint8Array<ArrayBuffer>;
  /** The body was longer than we read. */
  truncated: boolean;
  timing: Timing;
}

export const FAILURE_KINDS = ["blocked", "insecure", "unreachable", "local", "offline", "timeout", "stopped", "private", "certificate", "loop", "busy", "too-big", "refused", "relay"] as const;
export type FailureKind = (typeof FAILURE_KINDS)[number];

/** A call that never got an answer. */
export interface Failure {
  kind: FailureKind;
  title: string;
  message: string;
  /** The relay could get through where the browser cannot. */
  canRelay: boolean;
}

export type Result = { answer: Answer; failure?: undefined } | { failure: Failure; answer?: undefined };

/** Tells the page how far the call is. */
export type OnProgress = (stage: StageName, ms: number | null) => void;

export interface Call {
  id: number;
  /** The line on the board that it was plugged into. */
  line: string;
  route: Route;
  request: Prepared;
  /** Milliseconds since 1970, for the history. */
  at: number;
}

/** What the relay says, one line at a time. After an answer the body follows as raw bytes. */
export type RelayLine =
  | { type: "stage"; stage: Exclude<StageName, "receive">; ms: number }
  | { type: "redirect"; status: number }
  | { type: "answer"; status: number; url: string; redirected: boolean; headers: Pair[]; truncated: boolean; timing: Omit<Timing, "by"> }
  | { type: "failed"; code: string; message: string };
