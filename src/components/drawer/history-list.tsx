"use client";

import { forget, forgetAll, historyStore, reopen, routeOf, type Entry } from "@/lib/app/history";
import { formatMs } from "@/lib/app/live-text";
import { useStore } from "@/lib/store";

const clock = new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const day = new Intl.DateTimeFormat("en", { day: "numeric", month: "short" });
const isToday = (at: number) => new Date(at).toDateString() === new Date().toDateString();
const short = (url: string) => url.replace(/^https?:\/\//i, "");

export function HistoryList({ close }: { close: () => void }) {
  const entries = useStore(historyStore);
  return (
    <>
      <p>Your last 60 calls, kept in this browser only. Tokens, passwords and cookies are left out.</p>
      {entries.length === 0 ? (
        <p className="drawer-empty">No calls yet. Everything you send shows up here, so you can open it again.</p>
      ) : (
        <>
          <ul className="history">
            {entries.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className="drawer-item"
                  onClick={() => {
                    reopen(entry);
                    close();
                  }}
                >
                  <Line entry={entry} />
                </button>
                <button type="button" className="row-remove" aria-label={`Remove ${entry.call.m} ${short(entry.call.u)}`} onClick={() => forget(entry.id)}>
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                    <path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2.5" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="button" onClick={forgetAll}>
            Clear all calls
          </button>
        </>
      )}
    </>
  );
}

function Line({ entry }: { entry: Entry }) {
  const { status, failed, ms, at, call } = entry;
  return (
    <>
      <span className="label history-status">{status || "---"}</span>
      <span className="history-what">
        <span className="code">
          <b>{call.m}</b> {short(call.u)}
        </span>
        <span className="hint">
          {isToday(at) ? clock.format(at) : `${day.format(at)}, ${clock.format(at)}`}, {failed ?? formatMs(ms)}
          {routeOf(entry) === "relay" ? ", through the relay" : ""}
        </span>
      </span>
    </>
  );
}
