import type { Preset } from "@/lib/request/draft";

/** The ready-made lines on the board. Addresses that start with a slash belong to the practice API of this site. */
export interface Line {
  id: string;
  label: string;
  /** Written small next to the label. */
  detail: string;
  preset: Preset;
}

export const LINES: readonly Line[] = [
  { id: "books", label: "Books", detail: "GET /books", preset: { method: "GET", url: "/api/practice/books?genre=mystery&limit=2" } },
  {
    id: "new-book",
    label: "New book",
    detail: "POST /books",
    preset: { method: "POST", url: "/api/practice/books", json: '{\n  "title": "My first call",\n  "author": "You",\n  "year": 2026\n}' },
  },
  { id: "members", label: "Members only", detail: "GET /auth", preset: { method: "GET", url: "/api/practice/auth/bearer" } },
  { id: "wrong-number", label: "Wrong number", detail: "GET /books/99", preset: { method: "GET", url: "/api/practice/books/99" } },
  { id: "slow", label: "Slow line", detail: "GET /delay/3", preset: { method: "GET", url: "/api/practice/delay/3" } },
  { id: "busy", label: "Busy line", detail: "GET /limited", preset: { method: "GET", url: "/api/practice/limited" } },
  { id: "weather", label: "Weather", detail: "open-meteo.com", preset: { method: "GET", url: "https://api.open-meteo.com/v1/forecast?latitude=48.86&longitude=2.35&current=temperature_2m,wind_speed_10m" } },
];

/** The last line on the board takes any other address. */
export const OWN_LINE = "own";
