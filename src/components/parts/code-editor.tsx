"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type RefObject, type TextareaHTMLAttributes } from "react";
import { typeIn } from "@/lib/text/typing";
import { useEarlyText } from "./use-early-text";
import { LINE, useLineWindow } from "./use-line-window";
import "./code.css";

interface CodeEditorProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> {
  label: string;
  value: string;
  onChange: (next: string) => void;
  wrap?: "on" | "off";
  /** Number of the line, from 1, where something is wrong. */
  wrongLine?: number | null;
  field?: RefObject<HTMLTextAreaElement | null>;
}

/** Wrapping needs one hidden copy of every line, to know how high it is. */
export const EDIT_WRAP_LIMIT = 2000;
const INDENT = "  ";

function indent(field: HTMLTextAreaElement) {
  const { value, selectionStart: start, selectionEnd: end } = field;
  if (!value.slice(start, end).includes("\n")) return typeIn(field, INDENT);
  const from = value.lastIndexOf("\n", start - 1) + 1;
  const block = value.slice(from, end).replace(/^(?=.)/gm, INDENT);
  field.setSelectionRange(from, end);
  typeIn(field, block);
  field.setSelectionRange(from, from + block.length);
}

/**
 * A text field for code: line numbers, a mark on the line that is wrong, and a Tab key that indents.
 * Nobody gets stuck in it: Escape and then Tab moves on, and so does Shift with Tab.
 */
export function CodeEditor({ label, value, onChange, wrap = "off", wrongLine, field, className = "", ...rest }: CodeEditorProps) {
  const own = useRef<HTMLTextAreaElement>(null);
  const box = field ?? own;
  const [free, setFree] = useState(false);
  const count = useMemo(() => countLines(value), [value]);
  const wrapped = wrap === "on" && count <= EDIT_WRAP_LIMIT;
  const { first, last, top } = useLineWindow(box, count);
  useEarlyText(box, value, onChange);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") return setFree(true);
    if (event.key !== "Tab" || event.shiftKey || free || event.ctrlKey || event.altKey || event.metaKey) return setFree(false);
    event.preventDefault();
    indent(event.currentTarget);
  };

  return (
    <div className={`editor ${className}`} data-wrap={wrapped || undefined} style={{ "--digits": `${Math.max(2, String(count).length)}ch`, "--lines": Math.min(16, Math.max(6, count + 1)) } as React.CSSProperties}>
      <div className="editor-back" aria-hidden>
        <div style={{ transform: `translateY(${-top}px)` }}>
          {wrapped ? (
            <Mirror text={value} wrongLine={wrongLine} />
          ) : (
            <div className="editor-numbers" style={{ top: first * LINE }}>
              {Array.from({ length: Math.max(0, last - first) }, (_, i) => first + i + 1).map((number) => (
                <span key={number} className="editor-number" data-wrong={number === wrongLine || undefined}>
                  {number}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      <textarea
        ref={box}
        className="editor-field"
        value={value}
        wrap={wrapped ? "soft" : "off"}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => setFree(false)}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        {...rest}
      />
      <p className="editor-keys" data-free={free || undefined} aria-live="polite">
        {free ? "Now press Tab to leave this field." : "Tab indents. Escape, then Tab, leaves."}
      </p>
    </div>
  );
}

/** The same text once more, invisible, in the same width. Each line shows its number at its true height. */
function Mirror({ text, wrongLine }: { text: string; wrongLine?: number | null }) {
  return (
    <div className="editor-mirror">
      {text.split("\n").map((line, i) => (
        <div key={i} data-number={i + 1} data-wrong={i + 1 === wrongLine || undefined}>
          {line || " "}
        </div>
      ))}
    </div>
  );
}

function countLines(text: string) {
  let count = 1;
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) count++;
  return count;
}
