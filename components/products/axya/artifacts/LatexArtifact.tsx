"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { Play } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Math as Tex } from "@razzui/ui/content/Math";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Loader } from "@razzui/ui/feedback/Loader";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { ArtifactCode, ArtifactError, ArtifactFrame, Provenance } from "@/components/products/axya/artifacts/Frame";
import { compileLatex, latexDocument } from "@/lib/api/compile";
import { ApiError, errorMessage } from "@/lib/api/http";
import { parseTikz, type TikzShape } from "@/lib/axya/artifacts/Tikz";
import { cn } from "@razzui/ui/lib/utils";

/* TikZ and LaTeX blocks. Both show their highlighted source and offer Compile, which sends the block, made into a whole document, to the backend's compiler and shows the first page of the PDF it returns, drawn by pdf.js, or the compiler's error lines. Nothing compiles by itself, and never while the reply is still being written. When the server answers that compilation is not set up, the frame says so in one sentence and keeps the source. A TikZ block also has a Preview: our reader for the core of TikZ (lines, rectangles, circles, nodes) drawn as SVG, which says how many statements it skipped; the compiled PDF is the authority. */

type Compiled = { state: "idle" } | { state: "compiling" } | { state: "done"; pdf: string; duration: number } | { state: "errors"; errors: string[]; log: string } | { state: "refused"; message: string; setup: boolean };

/* ---------- The compiled page ---------- */

function bytesOf(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/* The PDF's first page on a canvas as wide as its column (pdf.js through react-pdf's copy, with the worker the app serves), loaded only in the browser. */
export function PdfFirstPage({ pdf }: { pdf: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!width) return;
    let cancelled = false;
    let destroy: (() => void) | null = null;
    (async () => {
      try {
        const { pdfjs } = await import("react-pdf");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const task = pdfjs.getDocument({ data: bytesOf(pdf) });
        destroy = () => void task.destroy();
        const document = await task.promise;
        const page = await document.getPage(1);
        if (cancelled || !canvas.current) return;
        const natural = page.getViewport({ scale: 1 });
        const scale = Math.min(width / natural.width, 2.5);
        const ratio = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale: scale * ratio });
        const target = canvas.current;
        target.width = Math.floor(viewport.width);
        target.height = Math.floor(viewport.height);
        target.style.setProperty("--page-width", `${Math.floor(viewport.width / ratio)}px`);
        await page.render({ canvas: target, viewport }).promise;
      } catch (reason) {
        if (!cancelled) setProblem(errorMessage(reason, "The PDF could not be drawn."));
      }
    })();
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [pdf, width]);
  return (
    <div ref={box} className="flex justify-center bg-panel p-3">
      {problem ? <ArtifactError title="The compiled PDF could not be drawn.">{problem}</ArtifactError> : <canvas ref={canvas} className="block h-auto w-(--page-width) max-w-full rounded-[2px] shadow-(--popover-shadow)" aria-label="The first page of the compiled PDF" role="img" />}
    </div>
  );
}

/* ---------- TikZ preview ---------- */

const UNIT = 40;

const shapeClass =
  "fill-[none] stroke-foreground [stroke-width:1.6] [stroke-linejoin:round] data-nostroke:stroke-transparent data-[width=2]:[stroke-width:2.6] data-[width=3]:[stroke-width:3.8] data-dashed:[stroke-dasharray:6_4] data-dotted:[stroke-dasharray:1.5_4] data-dotted:[stroke-linecap:round] data-[hue=red]:stroke-hue-red data-[hue=blue]:stroke-hue-blue data-[hue=green]:stroke-hue-green data-[hue=orange]:stroke-hue-orange data-[hue=purple]:stroke-hue-purple data-[hue=gray]:stroke-hue-gray data-fill:fill-hue-gray data-[fill=red]:fill-hue-red data-[fill=blue]:fill-hue-blue data-[fill=green]:fill-hue-green data-[fill=orange]:fill-hue-orange data-[fill=purple]:fill-hue-purple data-tint:fill-[color-mix(in_oklch,var(--hue-gray)_30%,transparent)] data-tint:data-[fill=red]:fill-[color-mix(in_oklch,var(--hue-red)_30%,transparent)] data-tint:data-[fill=blue]:fill-[color-mix(in_oklch,var(--hue-blue)_30%,transparent)] data-tint:data-[fill=green]:fill-[color-mix(in_oklch,var(--hue-green)_30%,transparent)] data-tint:data-[fill=orange]:fill-[color-mix(in_oklch,var(--hue-orange)_30%,transparent)] data-tint:data-[fill=purple]:fill-[color-mix(in_oklch,var(--hue-purple)_30%,transparent)]";

