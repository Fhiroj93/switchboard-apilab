"use client";

import { useState } from "react";
import { Choice } from "@/components/parts/choice";
import { CodeView } from "@/components/parts/code-view";
import { CopyButton } from "@/components/parts/copy-button";
import { callStore } from "@/lib/app/calls";
import { usePrepared } from "@/lib/app/use-prepared";
import { LANGUAGES, writeCode, type LanguageId } from "@/lib/code";
import { losesLetters, type Shell } from "@/lib/code/curl";
import { isLocalHost } from "@/lib/request/address";
import { useStore } from "@/lib/store";
import { listWords } from "@/lib/words";

const TERMINAL: Record<Shell, string> = {
  unix: "cURL is already on your computer. Paste this into a terminal.",
  windows: "cURL is already on your computer. Paste this into the Command Prompt: open the Start menu and type cmd. PowerShell reads quotes in another way.",
};
const NEEDS: Record<Exclude<LanguageId, "curl">, string> = {
  fetch: "Runs in browsers, and in Node from version 18.",
  axios: "Install it first with npm install axios.",
  python: "Install it first with pip install requests.",
};

/** The request as code. It always says exactly what the page would send. */
export function CodeTab() {
  const { value: request, trouble } = usePrepared();
  const state = useStore(callStore);
  const [language, setLanguage] = useState<LanguageId>("curl");
  const [shell, setShell] = useState<Shell>(() => (typeof navigator !== "undefined" && /Windows/.test(navigator.userAgent) ? "windows" : "unix"));
  const [hide, setHide] = useState(true);
  if (!request) return <p className="hint">{trouble.message} {trouble.hint} Then the code appears here.</p>;

  // The last answer to this address shows whether there is JSON to read.
  const isSame = state.phase === "answered" && state.call.request.url === request.url;
  const reading = isSame && state.read.kind !== "json" ? "text" : "json";
  const { code, secrets } = writeCode(request, { language, shell, hide, reading });
  const { highlight } = LANGUAGES.find((item) => item.id === language)!;
  return (
    <div className="stack">
      <div className="code-tools">
        <Choice label="Language" items={LANGUAGES} value={language} onChange={setLanguage} />
        {language === "curl" && <Choice label="Terminal" items={[{ id: "unix", label: "Mac, Linux" }, { id: "windows", label: "Windows" }]} value={shell} onChange={setShell} />}
        <CopyButton label="Copy code" text={() => code} className="button button-strong" />
      </div>
      <div className="code-box">
        <CodeView text={code} language={highlight} label={`The request as ${LANGUAGES.find((item) => item.id === language)!.label}`} wrap />
      </div>
      {secrets.length > 0 && (
        <label className="check-line">
          <input type="checkbox" className="check" checked={hide} onChange={(event) => setHide(event.target.checked)} />
          Keep my secrets out of the code
        </label>
      )}
      <p className="hint">
        {language === "curl" ? TERMINAL[shell] : NEEDS[language]}
        {secrets.length > 0 && hide && ` It reads your secret from the environment: set ${listWords(secrets)} before you run it.`}
        {language === "curl" && shell === "windows" && losesLetters(request) && " Letters outside English can get lost on the Windows command line. Python or fetch send them as they are."}
        {isLocalHost(new URL(request.url).hostname) && " This address works on your computer only."}
      </p>
    </div>
  );
}
