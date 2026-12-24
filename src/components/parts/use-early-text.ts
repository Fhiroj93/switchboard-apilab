"use client";

import { useEffectEvent, useLayoutEffect, type RefObject } from "react";

/**
 * On a slow connection somebody may paste before the page has started. The text is in the field then, but
 * nobody has noticed, and the next redraw would empty the field again. So it is taken over first.
 */
export function useEarlyText(field: RefObject<HTMLInputElement | HTMLTextAreaElement | null>, value: string, onChange: (next: string) => void) {
  const takeOver = useEffectEvent(() => {
    const early = field.current?.value;
    if (early && !value) onChange(early);
  });
  useLayoutEffect(() => {
    takeOver();
  }, []);
}
