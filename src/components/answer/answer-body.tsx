"use client";

import { useCallback, useState } from "react";
import { Choice } from "@/components/parts/choice";
import { CodeView } from "@/components/parts/code-view";
import { CopyButton } from "@/components/parts/copy-button";
import { download } from "@/lib/browser";
import type { ReadAnswer } from "@/lib/call/kind";
import type { Answer } from "@/lib/call/types";
import { usePretty } from "@/lib/json/use-pretty";
import type { Method } from "@/lib/request/types";
import { formatBytes } from "@/lib/words";

const LANGUAGE = { json: "json", xml: "xml", html: "xml", text: "text" } as const;

/** A name for the saved file: the last part of the address and an ending that fits. */
const fileName = (url: string, ending: string) => {
  const last = new URL(url).pathname.split("/").filter(Boolean).pop() ?? "answer";
  const name = last.replace(/[^\w.-]+/g, "-").slice(0, 60);
  return name.toLowerCase().endsWith(`.${ending}`) ? name : `${name}.${ending}`;
};

export function AnswerBody({ answer, read, method }: { answer: Answer; read: ReadAnswer; method: Method }) {
  const [view, setView] = useState<"pretty" | "raw">("pretty");
  const pretty = usePretty(read.kind === "json" && view === "pretty" ? read.text : null);
  const { kind } = read;
  const save = () => download(fileName(answer.url, read.ending), new Blob([answer.bytes], { type: read.type || "application/octet-stream" }));

  if (kind === "empty") return <p className="sheet-note">The body is empty. {method === "HEAD" ? "That is the point of HEAD: you get the headers only." : answer.status === 204 ? "204 means exactly that." : ""}</p>;
  if (kind === "image" || kind === "binary") {
    return (
      <div className="stack">
        <p className="sheet-note">
          This is a {read.name}, {formatBytes(answer.bytes.length)}.
        </p>
        {kind === "image" && <Picture bytes={answer.bytes} type={read.type} />}
        <button type="button" className="button button-strong save" onClick={save}>
          Save the file
        </button>
      </div>
    );
  }
  const isPretty = kind === "json" && view === "pretty" && pretty !== null;
  const text = isPretty ? pretty.text : read.text;
  return (
    <>
      <div className="body-tools">
        {kind === "json" && <Choice label="How it is shown" items={[{ id: "pretty", label: "Pretty" }, { id: "raw", label: "As it came" }]} value={view} onChange={setView} />}
        <CopyButton label="Copy" text={() => text} />
        <button type="button" className="button" onClick={save}>
          Save
        </button>
      </div>
      {read.note && <p className="hint">{read.note}</p>}
      {kind === "html" && <p className="hint">This is a web page. It is shown as text, so nothing in it can run.</p>}
      {pretty?.trouble && isPretty && (
        <p className="hint">
          The server says this is JSON, but it has a mistake{pretty.trouble.line ? ` in line ${pretty.trouble.line}` : ""}: {pretty.trouble.message}
        </p>
      )}
      {answer.truncated && <p className="hint">The answer was longer. This is its beginning.</p>}
      <CodeView text={text} language={LANGUAGE[kind]} label="Body of the answer" wrap={kind !== "json" || view === "raw"} />
    </>
  );
}

/** The address of the picture lives exactly as long as the picture. */
function Picture({ bytes, type }: { bytes: Uint8Array<ArrayBuffer>; type: string }) {
  const show = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image) return;
      const address = URL.createObjectURL(new Blob([bytes], { type }));
      image.src = address;
      return () => URL.revokeObjectURL(address);
    },
    [bytes, type],
  );
  return (
    <picture>
      <img ref={show} alt="The picture in the answer" className="picture" />
    </picture>
  );
}
