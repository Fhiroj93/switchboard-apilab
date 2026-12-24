"use client";

import { useEffect, useRef } from "react";

/** Counts the seconds of a running call. It writes past React, because nothing else has to be drawn again. */
export function Clock() {
  const field = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const began = performance.now();
    const timer = setInterval(() => {
      if (field.current) field.current.textContent = `${((performance.now() - began) / 1000).toFixed(1)} s`;
    }, 100);
    return () => clearInterval(timer);
  }, []);
  return (
    <span ref={field} className="code clock" aria-hidden="true">
      0.0 s
    </span>
  );
}
