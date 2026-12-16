"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Folder } from "@razzui/ui/icons";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { Checkbox } from "@razzui/ui/inputs/Checkbox";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { FileGlyph } from "@razzui/ui/content/CodeSnippet";
import { Field } from "@razzui/ui/inputs/Field";
import { Input } from "@razzui/ui/inputs/Input";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { Dialog } from "@razzui/ui/overlays/Modal";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Segmented } from "@razzui/ui/inputs/Segmented";
import { Select } from "@razzui/ui/pickers/Select";
import { Skeleton } from "@/components/feedback/EmptyState";
import { listBranches, listPlaces, previewLink, type LinkKind, type LinkTarget, type LinkedSource, type Owner, type Place, type Places, type Preview, type ProviderView } from "@/lib/api/connections";
import { fileSize, linkSource } from "@/lib/axya/connections/LinkedSources";
import { failureSentence } from "@razzui/ui/lib/failure";
import { cn } from "@razzui/ui/lib/utils";

/* Choosing what to add from a connected provider: a repository at a branch, with a path filter and a list of what it would read, or a folder's files, opened like a file dialog, where a folder is linked whole or files are ticked one by one. Adding links it to the chat or the project and starts the read; the dialog closes on the link, whose progress shows where the sources are listed. Google Drive has no dialog here: its files are picked in Google's own window. */

type Async<T> = { state: "loading" } | { state: "ready"; value: T } | { state: "error"; reason: unknown };

/* Reads something when `key` changes; null skips the read. */
function useRead<T>(key: string | null, read: (signal: AbortSignal) => Promise<T>): Async<T> & { retry: () => void } {
  const [answer, setAnswer] = useState<{ key: string; value: Async<T> } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    read(controller.signal).then(
      (value) => setAnswer({ key, value: { state: "ready", value } }),
      (reason: unknown) => !controller.signal.aborted && setAnswer({ key, value: { state: "error", reason } }),
    );
    return () => controller.abort();
    // The key stands for everything the read depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  const current: Async<T> = answer && answer.key === key ? answer.value : { state: "loading" };
  return {
    ...current,
    retry: () => {
      setAnswer(null);
      setAttempt((count) => count + 1);
    },
  };
}

const rowClass = "flex h-9 w-full min-w-0 items-center gap-2.5 rounded-(--radius-item) px-2 align-start type-small";

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-2 p-2" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="h-5 w-3/5" />
    </div>
  );
}

/* What a repository link would read, as a quiet list: each file by its path, and the ones not read with why. */
function PreviewList({ preview }: { preview: Async<Preview> & { retry: () => void } }) {
  if (preview.state === "error") return <LoadFailure size="row" what="the files" reason={preview.reason} onRetry={preview.retry} />;
  if (preview.state === "loading") return <ListSkeleton />;
  const { value } = preview;
  if (value.total === 0) return <p className="muted px-2 py-3 type-small">No files match.</p>;
  return (
    <>
      <p className="px-2 pb-1 type-tiny text-muted-foreground tabular-nums" role="status">
        {value.readable} {value.readable === 1 ? "file" : "files"} to read{value.total > value.readable ? `, ${value.total - value.readable} skipped` : ""}
      </p>
      <ul className="m-0 flex list-none flex-col p-0" aria-label="Files">
        {value.files.map((file) => (
          <li key={file.path} className={cn(rowClass, "h-7", file.reason && "text-muted-foreground")}>
            <FileGlyph name={file.path} />
            <Clamp className="min-w-0 flex-1 font-mono type-tiny">{file.path}</Clamp>
            {file.reason && <Clamp className="max-w-[50%] shrink-0 type-tiny">{file.reason}</Clamp>}
          </li>
        ))}
      </ul>
    </>
  );
}

