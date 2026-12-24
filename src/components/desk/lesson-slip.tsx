"use client";

import { LESSONS } from "@/data/lessons";
import { drawerStore } from "@/lib/app/drawer";
import { closeLesson, lessonAfter, lessonStore, openLesson } from "@/lib/app/lessons";
import { useStore } from "@/lib/store";

/** The open lesson, right next to the thing it teaches. Without one it is a single line. */
export function LessonSlip() {
  const { id, step, hint, done } = useStore(lessonStore);
  const at = LESSONS.findIndex((lesson) => lesson.id === id);
  const lesson = LESSONS[at];
  if (!lesson) {
    const next = LESSONS.find((item) => !done.includes(item.id));
    return (
      <p className="lesson-line">
        {done.length === 0 ? "New to APIs? Six short lessons with real calls." : next ? `${done.length} of 6 lessons done.` : "All six lessons done."}{" "}
        <button type="button" className="text-link lesson-open" onClick={() => (next && done.length === 0 ? openLesson(next.id) : drawerStore.write("lessons"))}>
          {done.length === 0 ? "Start the first one" : next ? "Go on" : "See them again"}
        </button>
      </p>
    );
  }
  const isDone = step === lesson.steps.length;
  const next = lessonAfter(lesson.id);
  return (
    <section className="lesson" aria-labelledby="lesson-title">
      <div className="lesson-head">
        <h3 id="lesson-title">{lesson.title}</h3>
        <button type="button" className="text-link lesson-open" onClick={closeLesson}>
          Close lesson
        </button>
      </div>
      <p>{lesson.story}</p>
      <ol className="steps" aria-label={`Lesson ${at + 1} of ${LESSONS.length}`}>
        {lesson.steps.map(({ task }, i) => (
          <li key={task} className="step" data-state={i < step ? "done" : i === step ? "now" : "later"} aria-current={i === step ? "step" : undefined}>
            <span className="step-mark" aria-hidden="true" />
            <span>
              {task}
              {i < step && <span className="sr-only"> Done.</span>}
            </span>
          </li>
        ))}
      </ol>
      <div aria-live="polite">
        {hint && <p className="lesson-hint">{hint}</p>}
        {isDone && (
          <div className="lesson-done">
            <p>{lesson.done}</p>
            {next ? (
              <button type="button" className="button button-strong" onClick={() => openLesson(next.id)}>
                Next: {next.title}
              </button>
            ) : (
              <p>That was the last lesson. Now try it with an API you like.</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
