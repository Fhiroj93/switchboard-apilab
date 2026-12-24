"use client";

import { useMemo } from "react";
import { useAnswer } from "@/lib/worker/use-answer";
import { prettyJson, type PrettyAnswer } from "./work";

/** Up to this length the result is there before the next frame, so a worker would only add delay. */
const SMALL = 150_000;
const makeWorker = () => new Worker(new URL("./json.worker.ts", import.meta.url));

/** Formats JSON. Big answers are formatted in another thread, so the page never stops. Null asks for nothing. */
export function usePretty(text: string | null): PrettyAnswer | null {
  const small = text !== null && text.length <= SMALL;
  const quick = useMemo(() => (small ? prettyJson(text) : null), [small, text]);
  const { answer, busy } = useAnswer<string, PrettyAnswer>(makeWorker, small ? null : text);
  return small ? quick : busy ? null : (answer ?? null);
}
