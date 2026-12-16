"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useMemo, useState, type ReactNode } from "react";
import { Check, X } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Markdown } from "@razzui/ui/content/Markdown";
import { MathText, Math as Tex, plainMath } from "@razzui/ui/content/Math";
import { SegmentedProgress } from "@razzui/ui/feedback/Progress";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { DisclosureBody } from "@razzui/ui/navigation/DisclosureBody";
import { ArtifactFailure, ArtifactFrame } from "@/components/products/axya/artifacts/Frame";
import { parseDerivation, parseFlashcards, parseQuiz, parseWalkthrough, quizReport, type QuizOutcome, type QuizQuestion, type StepKind } from "@/lib/axya/artifacts/Learning";
import { useArtifactHost } from "@/components/products/axya/artifacts/ArtifactHost";
import { toast } from "@razzui/ui/feedback/Toast";
import { errorMessage } from "@/lib/api/http";
import { saveCardRows } from "@/lib/api/cards";
import { refreshCardsDue } from "@/lib/axya/CardsDue";
import { openEntry } from "@/lib/navigation";
import { cn } from "@razzui/ui/lib/utils";

/* The learning artifacts, ported from Thry Tutor (harness/ beside this checkout) into Axya's artifact frame. A walkthrough shows a proof one step at a time (Step by step, the default, so the reader can try to see each step coming) or whole: the theorem, the key idea, numbered steps with the reason each holds and the earlier steps it uses (pointing at "Uses steps 1, 2" washes them), a fuller explanation opened in place, and what carries over once the last step is shown. A derivation is a chain of display lines, set from the start edge so each line's relation sits under the last, each with what was done to reach it beside it (under it when narrow), all at once or line by line. A quiz asks before it tells: a choice is committed by pressing it, then marked right or wrong with the explanation; an open question takes the reader's attempt, shows the model answer, and asks the reader whether they had it; the score shows once every question is answered, and inside a chat Send my answers puts what the reader did into the composer, so the tutor can respond to it (ArtifactHost.tsx). */

/* Markdown with $math$, at the interface's reading size, without its outer margins. */
function Prose({ text, className }: { text: string; className?: string }) {
  return <Markdown source={text} size="base" anchors={false} className={cn("[&>:first-child]:mt-0 [&>:last-child]:mb-0", className)} />;
}

const kindWords: Record<StepKind, string> = { setup: "Set up", assume: "Assume", case: "Case", contradiction: "Contradiction", conclude: "Therefore", deduce: "" };

/* The stepping bar under a walkthrough or a derivation: how far, Back, and Next (From the start at the end). */
function Stepper({ shown, total, noun, onShow }: { shown: number; total: number; noun: string; onShow: (next: number) => void }) {
  const at = Math.min(shown, total);
  return (
    <div className="flex min-h-11 items-center gap-2 border-t border-t-line px-3 py-1.5">
      <SegmentedProgress value={at} segments={total} aria-label={`${noun}s shown`} valueText={(value, all) => `${noun} ${value} of ${all}`} className="max-w-48 flex-1 @max-[440px]/artifact:hidden" />
      <span className="muted type-small tabular-nums">
        {at} of {total}
      </span>
      <span className="flex-1" />
      <Button variant="quiet" disabled={at <= 1} onClick={() => onShow(at - 1)}>
        Back
      </Button>
      {at >= total ? (
        <Button variant="quiet" onClick={() => onShow(1)}>
          From the start
        </Button>
      ) : (
        <Button variant="primary" onClick={() => onShow(at + 1)}>
          Next {noun.toLowerCase()}
        </Button>
      )}
    </div>
  );
}

function ModeControl<T extends string>({ value, onChange, options }: { value: T; onChange: (value: T) => void; options: { value: T; label: string }[] }) {
  return <TabStrip label="Show" size="sm" value={value} onChange={onChange} items={tabItems(options)} className="me-1" />;
}

/* ---------- Walkthrough ---------- */

