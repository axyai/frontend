"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useEffect, useMemo, useState } from "react";
import { CircleAlert, CircleCheck, CircleDashed, CopyPlus, Download } from "@razzui/ui/icons";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { CodeSnippet } from "@razzui/ui/content/CodeSnippet";
import { CopyButton } from "@razzui/ui/content/CopyButton";
import { MathText } from "@razzui/ui/content/Math";
import { Alert } from "@razzui/ui/feedback/Alert";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Checkbox } from "@razzui/ui/inputs/Checkbox";
import { Field } from "@razzui/ui/inputs/Field";
import { FileDropzone } from "@razzui/ui/inputs/FileDropzone";
import { Segmented } from "@razzui/ui/inputs/Segmented";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { Dialog } from "@razzui/ui/overlays/Modal";
import { Select } from "@razzui/ui/pickers/Select";
import { exportLibrary, importLibrary, type ExportFormat, type ImportEntry, type ImportReport, type LibraryOverview } from "@/lib/api/library";
import { folderPath, slugName } from "@/lib/axya/Library";
import { failureSentence } from "@razzui/ui/lib/failure";
import { cn } from "@razzui/ui/lib/utils";

/* Import and export. An import reads a .bib, .ris, or CSL JSON file (dropped, chosen, or pasted) on the server, which answers for every entry: saved, already in the library, or not read and why, with the line it starts on. Entries that name a DOI or an arXiv id are matched with the paper indexes in the background, which the report and the list say. An export writes the whole library, a folder, or a selection as BibTeX, RIS, or CSL JSON under the library's citation keys, previewed before it is copied or downloaded. */

const ACCEPT = ".bib,.bibtex,.ris,.json,.txt";
const MAX_BYTES = 2_000_000;
const count = new Intl.NumberFormat("en-US");
const plural = (n: number, one: string, other: string) => `${count.format(n)} ${n === 1 ? one : other}`;

type Phase = { kind: "choose"; error: string | null } | { kind: "importing" } | { kind: "report"; report: ImportReport };

export function ImportDialog({
  open,
  project,
  overview,
  initialFile,
  onClose,
  onImported,
}: {
  open: boolean;
  project: string | null;
  overview: LibraryOverview | null;
  /* A file dropped on the page, read at once. */
  initialFile: File | null;
  onClose: () => void;
  onImported: (report: ImportReport) => void;
}) {
  /* The host gives each opening a new key, so this state starts fresh every time. */
  const [file, setFile] = useState<File | null>(initialFile);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const [folder, setFolder] = useState("none");
  const [tag, setTag] = useState("none");
  const [phase, setPhase] = useState<Phase>({ kind: "choose", error: null });
  const [shown, setShown] = useState<"all" | ImportEntry["status"]>("all");

  const ready = pasting ? text.trim().length > 0 : file !== null;
  const run = async () => {
    if (!ready) return;
    setPhase({ kind: "importing" });
    try {
      const body = pasting ? text : await (file as File).text();
      if (body.length > MAX_BYTES) throw new Error("The file is larger than 2 MB. Split it and import the parts.");
      const report = await importLibrary(project, { text: body, format: "auto", folder_id: folder === "none" ? undefined : folder, tag_id: tag === "none" ? undefined : tag });
      setPhase({ kind: "report", report });
      onImported(report);
    } catch (reason) {
      setPhase({ kind: "choose", error: failureSentence(reason, "The file could not be imported.") });
    }
  };

  const folders = overview?.folders ?? [];
  const tags = overview?.tags ?? [];
  const busy = phase.kind === "importing";

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      title={phase.kind === "report" ? "Import finished" : "Import papers"}
      size="md"
      dismissible={!busy && phase.kind !== "choose"}
      footer={
        phase.kind === "report" ? (
          <>
            <Button variant="quiet" onClick={() => setPhase({ kind: "choose", error: null })}>
              Import another file
            </Button>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </>
        ) : (
          <>
            <Button variant="quiet" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <BusyButton variant="primary" state={busy ? "busy" : "idle"} busyLabel="Importing" onClick={run} disabled={!ready}>
              Import
            </BusyButton>
          </>
        )
      }
    >
      {phase.kind === "report" ? (
        <Report report={phase.report} shown={shown} onShown={setShown} />
      ) : (
        <div className="@container/import flex w-full min-w-0 flex-col gap-4">
          {phase.kind === "choose" && phase.error && (
            <Alert tone="failure" title="Nothing was imported">
              {phase.error}
            </Alert>
          )}
          {pasting ? (
            <Field label="Entries" description="BibTeX, RIS, or CSL JSON, as text.">
              <Textarea minRows={8} maxRows={16} value={text} onChange={(event) => setText(event.target.value)} spellCheck={false} className="[&_textarea]:[font-family:ui-monospace,monospace] [&_textarea]:text-[12px]!" placeholder={"@article{noether1921,\n  author = {Noether, Emmy},\n  title  = {Idealtheorie in Ringbereichen},\n  ...\n}"} />
            </Field>
          ) : (
            <FileDropzone key={initialFile ? `${initialFile.name}:${initialFile.size}` : "empty"} accept={ACCEPT} maxFiles={1} multiple={false} maxSize={MAX_BYTES} simulate={false} title="Drop a .bib, .ris, or CSL JSON file" hint="Up to 2 MB and 2,000 entries." onFilesChange={(files) => setFile(files[0] ?? null)} />
          )}
          {initialFile && !pasting && file === initialFile && <p className="-mt-2 type-small text-muted-foreground">Ready to import {initialFile.name}.</p>}
          <button type="button" className="self-start rounded-(--radius-inset) type-small text-muted-foreground underline-offset-3 hover:text-foreground hover:underline" onClick={() => setPasting((value) => !value)}>
            {pasting ? "Choose a file instead" : "Paste entries instead"}
          </button>
          <div className="grid grid-cols-1 gap-3 @min-[440px]/import:grid-cols-2">
            <Field label="Put them in a folder" optional>
              <Select value={folder} onValueChange={setFolder} options={[{ value: "none", label: "No folder" }, ...folders.map((entry) => ({ value: entry.id, label: folderPath(folders, entry.id) }))]} />
            </Field>
            <Field label="Give them a tag" optional>
              <Select value={tag} onValueChange={setTag} options={[{ value: "none", label: "No tag" }, ...tags.map((entry) => ({ value: entry.id, label: entry.name }))]} />
            </Field>
          </div>
        </div>
      )}
    </Dialog>
  );
}

