"use client";

import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Button } from "@razzui/ui/buttons/Button";
import { MathField } from "@razzui/ui/inputs/MathField";
import type { MathInputHandle } from "@razzui/ui/inputs/MathInputHandle";
import { Modal } from "@razzui/ui/overlays/Modal";
import { PaneFooter } from "@razzui/ui/workspace/Pane";
import { latexHtml, renderLatex, type LatexObject, type LatexStyle } from "@/lib/eigennote/canvas/latex";
import { objectTransform } from "@/lib/eigennote/canvas/objects";
import { formatShortcut, usePlatform } from "@razzui/ui/lib/keys";

/* A board formula and the box it is measured in, which a calculation and the calculator dialog draw too. */
export const boardLatex = "inline-block w-[max-content] leading-[1.2] whitespace-nowrap text-[var(--board-ink,black)] select-none data-error:text-[var(--board-danger,var(--danger))] [&_.katex]:text-[1em]! [&_.katex-display]:m-0!";
export const boardLatexMeasure = "absolute w-0 h-0 overflow-hidden invisible pointer-events-none";

const numberOf = (value: number) => Math.round(value * 100) / 100;
const styleOf = (style: LatexStyle) => ({ fontSize: style.fontSize, "--board-ink": style.color }) as CSSProperties;

export const LatexView = memo(function LatexView({
  block,
  name,
  selected,
  dx = 0,
  dy = 0,
  onActivate,
}: {
  block: LatexObject;
  name: string;
  selected: boolean;
  dx?: number;
  dy?: number;
  onActivate: (id: string, extend: boolean) => void;
}) {
  const transform = objectTransform(block, dx, dy);
  const slack = block.fontSize;
  return (
    <g
      role="button"
      tabIndex={-1}
      aria-label={name}
      aria-pressed={selected}
      data-locked={block.locked || undefined}
      data-latex-id={block.id}
      transform={transform}
      onClick={(event) => {
        if (event.detail === 0) onActivate(block.id, event.shiftKey);
      }}
    >
      <foreignObject className="overflow-visible pointer-events-none" x={numberOf(block.x)} y={numberOf(block.y)} width={numberOf(block.width + slack)} height={numberOf(block.height + slack)} aria-hidden="true">
        <div className={boardLatex} data-display={block.displayMode || undefined} style={styleOf(block)} dangerouslySetInnerHTML={{ __html: latexHtml(block) }} />
      </foreignObject>
    </g>
  );
});

/* What opened the dialog: a press on the page with the LaTeX tool, or a double click on a block. */
export type LatexRequest = { at: { x: number; y: number }; block?: LatexObject };

/* The note page's LaTeX input dialog: the source and its live preview in a MathField (which holds the last good preview and names a parse error after a pause), and Insert (or Update) with Mod+Enter, enabled only while the block renders. `style` is what the block will be drawn in, the tool's settings for a new block and the block's own for an edit, and the hidden copy that measures it uses the same. */
export function LatexDialog({
  open,
  request,
  style,
  onClose,
  onSubmit,
}: {
  open: boolean;
  request: LatexRequest | null;
  style: LatexStyle;
  onClose: () => void;
  onSubmit: (latex: string, size: { width: number; height: number }) => void;
}) {
  const editing = Boolean(request?.block);
  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit LaTeX" : "Insert LaTeX"} size="sm" dismissible={false}>
      {request && <LatexForm key={request.block?.id ?? `${request.at.x},${request.at.y}`} initial={request.block?.latex ?? ""} editing={editing} style={style} onClose={onClose} onSubmit={onSubmit} />}
    </Modal>
  );
}

function LatexForm({
  initial,
  editing,
  style,
  onClose,
  onSubmit,
}: {
  initial: string;
  editing: boolean;
  style: LatexStyle;
  onClose: () => void;
  onSubmit: (latex: string, size: { width: number; height: number }) => void;
}) {
  const platform = usePlatform();
  const [input, setInput] = useState(initial);
  const measure = useRef<HTMLDivElement>(null);
  const field = useRef<MathInputHandle>(null);
  /* The field takes focus once the dialog is shown, with the caret after the source, as the product's autoFocus does. */
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const handle = field.current;
      const node = handle?.element();
      if (!handle || !node) return;
      handle.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const source = input.trim();
  /* The block is measured in its own style below; Insert waits until it renders. */
  const block = useMemo(() => (source ? renderLatex(source, style.displayMode) : null), [source, style.displayMode]);
  const ready = block?.ok === true;

  const submit = () => {
    const node = measure.current;
    if (!ready || !node) return;
    onSubmit(input, { width: Math.max(1, node.offsetWidth), height: Math.max(1, node.offsetHeight) });
  };

  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || !(platform === "mac" ? event.metaKey : event.ctrlKey)) return;
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-3 p-5">
        <MathField
          handle={field}
          aria-label="LaTeX source"
          placeholder={"\\int_{0}^{\\infty} e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}"}
          value={input}
          onChange={setInput}
          minRows={3}
          maxRows={8}
        />
        <div className={boardLatexMeasure} aria-hidden="true">
          {block?.ok && <div ref={measure} className={boardLatex} data-display={style.displayMode || undefined} style={styleOf(style)} dangerouslySetInnerHTML={{ __html: block.html }} />}
        </div>
      </div>
      <PaneFooter>
        <span className="muted type-micro">{formatShortcut("Mod+Enter", platform)} to insert</span>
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
  );
}
