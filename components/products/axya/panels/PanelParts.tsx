"use client";

import type { ReactNode } from "react";
import { AudioWaveform, ChartSpline, FileCode, FileText, FolderOpen, LayoutGrid, NotebookPen, PenTool } from "@razzui/ui/icons";
import { LogoMark } from "@razzui/ui/brand/Logo";
import { eigennote as eigennoteBrand } from "@/config/brands";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Button } from "@razzui/ui/buttons/Button";
import { SaveStatus } from "@razzui/ui/feedback/SaveStatus";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import type { PanelKind } from "@/lib/api/panels";
import { keepMine, takeTheirs, flushPanel, type PanelDocument } from "@/lib/axya/panels/PanelStore";
import { cn } from "@razzui/ui/lib/utils";

/* Pieces every panel on the desk shares: each kind's glyph, the one tool row under the pane's header (tools at the start, the save state at the end), the line a reader sees in place of tools, and the notice for a save that met someone else's. */

export const kindGlyphs: Record<PanelKind | "pdf" | "desk" | "media" | "sources", ReactNode> = {
  note: <NotebookPen />,
  graph: <ChartSpline />,
  whiteboard: <PenTool />,
  code: <FileCode />,
  pdf: <FileText />,
  media: <AudioWaveform />,
  sources: <FolderOpen />,
  desk: <LayoutGrid />,
};

/* The kind's glyph where a panel is named in a row or a trigger: one muted glyph, no tile and no colour, as every other row in the product carries its icon. */
export function KindGlyph({ kind, className }: { kind: PanelKind | "pdf" | "desk" | "media" | "sources"; className?: string }) {
  return (
    <span className={cn("inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground [&>svg]:size-4", className)} aria-hidden="true">
      {kindGlyphs[kind]}
    </span>
  );
}

/* The one line at the foot of every panel, the same height and type in each: what is worth knowing about it at the start (a hint, the page it is on), and on Eigennote's note and board the credit at the end. */
export function PanelFoot({ children, eigennote = false }: { children?: ReactNode; eigennote?: boolean }) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-3 border-t border-t-line px-3 type-tiny text-muted-foreground">
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {eigennote && (
        <span className="inline-flex shrink-0 items-center gap-1.5">
          Powered by
          <span aria-hidden="true" className="contents">
            <LogoMark brand={eigennoteBrand} className="size-3.5 bg-current" />
          </span>
          <span className="font-medium text-foreground">Eigennote</span>
        </span>
      )}
    </div>
  );
}

/* The row of tools under the pane's header, one control high, scrolling sideways when the pane is narrow; the save state keeps its place at the end. */
export function ToolRow({ children, end, label }: { children?: ReactNode; end?: ReactNode; label: string }) {
  return (
    <div className="flex h-(--control-height) shrink-0 items-center gap-1 border-b border-b-line ps-1.5 pe-3">
      <ScrollFade fade="none" axis="horizontal" role="toolbar" aria-label={label} className="min-w-0 flex-1" innerClassName="flex h-full items-center gap-0.5">
        {children}
      </ScrollFade>
      {end}
    </div>
  );
}

/* A thin rule between groups of tools. */
export function ToolGap() {
  return <span className="mx-1 h-4 w-px shrink-0 bg-line" aria-hidden="true" />;
}

/* The panel's save state, from its document, with Retry on a failed save. */
export function PanelSave({ id, doc }: { id: string; doc: PanelDocument }) {
  const state = doc.save === "error" ? "error" : doc.save === "idle" ? "idle" : doc.save;
  return <SaveStatus state={doc.conflict ? "unsaved" : state} onRetry={() => void flushPanel(id)} labels={{ saved: "Saved", error: "Not saved" }} className="shrink-0" />;
}

/* What a reader sees where the tools would be. */
export function ViewOnlyRow({ children }: { children?: ReactNode }) {
  return (
    <div className="flex h-(--control-height) shrink-0 items-center gap-2 border-b border-b-line px-3 type-tiny text-muted-foreground">
      <span className="min-w-0 flex-1 truncate">Read only: editors of the chat can change it.</span>
      {children}
    </div>
  );
}

/* Shown over a panel when its save failed for a reason worth reading, or when someone else saved first. */
export function SaveNotices({ id, doc }: { id: string; doc: PanelDocument }) {
  if (doc.conflict)
    return (
      <div className="shrink-0 border-b border-b-line p-3">
        <Alert
          tone="warning"
          live="polite"
          title="Someone else saved this panel"
          actions={
            <>
              <Button variant="raised" className="h-7 min-h-7 px-2.5" onClick={() => void keepMine(id)}>
                Keep mine
              </Button>
              <Button variant="quiet" className="h-7 min-h-7 px-2.5" onClick={() => void takeTheirs(id)}>
                Take theirs
              </Button>
            </>
          }
        >
          {doc.conflict.message.replace(/ Your changes are kept here;.*$/, "")} Keep mine saves yours as a new version (theirs stays in History); take theirs drops your changes.
        </Alert>
      </div>
    );
  if (doc.save === "error" && doc.saveError)
    return (
      <div className="shrink-0 border-b border-b-line p-3">
        <Alert tone="failure" live="polite" title="Your changes are not saved yet" actions={<Button variant="raised" className="h-7 min-h-7 px-2.5" onClick={() => void flushPanel(id)}>Retry</Button>}>
          {doc.saveError} They are kept in this browser, and saving is tried again by itself.
        </Alert>
      </div>
    );
  if (doc.recovered)
    return (
      <p className="m-0 shrink-0 border-b border-b-line px-3 py-2 type-tiny text-muted-foreground" role="status">
        Unsaved changes from your last visit were brought back and are being saved.
      </p>
    );
  return null;
}
