"use client";

import { useMemo, useState } from "react";
import { CodeView } from "@/components/parts/code-view";
import { Tabs } from "@/components/parts/tabs";
import { explainStatus } from "@/data/status-codes";
import { formatMs } from "@/lib/app/live-text";
import { openTab } from "@/lib/app/desk";
import { headerOf, type ReadAnswer } from "@/lib/call/kind";
import { writeSent } from "@/lib/call/sent";
import type { Answer, Call } from "@/lib/call/types";
import { formatBytes, plural } from "@/lib/words";
import { AnswerBody } from "./answer-body";
import { AnswerHeaders } from "./answer-headers";
import { TimingStrip } from "./timing-strip";

type Part = "body" | "headers" | "sent";

export function Answered({ call, answer, read }: { call: Call; answer: Answer; read: ReadAnswer }) {
  const [part, setPart] = useState<Part>("body");
  const { code, name, says } = explainStatus(answer.status);
  const sent = useMemo(() => writeSent(call.request, call.route), [call]);
  return (
    <div>
      <p className="meaning">{says}</p>
      <Advice answer={answer} />
      <dl className="facts">
        <Fact name="Status">
          {code} {name}
        </Fact>
        <Fact name="Time">{formatMs(answer.timing.total)}</Fact>
        <Fact name="Size">{formatBytes(answer.bytes.length)}</Fact>
        <Fact name="Kind">{read.type || "not said"}</Fact>
      </dl>
      <TimingStrip timing={answer.timing} />
      {answer.redirected && <p className="hint">The server sent us on. The answer comes from {answer.url}</p>}
      {call.request.notes.map((note) => (
        <p key={note} className="hint">
          {note}
        </p>
      ))}
      <Tabs
        name="answer"
        label="Parts of the answer"
        className="answer-tabs"
        value={part}
        onChange={setPart}
        items={[
          { id: "body", label: "Body" },
          { id: "headers", label: "Headers", count: answer.headers.length },
          { id: "sent", label: "Sent" },
        ]}
      >
        {part === "body" && <AnswerBody answer={answer} read={read} method={call.request.method} />}
        {part === "headers" && <AnswerHeaders answer={answer} route={call.route} />}
        {part === "sent" && (
          <>
            <CodeView text={sent} language="http" label="The request that was sent" wrap />
            <p className="hint sent-hint">
              This is the message as it travels. {call.route === "direct" ? "Your browser adds a few lines of its own, such as User-Agent, Accept and Origin." : "The relay adds its own User-Agent, and the API sees our server, not you."}
            </p>
          </>
        )}
      </Tabs>
    </div>
  );
}

const Fact = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
);

/** What to do next. Only shown when something is left to do. */
function Advice({ answer: { status, headers } }: { answer: Answer }) {
  if (status < 300) return null;
  const { next } = explainStatus(status);
  const allow = status === 405 && headerOf(headers, "allow");
  const wait = status === 429 && Number(headerOf(headers, "retry-after"));
  return (
    <p className="advice">
      {allow ? `This address takes ${allow}.` : wait ? `Wait ${plural(wait, "second")}, then call again.` : next}{" "}
      {status === 401 && (
        <button type="button" className="text-link" onClick={() => openTab("auth")}>
          Open Auth
        </button>
      )}
    </p>
  );
}