export function WalkthroughArtifact({ content }: { content: string }) {
  const parsed = useMemo(() => parseWalkthrough(content), [content]);
  const [mode, setMode] = useState<"steps" | "all">("steps");
  const [shown, setShown] = useState(1);
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const [pointed, setPointed] = useState<readonly number[]>([]);
  if (!parsed.ok) return <ArtifactFailure title="Proof walkthrough" message={parsed.message} source={content} hint='A walkthrough is {"title", "statement", "idea", "steps": [{"claim", "why", "uses": [1]}]}.' />;
  const walk = parsed.value;
  const stepping = mode === "steps" && walk.steps.length > 1;
  const visible = stepping ? walk.steps.slice(0, Math.min(shown, walk.steps.length)) : walk.steps;
  const finished = !stepping || shown >= walk.steps.length;
  const toggle = (index: number) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  return (
    <ArtifactFrame
      title={walk.title ? plainMath(walk.title) : "Proof walkthrough"}
      detail={`${walk.steps.length} ${walk.steps.length === 1 ? "step" : "steps"}`}
      source={content}
      copyLabel="Copy walkthrough source"
      tools={
        walk.steps.length > 1 ? (
          <ModeControl
            value={mode}
            onChange={setMode}
            options={[
              { value: "steps", label: "Step by step" },
              { value: "all", label: "Whole proof" },
            ]}
          />
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4 p-4">
        {walk.statement && (
          <div className="rounded-(--radius-inset) bg-[color-mix(in_oklch,var(--foreground)_5%,transparent)] px-3 py-2.5">
            <Prose text={`**Theorem.** ${walk.statement}`} />
          </div>
        )}
        {walk.idea && <Prose text={`**The idea.** ${walk.idea}`} className="text-muted-foreground" />}
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {visible.map((step, index) => {
            const number = index + 1;
            const lit = pointed.includes(number);
            const kind = step.kind ? kindWords[step.kind] : "";
            return (
              <li key={index} className={cn("grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 rounded-(--radius-inset) transition-[background-color] duration-(--motion-control-duration) ease-(--motion-ease)", lit && "bg-surface-hover")}>
                <span aria-hidden="true" className={cn("mt-0.5 inline-flex size-6 items-center justify-center rounded-full border border-line type-tiny tabular-nums text-muted-foreground", lit && "border-foreground text-foreground")}>
                  {number}
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="sr-only">Step {number}. </span>
                  {kind && <span className="type-tiny font-medium text-muted-foreground">{kind}</span>}
                  <Prose text={step.claim} />
                  {step.why && <Prose text={step.why} className="type-small text-muted-foreground" />}
                  {(step.uses.length > 0 || step.detail) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 type-small text-muted-foreground">
                      {step.uses.length > 0 && (
                        <span
                          className="cursor-default underline decoration-dotted underline-offset-4 outline-none focus-visible:text-foreground"
                          tabIndex={0}
                          onPointerEnter={() => setPointed(step.uses)}
                          onPointerLeave={() => setPointed([])}
                          onFocus={() => setPointed(step.uses)}
                          onBlur={() => setPointed([])}
                        >
                          Uses step{step.uses.length > 1 ? "s" : ""} {step.uses.join(", ")}
                        </span>
                      )}
                      {step.detail && (
                        <button type="button" className="cursor-pointer border-0 bg-transparent p-0 [font:inherit] text-muted-foreground hover:text-foreground" aria-expanded={open.has(index)} onClick={() => toggle(index)}>
                          {open.has(index) ? "Less" : "Explain this step"}
                        </button>
                      )}
                    </div>
                  )}
                  {step.detail && (
                    <DisclosureBody open={open.has(index)}>
                      <div className="mt-1 border-s-2 border-s-line ps-3">
                        <Prose text={step.detail} className="type-small" />
                      </div>
                    </DisclosureBody>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        {finished && walk.takeaways.length > 0 && (
          <div className="flex flex-col gap-1 border-t border-t-line pt-3">
            <span className="type-small font-medium">What carries over</span>
            <ul className="m-0 flex list-disc flex-col gap-1 ps-5 type-small text-muted-foreground">
              {walk.takeaways.map((takeaway, index) => (
                <li key={index}>
                  <Prose text={takeaway} className="text-muted-foreground" />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {stepping && <Stepper shown={shown} total={walk.steps.length} noun="Step" onShow={setShown} />}
    </ArtifactFrame>
  );
}

/* ---------- Derivation ---------- */

export function DerivationArtifact({ content }: { content: string }) {
  const parsed = useMemo(() => parseDerivation(content), [content]);
  const [mode, setMode] = useState<"all" | "steps">("all");
  const [shown, setShown] = useState(1);
  if (!parsed.ok) return <ArtifactFailure title="Derivation" message={parsed.message} source={content} hint='A derivation is {"start": "x^2 = 4", "steps": [{"tex": "x = \\pm 2", "reason": "take square roots"}]}.' />;
  const chain = parsed.value;
  const stepping = mode === "steps";
  const visible = stepping ? chain.steps.slice(0, Math.min(shown, chain.steps.length)) : chain.steps;
  const finished = !stepping || shown >= chain.steps.length;
  return (
    <ArtifactFrame
      title={chain.title ? plainMath(chain.title) : "Derivation"}
      detail={`${chain.steps.length + 1} lines`}
      source={content}
      copyLabel="Copy derivation source"
      tools={
        chain.steps.length > 1 ? (
          <ModeControl
            value={mode}
            onChange={setMode}
            options={[
              { value: "all", label: "All lines" },
              { value: "steps", label: "Line by line" },
            ]}
          />
        ) : undefined
      }
    >
      <ol className="m-0 flex list-none flex-col px-4 py-2">
        <li className="overflow-x-auto py-1.5 [&_.katex-display]:m-0 [&_.katex-display>.katex]:text-start!">
          <Tex tex={chain.start} display />
        </li>
        {visible.map((line, index) => (
          <li key={index} className="grid gap-x-6 gap-y-0.5 border-t border-t-[color-mix(in_oklch,var(--line)_60%,transparent)] py-1.5 @min-[560px]/artifact:grid-cols-[minmax(0,1fr)_minmax(10rem,16rem)] @min-[560px]/artifact:items-center">
            <div className="overflow-x-auto [&_.katex-display]:m-0 [&_.katex-display>.katex]:text-start!">
              <Tex tex={line.tex} display />
            </div>
            {line.reason && <Prose text={line.reason} className="type-small text-muted-foreground" />}
          </li>
        ))}
      </ol>
      {finished && chain.result && (
        <div className="border-t border-t-line px-4 py-3">
          <Prose text={chain.result} className="type-small" />
        </div>
      )}
      {stepping && <Stepper shown={shown} total={chain.steps.length} noun="Line" onShow={setShown} />}
    </ArtifactFrame>
  );
}

/* ---------- Quiz ---------- */

type Outcome = QuizOutcome;

const choiceRow =
  "flex min-h-10 w-full min-w-0 items-center gap-3 rounded-(--radius-item) border border-line bg-background px-3 py-2 text-start text-foreground [font:inherit] transition-[background-color,border-color] duration-(--motion-control-duration) ease-(--motion-ease) enabled:cursor-pointer enabled:hover:bg-surface-hover disabled:cursor-default";

function Mark({ right }: { right: boolean }) {
  return (
    <span className={cn("inline-flex size-5 shrink-0 items-center justify-center rounded-full [&>svg]:size-3", right ? "bg-[color-mix(in_oklch,var(--success)_16%,transparent)] text-success" : "bg-[color-mix(in_oklch,var(--danger)_16%,transparent)] text-danger")} aria-hidden="true">
      {right ? <Check /> : <X />}
    </span>
  );
}

function Explanation({ children }: { children: ReactNode }) {
  return <div className="border-s-2 border-s-line ps-3 type-small text-muted-foreground">{children}</div>;
}

function ChoiceQuestion({ question, outcome, onAnswer }: { question: QuizQuestion & { choices: string[]; answer: number }; outcome: Outcome | undefined; onAnswer: (picked: number) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1.5" role="group" aria-label="Choices">
        {question.choices.map((choice, index) => {
          const picked = outcome?.picked === index;
          const correct = outcome !== undefined && index === question.answer;
          return (
            <button
              key={index}
              type="button"
              className={cn(choiceRow, correct && "border-[color-mix(in_oklch,var(--success)_55%,var(--line))]", picked && !correct && "border-[color-mix(in_oklch,var(--danger)_55%,var(--line))]")}
              disabled={outcome !== undefined}
              aria-pressed={picked}
              aria-label={`${String.fromCharCode(65 + index)}: ${plainMath(choice)}${correct ? ", the right answer" : picked ? ", your answer, not right" : ""}`}
              onClick={() => onAnswer(index)}
            >
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-line type-tiny text-muted-foreground" aria-hidden="true">
                {String.fromCharCode(65 + index)}
              </span>
              {/* Inline, so the button holds only phrasing content; its name is the label above, since MathML does not count toward a button's name. */}
              <MathText text={choice} className="min-w-0 flex-1" />
              {(correct || picked) && <Mark right={correct} />}
            </button>
          );
        })}
      </div>
      {outcome && question.explanation && (
        <Explanation>
          <Prose text={question.explanation} className="text-muted-foreground" />
        </Explanation>
      )}
    </div>
  );
}

function OpenQuestion({ question, outcome, onAnswer }: { question: QuizQuestion & { answer: string }; outcome: Outcome | undefined; onAnswer: (right: boolean, attempt: string) => void }) {
  const [attempt, setAttempt] = useState("");
  const [shown, setShown] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Textarea aria-label="Your answer" placeholder="Your answer, before you look" minRows={2} maxRows={6} value={attempt} onChange={(event) => setAttempt(event.target.value)} disabled={shown} />
      {!shown ? (
        <div>
          <Button onClick={() => setShown(true)}>{attempt.trim() ? "Check my answer" : "Show the answer"}</Button>
        </div>
      ) : (
        <>
          <div className="rounded-(--radius-inset) bg-[color-mix(in_oklch,var(--foreground)_5%,transparent)] px-3 py-2.5">
            <Prose text={`**Answer.** ${question.answer}`} />
          </div>
          {question.explanation && (
            <Explanation>
              <Prose text={question.explanation} className="text-muted-foreground" />
            </Explanation>
          )}
          {outcome ? (
            <span className="flex items-center gap-2 type-small">
              <Mark right={outcome.right} />
              {outcome.right ? "You had it." : "Not yet."}
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="muted type-small">Did you have it?</span>
              <Button variant="quiet" onClick={() => onAnswer(true, attempt)}>
                I had it
              </Button>
              <Button variant="quiet" onClick={() => onAnswer(false, attempt)}>
                Not yet
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function QuizArtifact({ content }: { content: string }) {
  const parsed = useMemo(() => parseQuiz(content), [content]);
  const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({});
  const [sent, setSent] = useState(false);
  const host = useArtifactHost();
  const [round, setRound] = useState(0);
  if (!parsed.ok) return <ArtifactFailure title="Quiz" message={parsed.message} source={content} hint='A quiz is {"questions": [{"prompt", "choices": ["…", "…"], "answer": 0, "explanation"}]}.' />;
  const quiz = parsed.value;
  const answered = Object.keys(outcomes).length;
  const right = Object.values(outcomes).filter((outcome) => outcome.right).length;
  const done = answered === quiz.questions.length;
  const total = quiz.questions.length;
  return (
    <ArtifactFrame title={quiz.title ? plainMath(quiz.title) : "Quiz"} detail={`${total} ${total === 1 ? "question" : "questions"}`} source={content} copyLabel="Copy quiz source">
      <ol key={round} className="m-0 flex list-none flex-col p-0">
        {quiz.questions.map((question, index) => (
          <li key={index} className={cn("flex flex-col gap-3 p-4", index > 0 && "border-t border-t-line")}>
            <div className="flex gap-3">
              <span className="muted shrink-0 type-small font-medium tabular-nums">{index + 1}.</span>
              <Prose text={question.prompt} className="min-w-0 flex-1" />
            </div>
            <div className="ps-6">
              {question.choices && typeof question.answer === "number" ? (
                <ChoiceQuestion question={{ ...question, choices: question.choices, answer: question.answer }} outcome={outcomes[index]} onAnswer={(picked) => setOutcomes((current) => ({ ...current, [index]: { right: picked === question.answer, picked } }))} />
              ) : (
                <OpenQuestion question={{ ...question, answer: String(question.answer) }} outcome={outcomes[index]} onAnswer={(had, attempt) => setOutcomes((current) => ({ ...current, [index]: { right: had, attempt } }))} />
              )}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex min-h-11 items-center gap-2 border-t border-t-line px-3 py-1.5" aria-live="polite">
        <SegmentedProgress value={answered} segments={total} aria-label="Questions answered" valueText={(value, all) => `${value} of ${all} answered`} tone={done && right === total ? "success" : "neutral"} className="max-w-48 flex-1 @max-[440px]/artifact:hidden" />
        <span className="muted type-small tabular-nums">{done ? `${right} of ${total} right` : `${answered} of ${total} answered`}</span>
        <span className="flex-1" />
        {answered > 0 && (
          <Button
            variant="quiet"
            onClick={() => {
              setOutcomes({});
              setSent(false);
              setRound(round + 1);
            }}
          >
            Start again
          </Button>
        )}
        {done && host && (
          <Button
            variant={sent ? "quiet" : "primary"}
            onClick={() => {
              host.toComposer(quizReport(quiz, outcomes));
              setSent(true);
            }}
          >
            {sent ? "Added to your message" : "Send my answers"}
          </Button>
        )}
      </div>
    </ArtifactFrame>
  );
}

/* ---------- Flashcards ---------- */

/* Flashcards from a reply: each shows its front, and pressing it turns it over to its back (and back again), so the reader can test themselves before keeping any. Inside a chat, Save to my cards keeps them all, due for review at once on the Cards page, where they come back as they are about to be forgotten (FSRS-6, backend/src/cards). */
export function FlashcardsArtifact({ content }: { content: string }) {
  const parsed = useMemo(() => parseFlashcards(content), [content]);
  const host = useArtifactHost();
  const [turned, setTurned] = useState<ReadonlySet<number>>(new Set());
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  if (!parsed.ok) return <ArtifactFailure title="Flashcards" message={parsed.message} source={content} hint='Flashcards are {"cards": [{"front": "…", "back": "…"}]}.' />;
  const deck = parsed.value;
  const turn = (index: number) =>
    setTurned((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  const save = async () => {
    if (!host || saving !== "idle") return;
    setSaving("saving");
    try {
      await saveCardRows(deck.cards, host.chatId);
      setSaving("saved");
      void refreshCardsDue();
    } catch (error) {
      setSaving("idle");
      toast({ title: "The cards were not saved", description: errorMessage(error), tone: "failure" });
    }
  };
  const count = `${deck.cards.length} ${deck.cards.length === 1 ? "card" : "cards"}`;
  return (
    <ArtifactFrame title={deck.title ? plainMath(deck.title) : "Flashcards"} detail={count} source={content} copyLabel="Copy flashcards source">
      <ol className="m-0 grid list-none grid-cols-1 gap-2 p-3 @min-[560px]/artifact:grid-cols-2">
        {deck.cards.map((card, index) => {
          const back = turned.has(index);
          return (
            <li key={index} className="min-w-0">
              <button
                type="button"
                className="flex h-full min-h-24 w-full min-w-0 flex-col gap-2 rounded-(--radius-item) border border-line bg-background p-3 text-start text-foreground [font:inherit] cursor-pointer transition-[background-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:bg-surface-hover"
                aria-pressed={back}
                aria-label={`Card ${index + 1}, ${back ? "back" : "front"}: ${plainMath(back ? card.back : card.front)}. Press to turn it over.`}
                onClick={() => turn(index)}
              >
                <span className="type-tiny font-medium text-muted-foreground">{back ? "Back" : "Front"}</span>
                <MathText text={back ? card.back : card.front} className="min-w-0 [overflow-wrap:anywhere]" />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex min-h-11 flex-wrap items-center gap-2 border-t border-t-line px-3 py-1.5" aria-live="polite">
        <span className="muted type-small">{saving === "saved" ? `${count} saved. They come back for review as you are about to forget them.` : "Press a card to turn it over."}</span>
        <span className="flex-1" />
        {host &&
          (saving === "saved" ? (
            <Button variant="quiet" onClick={() => openEntry("axya-cards")}>
              Review now
            </Button>
          ) : (
            <Button variant="primary" disabled={saving === "saving"} onClick={() => void save()}>
              {saving === "saving" ? "Saving" : "Save to my cards"}
            </Button>
          ))}
      </div>
    </ArtifactFrame>
  );
}
