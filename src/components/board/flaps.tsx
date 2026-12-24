"use client";

import { useEffect, useRef } from "react";
import { callStore } from "@/lib/app/calls";
import { flapWords, SMALL_FLAPS } from "@/lib/app/flap-words";
import { FlapRow } from "@/lib/motion/flaps";
import { useStore } from "@/lib/store";
import "./flaps.css";

const BIG = "API";
const SMALL = "PLACE A CALL".padEnd(SMALL_FLAPS);

function BigFlap({ letter }: { letter: string }) {
  return (
    <span className="flap">
      <span className="flap-half flap-top">
        <span>{letter}</span>
      </span>
      <span className="flap-half flap-bottom">
        <span>{letter}</span>
      </span>
      <span className="flap-half flap-top flap-leaf">
        <span>{letter}</span>
      </span>
      <span className="flap-half flap-bottom flap-leaf">
        <span>{letter}</span>
      </span>
    </span>
  );
}

/** Three big flaps for the status and a row of small ones for the reason. The live text for screen readers is elsewhere. */
export function Flaps() {
  const state = useStore(callStore);
  const [big, small] = flapWords(state);
  const bigRef = useRef<HTMLSpanElement>(null);
  const smallRef = useRef<HTMLSpanElement>(null);
  const rows = useRef<[FlapRow, FlapRow] | null>(null);

  useEffect(() => {
    rows.current ??= [
      new FlapRow([...bigRef.current!.children] as HTMLElement[], BIG, (i) => 3 + i * 2),
      new FlapRow([...smallRef.current!.children] as HTMLElement[], SMALL.trimEnd(), (i) => 2 + (i % 4)),
    ];
    rows.current[0].show(big);
    rows.current[1].show(small);
  }, [big, small]);

  return (
    <div className="flaps label" aria-hidden="true">
      <span className="flaps-big" ref={bigRef}>
        {[...BIG].map((letter, i) => (
          <BigFlap key={i} letter={letter} />
        ))}
      </span>
      <span className="flaps-small" ref={smallRef}>
        {[...SMALL].map((letter, i) => (
          <span key={i} className="flap-small">
            <span>{letter}</span>
          </span>
        ))}
      </span>
    </div>
  );
}
