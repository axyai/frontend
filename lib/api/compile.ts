import { apiFetch } from "@/lib/api/http";

/* The backend's LaTeX compile route (backend/src/compile): POST /compile with the document's files, which the backend passes to the shared compiler. A document that fails to compile is an ordinary answer (`success` false, with the error lines and the log); the route itself refuses with 503 when compilation is not set up or the compiler cannot be reached, 429 when compiles come too fast, and 413 for an oversized document, each with a sentence. */

export type CompileResult = { success: boolean; pdf: string | null; log: string; errors: string[]; duration: number };

export type CompileEngine = "pdflatex" | "xelatex" | "lualatex";

export function compileLatex(source: string, options: { engine?: CompileEngine; signal?: AbortSignal } = {}) {
  return apiFetch<CompileResult>("/compile", { method: "POST", body: { files: [{ path: "main.tex", content: source }], mainFile: "main.tex", engine: options.engine ?? "pdflatex" }, signal: options.signal });
}

/* A fence's LaTeX as a whole document: a TikZ picture in a standalone page cropped to the figure, a fragment in a short article, and a bare formula as display maths; a block that is already a document is sent as it is. */
export function latexDocument(source: string, kind: "tikz" | "latex"): string {
  const body = source.trim();
  if (/\\documentclass/.test(body)) return body;
  if (kind === "tikz") {
    const picture = /\\begin\{tikzpicture\}/.test(body) ? body : `\\begin{tikzpicture}\n${body}\n\\end{tikzpicture}`;
    return `\\documentclass[tikz,border=6pt]{standalone}\n\\usepackage{amsmath,amssymb}\n\\usetikzlibrary{arrows.meta,calc,positioning}\n\\begin{document}\n${picture}\n\\end{document}\n`;
  }
  const fragment = /\\begin\{|\$|\\section|\\\[/.test(body) ? body : `\\[\n${body}\n\\]`;
  return `\\documentclass{article}\n\\usepackage{amsmath,amssymb,amsthm}\n\\pagestyle{empty}\n\\begin{document}\n${fragment}\n\\end{document}\n`;
}
