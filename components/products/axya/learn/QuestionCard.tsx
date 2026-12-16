"use client";

/* A question or a problem learning mode's tutor posed (the backend's ai/learn/: the ask and problem tools), drawn inside its tool row in the reply. Before an answer: the question in Markdown with its maths, a field for its kind (one choice as cards, several as chips, an expression in the math field, a number with its unit, or written text, which also takes a proof, code, and a problem's attempt), how sure the learner is, their thinking if they want to give it, "I don't know", and Answer. After: the grade the server gave (or that the tutor judges it in its reply), what they answered, and what the server now shows: a question's explanation and key, a problem's solution once the tutor concludes it. A sketch is drawn on the question's axes (CurveEditor, sent as its points), and a construction on a 600 by 360 sheet from the given points (ConstructionCanvas, sent as its objects), in the forms the harness reads; a drawing on SignaturePad, sent to the tutor as an image with the learner's next message. The key never reaches the browser before the answer (redactAsk on the server). */
import { useMemo, useState } from "react";
import { Button } from "@razzui/ui/buttons/Button";
import { Markdown } from "@razzui/ui/content/Markdown";
import { Badge } from "@razzui/ui/feedback/Badge";
import { ChipGroup } from "@razzui/ui/inputs/ChipGroup";
import { ConstructionCanvas } from "@razzui/ui/inputs/ConstructionCanvas";
import { CurveEditor } from "@razzui/ui/inputs/CurveEditor";
import { SignaturePad, signatureToSvg, type SignatureStroke } from "@razzui/ui/inputs/SignaturePad";
import { svgToPng } from "@/lib/axya/ChatImages";
import { MathField } from "@razzui/ui/inputs/MathField";
import { NumberInput } from "@razzui/ui/inputs/NumberInput";
import { RadioGroup } from "@razzui/ui/inputs/RadioGroup";
import { Slider } from "@razzui/ui/inputs/Slider";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import type { LearnerAnswer, QuestionState } from "@/lib/api/learn";
import type { ConstructionObject } from "@razzui/ui/lib/math/construction";
import type { CurvePoint } from "@razzui/ui/lib/math/spline";

type Option = { id: string; text: string };

