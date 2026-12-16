"use client";

import { useCallback, useLayoutEffect, useRef, useState, type RefCallback, type RefObject } from "react";
import { Calculator } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Select } from "@razzui/ui/pickers/Select";
import { toast } from "@razzui/ui/feedback/Toast";
import { useA4Frame } from "@razzui/ui/workspace/useA4Frame";
import { AxyaCodePanel } from "@/components/products/axya/AxyaCodePanel";
import { AxyaGraphPanel, type AxyaPanelSaving } from "@/components/products/axya/AxyaGraphPanel";
import {
  AxyaPdfPanel,
  type AxyaPdfState,
  type PdfAddToChat,
  type PdfGoTo,
} from "@/components/products/axya/PdfPanel";
import { AxyaNotePanel } from "@/components/products/axya/NotePanel";
import { AxyaVersionHistoryPanel } from "@/components/products/axya/VersionHistoryPanel";
import { Board, type BoardCollaborator, type BoardPageDefinition } from "@/components/products/eigennote/Board";
import { axyaPanelPeople } from "@/lib/axya/ChatPeople";
import type { AxyaVersionedPanel } from "@/lib/axya/PanelVersions";
import { DEFAULT_BOARD, DEFAULT_PAGE } from "@/lib/eigennote/canvas/board";
import { requestCalc } from "@/lib/eigennote/canvas/requests";
import {
  defaultNotePageSettings,
  pageBackgrounds,
  pageDimensions,
  withPageBackground,
  type NotePageSettings,
  type PageBackground,
} from "@/lib/eigennote/PageSizes";

export const axyaPanels = [
  "PDF",
  "Note",
  "Graph",
  "Whiteboard",
  "Code",
  "History",
] as const;
export type AxyaPanel = (typeof axyaPanels)[number];

/* Where each collaborator's pointer starts on the whiteboard's page, in page fractions. */
const BOARD_STARTS = [
  { x: 0.58, y: 0.34 },
  { x: 0.3, y: 0.62 },
];

/* The right pane of an Axya chat. Every tab keeps the same two-row header (the document line, then that panel's tools) above one A4 frame, so switching tabs never moves the paper: PDF is the ported annotation viewer (PdfPanel.tsx); Graph is AxyaGraphPanel's expression list and plot; Whiteboard is Eigennote's Board on the shared sample ink, its docked toolbar standing where the second row is; Code is r3-code's AxyaCodePanel; History is the ported version history and diff viewer (VersionHistoryPanel.tsx) over the Graph and Code versions; Note is the kit's BlockEditor (NotePanel.tsx), a proposal, since the product's Note tab says Coming soon. Graph and Code draw their own header rows; Version history in either opens History at that panel when the host passes `onPanelChange`. */
export function AxyaPanelPreview({
  panel,
  onPreferredWidth,
  onAddToChat,
  pdfGoTo,
  presence = false,
  chatId = "c1",
  viewOnly = false,
  onPanelChange,
  pdfState,
  saving = "instant",
}: {
  panel: AxyaPanel;
  onPreferredWidth: (width: number) => void;
  onAddToChat?: PdfAddToChat;
  pdfGoTo?: PdfGoTo | null;
  /* Draw the chat's collaborators (lib/axya/ChatPeople.ts) on the panels that show them: Emmy Noether on the PDF, Henri Poincaré on the Graph, Srinivasa Ramanujan on the Whiteboard, and whoever the Code panel names. Off by default. */
  presence?: boolean;
  /* The chat the panels belong to, for its people; "c1" by default. */
  chatId?: string;
  /* A viewer's panels: they read and navigate but change nothing. */
  viewOnly?: boolean;
  /* Lets a panel switch tabs (Version history opens History); without it that button is left out. */
  onPanelChange?: (panel: AxyaPanel) => void;
  /* Forces the PDF panel's look, for the library. */
  pdfState?: AxyaPdfState;
  /* How the Graph and Code panels' saves behave, for the library: instant, slow, or fails. */
  saving?: AxyaPanelSaving;
}) {
  /* Only the PDF lays out A4 paper, so only it sets the pane's width; the other panels fill the pane as it stands, and switching tabs never resizes it (their frames differ by a toolbar's height or a gutter, which would each ask for a slightly different width). */
  const sizesPane = panel === "PDF";
  const preferredWidth = useCallback(
    (width: number) => {
      if (sizesPane) onPreferredWidth(width);
    },
    [sizesPane, onPreferredWidth],
  );
  const { frame, viewport, page } = useA4Frame(preferredWidth);
  /* The history History opens on: the panel whose Version history was pressed. */
  const [historyFor, setHistoryFor] = useState<{ panel: AxyaVersionedPanel; at: number }>({ panel: "Code", at: 0 });
  const openHistory = onPanelChange
    ? (from: AxyaVersionedPanel) => () => {
        setHistoryFor((current) => ({ panel: from, at: current.at + 1 }));
        onPanelChange("History");
      }
    : undefined;

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      data-axya-panel-preview={panel}
    >
      {panel === "PDF" ? (
        <AxyaPdfPanel
          frameRef={frame}
          viewportRef={viewport}
          pageWidth={page.width}
          onAddToChat={onAddToChat}
          goTo={pdfGoTo}
          state={pdfState}
          presence={presence}
          chatId={chatId}
          viewOnly={viewOnly}
        />
      ) : panel === "History" ? (
        <AxyaVersionHistoryPanel key={historyFor.at} frameRef={frame} viewportRef={viewport} initialPanel={historyFor.panel} />
      ) : panel === "Graph" ? (
        <AxyaGraphPanel
          frameRef={frame}
          viewportRef={viewport}
          readOnly={viewOnly}
          presence={presence}
          chatId={chatId}
          saving={saving}
          onOpenHistory={openHistory?.("Graph")}
        />
      ) : panel === "Code" ? (
        <AxyaCodePanel
          frameRef={frame}
          viewportRef={viewport}
          readOnly={viewOnly}
          collaborators={presence}
          chatId={chatId}
          failSaves={saving === "fails"}
          slowSaves={saving === "slow"}
          onOpenHistory={openHistory?.("Code")}
        />
      ) : panel === "Whiteboard" ? (
        <WhiteboardPanel
          frameRef={frame}
          viewportRef={viewport}
          pageWidth={page.width}
          viewOnly={viewOnly}
          presence={presence}
          chatId={chatId}
        />
      ) : (
        <AxyaNotePanel frameRef={frame} viewportRef={viewport} chatId={chatId} readOnly={viewOnly} />
      )}
    </div>
  );
}

