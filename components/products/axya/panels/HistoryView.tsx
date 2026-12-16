"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useEffect, useState } from "react";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Avatar } from "@razzui/ui/people/Avatar";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { CodeDiff } from "@razzui/ui/content/CodeDiff";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Skeleton } from "@/components/feedback/EmptyState";
import { toast } from "@razzui/ui/feedback/Toast";
import { ToolRow } from "@/components/products/axya/panels/PanelParts";
import { diffPanelVersions, listPanelVersions, type PanelDiffRow, type PanelVersionRow } from "@/lib/api/panels";
import { flushPanel, restorePanel, type PanelDocument } from "@/lib/axya/panels/PanelStore";
import { failureSentence } from "@razzui/ui/lib/failure";
import { cn } from "@razzui/ui/lib/utils";

/* A panel's history: its versions, newest first, each with who saved it and when, how it came to be (made, saved, restored from an older one), and whether it is still being worked on. Choosing a version shows a readable diff of its text (a note as Markdown, a graph as its lines, code as itself, a whiteboard as what is on each page) against the current version or the one before it, through the kit's CodeDiff. Restore brings it back as a new version; nothing is ever deleted. "Save a version" seals what is there now as a version of its own. */

type Compare = "current" | "previous";

/* `asked`: the version a message asked about, which History opens on and names, with `onCurrent` to leave for the panel as it is now. `shared`: a note edited together, whose versions follow the shared rule (backend/src/panels/version-rule.ts), which the line under the list says. */
export function HistoryView({ id, doc, editable, revision, asked = null, onCurrent, shared = false }: { id: string; doc: PanelDocument; editable: boolean; revision: string | null; asked?: number | null; onCurrent?: () => void; shared?: boolean }) {
  const [versions, setVersions] = useState<{ status: "loading" | "ready" | "error"; rows: PanelVersionRow[]; error?: string }>({ status: "loading", rows: [] });
  const [attempt, setAttempt] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [compare, setCompare] = useState<Compare>("current");
  const [diff, setDiff] = useState<{ key: string; row: PanelDiffRow | null; error?: string } | null>(null);
  const [busy, setBusy] = useState<"restore" | "checkpoint" | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listPanelVersions(id, controller.signal).then(
      (rows) => setVersions({ status: "ready", rows }),
      (error: unknown) => {
        if (!controller.signal.aborted) setVersions({ status: "error", rows: [], error: failureSentence(error, "The versions could not be read.") });
      },
    );
    return () => controller.abort();
  }, [id, attempt, revision]);

  const rows = versions.rows;
  const selected = rows.find((row) => row.id === chosen) ?? (asked !== null ? rows.find((row) => row.version_number === asked) : undefined) ?? rows.find((row) => !row.current) ?? rows[0] ?? null;
  const current = rows.find((row) => row.current) ?? null;
  const against: Compare = selected?.current ? "previous" : compare;
  const key = selected ? `${selected.id}:${against}:${revision}` : "";
  /* The first version has nothing before it. */
  const first = Boolean(selected && against === "previous" && selected.version_number === Math.min(...rows.map((row) => row.version_number)));
  useEffect(() => {
    if (!selected || first) return;
    const controller = new AbortController();
    diffPanelVersions(id, selected.id, against === "current" ? "current" : undefined, controller.signal).then(
      (row) => setDiff({ key, row }),
      (error: unknown) => {
        if (!controller.signal.aborted) setDiff({ key, row: null, error: failureSentence(error, "The two versions could not be compared.") });
      },
    );
    return () => controller.abort();
    // The key names the version, what it is compared with, and the panel's revision.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const restore = async () => {
    if (!selected) return;
    setBusy("restore");
    try {
      const restored = await restorePanel(id, selected.id);
      toast({ title: `Restored version ${restored.restored_from_version}`, description: `It is now version ${restored.version_number}; every earlier version is kept.`, tone: "success" });
      setChosen(null);
      setAttempt((count) => count + 1);
    } catch (error) {
      toast({ title: "Could not restore that version", description: failureSentence(error), tone: "failure" });
    } finally {
      setBusy(null);
    }
  };
  const checkpoint = async () => {
    setBusy("checkpoint");
    try {
      await flushPanel(id, { checkpoint: true });
      setAttempt((count) => count + 1);
    } finally {
      setBusy(null);
    }
  };

  const shownDiff = first ? { key, row: null, error: "This is the first version, so there is nothing before it to compare with." } : diff && diff.key === key ? diff : null;
  const name = (row: { creator: PanelVersionRow["creator"] }) => row.creator?.full_name || row.creator?.username || "Someone no longer here";
  /* Who typed in a version: its contributors when the server lists them ("Gauss and Noether", "Gauss, Noether, and Riemann"), else the person it is credited to. */
  const who = (row: PanelVersionRow) => {
    const names = (row.contributors ?? []).map((person) => person.full_name || person.username).filter(Boolean);
    if (names.length < 2) return name(row);
    return names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
  };

  return (
    <>
      <ToolRow
        label="History tools"
        end={
          editable ? (
            <Button variant="quiet" className="h-8 min-h-8 shrink-0 px-2" disabled={busy !== null || doc.status !== "ready"} onClick={checkpoint}>
              Save a version
            </Button>
          ) : undefined
        }
      >
        <span className="px-1.5 type-small font-medium">
          {versions.status === "ready" ? `${rows.length} ${rows.length === 1 ? "version" : "versions"}` : "Versions"}
        </span>
      </ToolRow>
      {asked !== null && current && current.version_number !== asked && (
        <div className="shrink-0 border-b border-b-line p-2">
          <Alert tone="neutral" title={rows.some((row) => row.version_number === asked) ? `The message asked about version ${asked}, shown against version ${current.version_number}` : `The message asked about version ${asked}, which is no longer kept`} actions={onCurrent ? <Button onClick={onCurrent}>Open the current version</Button> : undefined} />
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col @min-[720px]/desk:flex-row">
        <ScrollFade fade="none" className="max-h-[38%] shrink-0 border-b border-b-line @min-[720px]/desk:max-h-none @min-[720px]/desk:w-64 @min-[720px]/desk:border-b-0 @min-[720px]/desk:border-e @min-[720px]/desk:border-e-line" surface="panel" role="region" aria-label="Versions">
          {versions.status === "loading" && (
            <div className="flex flex-col gap-3 p-3" aria-busy="true" aria-label="Reading the versions">
              {[0, 1, 2].map((n) => (
                <div key={n} className="flex items-center gap-2.5">
                  <Skeleton className="size-6 rounded-full" />
                  <div className="flex flex-1 flex-col gap-1.5">
                    <Skeleton className="h-3 w-2/3" />
                    <Skeleton className="h-2.5 w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          )}
          {versions.status === "error" && (
            <div className="p-3">
              <Alert tone="failure" title="Could not read the versions" actions={<Button onClick={() => setAttempt((count) => count + 1)}>Retry</Button>}>
                {versions.error}
              </Alert>
            </div>
          )}
          {versions.status === "ready" && (
            <ol className="m-0 flex list-none flex-col gap-0.5 p-1.5">
              {rows.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className={cn("flex w-full items-start gap-2.5 rounded-(--radius-tray) border-0 bg-transparent px-2 py-2 align-start text-foreground transition-[background-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:bg-surface-hover data-chosen:bg-surface")}
                    data-chosen={selected?.id === row.id || undefined}
                    aria-current={selected?.id === row.id || undefined}
                    onClick={() => setChosen(row.id)}
                  >
                    <Avatar name={name(row)} size="sm" aria-hidden="true" role={undefined} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-baseline gap-1.5">
                        <span className="type-small font-medium tabular-nums">Version {row.version_number}</span>
                        {row.current && <span className="type-micro text-muted-foreground">{row.open ? "current, still being edited" : "current"}</span>}
                      </span>
                      <Clamp className="type-tiny text-muted-foreground">
                        {who(row)}{", "}<RelativeTime value={row.saved_at} absoluteAfterDays={7} details={false} />
                      </Clamp>
                      {row.origin !== "saved" && <span className="type-micro text-muted-foreground">{row.origin === "created" ? "How the panel began" : `Restored from version ${row.restored_from}`}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <p className="m-0 px-3 pt-1 pb-3 type-micro leading-relaxed text-muted-foreground">{shared ? "A version also starts by itself as the note changes" : "A version also starts by itself as you edit"}</p>
        </ScrollFade>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* The diff's own caption names the two versions, so this row holds only what acts on an older one: which version to compare it with, and Restore. */}
          {selected && !selected.current && (
            <div className="flex shrink-0 items-center gap-2 border-b border-b-line px-3 py-2">
              <span className="shrink-0 type-small text-muted-foreground" aria-hidden="true">
                Compare with
              </span>
              <TabStrip size="sm" label="Compare with" value={compare} onChange={setCompare} items={tabItems([{ value: "current", label: "Current" }, { value: "previous", label: "Previous" }] as const)} />
              <span className="min-w-0 flex-1" />
              {editable && (
                <Button variant="raised" className="h-7 min-h-7 px-2.5" disabled={busy !== null} onClick={restore}>
                  Restore this version
                </Button>
              )}
            </div>
          )}
          <ScrollFade fade="none" className="min-h-0 flex-1" innerClassName="p-3" surface="panel" role="region" aria-label="Differences">
            {!selected && versions.status === "ready" && <p className="m-0 type-small text-muted-foreground">No versions yet.</p>}
            {selected && !shownDiff && <CodeDiff before="" after="" loading viewToggle={false} copy={false} />}
            {shownDiff?.error && <p className="m-0 type-small text-muted-foreground">{shownDiff.error}</p>}
            {shownDiff?.row && (
              <CodeDiff
                before={shownDiff.row.old_version.text}
                after={shownDiff.row.new_version.text}
                language={shownDiff.row.language || "text"}
                title={`Version ${shownDiff.row.old_version.version_number} to version ${shownDiff.row.new_version.version_number}`}
                viewToggle={false}
                wrap
                copy={false}
              />
            )}
          </ScrollFade>
        </div>
      </div>
    </>
  );
}
