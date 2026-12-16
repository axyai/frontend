"use client";

import { useMemo, useState } from "react";
import { CheckCircle2 } from "@razzui/ui/icons";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { ArtifactCode, ArtifactFailure, ArtifactFrame, Provenance } from "@/components/products/axya/artifacts/Frame";
import { parseLean, type LeanState } from "@/lib/axya/artifacts/Lean";

/* A Lean 4 proof as the answer gives it: the code with Lean's highlighting and line numbers, the lines that carry a goal marked (press a marked number to show its goal), and beside the code, or under it in a narrow column, the goal state in the infoview's own form: the case, the hypotheses, the turnstile, the target. A proof finished at a line says so. The frame says plainly that Axya shows the proof and does not run Lean. */

function GoalView({ state }: { state: LeanState }) {
  if (state.goals.length === 0)
    return (
      <p className="m-0 flex items-center gap-2 px-3 py-3 type-small">
        <CheckCircle2 className="size-4 shrink-0 text-hue-green" aria-hidden="true" />
        No goals: the answer says the proof is complete after line {state.line}.
      </p>
    );
  return (
    <div className="flex flex-col gap-3 px-3 py-3">
      {state.goals.length > 1 && <p className="m-0 type-tiny text-muted-foreground">{state.goals.length} goals</p>}
      {state.goals.map((goal, index) => (
        <div key={index} className="flex min-w-0 flex-col gap-0.5 [font-family:ui-monospace,monospace] text-[12.5px] leading-[1.65]">
          {goal.name && <span className="text-muted-foreground">case {goal.name}</span>}
          {goal.hypotheses.map((hypothesis, at) => (
            <span key={at} className="whitespace-pre-wrap wrap-anywhere">
              <span className="text-hue-blue">{hypothesis.names}</span> : {hypothesis.type}
            </span>
          ))}
          <span className="mt-1 whitespace-pre-wrap wrap-anywhere border-t border-t-line pt-1.5 text-foreground">
            <span className="text-hue-amber">⊢</span> {goal.target}
          </span>
        </div>
      ))}
    </div>
  );
}

export function LeanArtifact({ content }: { content: string }) {
  const parsed = useMemo(() => parseLean(content), [content]);
  const [chosen, setChosen] = useState<number | null>(null);
  if (!parsed.ok) return <ArtifactFailure title="Lean 4" message={parsed.message} source={content} />;
  const { code, states } = parsed.value;
  const active = states.find((state) => state.line === chosen) ?? [...states].reverse().find((state) => state.goals.length > 0) ?? states[states.length - 1];
  const declaration = /\b(theorem|lemma|def|example|instance)\b[ \t]*([^\s:(]*)/.exec(code);
  const name = declaration ? `${declaration[1]} ${declaration[2]}`.trim() : undefined;
  const marked = new Set(states.map((state) => state.line));
  return (
    <ArtifactFrame title="Lean 4" detail={name} source={content} copyLabel="Copy Lean source">
      <div className="grid grid-cols-1 @min-[640px]/artifact:grid-cols-[minmax(0,1fr)_minmax(15rem,0.8fr)]">
        <ArtifactCode code={code} language="lean" numbers marked={marked} onLine={setChosen} className="min-w-0" />
        {active && (
          <section className="flex min-w-0 flex-col border-t border-t-line bg-background @min-[640px]/artifact:border-t-0 @min-[640px]/artifact:border-s @min-[640px]/artifact:border-s-line" aria-label={`Goals after line ${active.line}`}>
            <div className="flex min-h-9 items-center gap-2 border-b border-b-line px-3 py-1">
              <span className="min-w-0 flex-1 type-tiny font-medium">After line {active.line}</span>
              {states.length > 1 && <TabStrip label="Goal" size="sm" items={states.map((state) => ({ id: String(state.line), label: `Line ${state.line}` }))} value={String(active.line)} onChange={(id) => setChosen(Number(id))} />}
            </div>
            <GoalView state={active} />
          </section>
        )}
      </div>
      <Provenance>{states.length ? "The proof and its goals are shown as the answer gives them. Axya does not run Lean, so Lean has not checked either." : "The proof is shown as the answer gives it. Axya does not run Lean, so Lean has not checked it."}</Provenance>
    </ArtifactFrame>
  );
}
