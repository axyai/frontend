import type { ArtifactData } from "@/lib/axya/Artifacts";
import { parseFitch } from "../../logic/Fitch";
import { parseProofTree } from "../../logic/ProofTree";
import { parseFormula } from "@razzui/ui/lib/logic/Propositional";
import { parseMatrices, parseTable } from "./DataTable";
import { parseDiagram } from "./Diagram";
import { parseNetlist } from "./Gates";
import { parseLean } from "./Lean";
import { parseDerivation, parseFlashcards, parseQuiz, parseWalkthrough } from "./Learning";
import { parseMol, parseSmiles } from "./Molecule";
import { parsePlot } from "./Plot";
import { parseQuantum, simulate } from "./Quantum";
import { parseTikz } from "./Tikz";
import { parseVerification } from "./Verification";

/* The convention an answer follows to carry an artifact: a fenced block whose info string names the kind, with plain source where a language exists (Lean, OpenQASM, TikZ and LaTeX, SMILES and MOL, Mermaid, formulas, a netlist, a Fitch proof) and one JSON object otherwise (plots, proof trees, verification, tables, matrices, and the learning artifacts: walkthroughs, derivations, quizzes, and flashcards). Each info string maps to one kind here; `checkArtifact` runs the same reader the renderer uses, for the tests and for the instructions the backend gives a model. No React. */

/* Each kind's fence names (the first is the one the instructions teach) and the noun its pending block uses. */
export const fenceKinds = [
  { names: ["lean", "lean4"], label: "Lean proof" },
  { names: ["truth-table", "truthtable"], label: "Truth table" },
  { names: ["proof", "natural-deduction"], label: "Proof tree" },
  { names: ["sequent"], label: "Sequent proof" },
  { names: ["fitch"], label: "Fitch proof" },
  { names: ["circuit", "netlist", "logic-circuit", "circuitjson"], label: "Logic circuit" },
  { names: ["quantum", "qasm", "openqasm"], label: "Quantum circuit" },
  { names: ["verification", "hoare"], label: "Verification" },
  { names: ["plot"], label: "Plot" },
  { names: ["smiles"], label: "Molecule" },
  { names: ["mol"], label: "Molecule" },
  { names: ["mermaid"], label: "Diagram" },
  { names: ["tikz"], label: "TikZ figure" },
  { names: ["latex"], label: "LaTeX document" },
  { names: ["table"], label: "Table" },
  { names: ["matrix"], label: "Matrix" },
  { names: ["walkthrough", "proof-walkthrough"], label: "Proof walkthrough" },
  { names: ["derivation"], label: "Derivation" },
  { names: ["quiz"], label: "Quiz" },
  { names: ["cards", "flashcards"], label: "Flashcards" },
] as const;

export const fenceNames: string[] = fenceKinds.flatMap((entry) => [...entry.names]);

export function fenceLabel(language: string): string {
  return fenceKinds.find((entry) => (entry.names as readonly string[]).includes(language))?.label ?? "Figure";
}

/* The artifact a fence stands for, or null for a language Axya leaves to Markdown's code block. */
export function artifactOfFence(language: string, code: string): ArtifactData | null {
  /* Leading line breaks and trailing space off, walked over by hand: `\s+$` re-reads a run of spaces from each of its characters, so a fence of a long run of spaces held the page for seconds. */
  let start = 0;
  while (code[start] === "\n") start += 1;
  const content = code.slice(start).trimEnd();
  switch (language.toLowerCase()) {
    case "lean":
    case "lean4":
      return { type: "lean", content };
    case "truth-table":
    case "truthtable":
      return { type: "truth-table", content };
    case "proof":
    case "natural-deduction":
      return { type: "proof", style: "nd", content };
    case "sequent":
      return { type: "proof", style: "sequent", content };
    case "fitch":
      return { type: "fitch", content };
    case "circuit":
    case "circuitjson":
    case "netlist":
    case "logic-circuit":
      /* A JSON object of nodes and edges is the older block diagram; anything else is a gate netlist. */
      return content.trimStart().startsWith("{") ? { type: "circuit", content } : { type: "gates", content };
    case "quantum":
    case "qasm":
    case "openqasm":
      return { type: "quantum", content };
    case "verification":
    case "hoare":
      return { type: "verification", content };
    case "plot":
      return { type: "plot", content };
    case "smiles":
      return { type: "chemistry", format: "smiles", content: content.trim() };
    case "mol":
      return { type: "chemistry", format: "mol", content: code };
    case "mermaid":
      return { type: "diagram", content: content.trim() };
    case "tikz":
      return { type: "tikz", content };
    case "latex":
      return { type: "latex", content };
    case "table":
      return { type: "table", content };
    case "matrix":
      return { type: "matrix", content };
    case "walkthrough":
    case "proof-walkthrough":
      return { type: "walkthrough", content };
    case "derivation":
      return { type: "derivation", content };
    case "quiz":
      return { type: "quiz", content };
    case "cards":
    case "flashcards":
      return { type: "cards", content };
    default:
      return null;
  }
}

