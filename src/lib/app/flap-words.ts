import { flapText } from "@/data/status-codes";
import type { FailureKind, StageName } from "@/lib/call/types";
import type { CallState } from "./calls";

/** Places in the row of small flaps. */
export const SMALL_FLAPS = 22;

const STAGES: Record<StageName, string> = { find: "FINDING THE SERVER", connect: "CONNECTING", secure: "SECURING THE LINE", wait: "RINGING", receive: "RECEIVING" };
const FAILURES: Record<FailureKind, string> = {
  blocked: "BLOCKED BY CORS",
  insecure: "NOT SECURE",
  unreachable: "NO SUCH SERVER",
  local: "NO LOCAL SERVER",
  offline: "YOU ARE OFFLINE",
  timeout: "NOBODY PICKED UP",
  stopped: "YOU HUNG UP",
  private: "PRIVATE ADDRESS",
  certificate: "BAD CERTIFICATE",
  loop: "SENT IN CIRCLES",
  busy: "RELAY IS BUSY",
  "too-big": "TOO BIG FOR THE RELAY",
  refused: "RELAY SAYS NO",
  relay: "RELAY DID NOT ANSWER",
};

/** The time stands at the right end, if the reason leaves room for it. */
function withTime(reason: string, ms: number): string {
  const time = ms < 9999 ? `${Math.max(1, Math.round(ms))} MS` : `${Math.round(ms / 1000)} S`;
  return reason.length + time.length < SMALL_FLAPS ? reason + time.padStart(SMALL_FLAPS - reason.length) : reason;
}

/** What the board shows: three big letters and a reason. A call without an answer has no status, so it gets dashes. */
export function flapWords(state: CallState): [big: string, small: string] {
  if (state.phase === "idle") return ["API", "PLACE A CALL"];
  if (state.phase === "calling") return ["...", STAGES[state.stage]];
  if (state.phase === "failed") return ["---", FAILURES[state.failure.kind]];
  const { status, timing } = state.answer;
  return [String(status).padStart(3), withTime(flapText(status).slice(0, SMALL_FLAPS), timing.total)];
}
