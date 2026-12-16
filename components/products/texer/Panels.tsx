"use client";

import { useId, useMemo, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, ChevronRight, List, RotateCcw, XCircle } from "@razzui/ui/icons";
import { cn } from "@razzui/ui/lib/utils";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { Diagnostics, type Diagnostic } from "@razzui/ui/content/Diagnostics";
import { parseLatexLog } from "@razzui/ui/content/LatexLogParser";
import { LogViewer } from "@razzui/ui/content/LogViewer";
import { DisclosureBody } from "@razzui/ui/navigation/DisclosureBody";
import type { OutlineEntry } from "@/components/products/texer/LatexEditor";

/* A log line's action, which the file tree and Axya's project page show too. */
export const logAction = "border-0 rounded-(--radius-inset) bg-transparent text-muted-foreground hover:bg-surface-hover hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed";

/* Ported from TeXeR: TableOfContents.tsx, HistoryPanel.tsx, and the Logs footer (its ErrorLog, rebuilt on the kit's Diagnostics and LogViewer). Collapsible 32px header rows with a rotating chevron. A capped body opens and closes through DisclosureBody, so it animates both ways under the motion preference and stays mounted; the one section that fills the remaining height (`grow`, the file tree) shows and hides at once, because a body sized by its column cannot animate its own height; a `bare` body holds content that scrolls itself (the logs), so it is not capped in a second scroller. */

export function CollapsibleSection({
  icon,
  title,
  open,
  onToggle,
  meta,
  actions,
  children,
  tone,
  grow = false,
  tall = false,
  bare = false,
  footer,
  id,
  className,
}: {
  /* Only for a section whose title needs a glyph to read; the editor's own sections carry none. */
  icon?: ReactNode;
  title: string;
  open: boolean;
  onToggle: () => void;
  /* Non-interactive status shown inside the toggle, such as counts. */
  meta?: ReactNode;
  /* Buttons rendered beside the toggle, never inside it. */
  actions?: ReactNode;
  children: ReactNode;
  tone?: "muted";
  /* The one section that takes the remaining height instead of a capped body. */
  grow?: boolean;
  /* A taller capped body, for a panel that holds a short exchange. */
  tall?: boolean;
  /* The body is not capped or wrapped in a scroller, because what it holds scrolls itself. */
  bare?: boolean;
  /* Fixed beneath the scrolling content, inside the body (a composer). */
  footer?: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <div
      id={id}
      className={cn(
        "editor-section flex flex-col [.workspace[data-floating=true]>.sidebar_&]:[border-top-color:transparent] [.workspace[data-floating=true]>.sidebar_&+&]:mt-1 border-t border-t-line",
        grow && open ? "min-h-0 flex-1" : "shrink-0",
        tone === "muted" && "editor-section-muted [.workspace[data-floating=true]>.sidebar_&]:bg-transparent [.workspace[data-floating=true]>.sidebar_&]:[border-top-color:transparent]! bg-[color-mix(in_oklch,var(--surface)_20%,transparent)]",
        className,
      )}
    >
      <div className="flex h-8 shrink-0 items-center transition-[background-color] duration-(--motion-control-duration) ease-[ease] hover:bg-[color-mix(in_oklch,var(--surface)_40%,transparent)] focus-within:bg-[color-mix(in_oklch,var(--surface)_40%,transparent)]">
        <button
          type="button"
          className="flex h-8 min-w-0 flex-1 items-center gap-2 px-3 align-left type-tiny [.workspace[data-floating=true]>.sidebar_&]:hover:bg-[color-mix(in_oklch,var(--surface-hover)_60%,transparent)] border-0 bg-transparent text-inherit"
          aria-expanded={open}
          onClick={onToggle}
        >
          {icon && (
            <span className="editor-section-icon flex shrink-0 [&>svg]:size-3.5 text-[color-mix(in_oklch,var(--muted-foreground)_70%,transparent)]">
              {icon}
            </span>
          )}
          <Clamp className="min-w-0 text-[color-mix(in_oklch,var(--foreground)_80%,transparent)] font-medium tracking-[0.02em]">{title}</Clamp>
          {meta}
        </button>
        <span className="flex items-center gap-1 pr-3">
          {actions}
          <ChevronRight
            className={cn(
              "size-3 text-[color-mix(in_oklch,var(--muted-foreground)_50%,transparent)] transition-[transform] duration-(--pane-motion-duration) ease-(--motion-ease)",
              open && "[transform:rotate(90deg)]",
            )}
            aria-hidden="true"
          />
        </span>
      </div>
      {grow ? (
        <div
          className={cn("flex min-h-0 flex-col", open ? "flex-1" : "hidden")}
          aria-hidden={!open}
          inert={!open}
        >
          <ScrollFade className="min-h-0 flex-1 [.workspace[data-floating=true]>.sidebar_&]:bg-transparent [.workspace[data-floating=true]>.sidebar_&]:[border-top-color:transparent] [--section-surface:color-mix(in_oklch,var(--background)_50%,var(--panel))] border-t border-t-line bg-(--section-surface) [.editor-section-muted_&]:[--section-surface:color-mix(_in_oklch,var(--background)_50%,color-mix(in_oklch,var(--surface)_20%,var(--panel))_)] [--scroll-fade:var(--section-surface)]!">
            {children}
          </ScrollFade>
          {footer}
        </div>
      ) : (
        <DisclosureBody open={open}>
          {bare ? (
            children
          ) : (
            <ScrollFade className={cn("[.workspace[data-floating=true]>.sidebar_&]:bg-transparent [.workspace[data-floating=true]>.sidebar_&]:[border-top-color:transparent] [--section-surface:color-mix(in_oklch,var(--background)_50%,var(--panel))] border-t border-t-line bg-(--section-surface) [.editor-section-muted_&]:[--section-surface:color-mix(_in_oklch,var(--background)_50%,color-mix(in_oklch,var(--surface)_20%,var(--panel))_)] [--scroll-fade:var(--section-surface)]!", tall ? "max-h-56" : "max-h-52")}>
              {children}
            </ScrollFade>
          )}
          {footer}
        </DisclosureBody>
      )}
    </div>
  );
}