/* Whether an artifact's source reads, by the renderer's own reader: null when it does, otherwise the sentence the renderer would show. A proof whose steps the checker flags counts as read; `strict` also requires every checked step to pass, for examples that must be correct. */
export function checkArtifact(artifact: ArtifactData, strict = false): string | null {
  switch (artifact.type) {
    case "lean": {
      const read = parseLean(artifact.content);
      return read.ok ? null : read.message;
    }
    case "truth-table": {
      const lines = artifact.content.split("\n").filter((line) => line.trim());
      for (const line of lines) {
        const read = parseFormula(line);
        if (!read.ok) return read.message;
      }
      return lines.length ? null : "The block is empty.";
    }
    case "proof": {
      const read = parseProofTree(artifact.content, artifact.style);
      if (!read.ok) return read.message;
      return strict && (read.value.flagged || read.value.unchecked) ? `${read.value.flagged} steps are flagged and ${read.value.unchecked} are not checked.` : null;
    }
    case "fitch": {
      const read = parseFitch(artifact.content);
      if (!read.ok) return read.message;
      const shape = read.value.lines.find((line) => line.problem);
      return strict && (read.value.flagged || read.value.unchecked || shape) ? shape?.problem ?? `${read.value.flagged} steps are flagged.` : null;
    }
    case "gates": {
      const read = parseNetlist(artifact.content);
      return read.ok ? null : read.message;
    }
    case "quantum": {
      const read = parseQuantum(artifact.content);
      if (!read.ok) return read.message;
      const run = simulate(read.value);
      return run.ok ? null : run.message;
    }
    case "verification": {
      const read = parseVerification(artifact.content);
      if (!read.ok) return read.message;
      const wrong = read.value.obligations.find((entry) => entry.status === "discharged" && entry.spot.kind === "counterexample");
      return strict && wrong ? `${wrong.name} has a counterexample.` : null;
    }
    case "plot": {
      const read = parsePlot(artifact.content);
      return read.ok ? null : read.message;
    }
    case "chemistry":
      return (artifact.format === "smiles" ? parseSmiles(artifact.content) : parseMol(artifact.content)) ? null : "The structure could not be read.";
    case "diagram": {
      const read = parseDiagram(artifact.content);
      return read.kind === "unsupported" ? read.reason : strict && read.skipped ? `${read.skipped} lines are not drawn.` : null;
    }
    case "tikz":
      return parseTikz(artifact.content).shapes.length ? null : "Nothing in the figure could be previewed.";
    case "table": {
      const read = parseTable(artifact.content);
      return read.ok ? null : read.message;
    }
    case "matrix": {
      const read = parseMatrices(artifact.content);
      return read.ok ? null : read.message;
    }
    case "walkthrough": {
      const read = parseWalkthrough(artifact.content);
      return read.ok ? null : read.message;
    }
    case "derivation": {
      const read = parseDerivation(artifact.content);
      return read.ok ? null : read.message;
    }
    case "quiz": {
      const read = parseQuiz(artifact.content);
      return read.ok ? null : read.message;
    }
    case "cards": {
      const read = parseFlashcards(artifact.content);
      return read.ok ? null : read.message;
    }
    default:
      return null;
  }
}
