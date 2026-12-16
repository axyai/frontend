"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Ruler } from "@razzui/ui/icons";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Button } from "@razzui/ui/buttons/Button";
import { Input } from "@razzui/ui/inputs/Input";
import { Math as MathBlock } from "@razzui/ui/content/Math";
import { Modal } from "@razzui/ui/overlays/Modal";
import { calcInk } from "@/components/products/eigennote/BoardCalc";
import { PaneFooter } from "@razzui/ui/workspace/Pane";
import { calcRender, defaultCalcStyle, type CalcStyle } from "@/lib/eigennote/canvas/calc";
import { calcExamples, evaluateCalc } from "@/lib/eigennote/Calc";
import { boardLatexMeasure, boardLatex } from "@/components/products/eigennote/BoardLatex";

/* Port of Eigennote's essential/note/CalcDialog.tsx: a unit-aware expression field evaluated as you type, debounced so a half-typed expression is not flagged as wrong. A dimensional mismatch is named as such, in the warning tone with a ruler glyph, because the working is wrong rather than the typing; any other failure is the failure tone. Both are the kit's Alert. The evaluator behind it is the local fixture in lib/eigennote/Calc.ts, not the product's mathjs. */
export function CalcDialog({
  open,
  onClose,
  onSubmit,
  initialExpression = "",
  editing = false,
  style = defaultCalcStyle,
}: {
  open: boolean;
  onClose: () => void;
  /* The expression and the size the block lays out to, measured here in the style it will be drawn in, as for the LaTeX dialog. */
  onSubmit: (expression: string, size: { width: number; height: number }) => void;
  initialExpression?: string;
  editing?: boolean;
  style?: CalcStyle;
}) {
  const measure = useRef<HTMLDivElement>(null);
  const [expression, setExpression] = useState(initialExpression);
  /* The expression as it stood 250ms after the last keystroke; the result derives from it, so typing never evaluates mid-word. */
  const [settled, setSettled] = useState(initialExpression);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const [seenOpen, setSeenOpen] = useState(open);
  if (seenOpen !== open) {
    setSeenOpen(open);
    if (open) {
      setExpression(initialExpression);
      setSettled(initialExpression);
    }
  }

  const change = (next: string, immediate = false) => {
    setExpression(next);
    window.clearTimeout(timer.current);
    if (immediate || !next.trim()) {
      setSettled(next);
      return;
    }
    timer.current = window.setTimeout(() => setSettled(next), 250);
  };

  const result = useMemo(() => (settled.trim() ? evaluateCalc(settled) : null), [settled]);

  const ready = expression.trim().length > 0 && result?.ok === true;
  const submit = () => {
    if (!ready) return;
    const final = evaluateCalc(expression);
    const node = measure.current;
    if (!final.ok || !node) return;
    onSubmit(expression.trim(), { width: Math.max(1, node.offsetWidth), height: Math.max(1, node.offsetHeight) });
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit calculation" : "Calculate"} size="sm" dismissible={false}>
      <form
        className="flex min-h-0 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="flex flex-col gap-3 p-5">
          <p className="muted type-small">Units are carried through and checked. Constants are available by name.</p>
          <Input
            autoFocus
            aria-label="Expression"
            className="font-mono"
            placeholder="9.81 m/s^2 * 3 kg"
            autoComplete="off"
            spellCheck={false}
            value={expression}
            onChange={(event) => change(event.target.value)}
          />
          {result?.ok && (
            <output className="flex items-baseline gap-2 px-3 py-2 border border-line rounded-(--radius) bg-surface text-foreground" data-result={result.formatted} aria-label={`Result ${result.formatted}`}>
              <span className="muted type-tiny">=</span>
              <span className="font-mono">
                <MathBlock tex={result.latex} />
              </span>
            </output>
          )}
          {result && !result.ok && (
            <Alert tone={result.dimensional ? "warning" : "failure"} icon={result.dimensional ? <Ruler /> : undefined} title={result.dimensional ? "Units don't match" : undefined}>
              {result.error}
            </Alert>
          )}
          <div className={boardLatexMeasure} aria-hidden="true">
            <div ref={measure} className={boardLatex} style={calcInk(style)} dangerouslySetInnerHTML={{ __html: calcRender(expression).html }} />
          </div>
          {!expression.trim() && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Examples">
              {calcExamples.map((example) => (
                <button key={example} type="button" className="px-2 py-1 font-mono type-micro border border-line rounded-full bg-surface text-muted-foreground transition-[background-color,color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover hover:text-foreground" onClick={() => change(example, true)}>
                  {example}
                </button>
              ))}
            </div>
          )}
        </div>
        <PaneFooter>
          <span className="muted type-micro">Enter to insert</span>
          <span className="flex items-center gap-2">
            <Button type="button" variant="quiet" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!ready}>
              {editing ? "Update" : "Insert"}
            </Button>
          </span>
        </PaneFooter>
      </form>
    </Modal>
  );
}