function TikzShapeView({ shape, project, marker }: { shape: TikzShape; project: (x: number, y: number) => [number, number]; marker: string }) {
  const style = shape.style;
  const data = { "data-hue": style.color === "default" ? undefined : style.color, "data-fill": style.fill, "data-tint": style.tint || undefined, "data-nostroke": style.stroke ? undefined : "", "data-dashed": style.dashed || undefined, "data-dotted": style.dotted || undefined, "data-width": style.width };
  if (shape.type === "path") {
    const points = shape.points.map(([x, y]) => project(x, y));
    return <path d={`M${points.map((p) => p.join(" ")).join("L")}${shape.closed ? "Z" : ""}`} className={shapeClass} {...data} markerEnd={style.arrowEnd ? `url(#${marker})` : undefined} markerStart={style.arrowStart ? `url(#${marker})` : undefined} />;
  }
  if (shape.type === "rect") {
    const [x1, y1] = project(shape.x1, shape.y1);
    const [x2, y2] = project(shape.x2, shape.y2);
    return <rect x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} className={shapeClass} {...data} />;
  }
  if (shape.type === "circle") {
    const [cx, cy] = project(shape.x, shape.y);
    return <ellipse cx={cx} cy={cy} rx={shape.rx * UNIT} ry={shape.ry * UNIT} className={shapeClass} {...data} />;
  }
  const [x, y] = project(shape.x, shape.y);
  const dx = shape.anchor === "left" ? -6 : shape.anchor === "right" ? 6 : 0;
  const dy = shape.anchor === "above" ? -12 : shape.anchor === "below" ? 12 : 0;
  const math = /^\$[\s\S]*\$$/.test(shape.text) ? shape.text.slice(1, -1) : null;
  return math !== null ? (
    <foreignObject x={x + dx - (shape.anchor === "left" ? 120 : shape.anchor === "right" ? 0 : 60)} y={y + dy - 14} width={120} height={28}>
      <span className={cn("flex h-full items-center text-foreground type-base", shape.anchor === "left" ? "justify-end" : shape.anchor === "right" ? "justify-start" : "justify-center")}>
        <Tex tex={math} />
      </span>
    </foreignObject>
  ) : (
    <text x={x + dx} y={y + dy} textAnchor={shape.anchor === "left" ? "end" : shape.anchor === "right" ? "start" : "middle"} dominantBaseline="central" className="fill-foreground type-small font-medium">
      {shape.text}
    </text>
  );
}

function TikzPreview({ content }: { content: string }) {
  const marker = useId();
  const picture = useMemo(() => parseTikz(content), [content]);
  const { minX, minY, maxX, maxY } = picture.bounds;
  const pad = 28;
  const width = (maxX - minX) * UNIT + pad * 2;
  const height = (maxY - minY) * UNIT + pad * 2;
  const project = (x: number, y: number): [number, number] => [(x - minX) * UNIT + pad, (maxY - y) * UNIT + pad];
  if (picture.shapes.length === 0) return <ArtifactError title="Nothing in this figure could be previewed.">Compile it to see the figure, or read the Source tab.</ArtifactError>;
  return (
    <div className="flex justify-center bg-background p-3">
      <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto max-h-104 w-full max-w-[calc(var(--w)*1.5px)]" style={{ "--w": width } as CSSProperties} role="img" aria-label="TikZ preview">
        <defs>
          <marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" className="fill-muted-foreground" />
          </marker>
        </defs>
        {picture.shapes.map((shape, index) => (
          <TikzShapeView key={index} shape={shape} project={project} marker={marker} />
        ))}
      </svg>
    </div>
  );
}

/* ---------- The artifact ---------- */

