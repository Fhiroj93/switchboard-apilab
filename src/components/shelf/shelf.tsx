"use client";

import type { ClipboardEvent, FormEvent } from "react";
import { callStore, hangUp, send } from "@/lib/app/calls";
import { draftStore, edit, editUrl, takeCommand } from "@/lib/app/desk";
import { goTo } from "@/lib/browser";
import { looksLikeCurl } from "@/lib/curl/import";
import { METHODS } from "@/lib/request/types";
import { useStore } from "@/lib/store";
import "./shelf.css";

/** On a phone the board is above the button, so the call can be watched, and the answer is below. */
const isPhone = () => matchMedia("(max-width: 899px)").matches;

export function Shelf() {
  const { method, url } = useStore(draftStore);
  const state = useStore(callStore);
  const isCalling = state.phase === "calling";
  const hasAnswer = state.phase === "answered" || state.phase === "failed";

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isCalling) return hangUp();
    void send();
    // A call that could not even start leaves a message above the request.
    if (callStore.read().phase !== "calling") goTo("notice", "nearest");
    else if (isPhone()) goTo("board");
  };
  const onPaste = (event: ClipboardEvent) => {
    const text = event.clipboardData.getData("text");
    if (!looksLikeCurl(text)) return;
    // A one-line field would join the lines of the command and break it, so it is read before that.
    event.preventDefault();
    takeCommand(text);
  };

  return (
    <form className="shelf" onSubmit={onSubmit} aria-label="Address and method">
      <div className="frame shelf-row">
        <fieldset className="keys">
          <legend className="sr-only">Method</legend>
          {METHODS.map((name) => (
            <label key={name} className="key">
              <input type="radio" className="sr-only" name="method" value={name} checked={name === method} onChange={() => edit({ method: name })} />
              <span className="label">{name}</span>
            </label>
          ))}
        </fieldset>
        <div className="address">
          <label htmlFor="address">
            Address <span className="address-hint">You can also paste a cURL command here.</span>
          </label>
          <input id="address" className="address-field code" value={url} onChange={(event) => editUrl(event.target.value)} onPaste={onPaste} placeholder="https://api.example.com/books" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} inputMode="url" enterKeyHint="send" />
        </div>
        <div className="shelf-end">
          <button type="submit" className="send label" title="Ctrl + Enter">
            {isCalling ? "Hang up" : "Send"}
          </button>
          {hasAnswer && (
            <button type="button" className="see-answer" onClick={() => goTo("answer")}>
              See the answer
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
