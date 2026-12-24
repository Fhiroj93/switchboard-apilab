"use client";

import { knownHeader, KNOWN_HEADERS } from "@/data/headers";
import { draftStore, edit, editQuery } from "@/lib/app/desk";
import { usePrepared } from "@/lib/app/use-prepared";
import { isBrowserOnly } from "@/lib/request/prepare";
import { isSecretName, MARK } from "@/lib/request/secrets";
import { newRow } from "@/lib/request/types";
import { useStore } from "@/lib/store";
import { listWords } from "@/lib/words";
import { RowTable } from "./row-table";

/** The two tables that every request has: query and headers. */

export function QueryTab() {
  const { query } = useStore(draftStore);
  return (
    <>
      <RowTable label="Query" rows={query} make={newRow} onChange={editQuery} />
      <p className="hint">The query is the part of the address after the ?. Change it here or there, both always say the same.</p>
    </>
  );
}

const NAMES = KNOWN_HEADERS.filter((header) => header.values).map((header) => header.name);

export function HeadersTab() {
  const { headers, route } = useStore(draftStore);
  const { value: request } = usePrepared();
  const used = headers.filter((row) => row.on && row.name.trim());
  const secret = used.filter((row) => row.value && isSecretName(row.name)).map((row) => row.name);
  const held = used.filter((row) => (route === "direct" ? isBrowserOnly(row.name) : /^cookie$/i.test(row.name))).map((row) => row.name);
  const typed = new Set(used.map((row) => row.name.trim().toLowerCase()));
  const added = request?.headers.filter(([name]) => !typed.has(name.toLowerCase())) ?? [];
  return (
    <>
      <RowTable label="Header" rows={headers} make={newRow} onChange={(next) => edit({ headers: next })} names={NAMES} valuesOf={(name) => knownHeader(name)?.values} />
      {held.length > 0 && <p className="hint hint-strong">{route === "direct" ? `Browsers do not let a web page set ${listWords(held)}, so this call goes out without. The relay can send most of them.` : "Switchboard never sends cookies."}</p>}
      {secret.length > 0 && <p className="hint">{listWords(secret)} {secret.length > 1 ? "are" : "is"} secret, so it never goes into the history or a link.</p>}
      {added.length > 0 && (
        <p className="hint">
          Added for you:{" "}
          {added.map(([name, value], i) => (
            <span key={name}>
              {i > 0 && ", "}
              <span className="code">
                {name}: {name.toLowerCase() === "authorization" || value.includes(MARK) ? "your login" : value}
              </span>
            </span>
          ))}
        </p>
      )}
    </>
  );
}
