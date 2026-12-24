import { makeDraft, type Preset } from "@/lib/request/draft";
import { prepare, type Prepared } from "@/lib/request/prepare";
import type { Draft } from "@/lib/request/types";

export const ORIGIN = "https://switchboard.example";

export const draftOf = (preset: Partial<Preset> & { url: string }, more: Partial<Draft> = {}): Draft => ({ ...makeDraft({ method: "GET", ...preset }), ...more });

/** Prepares a draft that is known to be right. */
export function ready(draft: Draft): Prepared {
  const { value, trouble } = prepare(draft, ORIGIN);
  if (!value) throw new Error(trouble.message);
  return value;
}
