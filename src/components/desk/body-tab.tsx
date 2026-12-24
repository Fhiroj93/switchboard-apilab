"use client";

import { useMemo, useRef } from "react";
import { Choice } from "@/components/parts/choice";
import { CodeEditor } from "@/components/parts/code-editor";
import { draftStore, edit } from "@/lib/app/desk";
import { prettyJson } from "@/lib/json/work";
import { offsetOf } from "@/lib/outcome";
import { hasNoBody, newFormRow, newRow, RAW_TYPES, type BodyDraft, type BodyKind, type FormRow } from "@/lib/request/types";
import { useStore } from "@/lib/store";
import { formatBytes } from "@/lib/words";
import { RowTable } from "./row-table";

const KINDS: readonly { id: BodyKind; label: string }[] = [
  { id: "none", label: "None" },
  { id: "json", label: "JSON" },
  { id: "form", label: "Form data" },
  { id: "urlencoded", label: "URL-encoded" },
  { id: "raw", label: "Text" },
];
const TEXT_NAMES: Record<(typeof RAW_TYPES)[number], string> = { "text/plain": "Plain text", "application/xml": "XML", "text/html": "HTML", "text/csv": "CSV", "application/graphql": "GraphQL" };

export function BodyTab() {
  const { body, method } = useStore(draftStore);
  const set = (change: Partial<BodyDraft>) => edit({ body: { ...body, ...change } });
  return (
    <div className="stack">
      <Choice label="Kind of body" items={KINDS} value={body.kind} onChange={(kind) => set({ kind })} />
      {body.kind !== "none" && hasNoBody(method) && <p className="hint hint-strong">{method} calls go out without a body. Press POST, PUT or PATCH to send this one.</p>}
      {body.kind === "none" && <p className="hint">Nothing goes along. That is right for GET, and often for DELETE.</p>}
      {body.kind === "json" && <JsonBody value={body.json} onChange={(json) => set({ json })} />}
      {body.kind === "form" && (
        <>
          <RowTable<FormRow> label="Field" rows={body.form} make={newFormRow} onChange={(form) => set({ form })} valueCell={(row, change, label) => <FormValue row={row} change={change} label={label} />} />
          <p className="hint">The way a web form with files is sent. Its name is multipart/form-data.</p>
        </>
      )}
      {body.kind === "urlencoded" && (
        <>
          <RowTable label="Field" rows={body.pairs} make={newRow} onChange={(pairs) => set({ pairs })} />
          <p className="hint">The way a simple web form is sent: name=Asha&amp;city=Paris.</p>
        </>
      )}
      {body.kind === "raw" && (
        <>
          <label className="field">
            <span>Kind of text</span>
            <select className="input" value={body.rawType} onChange={(event) => set({ rawType: event.target.value })}>
              {RAW_TYPES.map((type) => (
                <option key={type} value={type}>
                  {TEXT_NAMES[type]} ({type})
                </option>
              ))}
            </select>
          </label>
          <CodeEditor label="Text of the body" value={body.raw} onChange={(raw) => set({ raw })} />
        </>
      )}
    </div>
  );
}

function FormValue({ row, change, label }: { row: FormRow; change: (next: Partial<FormRow>) => void; label: string }) {
  return (
    <span className="form-value">
      {row.isFile ? (
        <label className="input file">
          <input type="file" className="sr-only" aria-label={label} onChange={(event) => change({ file: event.target.files?.[0] ?? null, fileName: event.target.files?.[0]?.name ?? row.fileName })} />
          <span>{row.file ? `${row.file.name}, ${formatBytes(row.file.size)}` : row.fileName ? `Choose ${row.fileName} again` : "Choose a file"}</span>
        </label>
      ) : (
        <input className="input" value={row.value} placeholder="value" onChange={(event) => change({ value: event.target.value })} aria-label={label} autoComplete="off" autoCapitalize="off" spellCheck={false} />
      )}
      <button type="button" className="button" aria-pressed={row.isFile} aria-label={`${label}: send a file`} onClick={() => change({ isFile: !row.isFile, file: null, fileName: "" })}>
        {row.isFile ? "Text" : "File"}
      </button>
    </span>
  );
}

/** The JSON editor says where a mistake is before the server has to. */
function JsonBody({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  // Very long bodies are checked by the server only, so typing stays quick.
  const pretty = useMemo(() => (value.trim() && value.length < 200_000 ? prettyJson(value) : null), [value]);
  const trouble = pretty?.trouble;
  const goThere = () => {
    if (!trouble?.line || !field.current) return;
    const at = offsetOf(value, trouble.line, trouble.column);
    field.current.focus();
    field.current.setSelectionRange(at, at + 1);
  };
  return (
    <>
      <CodeEditor label="JSON body" value={value} onChange={onChange} field={field} wrongLine={trouble?.line} aria-invalid={trouble ? true : undefined} aria-describedby="json-says" />
      <div className="json-foot">
        <p id="json-says" className="hint" aria-live="polite">
          {trouble ? (
            <>
              {trouble.line ? `Line ${trouble.line}: ` : ""}
              {trouble.message} {trouble.hint}{" "}
              {trouble.line && (
                <button type="button" className="text-link" onClick={goThere}>
                  Go there
                </button>
              )}
            </>
          ) : value.trim() ? (
            "This is valid JSON."
          ) : (
            'Names and texts in double quotes: {"title": "Tea"}'
          )}
        </p>
        <button type="button" className="button" disabled={!pretty || Boolean(trouble) || pretty.text === value} onClick={() => pretty && onChange(pretty.text)}>
          Tidy up
        </button>
      </div>
    </>
  );
}
