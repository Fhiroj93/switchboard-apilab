import type { Trouble } from "@/lib/outcome";
import { printAll } from "./print";
import { scan } from "./scan";

export interface PrettyAnswer {
  text: string;
  trouble?: Trouble;
}

/** JSON with line breaks. Numbers and escapes stay exactly as the server wrote them. */
export function prettyJson(text: string): PrettyAnswer {
  const { value, trouble } = scan(text);
  return value ? { text: printAll(value, { indent: "  " }) } : { text, trouble };
}
