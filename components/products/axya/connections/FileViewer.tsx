"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Copy, MessageSquarePlus } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { CodeSnippet } from "@razzui/ui/content/CodeSnippet";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { Markdown } from "@razzui/ui/content/Markdown";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Skeleton } from "@/components/feedback/EmptyState";
import { ProviderMark } from "@/components/products/axya/connections/ProviderMark";
import { readSourceFile, type SourceFileView } from "@/lib/api/connections";
import { fileQuoteOf, type FileQuote } from "@/lib/axya/connections/ChatSources";
import { findPassage, percentRects } from "@/components/products/axya/PdfLocate";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import type { HighlightRect } from "@/lib/axya/PdfAnnotations";
import { cn } from "@razzui/ui/lib/utils";

/* A linked file, read only: its source with line numbers, the cited lines marked and brought into view; Markdown can be read typeset instead, with its mathematics; a PDF kept with a project is drawn page by page and opened on the cited page. A citation opens the version it quoted, so a version that has since been replaced says so and leads to the current one. In a chat, lines chosen in the source offer Copy and Add to chat under the selection, as a transcript's do; the quote carries the file and its lines. */

const PdfViewer = dynamic(() => import("@/components/products/axya/PdfViewer").then((mod) => mod.PdfViewer), { ssr: false });

export type FilePlace = { fileId: string; lineStart?: number | null; lineEnd?: number | null; page?: number | null; /* For a page of a PDF: the words a citation quoted, marked on the page. */ passage?: string | null };

type Loaded = { state: "loading" } | { state: "error"; reason: unknown } | { state: "ready"; file: SourceFileView };

/* The languages the code view colors; anything else is shown plain. */
const COLORED = new Set(["typescript", "tsx", "javascript", "jsx", "json", "css", "bash", "python", "latex"]);

