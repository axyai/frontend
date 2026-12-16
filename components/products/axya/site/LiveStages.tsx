"use client";

import { useState, type ReactNode } from "react";
import { Message, MessageMarkdown } from "@razzui/ui/chat/Conversation";
import { MathText } from "@razzui/ui/content/Math";
import { MessageSquare } from "@razzui/ui/icons";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { homeStage, sitePiece } from "@/components/products/axya/site/HomeParts";
import { ChemistryArtifact, DiagramArtifact } from "@/components/products/axya/Artifacts";
import { GatesArtifact } from "@/components/products/axya/artifacts/GatesArtifact";
import { LeanArtifact } from "@/components/products/axya/artifacts/LeanArtifact";
import { FitchArtifact, ProofTreeArtifact } from "@/components/products/axya/artifacts/LogicArtifacts";
import { PlotArtifact } from "@/components/products/axya/artifacts/PlotArtifact";
import { QuantumArtifact } from "@/components/products/axya/artifacts/QuantumArtifact";
import { MatrixArtifact, TableArtifact } from "@/components/products/axya/artifacts/TableArtifacts";
import { cn } from "@razzui/ui/lib/utils";
import { demoArtifacts, demoFigures, demoMoreArtifacts } from "@/data/axya-demo";

/* The answer pieces the home and features pages let a visitor operate, each drawn by the chat's own renderer (components/products/axya/artifacts) from the block an answer carries (data/axya-demo.ts), and each computed in the browser as it is in the app: a Lean proof whose goals follow the chosen line, proofs whose every step is checked against its rule, a circuit whose inputs toggle, a quantum circuit simulated exactly, and plots evaluated from their formulas. These are the heavy pieces of the site, so the pages load this file only when a stage comes near the view (site/NearView.tsx). */

/* One question and the reply that carries the piece: the question as the person's bubble, the reply's words, then the piece. Mathematics in the question is typeset like everything else. */
function Exchange({ question, reply, children, id }: { question: string; reply: string; children: ReactNode; id: string }) {
  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-4", sitePiece)}>
      <Message from="user" className="[&>div]:text-[14px]">
        <MathText text={question} />
      </Message>
      <div className="flex min-w-0 flex-col gap-4">
        <MessageMarkdown text={reply} idPrefix={`axya-site-${id}`} />
        {children}
      </div>
    </div>
  );
}

/* A few of the things an answer can hold, for the home page: one chat at a time, chosen from the strip, each drawn inside the frame of a chat (its title, then the thread) so it reads as a conversation and not as a loose figure. The features page has the full gallery. */
const answers = [
  {
    id: "lean",
    label: "A proof in Lean",
    title: "Sum of the first $n$ odd numbers",
    question: "Prove in Lean that the first $n$ odd numbers sum to $n^2$.",
    reply: "By induction on $n$: adding the next odd number $2n+1$ to $n^2$ gives $(n+1)^2$.",
    piece: () => <LeanArtifact content={demoArtifacts.lean} />,
  },
  {
    id: "quantum",
    label: "A quantum circuit",
    title: "Grover's search on two qubits",
    question: "Run Grover's search for $|11\\rangle$ on two qubits.",
    reply: "With four states and one marked, a single iteration of the oracle and the diffusion finds $|11\\rangle$ with probability one.",
    piece: () => <QuantumArtifact content={demoMoreArtifacts.grover} />,
  },
  {
    id: "orbits",
    label: "A plot",
    title: "Orbits of the inner planets",
    question: "Draw the orbits of the inner planets to scale.",
    reply: "Each orbit is an ellipse with the Sun at a focus. By Kepler's third law $T^2 = a^3$ in years and astronomical units, so Mars takes $1.524^{3/2} \\approx 1.881$ years.",
    piece: () => <PlotArtifact content={demoMoreArtifacts.kepler} />,
  },
  {
    id: "deduction",
    label: "A checked derivation",
    title: "Hypothetical syllogism",
    question: "Derive $p \\to r$ from $p \\to q$ and $q \\to r$.",
    reply: "Assume $p$, apply each premise in turn, and discharge the assumption.",
    piece: () => <ProofTreeArtifact content={demoArtifacts.proof} style="nd" />,
  },
] as const;

type AnswerId = (typeof answers)[number]["id"];

export function AnswersStage({ action, className }: { action?: ReactNode; className?: string }) {
  const [current, setCurrent] = useState<AnswerId>("lean");
  const answer = answers.find((entry) => entry.id === current) ?? answers[0];
  return (
    <div className={cn("flex w-full min-w-0 flex-col items-center gap-7", className)}>
      <div className="max-w-full overflow-x-auto [scrollbar-width:none]">
        <TabStrip label="Kinds of answer" controls="axya-site-answer" items={answers.map((entry) => ({ id: entry.id, label: entry.label }))} value={current} onChange={setCurrent} />
      </div>
      <div id="axya-site-answer" role="tabpanel" aria-labelledby={`axya-site-answer-tab-${current}`} className={cn(homeStage, "flex w-full min-w-0 flex-col")}>
        <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-line px-5">
          <MessageSquare aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate type-small font-medium"><MathText text={answer.title} /></span>
        </div>
        {/* One height for every kind, the tallest's, with each exchange centered in it, so switching never moves the page and no kind leaves a gap under it. */}
        <div className="flex min-h-[500px] min-w-0 flex-col justify-center px-[clamp(16px,4cqi,48px)] py-10 @max-[639px]/site:min-h-[640px]">
          <div className="mx-auto w-full max-w-[760px] min-w-0">
            <Exchange key={answer.id} id={answer.id} question={answer.question} reply={answer.reply}>
              {answer.piece()}
            </Exchange>
          </div>
        </div>
      </div>
      {action}
    </div>
  );
}

