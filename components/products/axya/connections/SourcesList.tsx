"use client";

import { useEffect, useState } from "react";
import { ChevronRight, MoreHorizontal, RefreshCw, Trash2 } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { ConfirmDialog } from "@razzui/ui/overlays/Confirm";
import { FileGlyph } from "@razzui/ui/content/CodeSnippet";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { Loader } from "@razzui/ui/feedback/Loader";
import { Menu } from "@razzui/ui/overlays/Menu";
import { Skeleton } from "@/components/feedback/EmptyState";
import { ProviderMark } from "@/components/products/axya/connections/ProviderMark";
import { listSourceFiles, type LinkedSource, type Owner, type SourceFile } from "@/lib/api/connections";
import { readSources, refreshLinkedSource, removeLinkedSource, sourceSummary, useLinkedSources } from "@/lib/axya/connections/LinkedSources";
import { cn } from "@razzui/ui/lib/utils";

/* What a chat or a project is linked to: one row a source, with its provider's mark, what it is, and how much it holds (or how far its read has got, or why it failed). A row opens to its files, each of which opens in the viewer, and to what was not read with why. Whoever may write here refreshes or removes a source from its menu; a source whose account was disconnected is a copy and says so. */

type Files = { state: "loading" } | { state: "error"; reason: unknown } | { state: "ready"; files: SourceFile[]; skipped: { path: string; reason: string }[] };

const fileRow = "flex h-7 w-full min-w-0 items-center gap-2 rounded-(--radius-item) border-0 bg-transparent ps-2 pe-2 align-start type-small";

function SourceFiles({ source, onOpenFile }: { source: LinkedSource; onOpenFile: (file: SourceFile) => void }) {
  const [files, setFiles] = useState<Files>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [showSkipped, setShowSkipped] = useState(false);
  /* Read again when the source is: a refresh changes what it holds. */
  useEffect(() => {
    const controller = new AbortController();
    listSourceFiles(source.id, controller.signal).then(
      (answer) => setFiles({ state: "ready", ...answer }),
      (reason: unknown) => !controller.signal.aborted && setFiles({ state: "error", reason }),
    );
    return () => controller.abort();
  }, [source.id, source.read_at, source.files_done, attempt]);
  if (files.state === "error") return <LoadFailure size="row" brief what="its files" reason={files.reason} onRetry={() => setAttempt((count) => count + 1)} />;
  if (files.state === "loading")
    return (
      <div className="flex flex-col gap-2 py-1.5 ps-2" aria-busy="true" aria-label="Loading its files">
        <Skeleton className="h-3.5 w-2/3" />
        <Skeleton className="h-3.5 w-1/2" />
      </div>
    );
  return (
    <ul className="m-0 flex list-none flex-col p-0" aria-label={`Files of ${source.title}`}>
      {files.files.map((file) => (
        <li key={file.id}>
          <button type="button" className={cn(fileRow, "cursor-pointer text-foreground transition-[background-color] duration-(--motion-control-duration) hover:bg-surface-hover")} onClick={() => onOpenFile(file)}>
            <FileGlyph name={file.path} />
            <Clamp className="min-w-0 flex-1">{file.path}</Clamp>
          </button>
        </li>
      ))}
      {files.skipped.length > 0 && (
        <li>
          <button type="button" className={cn(fileRow, "cursor-pointer text-muted-foreground hover:bg-surface-hover")} aria-expanded={showSkipped} onClick={() => setShowSkipped((shown) => !shown)}>
            <ChevronRight className={cn("size-3.5 shrink-0 transition-[rotate] duration-(--motion-control-duration)", showSkipped && "rotate-90")} aria-hidden="true" />
            {files.skipped.length} not read
          </button>
          {showSkipped && (
            <ul className="m-0 flex list-none flex-col p-0">
              {files.skipped.map((entry) => (
                <li key={entry.path} className={cn(fileRow, "text-muted-foreground")}>
                  <span className="size-3.5 shrink-0" aria-hidden="true" />
                  <Clamp className="min-w-0 flex-1">{entry.path}</Clamp>
                  <Clamp className="max-w-[55%] shrink-0 type-tiny">{entry.reason}</Clamp>
                </li>
              ))}
            </ul>
          )}
        </li>
      )}
    </ul>
  );
}