/* A deleted file kept for 30 days. Pressing the row puts it back where it was; the row says so in its name and with its glyph. A viewer reads the rows but cannot restore them. */
export function TrashPanel({
  items,
  open,
  onToggle,
  onRestore,
  canRestore = true,
}: {
  items: { id: string; name: string; when: string }[];
  open: boolean;
  onToggle: () => void;
  onRestore: (id: string) => void;
  canRestore?: boolean;
}) {
  return (
    <CollapsibleSection
      title="Trash"
      open={open}
      onToggle={onToggle}
      meta={
        items.length ? (
          <span className="muted pl-1">{items.length}</span>
        ) : undefined
      }
    >
      {items.length === 0 ? (
        <p className="muted px-3 py-4 align-center type-micro">
          Deleted files are kept for 30 days.
        </p>
      ) : (
        <ul className="py-1">
          {items.map((item) => (
            <li key={item.id}>
              {canRestore ? (
                <button type="button" className="section-entry flex w-full items-center gap-2 px-3 py-1.5 align-left group/section-entry border-0 bg-transparent text-muted-foreground text-[12px] transition-[background-color] duration-(--motion-control-duration) ease-[ease] data-[level=0]:text-foreground data-[level=0]:font-medium data-[level=2]:text-[11px] hover:bg-[color-mix(in_oklch,var(--surface-hover)_50%,transparent)] hover:text-foreground" aria-label={`Restore ${item.name}`} onClick={() => onRestore(item.id)}>
                  <Clamp className="min-w-0 flex-1">{item.name}</Clamp>
                  <span className="shrink-0 text-[color-mix(in_oklch,var(--muted-foreground)_35%,transparent)] text-[9px]">{item.when}</span>
                  <RotateCcw className="size-3 shrink-0 text-[color-mix(in_oklch,var(--muted-foreground)_60%,transparent)] transition-[color] duration-(--motion-control-duration) ease-[ease] group-hover/section-entry:text-foreground group-focus-visible/section-entry:text-foreground" aria-hidden="true" />
                </button>
              ) : (
                /* For a viewer the row stays focusable (aria-disabled) so its Tooltip can say why it does nothing. */
                <Tooltip content="Only editors can restore files">
                  <button type="button" className="section-entry flex w-full items-center gap-2 px-3 py-1.5 align-left group/section-entry border-0 text-muted-foreground text-[12px] transition-[background-color] duration-(--motion-control-duration) ease-[ease] data-[level=0]:text-foreground data-[level=0]:font-medium data-[level=2]:text-[11px] hover:text-muted-foreground" aria-label={`Restore ${item.name}`} aria-disabled="true">
                    <Clamp className="min-w-0 flex-1">{item.name}</Clamp>
                    <span className="shrink-0 text-[color-mix(in_oklch,var(--muted-foreground)_35%,transparent)] text-[9px]">{item.when}</span>
                  </button>
                </Tooltip>
              )}
            </li>
          ))}
        </ul>
      )}
    </CollapsibleSection>
  );
}

