"use client";

import { useEffect, type KeyboardEvent } from "react";
import { LESSONS } from "@/data/lessons";
import { callStore, send, start } from "@/lib/app/calls";
import { drawerStore } from "@/lib/app/drawer";
import { historyStore } from "@/lib/app/history";
import { lessonStore } from "@/lib/app/lessons";
import { useStore } from "@/lib/store";
import { AnswerPanel } from "./answer/answer";
import { Board } from "./board/board";
import { Desk } from "./desk/desk";
import { DrawerPanel } from "./drawer/drawer";
import { Shelf } from "./shelf/shelf";

/** The buttons that open the side panel. On wide screens they stand in the top row, on phones above the desk. */
export function ToolButtons({ place }: { place: "top" | "desk" }) {
  const { done } = useStore(lessonStore);
  const entries = useStore(historyStore);
  return (
    <div className="tool-buttons" data-place={place}>
      <button type="button" className="top-tool" onClick={() => drawerStore.write("lessons")}>
        Lessons{" "}
        {done.length > 0 && (
          <span className="code">
            {done.length}/{LESSONS.length}
          </span>
        )}
      </button>
      <button type="button" className="top-tool" onClick={() => drawerStore.write("history")}>
        History {entries.length > 0 && <span className="code">{entries.length}</span>}
      </button>
    </div>
  );
}

/** The tool itself: the board on top, the shelf with the address, and the desk with both sides of the call. */
export function Switchboard() {
  useEffect(start, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || callStore.read().phase === "calling") return;
    event.preventDefault();
    void send();
  };

  return (
    <div onKeyDown={onKeyDown}>
      <Board />
      <Shelf />
      <div className="tool">
        <ToolButtons place="desk" />
        <div className="frame sides tool-sides">
          <Desk />
          <AnswerPanel />
        </div>
      </div>
      <DrawerPanel />
    </div>
  );
}
