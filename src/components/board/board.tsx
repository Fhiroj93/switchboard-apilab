"use client";

import { useEffect, useRef } from "react";
import { callLine, hangUp } from "@/lib/app/calls";
import { touch } from "@/lib/app/desk";
import { exchange } from "@/lib/motion/exchange";
import { Cord } from "./cord";
import { Directory } from "./directory";
import { Flaps } from "./flaps";
import "./board.css";

/** The signature of the site: your side on the left, the other side on the right, and one cord between them. */
export function Board() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      exchange.attach(root.current!, {
        onPlug: (line) => void callLine(line),
        onPull: () => {
          touch();
          hangUp();
        },
      }),
    [],
  );

  return (
    <div className="board" id="board">
      <div className="frame">
        <div className="board-plates" ref={root}>
          <h1 className="board-title">Place an API call and watch it connect.</h1>
          <Flaps />
          <div className="stage" aria-hidden="true">
            <span className="gland" data-gland="" />
            <span className="stage-label stage-you">
              <b className="label">You</b> your browser
            </span>
            <span className="peg" data-hook="" />
            <span className="stage-label stage-relay">
              <b className="label">Relay</b> our server
            </span>
          </div>
          <Directory />
          <Cord />
        </div>
      </div>
    </div>
  );
}
