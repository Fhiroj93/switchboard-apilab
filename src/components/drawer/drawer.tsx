"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { drawerStore } from "@/lib/app/drawer";
import { useStore } from "@/lib/store";
import { HistoryList } from "./history-list";
import { LessonList } from "./lesson-list";
import "./drawer.css";

const TITLES = { lessons: "Six short lessons", history: "Your calls" } as const;

/** The panel at the side. A real dialog, so Escape closes it and the keyboard stays inside. */
export function DrawerPanel() {
  const open = useStore(drawerStore);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open && !dialog.current!.open) dialog.current!.showModal();
    if (!open && dialog.current!.open) dialog.current!.close();
  }, [open]);

  const close = () => drawerStore.write(null);
  const onClick = (event: MouseEvent) => {
    // The dialog itself is only hit where nothing of the panel is: next to it.
    if (event.target === dialog.current) close();
  };

  return (
    <dialog ref={dialog} className="drawer" aria-labelledby="drawer-title" onClose={close} onClick={onClick}>
      {open && (
        <div className="drawer-inside">
          <div className="drawer-head">
            <h2 id="drawer-title">{TITLES[open]}</h2>
            <button type="button" className="button" onClick={close}>
              Close
            </button>
          </div>
          {open === "lessons" ? <LessonList close={close} /> : <HistoryList close={close} />}
        </div>
      )}
    </dialog>
  );
}