function Pages({ file, page, passage }: { file: SourceFileView; page: number; passage?: string | null }) {
  const root = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  /* The cited words on the page, found in its text layer once it is drawn, as rectangles in page percentages; brought to the middle once and pulsed, as the reader does. */
  const [marks, setMarks] = useState<HighlightRect[] | null>(null);
  const [pulse, setPulse] = useState(false);
  const { motion } = useAppearance();
  const onTextLayer = useCallback(
    (number: number, sheet: HTMLElement) => {
      if (number !== page || !passage || marks) return;
      const layer = sheet.querySelector(".textLayer");
      const found = layer ? findPassage(layer, passage) : null;
      setMarks(found ? percentRects(sheet, found.range) : []);
    },
    [page, passage, marks],
  );
  useEffect(() => {
    if (!marks?.length) return;
    const frame = requestAnimationFrame(() => {
      pagesRef.current?.querySelector("[data-file-passage]")?.scrollIntoView({ block: "center", behavior: motion === "full" ? "smooth" : "auto" });
      setPulse(true);
    });
    const stop = window.setTimeout(() => setPulse(false), 2_400);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(stop);
    };
    // Once per found passage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marks]);
  const overlay = (number: number) =>
    number === page && marks?.length
      ? marks.map((rect, index) => (
          <span
            key={index}
            aria-hidden="true"
            data-file-passage={index === 0 ? "" : undefined}
            data-pulsing={pulse || undefined}
            className="pointer-events-none absolute z-[1] left-(--x) top-(--y) w-(--w) h-(--h) [--hl:color-mix(in_oklch,var(--highlight-blue),black_25%)] rounded-[2px] bg-[color-mix(in_oklch,var(--highlight-blue)_60%,transparent)] mix-blend-multiply data-pulsing:[animation:pdf-pulse_1.2s_var(--motion-ease)_2] motion-reduced:data-pulsing:[animation:none] motion-off:data-pulsing:[animation:none]"
            style={{ "--x": `${rect.x}%`, "--y": `${rect.y}%`, "--w": `${rect.width}%`, "--h": `${rect.height}%` } as CSSProperties}
          />
        ))
      : null;
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const measure = () => setWidth(Math.max(240, Math.floor(node.clientWidth - 32)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  if (failure) return <LoadFailure size="panel" title="Could not open this PDF" reason={failure} />;
  return (
    <div ref={root} className="min-h-0 flex-1 overflow-auto bg-surface px-4 py-4">
      {width > 0 && file.url && (
        <PdfViewer url={file.url} fileName={file.path} width={width} inverted={false} root={root} goTo={{ key: page, page }} onDocument={() => undefined} onError={setFailure} onPageChange={() => undefined} onTextLayer={onTextLayer} overlay={overlay} onMouseUp={() => undefined} pagesRef={pagesRef} />
      )}
    </div>
  );
}

function Source({ file, place, onQuote }: { file: SourceFileView; place: FilePlace; onQuote?: (quote: FileQuote) => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<{ quote: FileQuote; x: number; y: number } | null>(null);
  /* A selection inside the source offers its actions under its end; its lines are those of the first and last line it touches. */
  useEffect(() => {
    const lineOf = (node: Node | null) => Number((node instanceof Element ? node : node?.parentElement)?.closest<HTMLElement>("[data-line]")?.dataset.line ?? 0);
    const read = () => {
      const chosen = document.getSelection();
      const element = holder.current;
      if (!chosen || chosen.isCollapsed || !element || !chosen.anchorNode || !element.contains(chosen.anchorNode) || !chosen.focusNode || !element.contains(chosen.focusNode)) return setSelection(null);
      const range = chosen.getRangeAt(0);
      const touched = [...element.querySelectorAll<HTMLElement>("[data-line]")].filter((line) => range.intersectsNode(line));
      const first = Number(touched[0]?.dataset.line ?? lineOf(chosen.anchorNode));
      const last = Number(touched[touched.length - 1]?.dataset.line ?? lineOf(chosen.focusNode));
      const quote = fileQuoteOf(file, first, last, chosen.toString());
      if (!quote) return setSelection(null);
      const box = range.getBoundingClientRect();
      setSelection({ quote, x: box.left + box.width / 2, y: box.bottom + 8 });
    };
    const settle = () => window.setTimeout(read, 0);
    document.addEventListener("mouseup", settle);
    document.addEventListener("keyup", settle);
    document.addEventListener("touchend", settle);
    return () => {
      document.removeEventListener("mouseup", settle);
      document.removeEventListener("keyup", settle);
      document.removeEventListener("touchend", settle);
    };
  }, [file]);
  const from = place.lineStart ?? 0;
  const to = Math.max(from, place.lineEnd ?? from);
  const marked = from > 0 ? Array.from({ length: Math.min(to - from + 1, 2000) }, (_, index) => from + index) : undefined;
  /* The cited lines are brought to the top, under two lines of what comes before them, once the lines are drawn. */
  useEffect(() => {
    if (from <= 0) return;
    const frame = requestAnimationFrame(() => holder.current?.querySelector(`[data-line="${Math.max(1, from - 2)}"]`)?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, [from, file.id]);
  const language = file.language && COLORED.has(file.language) ? file.language : undefined;
  return (
    <div ref={holder} className="min-h-0 flex-1 overflow-auto">
      {/* Prose (LaTeX, Markdown, text) wraps to the pane, as it would in an editor; code keeps its lines and scrolls sideways. */}
      <CodeSnippet code={(file.text ?? "").replace(/\n$/, "")} language={language} highlight={marked} wrap={file.kind !== "code"} bar={false} copy={false} label={file.path} className="min-h-full rounded-none border-0" />
      {selection && (
        <div
          className="fixed z-50 flex items-center gap-0.5 rounded-(--radius-popover) border border-line bg-(--popover) p-1 text-foreground shadow-(--popover-shadow) glass [animation:popover-enter_var(--motion-fade-duration)_var(--motion-ease)] [translate:-50%_0] left-(--at-x) top-(--at-y) motion-off:[animation:none] [&_.button]:rounded-(--radius-item)!"
          role="dialog"
          aria-label="Selection actions"
          style={{ "--at-x": `${Math.max(60, Math.min(window.innerWidth - 60, selection.x))}px`, "--at-y": `${Math.min(window.innerHeight - 56, selection.y)}px` } as CSSProperties}
          onMouseDown={(event) => event.preventDefault()}
        >
          <TooltipGroup>
            <Tooltip content="Copy" labels>
              <Button
                icon
                variant="quiet"
                className="size-8 min-h-8"
                onClick={() => {
                  void navigator.clipboard?.writeText(selection.quote.text).catch(() => undefined);
                  document.getSelection()?.removeAllRanges();
                  setSelection(null);
                }}
              >
                <Copy />
              </Button>
            </Tooltip>
            {onQuote && (
              <Tooltip content="Add to chat" labels>
                <Button
                  icon
                  variant="quiet"
                  className="size-8 min-h-8"
                  onClick={() => {
                    onQuote(selection.quote);
                    document.getSelection()?.removeAllRanges();
                    setSelection(null);
                  }}
                >
                  <MessageSquarePlus />
                </Button>
              </Tooltip>
            )}
          </TooltipGroup>
        </div>
      )}
    </div>
  );
}

export function FileViewer({ place, onOpenFile, onBack, onQuote, named = false, className }: { place: FilePlace; onOpenFile: (fileId: string) => void; /* Back to the list of sources, where there is one beside the viewer. */ onBack?: () => void; /* Adds lines chosen in the source to the chat's next question; only in a chat, for someone who may write in it. */ onQuote?: (quote: FileQuote) => void; /* The host already names the file (a dialog's title), so the viewer does not say it again. */ named?: boolean; className?: string }) {
  const [loaded, setLoaded] = useState<{ id: string; value: Loaded } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<"source" | "typeset" | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    readSourceFile(place.fileId, controller.signal).then(
      (file) => setLoaded({ id: place.fileId, value: { state: "ready", file } }),
      (reason: unknown) => !controller.signal.aborted && setLoaded({ id: place.fileId, value: { state: "error", reason } }),
    );
    return () => controller.abort();
  }, [place.fileId, attempt]);
  const current: Loaded = loaded && loaded.id === place.fileId ? loaded.value : { state: "loading" };
  if (current.state === "error")
    return (
      <div className={cn("p-3", className)}>
        <LoadFailure size="panel" what="this file" reason={current.reason} onRetry={() => setAttempt((count) => count + 1)} />
      </div>
    );
  if (current.state === "loading")
    return (
      <div className={cn("flex flex-col gap-3 p-4", className)} aria-busy="true" aria-label="Opening the file">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    );
  const { file } = current;
  const typesets = file.kind === "markdown";
  /* Markdown opens typeset, with its mathematics, unless a citation asks for lines, which only the source shows. */
  const shown = typesets ? (view ?? (place.lineStart ? "source" : "typeset")) : "source";
  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)} data-file={file.id}>
      {(!named || typesets) && (
      <div className="flex h-(--control-height) shrink-0 items-center gap-2 border-b border-b-line px-3">
        {!named && (
          <>
            <ProviderMark provider={file.provider} className="size-3.5" />
            {onBack && (
              <button type="button" className="link shrink-0 type-tiny" onClick={onBack}>
                {file.source_title}
              </button>
            )}
            <Clamp className="min-w-0 font-mono type-tiny">{onBack ? file.path : `${file.source_title}/${file.path}`}</Clamp>
          </>
        )}
        <span className="min-w-0 flex-1" />
        {typesets && (
          <TabStrip
            label="How to show it"
            size="sm"
            value={shown}
            onChange={setView}
            items={tabItems([
              { value: "source", label: "Source" },
              { value: "typeset", label: "Typeset" },
            ] as const)}
          />
        )}
      </div>
      )}
      {!file.current && (
        <div className="flex shrink-0 items-center gap-3 border-b border-b-line bg-[color-mix(in_oklch,var(--warning)_9%,transparent)] px-3 py-1.5 type-small" role="status">
          <span className="min-w-0 flex-1">{file.newer_id ? `Version ${file.version}, as it was cited` : "As it was cited; the file has since been removed"}</span>
          {file.newer_id && (
            <Button variant="quiet" className="h-7 min-h-7 shrink-0" onClick={() => onOpenFile(file.newer_id!)}>
              Open the current version
            </Button>
          )}
        </div>
      )}
      {file.kind === "pdf" ? (
        file.url ? (
          <Pages file={file} page={Math.max(1, place.page ?? 1)} passage={place.passage} />
        ) : (
          <p className="muted p-4 type-small">This PDF is one of the chat&apos;s papers.</p>
        )
      ) : shown === "typeset" ? (
        <ScrollFade className="min-h-0 flex-1" innerClassName="px-5 py-4" surface="panel">
          <Markdown source={file.text ?? ""} size="sm" idPrefix={`file-${file.id}`} anchors={false} />
        </ScrollFade>
      ) : (
        <Source file={file} place={place} onQuote={onQuote} />
      )}
    </div>
  );
}
