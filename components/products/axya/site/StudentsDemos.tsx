"use client";

import { useState } from "react";
import { BookCheck, FilePlus, Undo2 } from "@razzui/ui/icons";
import { StarButton, TrashButton } from "@razzui/ui/buttons/ActionButtons";
import { Button } from "@razzui/ui/buttons/Button";
import { Message } from "@razzui/ui/chat/Conversation";
import { MathText } from "@razzui/ui/content/Math";
import { ColorRow } from "@razzui/ui/pickers/ColorSelect";
import { CitedReply } from "@/components/products/axya/CitedReply";
import { CommentCard } from "@/components/products/axya/CommentCard";
import { FitchArtifact } from "@/components/products/axya/artifacts/LogicArtifacts";
import { ContextChip } from "@/components/products/axya/ContextChip";
import { PaperSheet, type PaperSheetContent } from "@/components/products/axya/site/PaperSheet";
import type { ContextItem } from "@/lib/axya/ContextItems";
import { highlightColors } from "@/lib/axya/PdfAnnotations";
import type { AxyaSiteSource } from "@/lib/axya/Site";

/* The working pieces the students page shows, one per kind of student work, all on the fixtures below and none of them calling anything: a paper read for a seminar, marked and commented; a Fitch proof checked step by step against its rules, with the step that fails and the corrected proof; an answer whose citations open on the passage before you quote it; and a thesis project with its papers and instructions. The papers are real and cited correctly (Hawking's 1974 letter in Nature and his 1975 paper in Communications in Mathematical Physics, and Bekenstein's 1973 paper in Physical Review D); each passage paraphrases the paper's own abstract or opening. The people are historical scientists. */

const reader = "Maryam Mirzakhani";

const hawking1975: AxyaSiteSource = {
  key: "hawking-1975",
  label: "Hawking 1975",
  title: "Particle creation by black holes",
  detail: "S. W. Hawking, Communications in Mathematical Physics 43, 1975",
  file: "hawking-1975.pdf",
  before: "In the classical theory a black hole can only absorb particles; it never emits them.",
  passage: "Quantum effects make a black hole create and emit particles as a hot body would, at a temperature $\\hbar\\kappa/2\\pi k$, where $\\kappa$ is its surface gravity.",
  after: "The emission slowly lowers the mass of the black hole until it disappears, so any primordial black hole lighter than about $10^{15}$ g would have evaporated by now.",
};

const hawking1974: AxyaSiteSource = {
  key: "hawking-1974",
  label: "Hawking 1974",
  title: "Black hole explosions?",
  detail: "S. W. Hawking, Nature 248, 1974",
  file: "hawking-1974.pdf",
  before: "Quantum effects are usually ignored near a black hole, because space-time outside its horizon curves on scales far larger than the Planck length.",
  passage: "As a black hole radiates it loses mass, its temperature rises, and it radiates faster still, so it should end in an explosion.",
  after: "Small enough black holes, made in the early universe, could be ending this way now.",
};

const paperOf = (source: AxyaSiteSource): PaperSheetContent => ({ title: source.title, byline: source.detail, before: source.before, passage: source.passage, after: source.after });

/* Reading for a seminar: the page with its passage marked, the highlight's color, and the comment on it. */
export function StudentsReadingDemo() {
  const [color, setColor] = useState("yellow");
  const [added, setAdded] = useState(false);
  const ignore = () => undefined;
  return (
    <div className="flex w-full min-w-0 max-w-[540px] flex-col items-center gap-4">
      <div className="flex w-max items-center rounded-(--radius-popover) border border-line bg-panel px-2 py-1.5 shadow-(--popover-shadow)">
        <ColorRow value={color} onChange={setColor} colors={highlightColors} label="Highlight color" />
      </div>
      <PaperSheet page={paperOf(hawking1975)} color={color} rest={3} />
      <div className="w-full rounded-(--radius-tray) border border-line bg-panel p-1 shadow-(--popover-shadow)">
        <CommentCard
          currentUser={reader}
          highlight={{ id: "students-comment", pageNumber: 1, text: "Quantum effects make a black hole create and emit particles as a hot body would, at a temperature ħκ/2πk, where κ is its surface gravity.", tone: color, note: "Why the surface gravity and not the mass? Work it out before Thursday's seminar.", isComment: true, createdBy: reader, createdAt: "2026-11-09T10:00:00.000Z" }}
          onColor={setColor}
          onEdit={ignore}
          onDelete={ignore}
          onCopy={ignore}
          onAddToChat={() => setAdded(true)}
        />
      </div>
      <p role="status" className="m-0 min-h-5 type-small text-muted-foreground">
        {added ? "The passage is in your next message, with its page." : ""}
      </p>
    </div>
  );
}

/* Checking a proof: a student's Fitch proof of modus tollens with the slip students most often make (using implication elimination backwards), which Axya's checker flags against its rule, and the corrected proof, every step of which passes. Both are drawn and checked by the chat's own Fitch renderer, in the browser. */
const slip = ["1 | p -> q        premise", "2 | ~q            premise", "3 | ~p            ->E 1, 2"].join("\n");
const corrected = ["1 | p -> q        premise", "2 | ~q            premise", "3 | | p           assumption", "4 | | q           ->E 1, 3", "5 | | ⊥           ~E 2, 4", "6 | ~p            ~I 3-5"].join("\n");

