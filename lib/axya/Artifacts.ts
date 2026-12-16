import type { Hue } from "@razzui/ui/pickers/ColorSelect";
import type { Viewport } from "@/lib/axya/artifacts/Expression";

/* What an assistant reply can carry besides text, as data: each kind of artifact with the source its fence carried (the fences and their formats are in lib/axya/artifacts/Fence.ts), plus the older typed payloads (code with stored output, a Desmos-style graph, the whiteboard) that a message can hold directly. */

export type GraphExpression = { id: string; latex: string; hue?: Hue };

export type ArtifactData =
  | { type: "chemistry"; format: "smiles" | "mol"; content: string }
  | { type: "circuit"; content: string }
  | { type: "gates"; content: string }
  | { type: "quantum"; content: string }
  | { type: "code"; language: string; code: string; output?: string }
  | { type: "graph"; expressions: GraphExpression[]; viewport?: Viewport }
  | { type: "plot"; content: string }
  | { type: "diagram"; content: string }
  | { type: "tikz"; content: string }
  | { type: "latex"; content: string }
  | { type: "lean"; content: string }
  | { type: "truth-table"; content: string }
  | { type: "proof"; style: "nd" | "sequent"; content: string }
  | { type: "fitch"; content: string }
  | { type: "verification"; content: string }
  | { type: "table"; content: string }
  | { type: "matrix"; content: string }
  | { type: "walkthrough"; content: string }
  | { type: "derivation"; content: string }
  | { type: "quiz"; content: string }
  | { type: "cards"; content: string }
  | { type: "whiteboard" };
