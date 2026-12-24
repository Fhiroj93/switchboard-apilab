/** Puts text at the cursor in the way typing does, so the browser's own undo keeps working. */
export function typeIn(field: HTMLTextAreaElement, text: string) {
  if (document.execCommand(text ? "insertText" : "delete", false, text)) return;
  field.setRangeText(text, field.selectionStart, field.selectionEnd, "end");
  field.dispatchEvent(new Event("input", { bubbles: true }));
}