export function StudentsProofDemo() {
  const [fixed, setFixed] = useState(false);
  return (
    <div className="flex w-full min-w-0 max-w-[560px] flex-col gap-5">
      <Message from="user">
        <span className="type-base">
          <MathText text="Check my proof that $\neg p$ follows from $p \to q$ and $\neg q$." />
        </span>
      </Message>
      <p className="m-0 type-base leading-[1.7] text-foreground">
        {fixed ? <MathText text="Assume $p$, derive $q$, and the contradiction with $\neg q$ discharges the assumption. Every step now passes." /> : <MathText text="Line 3 does not follow: $\to$E needs $p$ to give $q$, not $\neg q$ to give $\neg p$. Assume $p$ and argue by contradiction instead." />}
      </p>
      <FitchArtifact key={fixed ? "fixed" : "slip"} content={fixed ? corrected : slip} />
      <Button variant={fixed ? "quiet" : "raised"} onClick={() => setFixed((value) => !value)} aria-pressed={fixed} className="self-start">
        {fixed ? <Undo2 aria-hidden="true" /> : <BookCheck aria-hidden="true" />}
        {fixed ? "Show my version again" : "Show the corrected proof"}
      </Button>
    </div>
  );
}

/* Checking before quoting: the answer's citations name the paper, a hover shows the passage, and Open page brings that page up beside it with the passage flashing. */
export function StudentsCitedDemo() {
  const [open, setOpen] = useState<AxyaSiteSource>(hawking1975);
  const [pulse, setPulse] = useState(0);
  const sources = [hawking1975, hawking1974];
  const show = (source: AxyaSiteSource) => {
    setOpen(source);
    setPulse((value) => value + 1);
  };
  return (
    <div className="@container/cited w-full min-w-0">
      <div className="grid w-full min-w-0 grid-cols-1 items-center gap-8 @min-[720px]/cited:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <Message from="user">
          <span className="type-base">Why do black holes radiate, according to Hawking?</span>
        </Message>
        <CitedReply
          idPrefix="students-cited"
          sources={sources}
          onOpenSource={show}
          text="Hawking showed that quantum effects make a black hole radiate as a hot body does, at a temperature set by its surface gravity [@hawking-1975]. The radiation carries mass away, the black hole grows hotter as it shrinks, and a small one should end in an explosion [@hawking-1974]."
        />
      </div>
      <div className="min-w-0" aria-live="polite">
          <PaperSheet page={paperOf(open)} color="blue" pulse={pulse} rest={2} className="pb-6" />
        </div>
      </div>
    </div>
  );
}

const thesisFiles: ContextItem[] = [
  { id: "th-1975", kind: "pdf", text: "hawking-1975.pdf", fileName: "hawking-1975.pdf", preview: "Particle creation by black holes" },
  { id: "th-1974", kind: "pdf", text: "hawking-1974.pdf", fileName: "hawking-1974.pdf", preview: "Black hole explosions?" },
  { id: "th-1973", kind: "pdf", text: "bekenstein-1973.pdf", fileName: "bekenstein-1973.pdf", preview: "Black holes and entropy" },
  { id: "th-outline", kind: "panel", text: "Thesis outline", panel: "Thesis outline", preview: "Chapter 2: the area theorem and entropy" },
];

/* A thesis as a project: its papers, the instructions every chat in it starts from, and the people on it. */
export function StudentsThesisDemo() {
  const [starred, setStarred] = useState(true);
  const [files, setFiles] = useState(thesisFiles);
  return (
    <div className="flex w-full min-w-0 max-w-[560px] flex-col gap-5 rounded-(--radius-surface) border border-line bg-card p-5 shadow-(--popover-shadow)">
      <div className="flex min-w-0 items-center gap-2">
        <h4 className="m-0 min-w-0 flex-1 type-large font-semibold text-balance">Thesis: black hole thermodynamics</h4>
        <StarButton pressed={starred} onPressedChange={setStarred} label={starred ? "Remove the star" : "Star the project"} />
      </div>
      <div className="flex flex-col gap-1.5 rounded-(--radius-card) bg-[color-mix(in_oklch,var(--foreground)_3.5%,transparent)] p-3">
        <span className="type-tiny font-semibold text-muted-foreground">Instructions</span>
        <p className="m-0 type-small">Answer at the level of a master&apos;s thesis. Cite the paper and the page for every claim, and say when a step is your own.</p>
      </div>
      <div role="list" aria-label="Project papers and notes" className="flex flex-col gap-1">
        {files.map((item) => (
          <div key={item.id} role="listitem" className="flex min-w-0 items-center gap-2 rounded-(--radius) px-1 py-1 hover:bg-surface-hover">
            <ul className="m-0 flex min-w-0 flex-1 list-none p-0">
              <ContextChip item={item} className="min-w-0" />
            </ul>
            <TrashButton label={`Remove ${item.text}`} tone="neutral" onClick={() => setFiles((current) => current.filter((entry) => entry.id !== item.id))} />
          </div>
        ))}
        {files.length === 0 && (
          <div className="flex flex-wrap items-center gap-2 px-1 py-2">
            <span className="muted min-w-0 flex-1 type-small">No papers yet. Add one and every chat in the project starts from it.</span>
            <Button variant="raised" onClick={() => setFiles(thesisFiles)}>
              <FilePlus aria-hidden="true" />
              Add them back
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
