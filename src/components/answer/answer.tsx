"use client";

import { callStore, callThroughOurRelay, send, type CallState } from "@/lib/app/calls";
import { formatMs, liveText } from "@/lib/app/live-text";
import { openTab } from "@/lib/app/desk";
import type { Failure, StageName } from "@/lib/call/types";
import type { Route } from "@/lib/request/types";
import { useStore } from "@/lib/store";
import { Answered } from "./answered";
import { Clock } from "./clock";
import "./answer.css";

/** The other side of the desk: whatever comes back is printed on paper that feeds out of a slot. */
export function AnswerPanel() {
  const state = useStore(callStore);
  return (
    <section className="answer" id="answer" aria-labelledby="answer-title">
      <h2 id="answer-title" className="sr-only">
        The answer
      </h2>
      <p role="status" className="sr-only">
        {liveText(state)}
      </p>
      <div className="slot" aria-hidden="true" />
      <div className="feed">
        <div className="paper" key={state.phase === "idle" ? "idle" : `${state.call.id}-${state.phase}`} data-phase={state.phase}>
          <Sheet state={state} />
        </div>
      </div>
    </section>
  );
}

function Sheet({ state }: { state: CallState }) {
  switch (state.phase) {
    case "idle":
      return (
        <div className="sheet-quiet">
          <p className="meaning">Nothing here yet.</p>
          <p>Press Send, or click a line on the board. The answer is printed here.</p>
        </div>
      );
    case "calling":
      return <Calling stage={state.stage} times={state.times} route={state.call.route} />;
    case "failed":
      return <Failed failure={state.failure} route={state.call.route} />;
    case "answered":
      return <Answered call={state.call} answer={state.answer} read={state.read} />;
  }
}

const STAGES: readonly { id: StageName; label: string }[] = [
  { id: "find", label: "Find the server" },
  { id: "connect", label: "Connect" },
  { id: "secure", label: "Secure the line" },
  { id: "wait", label: "Wait for the answer" },
  { id: "receive", label: "Receive it" },
];

/** What is happening right now. The relay reports every step, a browser tells a page only the last two. */
function Calling({ stage, times, route }: { stage: StageName; times: Partial<Record<StageName, number>>; route: Route }) {
  const shown = route === "relay" ? STAGES : STAGES.slice(3);
  const now = shown.findIndex((item) => item.id === stage);
  return (
    <div className="calling">
      <p className="meaning">
        Calling <Clock />
      </p>
      <ol className="stages">
        {shown.map(({ id, label }, i) => (
          <li key={id} data-state={i < now ? "done" : i === now ? "now" : "later"}>
            {label} {times[id] !== undefined && <span className="code">{formatMs(times[id])}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Failed({ failure, route }: { failure: Failure; route: Route }) {
  const offer = failure.canRelay && route === "direct";
  return (
    <div className="failed">
      <p className="meaning">{failure.title}</p>
      <p className="failed-text">{failure.message}</p>
      {offer && (
        <div className="offer">
          <p>
            <b>Our relay can try it.</b> It is a program on our server that passes the call on. It sees the whole request, secrets too, and keeps nothing.
          </p>
          <button type="button" className="button button-strong" onClick={() => void callThroughOurRelay()}>
            Send it through our relay
          </button>
        </div>
      )}
      <div className="failed-more">
        {!offer && (
          <button type="button" className="button button-strong" onClick={() => void send()}>
            Call again
          </button>
        )}
        <button type="button" className="button" onClick={() => openTab("code")}>
          Show it as cURL
        </button>
      </div>
    </div>
  );
}
