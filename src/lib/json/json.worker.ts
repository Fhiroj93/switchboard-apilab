import { prettyJson } from "./work";

self.onmessage = ({ data }: MessageEvent<string>) => self.postMessage(prettyJson(data));
