import type { Prepared } from "@/lib/request/prepare";
import { writeCurl, type Shell } from "./curl";
import { writeAxios, writeFetch, type Reading } from "./javascript";
import { maskSecrets } from "./mask";
import { writePython } from "./python";

export const LANGUAGES = [
  { id: "curl", label: "cURL", highlight: "shell" },
  { id: "fetch", label: "fetch", highlight: "typescript" },
  { id: "axios", label: "axios", highlight: "typescript" },
  { id: "python", label: "Python", highlight: "python" },
] as const;
export type LanguageId = (typeof LANGUAGES)[number]["id"];

export interface CodeOptions {
  language: LanguageId;
  shell: Shell;
  hide: boolean;
  reading: Reading;
}

/** Writes the code for a request. `secrets` are the names of the variables that hold keys and passwords, if it has any. */
export function writeCode(request: Prepared, { language, shell, hide, reading }: CodeOptions): { code: string; secrets: string[] } {
  const { request: masked, names } = maskSecrets(request);
  const shown = hide ? masked : request;
  const how: Reading = request.method === "HEAD" ? "none" : reading;
  const write = { curl: () => writeCurl(shown, shell), fetch: () => writeFetch(shown, how), axios: () => writeAxios(shown, how), python: () => writePython(shown, how) };
  return { code: write[language](), secrets: names };
}
