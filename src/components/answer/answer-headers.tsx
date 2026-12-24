import { knownHeader } from "@/data/headers";
import type { Answer } from "@/lib/call/types";
import type { Route } from "@/lib/request/types";

/** The headers of the answer, with a few words about the ones that people meet often. */
export function AnswerHeaders({ answer, route }: { answer: Answer; route: Route }) {
  const isForeign = route === "direct" && new URL(answer.url).origin !== location.origin;
  return (
    <>
      <dl className="headers">
        {answer.headers.map(([name, value], i) => (
          <div key={`${name}-${i}`}>
            <dt className="code">{name}</dt>
            <dd>
              <span className="code">{value}</span>
              {knownHeader(name) && <span className="hint">{knownHeader(name)!.says}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {isForeign && <p className="hint sent-hint">Browsers show a web page only some headers of other sites. The relay shows all of them.</p>}
    </>
  );
}
