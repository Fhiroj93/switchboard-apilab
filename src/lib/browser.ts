import { prefersCalm } from "@/lib/motion/spring";

/** Small things only a browser can do. */

/** Brings a part of the page into view. "nearest" moves the page only when the part cannot be seen. */
export const goTo = (id: string, block: "start" | "nearest" = "start") => document.getElementById(id)?.scrollIntoView({ behavior: prefersCalm() ? "auto" : "smooth", block });

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, and pages without permission: select a hidden field and copy that.
    const field = document.createElement("textarea");
    field.value = text;
    field.style.cssText = "position:fixed;top:0;opacity:0";
    document.body.append(field);
    field.select();
    const done = document.execCommand("copy");
    field.remove();
    return done;
  }
}

export function download(name: string, content: string | Blob, type = "text/plain") {
  const blob = typeof content === "string" ? new Blob([content], { type: `${type};charset=utf-8` }) : content;
  const address = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  // Some browsers start reading only after this task has ended.
  setTimeout(() => URL.revokeObjectURL(address), 10_000);
}
