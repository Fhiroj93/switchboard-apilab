"use client";

import { useCallback, useState } from "react";
import { explainStatus, STATUS_CODES, statusClass } from "@/data/status-codes";
import { callPractice } from "@/lib/app/calls";
import { goTo } from "@/lib/browser";
import type { Digit } from "@/lib/dial/turn";
import { Rotary } from "./rotary";
import "./dial.css";

const COMMON = [200, 201, 204, 301, 400, 401, 403, 404, 409, 418, 422, 429, 500, 503];

/** Dial a status code, read what it means, and then get it for real. */
export function DialSection() {
  const [typed, setTyped] = useState("404");

  const onDial = useCallback((digit: Digit) => {
    setTyped((now) => {
      const before = now.length === 3 ? "" : now;
      return before === "" && (digit === 0 || digit > 5) ? "" : before + digit;
    });
  }, []);
  const card = statusClass(Number(typed[0] ?? 0) * 100)?.card ?? ["Dial", "a digit from 1 to 5"];
  // A code never starts with 0 or 6 to 9. The empty field after dialling says why.
  const code = typed.length === 3 ? Number(typed) : null;

  const call = () => {
    goTo("board");
    void callPractice(`/status/${typed}`);
  };

  return (
    <section className="dial-section" aria-labelledby="dial-title">
      <div className="frame dial-sides">
        <div className="dial-machine">
          <Rotary onDial={onDial} card={card} />
        </div>
        <div className="dial-words">
          <h2 id="dial-title" className="dial-title">
            Dial a status code
          </h2>
          <p className="dial-intro">Every answer starts with a number. Put a finger in a hole and turn it to the hook, or click the holes.</p>
          <div className="dial-readout" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className="label" data-empty={typed[i] === undefined || undefined}>
                {typed[i] ?? ""}
              </span>
            ))}
          </div>
          <div className="dial-meaning" aria-live="polite">
            <Meaning typed={typed} code={code} />
          </div>
          {code !== null && code >= 200 && (
            <button type="button" className="send label" onClick={call}>
              Call it for real
            </button>
          )}
          <p className="dial-list">
            <span>Often seen:</span>
            {COMMON.map((item) => (
              <button key={item} type="button" className="code" onClick={() => setTyped(String(item))} aria-label={`${item} ${explainStatus(item).name}`} aria-pressed={item === code}>
                {item}
              </button>
            ))}
          </p>
        </div>
      </div>
    </section>
  );
}

function Meaning({ typed, code }: { typed: string; code: number | null }) {
  if (typed === "") return <p>Codes start with a digit from 1 to 5. Dial one of them first.</p>;
  if (code === null) {
    const { says, who } = statusClass(Number(typed[0]) * 100)!;
    const count = STATUS_CODES.filter((item) => String(item.code).startsWith(typed)).length;
    return (
      <>
        <p className="dial-name">
          {typed[0]}xx: {says}
        </p>
        <p>
          {who} The first digit already tells you that. {count > 0 ? `We know ${count} codes that start with ${typed}.` : ""}
        </p>
      </>
    );
  }
  const { name, says, next } = explainStatus(code);
  return (
    <>
      <p className="dial-name">
        {code} {name}
      </p>
      <p>
        {says} {next}
      </p>
      {code < 200 && <p>Your browser takes care of these by itself, so you never get to see one.</p>}
    </>
  );
}
