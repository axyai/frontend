/* Reading the JSON body of an artifact fence: strict JSON, forgiving only of what models commonly leave in (a comma before a closing bracket, and // line comments outside strings), and a failure is one sentence that names the line. */

export type Read<T> = { ok: true; value: T } | { ok: false; message: string };

export const failed = (message: string): { ok: false; message: string } => ({ ok: false, message });

/* Walks the text outside its strings, handing each character to `keep`, which decides what stays. */
function outsideStrings(text: string, keep: (c: string, at: number) => string): string {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === "\\") {
        out += text[i + 1] ?? "";
        i += 1;
      } else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') {
      inString = true;
      out += c;
      continue;
    }
    out += keep(c, i);
  }
  return out;
}

/* The text with line comments, then trailing commas, taken out, leaving strings alone. */
function loosen(text: string): string {
  let skipping = false;
  const uncommented = outsideStrings(text, (c, at) => {
    if (c === "\n") skipping = false;
    if (c === "/" && text[at + 1] === "/") skipping = true;
    return skipping ? "" : c;
  });
  return outsideStrings(uncommented, (c, at) => (c === "," && /^\s*[\]}]/.test(uncommented.slice(at + 1)) ? "" : c));
}

function lineAt(text: string, position: number) {
  return text.slice(0, position).split("\n").length;
}

/* An object from the body, or a sentence saying where it stopped being JSON. */
export function readJsonObject(text: string): Read<Record<string, unknown>> {
  const source = loosen(text.trim());
  if (!source) return failed("The block is empty.");
  if (!source.startsWith("{")) return failed("The block should be one JSON object, starting with {.");
  try {
    const value: unknown = JSON.parse(source);
    if (!value || typeof value !== "object" || Array.isArray(value)) return failed("The block should be one JSON object.");
    return { ok: true, value: value as Record<string, unknown> };
  } catch (problem) {
    const message = problem instanceof Error ? problem.message : "";
    const position = /position (\d+)/.exec(message);
    const line = /line (\d+)/.exec(message);
    const where = position ? ` near line ${lineAt(source, Number(position[1]))}` : line ? ` near line ${line[1]}` : "";
    return failed(`The JSON is not valid${where}; check for a missing comma, quote, or bracket.`);
  }
}

export const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
export const text = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value.trim() : undefined);
export const finite = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