/* The options in a stable order of their own, so the tutor's order never hints at the answer and a reload shows the same order (as the harness's shuffledOptions). */
function shuffled(options: Option[], seed: string): Option[] {
  const score = (id: string) => {
    let hash = 2166136261;
    for (const char of `${seed}:${id}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
    return hash;
  };
  return [...options].sort((a, b) => score(a.id) - score(b.id));
}

const GRADES: Record<string, { label: string; tone: "success" | "failure" | "neutral" }> = {
  correct: { label: "Correct", tone: "success" },
  incorrect: { label: "Not quite", tone: "failure" },
  unsure: { label: "Not known yet", tone: "neutral" },
  ungraded: { label: "The tutor reads it", tone: "neutral" },
};

const text = (value: unknown) => (typeof value === "string" ? value : "");

/* A drawing goes to the tutor as an image with the learner's next message: `drawing` is its PNG, as a data URL. */
export function QuestionCard({ callId, name, question: posed, state, onAnswer, onHint }: { callId: string; name: "ask" | "problem"; question: Record<string, unknown>; state?: QuestionState; onAnswer: (answer: LearnerAnswer, drawing?: string) => Promise<void>; onHint?: () => Promise<void> }) {
  /* The server's view once it is known (a problem's opened hints are only there); the question as posed until then. */
  const question = state?.question ?? posed;
  const kind = text(question.kind) || "text";
  const prompt = name === "problem" ? text(question.statement) : text(question.prompt);
  const options = useMemo(() => shuffled(Array.isArray(question.options) ? (question.options as Option[]) : [], callId), [question.options, callId]);
  const [choice, setChoice] = useState<string[]>([]);
  const [response, setResponse] = useState("");
  const [number, setNumber] = useState<number | null>(null);
  /* A sketch: points on the question's axes, starting as a flat line across the middle. */
  const axes = (question.axes ?? { x: [-5, 5], y: [-5, 5] }) as { x: [number, number]; y: [number, number]; xLabel?: string; yLabel?: string };
  const [points, setPoints] = useState<CurvePoint[]>(() => {
    const mid = (axes.y[0] + axes.y[1]) / 2;
    return [
      { x: axes.x[0], y: mid },
      { x: axes.x[1], y: mid },
    ];
  });
  /* A construction: the given points first, named A, B, C as the tutor's record of it names them. */
  const given = useMemo<ConstructionObject[]>(() => (Array.isArray(question.given) ? (question.given as { x: number; y: number }[]) : []).map((point, index) => ({ id: `given-${index}`, kind: "point", x: point.x, y: point.y })), [question.given]);
  const [objects, setObjects] = useState<ConstructionObject[]>(given);
  const [touched, setTouched] = useState(false);
  const [strokes, setStrokes] = useState<SignatureStroke[]>([]);
  const [confidence, setConfidence] = useState(50);
  const [thinking, setThinking] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const hints = Array.isArray(question.hints) ? (question.hints as string[]) : [];
  const hintCount = typeof question.hintCount === "number" ? question.hintCount : 0;

  if (state?.answered) return <Answered name={name} kind={kind} prompt={prompt} options={options} state={state} />;

  const numeric = name === "ask" && kind === "number";
  const sketch = name === "ask" && kind === "sketch";
  const drawing = name === "ask" && kind === "drawing";
  const construction = name === "ask" && kind === "construction";
  const ready = kind === "choice" || kind === "multiple" ? choice.length > 0 : numeric ? number !== null : sketch || construction ? touched : drawing ? strokes.length > 0 : response.trim().length > 0;
  const send = async (answer: LearnerAnswer, image?: string) => {
    setBusy(true);
    setFailure(null);
    try {
      await onAnswer(answer, image);
    } catch (error) {
      setFailure(error instanceof Error && error.message ? error.message : "The answer could not be sent. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const hint = async () => {
    if (!onHint) return;
    setBusy(true);
    setFailure(null);
    try {
      await onHint();
    } catch (error) {
      setFailure(error instanceof Error && error.message ? error.message : "The hint could not be opened. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const submit = async () => {
    /* A drawing is sent as an image with the next message; the answer itself says so, as the tutor reads it. */
    if (drawing) {
      const image = await svgToPng(signatureToSvg(strokes, { aspect: 5 / 3, ink: "#000000" }));
      return send({ response: "drawing.png", confidence, ...(thinking.trim() ? { thinking: thinking.trim() } : {}) }, image);
    }
    return send({
      ...(kind === "choice" || kind === "multiple" ? { choice } : { response: numeric ? String(number) : sketch ? JSON.stringify(points) : construction ? JSON.stringify(objects) : response }),
      confidence,
      ...(thinking.trim() ? { thinking: thinking.trim() } : {}),
    });
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 pt-2">
      {prompt && <Markdown source={prompt} size="base" anchors={false} />}
      {/* A problem's hints, opened one at a time: the tutor is told how many were opened. */}
      {hints.map((text, index) => (
        <Markdown key={index} source={`**Hint ${index + 1}.** ${text}`} size="base" anchors={false} />
      ))}
      {name === "ask" && kind === "choice" ? (
        <RadioGroup label="Your answer" variant="cards" options={options.map((option) => ({ value: option.id, label: <Markdown source={option.text} size="base" anchors={false} /> }))} value={choice[0] ?? null} onChange={(value) => setChoice([value])} disabled={busy} />
      ) : name === "ask" && kind === "multiple" ? (
        <ChipGroup mode="multiple" label="Your answers" options={options.map((option) => ({ value: option.id, label: <Markdown source={option.text} size="base" anchors={false} /> }))} value={choice} onChange={setChoice} disabled={busy} wrap />
      ) : (name === "ask" && (kind === "expression" || kind === "matrix")) || (name === "problem" && kind === "expression") ? (
        <MathField value={response} onChange={setResponse} placeholder={kind === "matrix" ? "\\begin{pmatrix} … \\end{pmatrix}" : "Your expression"} disabled={busy} />
      ) : sketch ? (
        <CurveEditor
          label="Your sketch"
          value={points}
          onChange={(next) => {
            setPoints(next);
            setTouched(true);
          }}
          domain={{ x: axes.x, y: axes.y }}
          xLabel={axes.xLabel ?? "x"}
          yLabel={axes.yLabel ?? "y"}
          minPoints={2}
          maxPoints={12}
        />
      ) : drawing ? (
        <SignaturePad aria-label="Your drawing" aspect={5 / 3} onChange={setStrokes} placeholder="Draw your answer here" disabled={busy} formats={[]} allowTyped={false} />
      ) : construction ? (
        /* The tutor places the given points on a sheet 600 by 360, so the sheet is drawn at that size, scrolling sideways where the reply is narrower. */
        <div className="max-w-full overflow-x-auto">
          <div className="w-[600px]">
            <ConstructionCanvas
              label="Your construction"
              initial={given}
              height={360}
              tool="point"
              onChange={(next) => {
                setObjects(next);
                setTouched(true);
              }}
            />
          </div>
        </div>
      ) : numeric || (name === "problem" && kind === "number") ? (
        <div className="flex items-center gap-2">
          <NumberInput value={number} onChange={setNumber} allowEmpty placeholder="Your value" disabled={busy} />
          {text(question.unit) && <span className="muted type-small">{text(question.unit)}</span>}
        </div>
      ) : (
        <Textarea
          value={response}
          onChange={(event) => setResponse(event.target.value)}
          minRows={kind === "code" || kind === "proof" || name === "problem" ? 5 : 2}
          maxRows={16}
          placeholder={name === "problem" ? "Your attempt" : kind === "code" ? `Your ${text(question.language) || "code"}` : kind === "proof" ? "Your proof, one step per line" : kind === "drawing" ? "Your answer" : "Your answer"}
          className={kind === "code" ? "[font-family:ui-monospace,monospace]" : undefined}
          disabled={busy}
        />
      )}
      <Slider label="How sure are you?" value={confidence} onChange={setConfidence} min={0} max={100} step={5} readout={(value) => `${value}%`} disabled={busy} />
      <Textarea value={thinking} onChange={(event) => setThinking(event.target.value)} minRows={1} maxRows={8} placeholder="Your thinking, if you want to share it" disabled={busy} />
      {failure && <p className="m-0 type-small text-(--failure)">{failure}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {name === "problem" && onHint && hints.length < hintCount && (
          <Button variant="quiet" disabled={busy} onClick={() => void hint()}>
            {hints.length === 0 ? "Show a hint" : `Show hint ${hints.length + 1} of ${hintCount}`}
          </Button>
        )}
        <Button variant="quiet" disabled={busy} onClick={() => void send({ unsure: true, ...(thinking.trim() ? { thinking: thinking.trim() } : {}) })}>
          {name === "problem" ? "I'm stuck" : "I don't know"}
        </Button>
        <Button variant="primary" disabled={!ready || busy} onClick={() => void submit()}>
          {busy ? "Sending" : "Answer"}
        </Button>
      </div>
    </div>
  );
}

function Answered({ name, kind, prompt, options, state }: { name: "ask" | "problem"; kind: string; prompt: string; options: Option[]; state: QuestionState }) {
  const grade = GRADES[state.grade ?? "ungraded"] ?? GRADES.ungraded;
  const answer = state.answer ?? {};
  const picked = Array.isArray(answer.choice) ? (answer.choice as string[]).map((id) => options.find((option) => option.id === id)?.text ?? id) : [];
  /* A sketch and a construction were sent as their points and objects: the construction is shown as drawn, the sketch named. */
  const drawn = name === "ask" && kind === "construction" && !answer.unsure ? parsed<ConstructionObject>(text(answer.response)) : null;
  const given = answer.unsure ? (name === "problem" ? "Stuck" : "I don't know") : picked.length ? picked.join("; ") : kind === "sketch" ? "Your sketch was sent." : drawn ? "" : text(answer.response);
  const reveal = state.reveal ?? {};
  const correct = Array.isArray(reveal.correct) ? (reveal.correct as string[]).map((id) => options.find((option) => option.id === id)?.text ?? id) : [];
  const key = correct.length ? correct.join("; ") : text(reveal.reference) || (typeof reveal.value === "number" ? String(reveal.value) : "");
  return (
    <div className="flex min-w-0 flex-col gap-3 pt-2">
      {prompt && <Markdown source={prompt} size="base" anchors={false} />}
      <div className="flex min-w-0 flex-wrap items-baseline gap-2">
        <Badge tone={grade.tone}>{grade.label}</Badge>
        {given && <Markdown source={given} size="base" anchors={false} className="min-w-0" />}
      </div>
      {drawn && (
        <div className="max-w-full overflow-x-auto">
          <div className="w-[600px]">
            <ConstructionCanvas label="Your construction" initial={drawn} editable={false} height={360} />
          </div>
        </div>
      )}
      {key && state.grade !== "correct" && <Markdown source={`**Answer:** ${key}`} size="base" anchors={false} />}
      {text(reveal.explanation) && <Markdown source={text(reveal.explanation)} size="base" anchors={false} />}
      {text(reveal.solution) && <Markdown source={`**Solution.** ${text(reveal.solution)}`} size="base" anchors={false} />}
    </div>
  );
}

/* A list sent as JSON, or null when it is not one. */
function parsed<T>(source: string): T[] | null {
  try {
    const value: unknown = JSON.parse(source);
    return Array.isArray(value) ? (value as T[]) : null;
  } catch {
    return null;
  }
}