export function ContentTree({
  entries,
  activeLine,
  onJump,
  open,
  onToggle,
}: {
  entries: OutlineEntry[];
  activeLine: number | null;
  onJump: (line: number) => void;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <CollapsibleSection
      title="Content Tree"
      open={open}
      onToggle={onToggle}
    >
      {entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 px-4 py-6">
          <List className="size-6 text-[color-mix(in_oklch,var(--muted-foreground)_30%,transparent)]" aria-hidden="true" />
          <p className="muted align-center type-micro">
            No sections found.
            <br />
            Add <code className="code-tok-function">\section{"{}"}</code> to get
            started.
          </p>
        </div>
      ) : (
        <div className="py-1">
          {entries.map((entry) => {
            const active = activeLine === entry.line;
            return (
              <button
                key={`${entry.line}-${entry.label}`}
                type="button"
                className={cn(
                  "section-entry relative flex w-full items-center gap-2 py-1.5 pr-3 align-left group/section-entry border-0 bg-transparent text-muted-foreground text-[12px] transition-[background-color] duration-(--motion-control-duration) ease-[ease] data-[level=0]:text-foreground data-[level=0]:font-medium data-[level=2]:text-[11px] hover:bg-[color-mix(in_oklch,var(--surface-hover)_50%,transparent)] hover:text-foreground",
                  entry.level === 0 && "pl-3",
                  entry.level === 1 && "pl-6",
                  entry.level === 2 && "pl-9",
                  active && "section-entry-active bg-[color-mix(in_oklch,var(--accent)_6%,transparent)] text-accent",
                )}
                data-level={entry.level}
                aria-current={active ? "true" : undefined}
                onClick={() => onJump(entry.line)}
              >
                {active && (
                  <span
                    className="absolute bottom-0.5 left-0 top-0.5 w-0.5 rounded-[0_9999px_9999px_0] bg-accent"
                    aria-hidden="true"
                  />
                )}
                <span className="section-entry-number shrink-0 font-mono tabular-nums text-[color-mix(in_oklch,var(--muted-foreground)_70%,transparent)] [.section-entry-active_&]:text-accent [.section-entry-active_&]:font-medium">
                  {entry.number}
                </span>
                <Clamp className="min-w-0">
                  {entry.label}
                </Clamp>
                <span className="ml-auto shrink-0 tabular-nums text-[color-mix(in_oklch,var(--muted-foreground)_35%,transparent)] text-[9px]">
                  :{entry.line}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </CollapsibleSection>
  );
}

/* Saved versions of the project, newest first. The editor has no version store, so a version is a line to read, not a control: nothing here pretends to restore. */
export type Snapshot = { when: string; who: string; label?: string };
export function HistoryPanel({
  snapshots,
  open,
  onToggle,
}: {
  snapshots: Snapshot[];
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <CollapsibleSection
      title="History"
      open={open}
      onToggle={onToggle}
    >
      {snapshots.length === 0 ? (
        <p className="muted px-3 py-4 align-center type-micro">
          No saved versions yet.
        </p>
      ) : (
        <ul className="py-1" aria-label="Saved versions">
          {snapshots.map((snapshot) => (
            <li
              key={`${snapshot.when}-${snapshot.who}`}
              className="section-entry flex w-full items-center gap-2 px-3 py-1.5 group/section-entry border-0 text-muted-foreground text-[12px] transition-[background-color] duration-(--motion-control-duration) ease-[ease] data-[level=0]:text-foreground data-[level=0]:font-medium data-[level=2]:text-[11px] hover:text-muted-foreground"
            >
              <Clamp className="min-w-0 flex-1">
                {snapshot.label ?? snapshot.when}
              </Clamp>
              <span className="shrink-0 text-[color-mix(in_oklch,var(--muted-foreground)_35%,transparent)] text-[9px]">
                {snapshot.who}
              </span>
            </li>
          ))}
        </ul>
      )}
    </CollapsibleSection>
  );
}

export type CompileLogsView = "problems" | "raw";

/* The Logs footer under the PDF preview, after Overleaf's Logs pane: the header counts the compile's errors and warnings, and Clear empties it; the body is two views of one log, Problems (content/Diagnostics over `parseLatexLog`, with the syntax check's problems beside the compile's, each opening its place through `onSelect`) and Raw log (content/LogViewer over the whole log, with search, copy, and a download of main.log). The counts are the compile's alone: the syntax check never adds to them. */
export function CompileLogs({
  log,
  mainFile,
  open,
  onToggle,
  onClear,
  onSelect,
  activeId,
  view,
  onViewChange,
  checks = [],
}: {
  log: string;
  mainFile: string;
  open: boolean;
  onToggle: () => void;
  onClear: () => void;
  onSelect?: (diagnostic: Diagnostic) => void;
  activeId?: string;
  view: CompileLogsView;
  onViewChange: (view: CompileLogsView) => void;
  /* Problems found before compiling (the syntax check), listed but never counted. */
  checks?: readonly Diagnostic[];
}) {
  const panel = useId();
  const found = useMemo(() => parseLatexLog(log, { mainFile }), [log, mainFile]);
  const errors = found.filter((entry) => entry.severity === "error").length;
  const warnings = found.filter((entry) => entry.severity === "warning").length;
  return (
    <CollapsibleSection
      title="Logs"
      open={open}
      onToggle={onToggle}
      tone="muted"
      bare
      meta={
        <span className="flex items-center gap-2 pl-1">
          {errors > 0 && (
            <span className="flex items-center gap-1 type-micro text-danger">
              <XCircle className="size-3" aria-hidden="true" />
              {errors} {errors === 1 ? "error" : "errors"}
            </span>
          )}
          {warnings > 0 && (
            <span className="flex items-center gap-1 type-micro text-warning">
              <AlertCircle className="size-3" aria-hidden="true" />
              {warnings} {warnings === 1 ? "warning" : "warnings"}
            </span>
          )}
          {errors === 0 && warnings === 0 && log.length > 0 && (
            <span className="flex items-center gap-1 type-micro text-success">
              <CheckCircle2 className="size-3" aria-hidden="true" />
              OK
            </span>
          )}
        </span>
      }
      actions={
        open ? (
          <Tooltip content="Clear logs" labels>
            <button type="button" className={cn("inline-flex size-5 items-center justify-center", logAction)} disabled={log.length === 0} onClick={onClear}>
              <AnimatedIcon name="trash" className="size-3" />
            </button>
          </Tooltip>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-2 px-2 pb-2">
        <TabStrip<CompileLogsView>
          size="sm"
          label="Log views"
          controls={panel}
          value={view}
          onChange={onViewChange}
          items={[
            { id: "problems", label: "Problems" },
            { id: "raw", label: "Raw log" },
          ]}
        />
        <div id={panel} role="tabpanel" aria-label={view === "problems" ? "Problems" : "Raw log"}>
          {view === "problems" ? (
            <Diagnostics diagnostics={[...found, ...checks]} onSelect={onSelect} activeId={activeId} maxHeight={176} noFileLabel={mainFile} emptyLabel={log ? "No problems" : "No compilation output yet."} />
          ) : (
            <LogViewer log={log} title="main.log" search copy download fileName="main.log" rows={8} emptyLabel="No compilation output yet." />
          )}
        </div>
      </div>
    </CollapsibleSection>
  );
}
