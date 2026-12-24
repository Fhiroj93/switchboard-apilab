import { formatMs } from "@/lib/app/live-text";
import type { StageName, Timing } from "@/lib/call/types";

const NAMES: readonly (readonly [StageName, string])[] = [
  ["find", "Find"],
  ["connect", "Connect"],
  ["secure", "Secure"],
  ["wait", "Wait"],
  ["receive", "Receive"],
];

/** Where the time went. The bar is true to scale, the words below name each part from left to right. */
export function TimingStrip({ timing }: { timing: Timing }) {
  const parts = NAMES.flatMap(([id, name]) => (timing[id] === undefined ? [] : [{ id, name, ms: timing[id] }]));
  return (
    <figure className="timing">
      <div className="timing-bar" aria-hidden="true">
        {parts.map(({ id, ms }) => (
          <span key={id} data-stage={id} style={{ flexGrow: Math.max(ms, 0.01) }} />
        ))}
      </div>
      <figcaption>
        {parts.map(({ id, name, ms }) => (
          <span key={id} className="timing-part" data-stage={id}>
            {name} <span className="code">{formatMs(ms)}</span>
          </span>
        ))}
        <span className="timing-by">{timing.by === "relay" ? "Measured by our relay." : timing.find === undefined ? "Measured by your browser. Some steps are missing, because the line was still open or the API does not share them." : "Measured by your browser."}</span>
      </figcaption>
    </figure>
  );
}
