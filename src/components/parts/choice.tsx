"use client";

import { useId, type ReactNode } from "react";

interface ChoiceProps<Id extends string> {
  label: string;
  items: readonly { id: Id; label: ReactNode }[];
  value: Id;
  onChange: (id: Id) => void;
  className?: string;
  /** Shows the label above the choices. Otherwise only screen readers hear it. */
  isLabelled?: boolean;
}

/** One of a few. Real radio buttons underneath, so the keyboard works as everywhere. */
export function Choice<Id extends string>({ label, items, value, onChange, className = "choice", isLabelled = false }: ChoiceProps<Id>) {
  const name = useId();
  return (
    <fieldset className={className}>
      <legend className={isLabelled ? `${className}-legend` : "sr-only"}>{label}</legend>
      {items.map((item) => (
        <label key={item.id} className={`${className}-item`}>
          <input type="radio" className="sr-only" name={name} value={item.id} checked={item.id === value} onChange={() => onChange(item.id)} />
          <span>{item.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
