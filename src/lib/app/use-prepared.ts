"use client";

import { useMemo, useSyncExternalStore } from "react";
import { site } from "@/config/site";
import { prepare } from "@/lib/request/prepare";
import { useStore } from "@/lib/store";
import { draftStore } from "./desk";

const never = () => () => {};
/** Where this page is running. On the server it is the address of the live site. */
export const useOrigin = () => useSyncExternalStore(never, () => location.origin, () => site.url);

/** The request on the desk, worked out in every detail, or what is still wrong with it. */
export function usePrepared() {
  const draft = useStore(draftStore);
  const origin = useOrigin();
  return useMemo(() => prepare(draft, origin), [draft, origin]);
}
