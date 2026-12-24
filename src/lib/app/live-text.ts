import { explainStatus } from "@/data/status-codes";
import { formatBytes } from "@/lib/words";
import type { CallState } from "./calls";

export const formatMs = (ms: number) => (ms < 10 ? `${ms.toFixed(1)} ms` : ms < 9995 ? `${Math.round(ms).toLocaleString("en")} ms` : `${(ms / 1000).toFixed(1)} s`);

/** The same news as the flaps, for everyone who cannot see them. */
export function liveText(state: CallState): string {
  switch (state.phase) {
    case "idle":
      return "";
    case "calling":
      return "Calling.";
    case "failed":
      return `No answer. ${state.failure.title}.`;
    case "answered": {
      const { code, name, says } = explainStatus(state.answer.status);
      return `${code} ${name}. ${says} ${formatMs(state.answer.timing.total)}, ${formatBytes(state.answer.bytes.length)}.`;
    }
  }
}
