"use client";

import { useState, type RefCallback, type RefObject } from "react";
import { GitCompare, RotateCcw } from "@razzui/ui/icons";
import { CodeDiff } from "@razzui/ui/content/CodeDiff";
import { Button } from "@razzui/ui/buttons/Button";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { PersonAvatar, PersonLink, type Profile } from "@/components/people/ProfileHoverCard";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Select } from "@razzui/ui/pickers/Select";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { HashChip, shortHash, timelineItem, timelineRail, timelineDot, timelineDotCurrent, timelineDotFirst, hashChipCommit } from "@/components/products/thry/shared/History";
import {
  axyaVersionedPanels,
  restoreAxyaPanelVersion,
  useAxyaPanelHistory,
  type AxyaPanelVersion,
  type AxyaVersionedPanel,
} from "@/lib/axya/PanelVersions";
import { cn } from "@razzui/ui/lib/utils";
import { codeBlock, codeBlockBar, codeBlockPre } from "@razzui/ui/special/ErrorPage";

/* Port of Axya's panels/PanelVersionHistory.tsx and PanelDiffViewer.tsx. In the product they are a dialog opened from a Version History button above the Graph, Whiteboard, and Code panels; here they are the History panel of the chat's Panels pane, with a Select for which panel's history, over lib/axya/PanelVersions.ts. The product's three views stay: Timeline (each version with its number, Current and Snapshot tags, author and time, Diff, and Restore, which is off while someone else is editing, as the product's Currently editing banner says), Content (every version's full text), and Diff (content/CodeDiff against the version's parent, its additions and deletions counted in its bar). The timeline and hash chips are Thry's HistoryDialog pieces. Changes from the product: Diff is offered on every version that has a parent (the product offers it by list position, so its oldest version asks the backend for a parent it does not have), the Diff view opens on the current version rather than empty, and restore adds its new version without a toast. No backend, no presence feed: the editors are sample state. */

type HistoryView = "timeline" | "content" | "diff";

const personOf = (name: string): Profile => ({
  name,
  handle: name.toLowerCase(),
  affiliation: "Axya",
  stats: { contributions: 0, solved: 0, followers: 0 },
});

/* The product marks the first version and every tenth as a full snapshot. */
const isSnapshot = (version: AxyaPanelVersion) =>
  version.number === 1 || version.number % 10 === 0;

