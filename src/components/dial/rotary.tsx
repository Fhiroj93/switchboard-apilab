"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { angleOf, DIGITS, pointAt, STOP, type Digit } from "@/lib/dial/turn";
import { Spinner } from "@/lib/dial/spinner";

const HOLES = 72;
const hook = pointAt(STOP, 98);
const hookEnd = pointAt(STOP - 3, 60);

interface RotaryProps {
  onDial: (digit: Digit) => void;
  /** The paper card in the middle: a word and a short line. */
  card: readonly [string, string];
}

/** A telephone dial. Put a finger in a hole and turn it to the hook, or just click a hole. */
export function Rotary({ onDial, card }: RotaryProps) {
  const wheel = useRef<SVGGElement>(null);
  const spinner = useRef<Spinner | null>(null);
  const tapped = useRef(true);

  useEffect(() => {
    const made = (spinner.current = new Spinner(wheel.current!, onDial));
    return () => made.destroy();
  }, [onDial]);

  /** The direction from the middle of the dial to the finger. */
  const angleFrom = (event: PointerEvent<SVGElement>) => {
    const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
    return (Math.atan2(box.top + box.height / 2 - event.clientY, event.clientX - box.left - box.width / 2) * 180) / Math.PI;
  };

  return (
    <svg className="rotary" viewBox="-104 -104 208 208" role="group" aria-label="Dial">
      <circle r="102" className="rotary-base" />
      {DIGITS.map((digit) => {
        const { x, y } = pointAt(angleOf(digit), HOLES);
        return (
          <text key={digit} x={x} y={y - 1} className="rotary-digit label" textAnchor="middle" dominantBaseline="central" aria-hidden="true">
            {digit}
          </text>
        );
      })}
      <g ref={wheel} className="rotary-wheel">
        <path className="rotary-plate" fillRule="evenodd" d={`M0 -96A96 96 0 1 1 0 96A96 96 0 1 1 0 -96Z${DIGITS.map((digit) => holePath(digit)).join("")}`} />
        <circle r="40" className="rotary-middle" />
        {DIGITS.map((digit) => {
          const { x, y } = pointAt(angleOf(digit), HOLES);
          return (
            <circle
              key={digit}
              cx={x}
              cy={y}
              r="16"
              className="rotary-hole"
              role="button"
              tabIndex={0}
              aria-label={`Dial ${digit}`}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                spinner.current?.hold(digit, angleFrom(event));
              }}
              onPointerMove={(event) => spinner.current?.move(angleFrom(event))}
              onPointerUp={() => (tapped.current = spinner.current?.letGo() ?? false)}
              onPointerCancel={() => (tapped.current = spinner.current?.letGo() ?? false)}
              onClick={() => {
                if (tapped.current) spinner.current?.dial(digit);
                tapped.current = true;
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                spinner.current?.dial(digit);
              }}
            />
          );
        })}
      </g>
      <g className="rotary-card" textAnchor="middle" aria-hidden="true">
        <text className="label" y="1">
          {card[0]}
        </text>
        <text className="rotary-card-line" y="11">
          {card[1]}
        </text>
      </g>
      <path className="rotary-hook" d={`M${hook.x} ${hook.y}L${hookEnd.x} ${hookEnd.y}`} />
    </svg>
  );
}

function holePath(digit: Digit) {
  const { x, y } = pointAt(angleOf(digit), HOLES);
  return `M${x} ${y - 14}a14 14 0 1 0 0 28a14 14 0 1 0 0 -28Z`;
}
