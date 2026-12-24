"use client";

import { useEffect, useState } from "react";
import { copyText } from "@/lib/browser";

interface CopyButtonProps {
  label: string;
  /** Read at the moment of the click. */
  text: () => string;
  className?: string;
}

/** Copies a text and says so, on the button and to screen readers. */
export function CopyButton({ label, text, className = "button" }: CopyButtonProps) {
  const [said, setSaid] = useState<"copied" | "failed" | null>(null);
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), 2000);
    return () => clearTimeout(timer);
  }, [said]);
  return (
    <button type="button" className={`${className} copy`} onClick={async () => setSaid((await copyText(text())) ? "copied" : "failed")}>
      <span aria-live="polite">{said === "copied" ? "Copied" : said === "failed" ? "Not copied" : label}</span>
      {/* Keeps the button as wide as its longest word, so nothing next to it moves. */}
      <span className="copy-room" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}
