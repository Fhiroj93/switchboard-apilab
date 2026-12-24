/** Languages that the code views can mark. Anything else is shown plain. */
export type Language = "json" | "xml" | "typescript" | "python" | "shell" | "http" | "text";
type Paint = "" | "name" | "string" | "word" | "soft";
export type Token = readonly [text: string, paint: Paint];

type Rule = readonly [pattern: RegExp, paint: Paint];

const quoted = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/;
const number = /(?<![\w.])-?\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?(?![\w.])/;
const words = (list: string) => new RegExp(`\\b(?:${list.replaceAll(" ", "|")})\\b`);

const rules: Record<Exclude<Language, "text">, readonly Rule[]> = {
  json: [
    [/"(?:[^"\\]|\\.)*"(?=\s*:)/, "name"],
    [/"(?:[^"\\]|\\.)*"/, "string"],
    [words("true false null"), "word"],
    [/[{}[\],:]/, "soft"],
  ],
  xml: [
    [/<!--.*?(?:-->|$)/, "soft"],
    [/<\/?[\w:.-]+|\/?>/, "name"],
    [/(?<=\s)[\w:.@-]+(?==)/, ""],
    [/"[^"]*"|'[^']*'/, "string"],
    [/&[\w#]+;/, "word"],
  ],
  typescript: [
    [/\/\/.*/, "soft"],
    [/"(?:[^"\\]|\\.)*"/, "string"],
    [words("import from const new await async true false null process"), "word"],
    [number, "string"],
  ],
  python: [
    [/#.*/, "soft"],
    [quoted, "string"],
    [words("import from True False None print"), "word"],
    [number, "string"],
  ],
  shell: [
    [/^curl\b/, "word"],
    [/(?<=^|\s)--[\w-]+/, "name"],
    [/'[^']*'|\^?"(?:[^"\\]|\\.)*"/, "string"],
    [/[\\^]$/, "soft"],
  ],
  http: [
    [/^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/, "word"],
    [/^[\w-]+(?=: )/, "name"],
  ],
};

const ready = new Map<Language, { pattern: RegExp; paints: Paint[] }>();

/** Joins the rules of a language into one pattern, once. */
function patternOf(language: Exclude<Language, "text">) {
  const known = ready.get(language);
  if (known) return known;
  const list = rules[language];
  const made = { pattern: new RegExp(list.map(([rule]) => `(${rule.source})`).join("|"), "g"), paints: list.map(([, paint]) => paint) };
  ready.set(language, made);
  return made;
}

/** Lines longer than this are shown plain. Marking them would take longer than reading them. */
const LONGEST = 4000;

/** Splits one line into marked parts. It only looks at that line, which is enough for reading. */
export function highlight(line: string, language: Language): readonly Token[] {
  if (language === "text" || line.length > LONGEST) return [[line, ""]];
  const { pattern, paints } = patternOf(language);
  const tokens: Token[] = [];
  let from = 0;
  for (const match of line.matchAll(pattern)) {
    if (match.index > from) tokens.push([line.slice(from, match.index), ""]);
    tokens.push([match[0], paints[match.slice(1).findIndex((group) => group !== undefined)]]);
    from = match.index + match[0].length;
  }
  if (from < line.length) tokens.push([line.slice(from), ""]);
  return tokens;
}
