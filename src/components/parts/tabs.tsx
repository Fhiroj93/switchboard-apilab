"use client";

import type { KeyboardEvent, ReactNode } from "react";

export interface TabItem<Id extends string> {
  id: Id;
  label: string;
  /** Shown small behind the name, such as the number of lines in it. */
  count?: number;
}

interface TabsProps<Id extends string> {
  /** Starts the ids of the tabs and the panel, so it has to be unique on the page. */
  name: string;
  label: string;
  items: readonly TabItem<Id>[];
  value: Id;
  onChange: (id: Id) => void;
  children: ReactNode;
  className?: string;
}

/** Tabs that work with the arrow keys, Home and End, and one panel for the chosen one. */
export function Tabs<Id extends string>({ name, label, items, value, onChange, children, className = "" }: TabsProps<Id>) {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = items.findIndex((item) => item.id === value);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: items.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = items[(to + items.length) % items.length];
    onChange(next.id);
    document.getElementById(`${name}-${next.id}`)?.focus();
  };
  return (
    <div className={`tabs ${className}`}>
      <div className="tabs-row" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {items.map((item) => (
          <button key={item.id} type="button" role="tab" id={`${name}-${item.id}`} className="tab" aria-selected={item.id === value} aria-controls={`${name}-panel`} tabIndex={item.id === value ? 0 : -1} onClick={() => onChange(item.id)}>
            {item.label}
            {item.count ? <span className="tab-count">{item.count}</span> : null}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${name}-panel`} aria-labelledby={`${name}-${value}`} className="tabs-panel">
        {children}
      </div>
    </div>
  );
}