export function AxyaVersionHistoryPanel({
  frameRef,
  viewportRef,
  initialPanel = "Code",
}: {
  frameRef: RefCallback<HTMLDivElement>;
  viewportRef: RefObject<HTMLDivElement | null>;
  /* Whose history opens first: the panel whose Version history button was pressed. */
  initialPanel?: AxyaVersionedPanel;
}) {
  const [panel, setPanel] = useState<AxyaVersionedPanel>(initialPanel);
  const [view, setView] = useState<HistoryView>("timeline");
  const [diffOf, setDiffOf] = useState<string | null>(null);
  const history = useAxyaPanelHistory(panel);
  const current = history.versions.find((version) => version.id === history.current);
  const editing = history.editors.length > 0;
  const byId = (id?: string) => history.versions.find((version) => version.id === id);
  const shown = byId(diffOf ?? undefined) ?? current;
  const parent = byId(shown?.parent);

  return (
    <>
      <div
        className="flex shrink-0 flex-col"
        data-axya-document-row=""
        style={{ height: "calc(var(--control-height) * 2)" }}
      >
        <div className="flex h-(--control-height) items-center justify-between gap-2 px-3">
          <Clamp className="muted min-w-0 type-tiny">
            {current ? `v${current.number} current \u00b7 ${history.versions.length} versions` : ""}
          </Clamp>
          <Select
            aria-label="Panel"
            value={panel}
            onValueChange={(value) => {
              setPanel(value as AxyaVersionedPanel);
              setDiffOf(null);
            }}
            options={axyaVersionedPanels.map((name) => ({ value: name, label: name }))}
            className="w-28 shrink-0"
          />
        </div>
        <div className="flex h-(--control-height) min-w-0 items-center gap-2 px-2">
          <ScrollFade fade="none" axis="horizontal" className="min-w-0 flex-1" innerClassName="flex items-center">
            <TabStrip
              label="History views"
              size="sm"
              value={view}
              onChange={setView}
              items={[
                { id: "timeline", label: "Timeline" },
                { id: "content", label: "Content" },
                { id: "diff", label: "Diff" },
              ]}
            />
          </ScrollFade>
          {editing && (
            <span className="muted flex shrink-0 items-center gap-1.5 type-tiny">
              {history.editors.map((name) => (
                <PersonAvatar key={name} profile={personOf(name)} size="xs" />
              ))}
              Editing
            </span>
          )}
        </div>
      </div>
      <div ref={frameRef} className="relative min-h-0 flex-1" data-a4-frame="">
        <ScrollFade fade="none"
          viewportRef={viewportRef}
          className="h-full"
          innerClassName="p-3"
          axis="vertical"
          surface="panel"
          role="region"
          aria-label={`${panel} version history`}
        >
          {view === "timeline" && (
            <ol className="px-1 pt-1 relative" aria-label="Versions">
              {history.versions.map((version, index) => {
                const isCurrent = version.id === history.current;
                return (
                  <li key={version.id} className={cn("relative flex gap-3", timelineItem)}>
                    <span className={timelineRail} aria-hidden="true">
                      <span
                        className={cn(timelineDot,
                          isCurrent && timelineDotCurrent,
                          index === history.versions.length - 1 && timelineDotFirst,
                        )}
                      />
                    </span>
                    <div className="min-w-0 flex-1 pb-4">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="type-small font-semibold tabular-nums">v{version.number}</span>
                        <HashChip value={shortHash(version.id)} label="Version" className={hashChipCommit} />
                        {isCurrent && (
                          <span className="px-1.5 type-micro rounded-full leading-[18px] bg-[color-mix(in_oklch,var(--accent)_16%,transparent)] text-accent font-semibold">Current</span>
                        )}
                        {isSnapshot(version) && (
                          <span className="px-1.5 type-micro rounded-full bg-surface text-muted-foreground leading-[18px]">Snapshot</span>
                        )}
                        <span className="flex-1" />
                        <span className="flex items-center gap-1">
                          {version.parent && (
                            <Button
                              variant="quiet"
                              className="h-7 min-h-7 px-2"
                              aria-label={`Diff v${version.number}`}
                              onClick={() => {
                                setDiffOf(version.id);
                                setView("diff");
                              }}
                            >
                              <GitCompare />
                              Diff
                            </Button>
                          )}
                          {!isCurrent &&
                            (editing ? (
                              /* A disabled button takes no pointer or focus, so a focusable span carries the Tooltip that says why Restore is off. */
                              <Tooltip content="Restore is off while others are editing">
                                <span tabIndex={0} className="inline-flex shrink-0">
                                  <Button variant="quiet" className="h-7 min-h-7 px-2" aria-label={`Restore v${version.number}`} disabled>
                                    <RotateCcw />
                                    Restore
                                  </Button>
                                </span>
                              </Tooltip>
                            ) : (
                              <Button
                                variant="quiet"
                                className="h-7 min-h-7 px-2"
                                aria-label={`Restore v${version.number}`}
                                onClick={() => {
                                  restoreAxyaPanelVersion(panel, version.id);
                                  setDiffOf(null);
                                }}
                              >
                                <RotateCcw />
                                Restore
                              </Button>
                            ))}
                        </span>
                      </div>
                      <p className="muted mt-1 flex flex-wrap items-center gap-1.5 type-tiny">
                        <PersonLink profile={personOf(version.author)} avatar="xs" className="type-tiny" />
                        <span aria-hidden="true">{"\u00b7"}</span>
                        <RelativeTime value={version.at} className="type-tiny" />
                        {version.language && (
                          <>
                            <span aria-hidden="true">{"\u00b7"}</span>
                            {version.language}
                          </>
                        )}
                        {version.restoredFrom && (
                          <>
                            <span aria-hidden="true">{"\u00b7"}</span>
                            Restored from v{version.restoredFrom}
                          </>
                        )}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {view === "content" && (
            <div className="flex flex-col gap-3">
              {history.versions.map((version) => (
                <section key={version.id} className={codeBlock} aria-label={`Version ${version.number}`}>
                  <div className={cn("flex items-center gap-2 px-3 py-1.5 type-tiny", codeBlockBar)}>
                    <span className="font-medium">Version {version.number}</span>
                    {version.id === history.current && (
                      <span className="px-1.5 type-micro rounded-full leading-[18px] bg-[color-mix(in_oklch,var(--accent)_16%,transparent)] text-accent font-semibold">Current</span>
                    )}
                    <span className="flex-1" />
                    <RelativeTime value={version.at} className="muted type-tiny" />

                  </div>
                  <pre className={cn("whitespace-pre-wrap wrap-anywhere px-3 py-2.5", codeBlockPre)}>
                    <code>{version.content}</code>
                  </pre>
                </section>
              ))}
            </div>
          )}
          {view === "diff" && shown && (
            <DiffView before={parent} after={shown} />
          )}
        </ScrollFade>
      </div>
    </>
  );
}

function DiffView({ before, after }: { before?: AxyaPanelVersion; after: AxyaPanelVersion }) {
  if (!before)
    return <p className="muted px-1 type-small">v{after.number} is the first version; there is nothing to compare it with.</p>;
  /* content/CodeDiff draws the comparison: its bar counts the additions and deletions, folds long unchanged stretches, offers Split from 600px, and copies the patch; the Code panel's versions are tokenized in their language, the rest as plain text. The section keeps the old name. */
  return (
    <section aria-label={`Diff from v${before.number} to v${after.number}`}>
      <CodeDiff before={before.content} after={after.content} language={after.language} title={`Changes from v${before.number} to v${after.number}`} wrap />
    </section>
  );
}
