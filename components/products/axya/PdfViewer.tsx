"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import { paperMock, pdfPage } from "@razzui/ui/chat/RetrievalChunks";
import { SheetLines, SheetPlaceholder } from "@/components/products/axya/PdfSheet";
import { cn } from "@razzui/ui/lib/utils";

/* The reader's pages, drawn by pdf.js through react-pdf in the browser only (PdfPanel loads this file with ssr off): each page is a white sheet at the reader's zoom with pdf.js's text layer over its canvas, so text can be selected, and the host's overlay (highlights, the cited passage's mark) on top in page percentages. A long paper stays smooth because only the pages near the viewport are drawn: every page keeps its place as a sized sheet, and an IntersectionObserver on the scroller draws the ones within a screen of view and lets the rest go. The worker is the copy in public/, matching pdfjs-dist. */
pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

/* A page's height over its width until pdf.js says otherwise: A4. */
const A4 = 297 / 210;

export type PdfViewerProps = {
  url: string;
  fileName: string;
  /* A page's width on screen, in CSS pixels (the reader's zoom applied). */
  width: number;
  inverted: boolean;
  /* The scroller the pages sit in. */
  root: RefObject<HTMLDivElement | null>;
  /* Scroll to a page; a new key scrolls again. */
  goTo: { key: number; page: number } | null;
  onDocument: (info: { pages: number; aspect: number }) => void;
  onError: (message: string) => void;
  onPageChange: (page: number) => void;
  /* A page's text layer has been drawn (again): the host can look for a passage in it. */
  onTextLayer: (page: number, sheet: HTMLElement) => void;
  overlay: (page: number) => ReactNode;
  onMouseUp: (event: ReactMouseEvent<HTMLDivElement>) => void;
  pagesRef: RefObject<HTMLDivElement | null>;
  /* Text is being selected on the pages: the text layer is shown only then (see below). */
};

export function PdfViewer({ url, fileName, width, inverted, root, goTo, onDocument, onError, onPageChange, onTextLayer, overlay, onMouseUp, pagesRef }: PdfViewerProps) {
  const [pages, setPages] = useState(0);
  const [aspects, setAspects] = useState<Record<number, number>>({});
  const [first, setFirst] = useState(A4);
  const [near, setNear] = useState<ReadonlySet<number>>(() => new Set([1, 2]));
  const sheets = useRef(new Map<number, HTMLDivElement>());
  const visible = useRef(new Map<number, number>());

  /* Which pages are within a screen of view (drawn), and which shows most (the current page). */
  useEffect(() => {
    const scroller = root.current;
    if (!scroller || pages === 0) return;
    const drawing = new IntersectionObserver(
      (entries) => {
        setNear((current) => {
          const next = new Set(current);
          for (const entry of entries) {
            const page = Number((entry.target as HTMLElement).dataset.pageNumber);
            if (entry.isIntersecting) next.add(page);
            else next.delete(page);
          }
          return next.size === current.size && [...next].every((page) => current.has(page)) ? current : next;
        });
      },
      { root: scroller, rootMargin: "100% 0px 100% 0px" },
    );
    const showing = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) visible.current.set(Number((entry.target as HTMLElement).dataset.pageNumber), entry.intersectionRatio);
        let best = 0;
        let page = 0;
        for (const [number, ratio] of visible.current) if (ratio > best || (ratio === best && ratio > 0 && number < page)) [best, page] = [ratio, number];
        if (page > 0) onPageChange(page);
      },
      { root: scroller, threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] },
    );
    for (const sheet of sheets.current.values()) {
      drawing.observe(sheet);
      showing.observe(sheet);
    }
    return () => {
      drawing.disconnect();
      showing.disconnect();
    };
  }, [pages, root, onPageChange]);

  /* A go-to scrolls the page's sheet to the top, drawn or not, so the page is drawn where it lands. */
  useEffect(() => {
    if (!goTo || pages === 0) return;
    const sheet = sheets.current.get(Math.min(Math.max(1, goTo.page), pages));
    sheet?.scrollIntoView({ block: "start" });
  }, [goTo, pages]);

  return (
    <Document
      file={url}
      suspense={false}
      loading={<SheetPlaceholder width={width} aspect={A4} label={`Opening ${fileName}`} />}
      error={null}
      noData={null}
      onLoadSuccess={(pdf) => {
        setPages(pdf.numPages);
        void pdf.getPage(1).then((page) => {
          const view = page.getViewport({ scale: 1 });
          const aspect = view.height / view.width;
          setFirst(aspect);
          onDocument({ pages: pdf.numPages, aspect });
        });
      }}
      onLoadError={(error) => onError(/password/i.test(error?.name ?? "") ? "This PDF is protected by a password." : /403|expired|unexpected server response/i.test(error?.message ?? "") ? "The link to this PDF has expired." : "This PDF could not be opened.")}
      onPassword={() => onError("This PDF is protected by a password.")}
    >
      {/* pdf.js's text layer is transparent text over the canvas; some renderers still paint faint fringes of it, so it is fully hidden (yet selectable) until text is being selected, when the selection must show; the reader sets data-selecting on this element itself (PdfPanel.tsx). */}
      <div ref={pagesRef} className="flex flex-col items-center gap-3 [&_.textLayer_:is(span,br)]:opacity-0 data-selecting:[&_.textLayer_:is(span,br)]:opacity-100 [&_.textLayer_::selection]:bg-[color-mix(in_oklch,var(--highlight-blue)_45%,transparent)]" onMouseUp={onMouseUp}>
        {Array.from({ length: pages }, (_, index) => {
          const number = index + 1;
          const aspect = aspects[number] ?? first;
          const style = { "--sheet-w": `${width}px`, "--sheet-h": `${width * aspect}px` } as CSSProperties;
          return (
            <div
              key={number}
              ref={(node) => {
                if (node) sheets.current.set(number, node);
                else sheets.current.delete(number);
              }}
              className={cn("relative shrink-0 select-text overflow-hidden w-(--sheet-w) h-(--sheet-h)", pdfPage, paperMock)}
              data-page-number={number}
              data-pdf-sheet=""
              data-inverted={inverted || undefined}
              style={style}
              aria-label={`Page ${number} of ${fileName}`}
              role="group"
            >
              {near.has(number) ? (
                <Page
                  pageNumber={number}
                  width={width}
                  renderAnnotationLayer={false}
                  renderTextLayer
                  loading={<SheetLines />}
                  error={<p className="muted p-4 type-small">Page {number} could not be drawn.</p>}
                  canvasBackground="white"
                  onLoadSuccess={(page) => {
                    const own = page.originalHeight / page.originalWidth;
                    if (Math.abs(own - (aspects[number] ?? first)) > 0.001) setAspects((current) => ({ ...current, [number]: own }));
                  }}
                  onRenderTextLayerSuccess={() => {
                    const sheet = sheets.current.get(number);
                    if (sheet) onTextLayer(number, sheet);
                  }}
                />
              ) : (
                <SheetLines />
              )}
              {overlay(number)}
            </div>
          );
        })}
      </div>
    </Document>
  );
}
