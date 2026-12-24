"use client";

import { useId, useState, type ReactNode } from "react";
import type { Row } from "@/lib/request/types";

interface RowTableProps<T extends Row> {
  /** What one line is, for screen readers: "Header". */
  label: string;
  rows: readonly T[];
  make: () => T;
  onChange: (rows: T[]) => void;
  /** Names and values that are offered while typing. */
  names?: readonly string[];
  valuesOf?: (name: string) => readonly string[] | undefined;
  /** Draws something else than a text field for the value. */
  valueCell?: (row: T, change: (next: Partial<T>) => void, label: string) => ReactNode;
}

/** Lines of names and values. There is always one empty line at the end, so nobody has to press "add". */
export function RowTable<T extends Row>({ label, rows, make, onChange, names, valuesOf, valueCell }: RowTableProps<T>) {
  const id = useId();
  const [empty, setEmpty] = useState(make);

  const change = (row: T, next: Partial<T>) => {
    const changed = { ...row, ...next };
    if (row.id !== empty.id) return onChange(rows.map((item) => (item.id === row.id ? changed : item)));
    // The empty line becomes a real one and keeps its place, so typing goes on without a jump.
    onChange([...rows, changed]);
    setEmpty(make());
  };

  return (
    <ul className="rows">
      {[...rows, empty].map((row, i) => {
        const isEmpty = row.id === empty.id;
        const line = `${label} ${i + 1}`;
        const values = valuesOf?.(row.name);
        return (
          <li key={row.id} className="row" data-off={!row.on || undefined}>
            {isEmpty ? <span /> : <input type="checkbox" className="check" checked={row.on} onChange={(event) => change(row, { on: event.target.checked } as Partial<T>)} aria-label={`Send ${row.name || line}`} />}
            <input className="input" value={row.name} placeholder="name" onChange={(event) => change(row, { name: event.target.value, raw: undefined } as Partial<T>)} aria-label={`${line}, name`} list={names && `${id}-names`} autoComplete="off" autoCapitalize="off" spellCheck={false} />
            {valueCell?.(row, (next) => change(row, next), `${line}, value`) ?? (
              <input className="input" value={row.value} placeholder="value" onChange={(event) => change(row, { value: event.target.value, raw: undefined } as Partial<T>)} aria-label={`${line}, value`} list={values?.length ? `${id}-${row.id}` : undefined} autoComplete="off" autoCapitalize="off" spellCheck={false} />
            )}
            {isEmpty ? (
              <span />
            ) : (
              <button type="button" className="row-remove" onClick={() => onChange(rows.filter((item) => item.id !== row.id))} aria-label={`Remove ${row.name || line}`}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  <path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2.5" />
                </svg>
              </button>
            )}
            {values?.length ? <Offer id={`${id}-${row.id}`} items={values} /> : null}
          </li>
        );
      })}
      {names && (
        <li hidden>
          <Offer id={`${id}-names`} items={names} />
        </li>
      )}
    </ul>
  );
}

const Offer = ({ id, items }: { id: string; items: readonly string[] }) => (
  <datalist id={id}>
    {items.map((item) => (
      <option key={item} value={item} />
    ))}
  </datalist>
);