function RepositoryForm({ provider, owner, onAdded, onClose }: { provider: ProviderView; owner: Owner; onAdded: (source: LinkedSource) => void; onClose: () => void }) {
  const places = useRead<Places>(`${provider.id}:repositories`, (signal) => listPlaces(provider.id, "repository", null, signal));
  const [repository, setRepository] = useState("");
  const [chosenBranch, setChosenBranch] = useState<{ repository: string; branch: string } | null>(null);
  const [paths, setPaths] = useState("");
  const [settledPaths, setSettledPaths] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const branches = useRead(repository ? `${provider.id}:${repository}` : null, (signal) => listBranches(provider.id, repository, signal));
  const branch = chosenBranch?.repository === repository ? chosenBranch.branch : branches.state === "ready" ? branches.value.main : "";
  /* The list follows the filter a moment after typing stops. */
  useEffect(() => {
    const timer = window.setTimeout(() => setSettledPaths(paths), 350);
    return () => window.clearTimeout(timer);
  }, [paths]);
  const target: LinkTarget | null = repository && branch ? { kind: "repository", repository, branch, paths: settledPaths } : null;
  const preview = useRead<Preview>(target ? JSON.stringify([provider.id, target]) : null, (signal) => previewLink(provider.id, target!, signal));
  const add = async () => {
    if (!target || busy) return;
    setBusy(true);
    setError("");
    try {
      onAdded(await linkSource(owner, provider.id, { ...target, paths }));
      onClose();
    } catch (reason) {
      setError(failureSentence(reason));
    } finally {
      setBusy(false);
    }
  };
  const entries = places.state === "ready" ? places.value.entries : [];
  const manage = places.state === "ready" ? places.value.manage_url : null;
  return (
    <>
      <div className="flex flex-col gap-4">
        {places.state === "error" ? (
          <LoadFailure size="row" what="your repositories" reason={places.reason} onRetry={places.retry} />
        ) : places.state === "ready" && entries.length === 0 ? (
          <p className="muted type-small">
            {provider.name} shares no repositories with Axya.{" "}
            {manage && (
              <a className="link" href={manage} target="_blank" rel="noreferrer">
                Choose repositories on {provider.name}
              </a>
            )}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 @min-[440px]/add-source:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <Field label="Repository">
                {(control) => (
                  <Select
                    {...control}
                    disabled={places.state !== "ready"}
                    placeholder={places.state === "ready" ? "Choose a repository" : "Loading"}
                    value={repository}
                    onValueChange={setRepository}
                    options={entries.map((entry) => ({ value: entry.id, label: entry.name, description: entry.detail ?? undefined }))}
                  />
                )}
              </Field>
              <Field label="Branch">
                {(control) => (
                  <Select
                    {...control}
                    disabled={branches.state !== "ready"}
                    placeholder={repository && branches.state === "loading" ? "Loading" : ""}
                    value={branch}
                    onValueChange={(next) => setChosenBranch({ repository, branch: next })}
                    options={branches.state === "ready" ? branches.value.branches.map((name) => ({ value: name, label: name })) : []}
                  />
                )}
              </Field>
            </div>
            <Field label="Paths" optional error={error || undefined}>
              {(control) => <Input {...control} className="font-mono" autoComplete="off" spellCheck={false} placeholder="*.tex, notes/" value={paths} onChange={(event) => setPaths(event.target.value)} />}
            </Field>
            {branches.state === "error" && <LoadFailure size="row" what="its branches" reason={branches.reason} onRetry={branches.retry} />}
            {target && (
              <ScrollFade className="max-h-52 rounded-(--radius-card) border border-line" innerClassName="p-1.5" surface="panel">
                <PreviewList preview={preview} />
              </ScrollFade>
            )}
          </>
        )}
      </div>
      <div className="mt-5 flex items-center justify-end gap-2">
        {manage && entries.length > 0 && (
          <a className="link me-auto type-small" href={manage} target="_blank" rel="noreferrer">
            Choose repositories on {provider.name}
          </a>
        )}
        <Button variant="quiet" onClick={onClose}>
          Cancel
        </Button>
        <BusyButton variant="primary" state={busy ? "busy" : "idle"} busyLabel="Adding" disabled={!target || (preview.state === "ready" && preview.value.readable === 0)} onClick={() => void add()}>
          Add repository
        </BusyButton>
      </div>
    </>
  );
}

