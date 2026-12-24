import { LESSONS } from "@/data/lessons";
import { makeDraft } from "@/lib/request/draft";
import type { Prepared } from "@/lib/request/prepare";
import { Store } from "@/lib/store";
import { lay } from "./desk";

/** Which lesson is open and how far it is. Only the names of finished lessons are saved. */
export interface Progress {
  /** The open lesson, if any. */
  id: string | null;
  /** The next step. When it equals the number of steps, the lesson is finished. */
  step: number;
  hint: string | null;
  done: readonly string[];
}

const KEY = "switchboard.lessons";
export const lessonStore = new Store<Progress>({ id: null, step: 0, hint: null, done: [] });

const change = (next: Partial<Progress>) => lessonStore.write({ ...lessonStore.read(), ...next });

export function loadLessons() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(saved)) change({ done: LESSONS.map((lesson) => lesson.id).filter((id) => saved.includes(id)) });
  } catch {
    // Without storage the ticks last until the page is closed.
  }
}

export function openLesson(id: string) {
  const lesson = LESSONS.find((item) => item.id === id);
  if (!lesson) return;
  change({ id, step: 0, hint: null });
  lay(makeDraft(lesson.start), { keepCode: false });
}

export const closeLesson = () => change({ id: null, step: 0, hint: null });

/** Looks at a finished call and moves the open lesson on, or says what to change. */
export function judge(request: Prepared, status: number) {
  const { id, step, done } = lessonStore.read();
  const lesson = LESSONS.find((item) => item.id === id);
  const current = lesson?.steps[step];
  if (!lesson || !current) return;
  if (status === 0) return change({ hint: "No answer came, so this step still waits for you. Lessons work best straight from your browser." });
  const verdict = current.check({ method: request.method, url: new URL(request.url), headers: request.headers, body: request.body?.kind === "text" ? request.body.text : "", status });
  if (verdict !== true) return change({ hint: verdict });
  const isLast = step + 1 === lesson.steps.length;
  if (!isLast || done.includes(lesson.id)) return change({ step: step + 1, hint: null });
  const finished = [...done, lesson.id];
  change({ step: step + 1, hint: null, done: finished });
  try {
    localStorage.setItem(KEY, JSON.stringify(finished));
  } catch {
    // The tick then lasts until the page is closed.
  }
}

export const lessonAfter = (id: string) => LESSONS[LESSONS.findIndex((lesson) => lesson.id === id) + 1];