/* Every kind of answer piece, one chat at a time, for the features page: the kinds in the strip, spread across the fields so no one of them stands for the product, each inside the frame of a chat with the question that asked for it and the reply's words. TikZ and LaTeX are left out here because their Compile asks the server, which a visitor without an account cannot use; the docs show their blocks. */
const orbitTable = JSON.stringify({ caption: "The inner planets", columns: ["Planet", { label: "Semi-major axis", unit: "AU" }, "Eccentricity", { label: "Period", unit: "years" }], rows: [["Mercury", 0.387, 0.2056, 0.241], ["Venus", 0.723, 0.0068, 0.615], ["Earth", 1, 0.0167, 1], ["Mars", 1.524, 0.0934, 1.881]] });
const gates = JSON.stringify({ matrices: [{ name: "X", rows: [[0, 1], [1, 0]] }, { name: "H", rows: [["\\tfrac{1}{\\sqrt{2}}", "\\tfrac{1}{\\sqrt{2}}"], ["\\tfrac{1}{\\sqrt{2}}", "-\\tfrac{1}{\\sqrt{2}}"]] }] });

const kinds = [
  { id: "plot", label: "Plot", title: "Planck's law for three stars", question: "Plot Planck's law for the Sun and two other stars.", reply: "Each curve is $B_\\lambda(T) = \\dfrac{2hc^2}{\\lambda^5}\\,\\dfrac{1}{e^{hc/\\lambda k T} - 1}$, and its peak sits where Wien's law puts it.", piece: () => <PlotArtifact content={demoArtifacts.planck} /> },
  { id: "molecule", label: "Molecule", title: "The structure of caffeine", question: "Draw caffeine.", reply: "Caffeine, $\\mathrm{C_8H_{10}N_4O_2}$, is a purine with methyl groups on the nitrogens at positions 1, 3, and 7.", piece: () => <ChemistryArtifact format="smiles" content={demoFigures.chemistry} /> },
  { id: "diagram", label: "Diagram", title: "Why extreme gaps are universal", question: "Outline the proof that the extreme gaps of a Wigner matrix are universal.", reply: "Four steps, each feeding the next.", piece: () => <DiagramArtifact content={demoFigures.diagram} /> },
  { id: "table", label: "Table", title: "Orbits of the inner planets", question: "Tabulate the orbits of the inner planets.", reply: "The semi-major axis, eccentricity, and period of each, with $T^2 = a^3$ in years and astronomical units.", piece: () => <TableArtifact content={orbitTable} /> },
  { id: "matrix", label: "Matrix", title: "Two single-qubit gates", question: "What are the eigenvalues of the Pauli $X$ and Hadamard matrices?", reply: "Both have eigenvalues $1$ and $-1$: each is its own inverse, with trace $0$ and determinant $-1$.", piece: () => <MatrixArtifact content={gates} /> },
  { id: "circuit", label: "Logic circuit", title: "A half adder", question: "Build a half adder from gates.", reply: "One XOR for the sum and one AND for the carry: $S = A \\oplus B$ and $C = AB$.", piece: () => <GatesArtifact content={demoArtifacts.halfAdder} /> },
  { id: "quantum", label: "Quantum circuit", title: "A GHZ state on three qubits", question: "Prepare a GHZ state on three qubits.", reply: "A Hadamard on the first qubit and two controlled-NOT gates give $\\tfrac{1}{\\sqrt2}\\left(|000\\rangle + |111\\rangle\\right)$.", piece: () => <QuantumArtifact content={demoArtifacts.ghz} /> },
  { id: "lean", label: "Lean proof", title: "Sum of the first $n$ odd numbers", question: "Prove in Lean that the first $n$ odd numbers sum to $n^2$.", reply: "By induction on $n$: adding the next odd number $2n+1$ to $n^2$ gives $(n+1)^2$.", piece: () => <LeanArtifact content={demoArtifacts.lean} /> },
  { id: "fitch", label: "Fitch proof", title: "The contrapositive", question: "Show the contrapositive of $p \\to q$ in a Fitch proof.", reply: "Assume $\\neg q$, then $p$ for a contradiction, and discharge both.", piece: () => <FitchArtifact content={demoMoreArtifacts.fitch} /> },
] as const;

type KindId = (typeof kinds)[number]["id"];

export function ArtifactGallery({ className }: { className?: string }) {
  const [current, setCurrent] = useState<KindId>("plot");
  const kind = kinds.find((entry) => entry.id === current) ?? kinds[0];
  return (
    <div className={cn("flex w-full min-w-0 flex-col items-center gap-7", className)}>
      <div className="max-w-full overflow-x-auto [scrollbar-width:none]">
        <TabStrip label="Kinds of answer" controls="axya-site-kind" items={kinds.map((entry) => ({ id: entry.id, label: entry.label }))} value={current} onChange={setCurrent} />
      </div>
      <div id="axya-site-kind" role="tabpanel" aria-labelledby={`axya-site-kind-tab-${current}`} className={cn(homeStage, "flex w-full max-w-[920px] min-w-0 flex-col")}>
        <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-line px-5">
          <MessageSquare aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate type-small font-medium"><MathText text={kind.title} /></span>
        </div>
        <div className="flex min-h-[560px] min-w-0 flex-col px-[clamp(16px,4cqi,48px)] py-8">
          <div className="mx-auto w-full max-w-[760px] min-w-0">
            <Exchange key={kind.id} id={`kind-${kind.id}`} question={kind.question} reply={kind.reply}>
              {kind.piece()}
            </Exchange>
          </div>
        </div>
      </div>
    </div>
  );
}