function FolderForm({ provider, owner, onAdded, onClose }: { provider: ProviderView; owner: Owner; onAdded: (source: LinkedSource) => void; onClose: () => void }) {
  /* The folders opened so far, the last being the one shown; empty at the top. */
  const [trail, setTrail] = useState<Place[]>([]);
  const [picked, setPicked] = useState<Map<string, string>>(new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const here = trail[trail.length - 1] ?? null;
  const places = useRead<Places>(`${provider.id}:folder:${here?.id ?? ""}`, (signal) => listPlaces(provider.id, "folder", here?.id ?? null, signal));
  const canPickFiles = provider.kinds.includes("files");
  const toggle = (entry: Place, on: boolean) =>
    setPicked((current) => {
      const next = new Map(current);
      if (on) next.set(entry.id, entry.name);
      else next.delete(entry.id);
      return next;
    });
  const add = async () => {
    if (busy) return;
    const target: LinkTarget | null = picked.size > 0 ? { kind: "files", files: [...picked].map(([id, name]) => ({ id, name })) } : here ? { kind: "folder", folder: here.id, name: here.name } : null;
    if (!target) return;
    setBusy(true);
    setError("");
    try {
      onAdded(await linkSource(owner, provider.id, target));
      onClose();
    } catch (reason) {
      setError(failureSentence(reason));
    } finally {
      setBusy(false);
    }
  };
  const entries = places.state === "ready" ? places.value.entries : [];
  return (
    <>
      <nav className="flex min-w-0 items-center gap-1 type-small" aria-label="Folder">
        {trail.length === 0 ? (
          <span className="font-medium" aria-current="page">
            {provider.name}
          </span>
        ) : (
          <button type="button" className="link shrink-0" onClick={() => setTrail([])}>
            {provider.name}
          </button>
        )}
        {trail.map((folder, index) => (
          <span key={folder.id} className="flex min-w-0 items-center gap-1">
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            {index === trail.length - 1 ? (
              <Clamp className="min-w-0 font-medium" aria-current="page">
                {folder.name}
              </Clamp>
            ) : (
              <button type="button" className="link min-w-0" onClick={() => setTrail(trail.slice(0, index + 1))}>
                <Clamp>{folder.name}</Clamp>
              </button>
            )}
          </span>
        ))}
      </nav>
      <ScrollFade className="mt-3 h-64 rounded-(--radius-card) border border-line" innerClassName="p-1.5" surface="panel">
        {places.state === "error" ? (
          <LoadFailure size="row" what="this folder" reason={places.reason} onRetry={places.retry} />
        ) : places.state === "loading" ? (
          <ListSkeleton />
        ) : entries.length === 0 ? (
          <p className="muted px-2 py-3 type-small">This folder is empty.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0" aria-label={here?.name ?? provider.name}>
            {entries.map((entry) =>
              entry.kind === "folder" ? (
                <li key={entry.id}>
                  <button type="button" className={cn(rowClass, "cursor-pointer border-0 bg-transparent text-foreground transition-[background-color] duration-(--motion-control-duration) hover:bg-surface-hover")} onClick={() => setTrail([...trail, entry])}>
                    <Folder className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <Clamp className="min-w-0 flex-1">{entry.name}</Clamp>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                </li>
              ) : (
                <li key={entry.id} className={cn(rowClass, !entry.readable && "text-muted-foreground")}>
                  {canPickFiles && entry.readable ? <Checkbox checked={picked.has(entry.id)} onCheckedChange={(on) => toggle(entry, on)} aria-label={entry.name} /> : <span className="size-4 shrink-0" aria-hidden="true" />}
                  <FileGlyph name={entry.name} />
                  <Clamp className="min-w-0 flex-1">{entry.name}</Clamp>
                  <span className="shrink-0 type-tiny text-muted-foreground tabular-nums">{entry.readable ? (entry.size !== null ? fileSize(entry.size) : "") : "Not read"}</span>
                </li>
              ),
            )}
          </ul>
        )}
      </ScrollFade>
      {error && (
        <p className="mt-2 type-small text-danger" role="alert">
          {error}
        </p>
      )}
      <div className="mt-5 flex items-center justify-end gap-2">
        <Button variant="quiet" onClick={onClose}>
          Cancel
        </Button>
        <BusyButton variant="primary" state={busy ? "busy" : "idle"} busyLabel="Adding" disabled={picked.size === 0 && !here} onClick={() => void add()}>
          {picked.size > 0 ? `Add ${picked.size} ${picked.size === 1 ? "file" : "files"}` : "Add this folder"}
        </BusyButton>
      </div>
    </>
  );
}

export function AddSourceDialog({ open, onClose, provider, owner, onAdded }: { open: boolean; onClose: () => void; provider: ProviderView | null; owner: Owner; onAdded: (source: LinkedSource) => void }) {
  /* A provider that links more than one kind of place shows a choice between them; files are ticked inside a folder, so they are not a choice of their own. */
  const kinds = useMemo(() => (provider?.kinds ?? []).filter((kind): kind is Exclude<LinkKind, "files"> => kind !== "files"), [provider]);
  const [chosen, setChosen] = useState<{ provider: string; kind: LinkKind } | null>(null);
  if (!provider) return null;
  const kind = chosen?.provider === provider.id ? chosen.kind : (kinds[0] ?? "folder");
  return (
    <Dialog open={open} onClose={onClose} title={`Add from ${provider.name}`} description="Reads PDF, Markdown, LaTeX, text, and code." size="md" dismissible={false} className="@container/add-source">
      {kinds.length > 1 && (
        /* The kit's switch, its pills raised to the fields' height so the switch reads as the same size as the form under it. */
        <Segmented
          className="mb-4 w-fit [&_[role=radio]]:h-8 [&_[role=radio]]:px-3"
          label="What to add"
          value={kind}
          onChange={(next) => setChosen({ provider: provider.id, kind: next })}
          options={kinds.map((entry) => ({ value: entry, label: entry === "repository" ? "Repository" : "Folder" }))}
        />
      )}
      {kind === "repository" ? <RepositoryForm key={provider.id} provider={provider} owner={owner} onAdded={onAdded} onClose={onClose} /> : <FolderForm key={provider.id} provider={provider} owner={owner} onAdded={onAdded} onClose={onClose} />}
    </Dialog>
  );
}
