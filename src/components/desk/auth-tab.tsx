"use client";

import { useId, useState } from "react";
import { Choice } from "@/components/parts/choice";
import { draftStore, edit } from "@/lib/app/desk";
import type { Auth, AuthKind } from "@/lib/request/types";
import { useStore } from "@/lib/store";

const KINDS: readonly { id: AuthKind; label: string }[] = [
  { id: "none", label: "None" },
  { id: "bearer", label: "Bearer token" },
  { id: "basic", label: "Login" },
  { id: "key", label: "API key" },
];
const SAYS: Record<AuthKind, string> = {
  none: "The call goes out without a name. Many public APIs are fine with that.",
  bearer: "A token is a password for programs. It travels in the header Authorization, after the word Bearer.",
  basic: "Name and password, packed into the header Authorization. This way is called Basic auth.",
  key: "A key that the API gave you. Its documentation says which name it has and where it goes.",
};

export function AuthTab() {
  const { auth, route } = useStore(draftStore);
  const set = (change: Partial<Auth>) => edit({ auth: { ...auth, ...change } });
  return (
    <div className="stack">
      <Choice label="How you show who you are" items={KINDS} value={auth.kind} onChange={(kind) => set({ kind })} />
      <p className="hint">{SAYS[auth.kind]}</p>
      {auth.kind === "bearer" && <Field label="Token" value={auth.token} onChange={(token) => set({ token })} isSecret />}
      {auth.kind === "basic" && (
        <div className="pair">
          <Field label="Name" value={auth.user} onChange={(user) => set({ user })} />
          <Field label="Password" value={auth.password} onChange={(password) => set({ password })} isSecret />
        </div>
      )}
      {auth.kind === "key" && (
        <>
          <div className="pair">
            <Field label="Name of the key" value={auth.keyName} onChange={(keyName) => set({ keyName })} />
            <Field label="Key" value={auth.keyValue} onChange={(keyValue) => set({ keyValue })} isSecret />
          </div>
          <Choice label="Where it goes" isLabelled items={[{ id: "header", label: "In a header" }, { id: "query", label: "In the query" }]} value={auth.keyIn} onChange={(keyIn) => set({ keyIn })} />
        </>
      )}
      {auth.kind !== "none" && <p className="hint">{route === "relay" ? "Our relay sees it on the way to the address above, and forgets it." : "Sent to the address above and nowhere else."} It is never saved: not in the history, not in links.</p>}
    </div>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
  isSecret?: boolean;
}

/** One labelled field. Secrets are covered until the visitor wants to see them. */
function Field({ label, value, onChange, isSecret = false }: FieldProps) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="field-box">
        <input id={id} className="input" type={isSecret && !isOpen ? "password" : "text"} value={value} onChange={(event) => onChange(event.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} data-1p-ignore="" data-lpignore="true" />
        {isSecret && (
          <button type="button" className="button" aria-pressed={isOpen} onClick={() => setIsOpen(!isOpen)}>
            {isOpen ? "Hide" : "Show"}
          </button>
        )}
      </span>
    </div>
  );
}
