import type { Pair } from "@/lib/request/prepare";
import type { Preset } from "@/lib/request/draft";

/** What a lesson gets to see of a finished call. */
export interface LessonCall {
  method: string;
  url: URL;
  headers: readonly Pair[];
  body: string;
  /** 0 when no answer came. */
  status: number;
}

/** One thing to do. `check` returns true, or a hint for what to change. */
export interface Step {
  task: string;
  check: (call: LessonCall) => true | string;
}

export interface Lesson {
  id: string;
  title: string;
  story: string;
  /** The request that is ready when the lesson opens. */
  start: Preset;
  steps: readonly Step[];
  /** What you know now. */
  done: string;
}
