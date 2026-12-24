"use client";

import { useTheme } from "@/lib/theme";

/** The new lights come on panel by panel, from left to right. */
const panelByPanel = () =>
  document.documentElement.animate({ clipPath: ["inset(0 100% 0 0)", "inset(0 0 0 0)"] }, { duration: 560, easing: "steps(8, end)", pseudoElement: "::view-transition-new(root)" });

export function ThemeLever() {
  const { theme, setTheme } = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  // The name begins with the word on the page, so people who steer by voice can say what they see.
  return (
    <button type="button" className="lever" onClick={() => void setTheme(next, panelByPanel)} aria-label={`${theme === "dark" ? "Dark" : "Light"} colours. Switch to ${next} colours.`}>
      <span className="lever-slot">
        <span className="lever-knob" />
      </span>
      <span className="label lever-word" data-word="light">
        Light
      </span>
      <span className="label lever-word" data-word="dark">
        Dark
      </span>
    </button>
  );
}