export function LatexArtifact({ content, kind }: { content: string; kind: "tikz" | "latex" }) {
  const [tab, setTab] = useState<"preview" | "source" | "pdf">(kind === "tikz" ? "preview" : "source");
  const [compiled, setCompiled] = useState<Compiled>({ state: "idle" });
  const skipped = useMemo(() => (kind === "tikz" ? parseTikz(content).skipped : 0), [content, kind]);
  const compile = async () => {
    setCompiled({ state: "compiling" });
    try {
      const result = await compileLatex(latexDocument(content, kind));
      if (result.success && result.pdf) {
        setCompiled({ state: "done", pdf: result.pdf, duration: result.duration });
        setTab("pdf");
      } else setCompiled({ state: "errors", errors: result.errors.length ? result.errors : ["The compiler produced no PDF."], log: result.log });
    } catch (reason) {
      const status = reason instanceof ApiError ? reason.status : 0;
      const message = errorMessage(reason, "The document could not be compiled.");
      /* Of the server's refusals only "not set up" is lasting; an unreachable or busy compiler, or too many compiles, is worth another try. */
      setCompiled({ state: "refused", message, setup: status === 503 && /not set up/i.test(message) });
    }
  };
  const tabs = [...(kind === "tikz" ? [{ id: "preview" as const, label: "Preview" }] : []), { id: "source" as const, label: "Source" }, ...(compiled.state === "done" ? [{ id: "pdf" as const, label: "PDF" }] : [])];
  /* The PDF view lasts only while there is a PDF; a later compile that fails falls back to the source or the preview. */
  const view = tab === "pdf" && compiled.state !== "done" ? (kind === "tikz" ? "preview" : "source") : tab;
  return (
    <ArtifactFrame
      title={kind === "tikz" ? "TikZ figure" : "LaTeX"}
      detail={view === "preview" && skipped ? `${skipped} ${skipped === 1 ? "statement" : "statements"} not previewed` : view === "pdf" ? "Compiled" : undefined}
      source={content}
      copyLabel="Copy LaTeX source"
      tools={
        <>
          {tabs.length > 1 && <TabStrip label="View" size="sm" items={tabs} value={view} onChange={setTab} />}
          <Button variant="quiet" className="h-7 min-h-7 gap-1.5 px-2 [&>svg]:size-3.5" onClick={compile} disabled={compiled.state === "compiling"}>
            {compiled.state === "compiling" ? <Loader size="sm" label="Compiling" /> : <Play />}
            {compiled.state === "compiling" ? "Compiling" : compiled.state === "done" || compiled.state === "errors" ? "Compile again" : "Compile"}
          </Button>
        </>
      }
    >
      {compiled.state === "refused" && (
        <div className="border-b border-b-line p-3">
          <Alert tone={compiled.setup ? "neutral" : "failure"} live="polite" title={compiled.message} actions={compiled.setup ? undefined : <Button variant="raised" className="h-7 min-h-7 px-2.5" onClick={compile}>Retry</Button>}>
            {compiled.setup ? "The source stays here to copy." : undefined}
          </Alert>
        </div>
      )}
      {compiled.state === "errors" && (
        <div className="flex flex-col gap-2 border-b border-b-line p-3">
          <Alert tone="failure" live="polite" title="The document did not compile.">
            <ul className="m-0 flex list-none flex-col gap-1 p-0 [font-family:ui-monospace,monospace] text-[12px]">
              {compiled.errors.slice(0, 8).map((line, index) => (
                <li key={index} className="wrap-anywhere">
                  {line}
                </li>
              ))}
            </ul>
          </Alert>
        </div>
      )}
      {view === "pdf" && compiled.state === "done" ? <PdfFirstPage pdf={compiled.pdf} /> : view === "preview" ? <TikzPreview content={content} /> : <ArtifactCode code={content} language="latex" numbers />}
      <Provenance>{view === "pdf" ? "Compiled by the LaTeX compiler on Axya's server; the first page is shown." : view === "preview" ? "A preview drawn in your browser from the core of TikZ; Compile gives the exact figure." : "Compile sends this source to Axya's LaTeX compiler and shows the result here."}</Provenance>
    </ArtifactFrame>
  );
}

/* The TikZ figure, by its older name. */
export function TikzArtifact({ content }: { content: string }) {
  return <LatexArtifact content={content} kind="tikz" />;
}
