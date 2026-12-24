"use client";

import { LINES, OWN_LINE } from "@/data/lines";
import { callLine, callStore, type CallState } from "@/lib/app/calls";
import { draftStore, lineOf } from "@/lib/app/desk";
import { useStore } from "@/lib/store";
import "./directory.css";

/** The lamp of a socket: it rings while a call is on its way, and it keeps ringing when nobody lives there. */
function lampOf(state: CallState, id: string): "ringing" | "lit" | undefined {
  if (state.phase === "idle" || state.phase === "failed" || state.call.line !== id) return undefined;
  return state.phase === "calling" || state.answer.status === 404 ? "ringing" : "lit";
}

/** What the visitor typed, short enough for the board. */
function shortAddress(url: string): string {
  const path = url.trim().replace(/^https?:\/\//i, "").replace(/^\/api\/practice/, "");
  return path.split(/[?#]/)[0];
}

export function Directory() {
  const state = useStore(callStore);
  const draft = useStore(draftStore);
  const typed = lineOf(draft) === OWN_LINE ? shortAddress(draft.url) : "";
  const lines = [...LINES.map(({ id, label, detail }) => ({ id, label, detail })), { id: OWN_LINE, label: "Your address", detail: typed || "type it below" }];
  return (
    <nav className="directory" aria-labelledby="directory-title">
      <h2 id="directory-title" className="directory-title">
        Lines you can call <span className="directory-hint">Click one, or drag the plug.</span>
      </h2>
      <ul className="directory-list">
        {lines.map(({ id, label, detail }) => (
          <li key={id}>
            <button type="button" className="line" data-lamp={lampOf(state, id)} onClick={() => void callLine(id)}>
              <span className="jack" data-jack={id} />
              <span className="line-name label">{label}</span>
              <span className="line-detail code">{detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
