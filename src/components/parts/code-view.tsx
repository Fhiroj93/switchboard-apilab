"use client";

import { useMemo, useRef } from "react";
import { highlight, type Language } from "@/lib/text/highlight";
import { formatBytes } from "@/lib/words";
import { LINE, useLineWindow } from "./use-line-window";
import "./code.css";

interface CodeViewProps {
  text: string;
  language?: Language;
  label: string;
  wrap?: boolean;
}

/** More than this on one line would make the browser stop, so the rest of the line is only counted. */
const LONGEST = 20_000;
export const WRAP_LIMIT = 3000;

/** Text that you read. Only the lines on screen exist, so half a million of them scroll as well as ten. */
export function CodeView({ text, language = "text", label, wrap = false }: CodeViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const lines = useMemo(() => text.split("\n"), [text]);
  const widest = useMemo(() => Math.min(LONGEST, lines.reduce((most, line) => Math.max(most, line.length), 0)), [lines]);
  const digits = String(lines.length).length;
  const wrapped = wrap && lines.length <= WRAP_LIMIT;
  const { first, last } = useLineWindow(box, lines.length);
  const from = wrapped ? 0 : first;
  const to = wrapped ? lines.length : last;

  return (
    <div ref={box} className="listing" data-wrap={wrapped || undefined} role="region" aria-label={label} tabIndex={0}>
      <div className="listing-all" style={{ "--digits": `${Math.max(2, digits)}ch`, height: wrapped ? undefined : lines.length * LINE, minWidth: wrapped ? undefined : `calc(${widest}ch + 6rem)` } as React.CSSProperties}>
        <div className="listing-lines" style={{ transform: wrapped ? undefined : `translateY(${from * LINE}px)` }}>
          {lines.slice(from, to).map((line, i) => (
            <div key={from + i} className="listing-line">
              <span className="listing-number" aria-hidden>
                {from + i + 1}
              </span>
              <Line text={line} language={language} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Line({ text, language }: { text: string; language: Language }) {
  const shown = text.length > LONGEST ? text.slice(0, LONGEST) : text;
  return (
    <span className="listing-text">
      {highlight(shown, language).map(([part, paint], i) => (paint ? <span key={i} className={`paint-${paint}`}>{part}</span> : part))}
      {shown !== text && <em className="listing-more"> and {formatBytes(text.length - LONGEST)} more on this line</em>}
    </span>
  );
}
