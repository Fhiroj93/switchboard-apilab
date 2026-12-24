"use client";

import { LESSONS } from "@/data/lessons";
import { lessonStore, openLesson } from "@/lib/app/lessons";
import { useStore } from "@/lib/store";

export function LessonList({ close }: { close: () => void }) {
  const { done } = useStore(lessonStore);
  return (
    <>
      <p>Each one takes about two minutes. You make real calls to the practice API of this site, and it tells you what to change when something goes wrong.</p>
      <ol className="lesson-list">
        {LESSONS.map(({ id, title, steps }) => (
          <li key={id}>
            <button
              type="button"
              className="drawer-item"
              onClick={() => {
                openLesson(id);
                close();
              }}
            >
              <span className="step" data-state={done.includes(id) ? "done" : "next"}>
                <span className="step-mark" aria-hidden="true" />
                <span className="drawer-item-title">{title}</span>
              </span>
              <span className="hint">{done.includes(id) ? "Done" : `${steps.length} steps`}</span>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}
