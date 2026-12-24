"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

/** Height of one line of code in pixels. The same number is in code.css as --line-height. */
export const LINE = 21;
/** Lines drawn above and below what can be seen, so fast scrolling does not show gaps. */
const SPARE = 24;

/** Works out which lines of a long text can be seen, so only those have to be drawn. */
export function useLineWindow(box: RefObject<HTMLElement | null>, count: number, height = LINE) {
  const [view, setView] = useState({ top: 0, height: 600 });
  useLayoutEffect(() => {
    const element = box.current!;
    const measure = () => setView({ top: element.scrollTop, height: element.clientHeight });
    const size = new ResizeObserver(measure);
    size.observe(element);
    element.addEventListener("scroll", measure, { passive: true });
    return () => {
      size.disconnect();
      element.removeEventListener("scroll", measure);
    };
  }, [box]);
  const first = Math.max(0, Math.min(count - 1, Math.floor(view.top / height)) - SPARE);
  const last = Math.min(count, Math.ceil((view.top + view.height) / height) + SPARE);
  return { first, last, top: view.top };
}