/* The Whiteboard tab: Eigennote's Board on the shared sample ink (the board document and page WhiteboardArtifact also draws), so the chat's whiteboard and a reply's are one board. The first row is the document line, the Paper select, and Insert calculation; the Board's docked toolbar stands in the second row's place, so the paper starts where every tab keeps it. The zoom follows the A4 frame (the frame's page width over the page's own width), and the Board's zoom gestures change it until the frame next resizes. A box laid over the desk's region, never seen, is the A4 frame that useA4Frame measures, the same region every other tab gives it. */
function WhiteboardPanel({
  frameRef,
  viewportRef,
  pageWidth,
  viewOnly,
  presence,
  chatId,
}: {
  frameRef: RefCallback<HTMLDivElement>;
  viewportRef: RefObject<HTMLDivElement | null>;
  pageWidth: number;
  viewOnly: boolean;
  presence: boolean;
  chatId: string;
}) {
  const [settings, setSettings] = useState<NotePageSettings>(defaultNotePageSettings);
  const [index, setIndex] = useState(0);
  const pages: BoardPageDefinition[] = [{ id: DEFAULT_PAGE, settings }];
  const box = pageDimensions(settings.size, settings.orientation);
  const fitted = pageWidth > 0 ? Math.round((pageWidth / box.width) * 1000) / 10 : 100;
  /* A zoom the reader set holds until the frame's page width changes. */
  const [own, setOwn] = useState<{ width: number; zoom: number } | null>(null);
  const zoom = own && own.width === pageWidth ? own.zoom : fitted;
  const collaborators: BoardCollaborator[] = presence
    ? axyaPanelPeople(chatId, "Whiteboard").map((person, at) => ({ name: person.name, status: person.status, page: 0, start: BOARD_STARTS[at % BOARD_STARTS.length] }))
    : [];
  /* The docked toolbar's own row (its quick settings left out, so opening them never rezooms the page), handed to the stylesheet so the measured frame starts where the desk does. */
  const wrapper = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = wrapper.current;
    const palette = element?.querySelector<HTMLElement>(".tool-palette-docked");
    const row = palette?.firstElementChild;
    if (!element) return;
    if (!palette || !(row instanceof HTMLElement)) {
      element.style.removeProperty("--axya-whiteboard-bar");
      return;
    }
    const measure = () => {
      const edge = Number.parseFloat(getComputedStyle(palette).borderBottomWidth) || 0;
      element.style.setProperty("--axya-whiteboard-bar", `${row.getBoundingClientRect().height + edge}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [viewOnly]);

  return (
    <div ref={wrapper} className="relative flex min-h-0 flex-1 flex-col [&_.canvas-desk]:p-3!">
      <div
        ref={frameRef}
        className="pointer-events-none invisible absolute inset-x-0 bottom-0 top-[calc(var(--control-height)_+_var(--axya-whiteboard-bar,var(--control-height)))]"
        data-a4-frame=""
        aria-hidden="true"
      >
        <div ref={viewportRef} className="h-full p-3" />
      </div>
      <div className="flex h-(--control-height) shrink-0 items-center gap-2 px-3" data-axya-document-row="">
        <Clamp className="muted min-w-0 flex-1 type-tiny">Eigennote board{", "}Spectral theorem notes</Clamp>
        <Select
          aria-label="Paper"
          value={settings.background}
          onValueChange={(value) => setSettings((current) => withPageBackground(current, value as PageBackground))}
          options={pageBackgrounds.map((entry) => ({ value: entry.id, label: entry.label }))}
          disabled={viewOnly}
          className="w-28 shrink-0"
        />
        {!viewOnly && (
          <Button
            variant="quiet"
            className="h-7 min-h-7 shrink-0 px-2 type-tiny"
            onClick={() => {
              if (!requestCalc(DEFAULT_BOARD, pages[index]?.id ?? DEFAULT_PAGE)) toast({ title: "No page is open", tone: "failure" });
            }}
          >
            <Calculator className="size-3.5" aria-hidden="true" />
            Insert calculation
          </Button>
        )}
      </div>
      {/* A viewer has no toolbar; the row stays, so the page does not move. */}
      {viewOnly && <div className="h-(--control-height) shrink-0" aria-hidden="true" />}
      <div className="flex min-h-0 flex-1 flex-col focus:outline-none">
        <Board
          document={DEFAULT_BOARD}
          pages={pages}
          currentIndex={index}
          onCurrentIndexChange={setIndex}
          zoom={zoom}
          onZoomChange={(next) => setOwn({ width: pageWidth, zoom: next })}
          toolbar="top"
          toolbarMode="docked"
          viewOnly={viewOnly}
          collaborators={collaborators}
        />
      </div>
    </div>
  );
}