function SourceRow({ source, owner, canEdit, onOpenFile }: { source: LinkedSource; owner: Owner; canEdit: boolean; onOpenFile: (file: SourceFile) => void }) {
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const reading = source.status === "reading";
  const failed = source.status === "failed";
  const detail = failed ? (source.error ?? "Not read") : `${sourceSummary(source)}${!source.connected && !reading ? ", a copy" : ""}`;
  return (
    <li data-source={source.id} data-status={source.status}>
      <div className="flex min-w-0 items-center gap-1 pe-1">
        <button type="button" className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-(--radius-item) border-0 bg-transparent py-1.5 ps-2 pe-1 align-start text-foreground transition-[background-color] duration-(--motion-control-duration) hover:bg-surface-hover" aria-expanded={open} onClick={() => setOpen((shown) => !shown)}>
          <ProviderMark provider={source.provider} />
          <span className="flex min-w-0 flex-1 flex-col">
            <Clamp className="type-small font-medium">{source.title}</Clamp>
            <Clamp className={cn("type-tiny tabular-nums", failed ? "text-danger" : "text-muted-foreground")} title={failed ? detail : undefined}>
              {detail}
            </Clamp>
          </span>
          {reading ? <Loader size="sm" label={`Reading ${source.title}`} /> : <ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground transition-[rotate] duration-(--motion-control-duration)", open && "rotate-90")} aria-hidden="true" />}
        </button>
        {canEdit && (
          <Menu
            label={`More for ${source.title}`}
            align="end"
            sections={[
              {
                id: "source",
                items: [
                  { id: "refresh", label: failed ? "Try again" : "Refresh", icon: <RefreshCw />, disabled: reading || !source.connected, description: source.connected ? undefined : `${source.provider_name} was disconnected`, onSelect: () => refreshLinkedSource(owner, source) },
                  { id: "remove", label: "Remove", icon: <Trash2 />, destructive: true, onSelect: () => setRemoving(true) },
                ],
              },
            ]}
            trigger={
              <Button icon variant="quiet" className="size-7 min-h-7 shrink-0" aria-label={`More for ${source.title}`}>
                <MoreHorizontal />
              </Button>
            }
          />
        )}
      </div>
      {open && (
        <div className="ms-4 border-s border-line ps-1.5">
          <SourceFiles source={source} onOpenFile={onOpenFile} />
        </div>
      )}
      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        onConfirm={() => removeLinkedSource(owner, source)}
        title={`Remove “${source.title}”?`}
        description={"chatId" in owner ? "Its files leave this chat. Papers it added stay." : "Its files leave every chat in this project."}
        confirmLabel="Remove"
        destructive
      />
    </li>
  );
}

export function SourcesList({ owner, onOpenFile, className }: { owner: Owner; onOpenFile: (file: SourceFile, source: LinkedSource) => void; className?: string }) {
  const state = useLinkedSources(owner);
  if (state.status === "error") return <LoadFailure size="row" what="the sources" reason={new Error(state.error ?? "")} onRetry={() => void readSources(owner)} className={className} />;
  if (state.status === "loading")
    return (
      <div className={cn("flex flex-col gap-3 p-2", className)} aria-busy="true" aria-label="Loading the sources">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-4/5" />
      </div>
    );
  return (
    <ul className={cn("m-0 flex list-none flex-col gap-0.5 p-0", className)} aria-label="Sources">
      {state.sources.map((source) => (
        <SourceRow key={source.id} source={source} owner={owner} canEdit={state.canEdit} onOpenFile={(file) => onOpenFile(file, source)} />
      ))}
    </ul>
  );
}
