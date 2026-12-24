import { PLUG } from "@/lib/motion/cord-view";
import "./cord.css";

const { relief, barrel, collar, tip } = PLUG;
const RIBS = [3, 8, 13, 18];

/** The drawing of cord and plug. It is still: lib/motion/exchange.ts moves the parts with a data attribute. */
export function Cord() {
  return (
    <svg className="cord" aria-hidden="true" focusable="false">
      <path data-cord="" className="cord-shade" />
      <path data-cord="" className="cord-edge" />
      <path data-cord="" className="cord-body" />
      <path data-cord="" className="cord-ribs" />
      <path data-cord="" className="cord-shine" />
      <path data-pulse="" className="cord-pulse" pathLength={100} strokeDasharray="12 200" style={{ opacity: 0 }} />
      <g data-plug="" className="plug">
        {/* As far away as the shadow of the cord, so that both meet without a seam. */}
        <g className="plug-shade" transform="translate(6 10)">
          <rect x="0" y="-8" width={relief} height="16" />
          <rect x={relief} y="-13" width={barrel} height="26" />
        </g>
        <g data-tip="">
          <path className="plug-tip" d={`M0 -5.5H${tip - 9}l3 1.5 2 -1.5q4 1 4 5.5t-4 5.5l-2 -1.5-3 1.5H0z`} />
          <path className="plug-ring" d={`M${tip - 17} -5.5v11M7 -5.5v11`} />
        </g>
        <rect className="plug-relief" x="-4" y="-8" width={relief + 6} height="16" rx="3" />
        {RIBS.map((x) => (
          <path key={x} className="plug-groove" d={`M${x} -8v16`} />
        ))}
        <rect className="plug-barrel" x={relief} y="-13" width={barrel} height="26" rx="2" />
        <rect className="plug-light" x={relief + 5} y="-9.5" width={barrel - 10} height="3" />
        <path className="plug-groove" d={`M${relief + 13} -13v26M${relief + 19} -13v26M${relief + 25} -13v26`} />
        <rect className="plug-band" x={relief + 38} y="-13" width="9" height="26" />
        <rect className="plug-collar" x={relief + barrel} y="-9" width={collar} height="18" />
        <rect className="plug-grip" x="-14" y="-30" width={relief + barrel + collar + tip + 28} height="60" />
      </g>
    </svg>
  );
}