const STATUS_GLYPH = { saved: CircleCheck, duplicate: CopyPlus, unreadable: CircleAlert, skipped: CircleDashed } as const;
const STATUS_WORD = { saved: "Saved", duplicate: "Already in the library", unreadable: "Not read", skipped: "Skipped" } as const;

function Report({ report, shown, onShown }: { report: ImportReport; shown: "all" | ImportEntry["status"]; onShown: (value: "all" | ImportEntry["status"]) => void }) {
  const entries = shown === "all" ? report.entries : report.entries.filter((entry) => entry.status === shown);
  const sentence = [
    report.saved ? `Saved ${plural(report.saved, "paper", "papers")}.` : "No new papers were saved.",
    report.duplicates ? `${plural(report.duplicates, "entry was", "entries were")} already in the library.` : "",
    report.unreadable ? `${plural(report.unreadable, "entry", "entries")} could not be read.` : "",
    report.skipped ? `${plural(report.skipped, "entry was", "entries were")} skipped.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const options = [
    { value: "all" as const, label: `All ${count.format(report.entries.length)}` },
    ...(report.saved ? [{ value: "saved" as const, label: `Saved ${count.format(report.saved)}` }] : []),
    ...(report.duplicates ? [{ value: "duplicate" as const, label: `Already there ${count.format(report.duplicates)}` }] : []),
    ...(report.unreadable ? [{ value: "unreadable" as const, label: `Not read ${count.format(report.unreadable)}` }] : []),
    ...(report.skipped ? [{ value: "skipped" as const, label: `Skipped ${count.format(report.skipped)}` }] : []),
  ];
  const counted = options.length > 2;
  return (
    <div className="flex flex-col gap-4">
      {/* With more than one outcome the filter under it carries each count, so the sentence is said to a screen reader only and not shown a second time. */}
      <p className={counted && !report.matching ? "sr-only" : "type-base leading-relaxed"} role="status">
        <span className={counted ? "sr-only" : undefined}>{sentence} </span>
        {report.matching > 0 && <span className="text-muted-foreground">{report.matching === 1 ? "1 saved entry is" : `${count.format(report.matching)} saved entries are`} being matched with the paper indexes</span>}
      </p>
      {counted && <TabStrip label="Show entries" size="sm" value={shown} onChange={onShown} items={tabItems(options)} />}
      <ScrollFade className="max-h-[min(46vh,420px)]" surface="panel">
        <ul className="flex flex-col divide-y divide-line" aria-label="Entries">
          {entries.map((entry) => {
            const Glyph = STATUS_GLYPH[entry.status];
            return (
              <li key={entry.index} className="flex items-start gap-3 py-2.5">
                <Glyph aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", entry.status === "saved" ? "text-success" : entry.status === "unreadable" ? "text-danger" : "text-muted-foreground")} />
                <div className="min-w-0 flex-1">
                  <p className="type-small font-medium leading-snug">{entry.title ? <MathText text={entry.title} /> : <span className="text-muted-foreground">Untitled entry</span>}</p>
                  <p className="mt-0.5 flex flex-wrap gap-x-2 type-tiny text-muted-foreground">
                    <span className="sr-only">{STATUS_WORD[entry.status]}. </span>
                    {entry.key && <span className="[font-family:ui-monospace,monospace]">{entry.key}</span>}
                    {entry.line > 0 && <span>line {count.format(entry.line)}</span>}
                    {entry.matching && <span>Matching with the indexes</span>}
                  </p>
                  {entry.message && <p className="mt-1 type-small text-muted-foreground">{entry.message}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      </ScrollFade>
    </div>
  );
}

export type ExportScope = { kind: "library" } | { kind: "folder"; id: string } | { kind: "selection"; ids: string[] };

const FORMAT_FILE: Record<ExportFormat, { extension: string; type: string; language: string }> = {
  bibtex: { extension: "bib", type: "application/x-bibtex", language: "latex" },
  ris: { extension: "ris", type: "application/x-research-info-systems", language: "text" },
  csl: { extension: "json", type: "application/json", language: "json" },
};

export function ExportDialog({
  open,
  project,
  overview,
  scope: initialScope,
  selection,
  folder,
  onClose,
}: {
  open: boolean;
  project: string | null;
  overview: LibraryOverview | null;
  scope: ExportScope;
  /* The papers selected in the list, offered as a scope when there are any. */
  selection: string[];
  /* The folder the list shows, offered as a scope. */
  folder: string | null;
  onClose: () => void;
}) {
  const [scopeKind, setScopeKind] = useState<ExportScope["kind"]>(initialScope.kind);
  const [format, setFormat] = useState<ExportFormat>("bibtex");
  const [notes, setNotes] = useState(false);
  const [abstracts, setAbstracts] = useState(false);
  /* The last answer, and the request it answered; an answer to another request reads as loading. */
  const [answer, setResult] = useState<{ request: string; status: "ready" | "error"; content: string; count: number; fileName: string; error: string | null }>({ request: "", status: "ready", content: "", count: 0, fileName: "library.bib", error: null });
  const folders = useMemo(() => overview?.folders ?? [], [overview]);
  const folderId = initialScope.kind === "folder" ? initialScope.id : folder && folder !== "none" ? folder : null;
  const selected = initialScope.kind === "selection" ? initialScope.ids : selection;

  const request = JSON.stringify([format, notes, abstracts, scopeKind, folderId, project]);
  const result = answer.request === request ? answer : { ...answer, status: "loading" as const, error: null };

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const body = {
      format,
      notes,
      abstracts,
      ...(scopeKind === "folder" && folderId ? { folder_id: folderId, subfolders: true } : {}),
      ...(scopeKind === "selection" && selected.length ? { item_ids: selected } : {}),
    };
    exportLibrary(project, body).then(
      (written) => {
        if (!alive) return;
        const name = scopeKind === "folder" && folderId ? slugName(folders.find((entry) => entry.id === folderId)?.name ?? "folder") : scopeKind === "selection" ? "selection" : overview?.library.project ? slugName(overview.library.project.title) : "library";
        setResult({ request, status: "ready", content: written.content, count: written.count, fileName: `${name}.${FORMAT_FILE[format].extension}`, error: null });
      },
      (reason: unknown) => alive && setResult((current) => ({ ...current, request, status: "error", error: failureSentence(reason, "The export could not be written.") })),
    );
    return () => {
      alive = false;
    };
    // The request holds every input; the selection is read when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, request]);

  const download = () => {
    const blob = new Blob([result.content], { type: `${FORMAT_FILE[format].type};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = result.fileName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const scopes = [
    { value: "library" as const, label: overview?.library.kind === "project" ? "Whole project library" : "Whole library" },
    ...(folderId ? [{ value: "folder" as const, label: folders.find((entry) => entry.id === folderId)?.name ?? "This folder" }] : []),
    ...(selected.length ? [{ value: "selection" as const, label: `${plural(selected.length, "selected paper", "selected papers")}` }] : []),
  ];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Export papers"
      size="lg"
      footer={
        <>
          <span className="me-auto type-small text-muted-foreground" role="status">
            {result.status === "ready" ? plural(result.count, "paper", "papers") : result.status === "loading" ? "Writing the file" : ""}
          </span>
          <CopyButton text={result.content} label="Copy" showLabel disabled={result.status !== "ready" || result.count === 0} variant="raised" size="md" />
          <Button variant="primary" onClick={download} disabled={result.status !== "ready" || result.count === 0}>
            <Download />
            Download
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          {scopes.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <span className="type-small font-medium" id="export-scope">
                Papers
              </span>
              <Segmented label="Papers" size="sm" value={scopeKind} onChange={setScopeKind} options={scopes} />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <span className="type-small font-medium">Format</span>
            <Segmented<ExportFormat>
              label="Format"
              size="sm"
              value={format}
              onChange={setFormat}
              options={[
                { value: "bibtex", label: "BibTeX" },
                { value: "ris", label: "RIS" },
                { value: "csl", label: "CSL JSON" },
              ]}
            />
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 pb-1">
            <Checkbox checked={notes} onCheckedChange={setNotes} label="Include notes" />
            <Checkbox checked={abstracts} onCheckedChange={setAbstracts} label="Include abstracts" />
          </div>
        </div>
        {result.status === "error" ? (
          <Alert tone="failure" title="Could not write the file">
            {result.error}
          </Alert>
        ) : (
          <CodeSnippet code={result.content || " "} title={result.fileName} language={FORMAT_FILE[format].language} lineNumbers={false} maxLines={18} loading={result.status === "loading" && !result.content} copy={false} label="Preview of the export" />
        )}
        {format === "bibtex" && <p className="type-tiny text-muted-foreground">Accents are written as TeX accents and names are braced, so the file compiles under BibTeX and biber.</p>}
      </div>
    </Dialog>
  );
}
