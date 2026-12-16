"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, ExternalLink, MessageSquarePlus, MoreHorizontal, Pencil, Plus, Trash2, X } from "@razzui/ui/icons";
import { StarButton } from "@razzui/ui/buttons/ActionButtons";
import { Button } from "@razzui/ui/buttons/Button";
import { CodeSnippet } from "@razzui/ui/content/CodeSnippet";
import { CopyButton } from "@razzui/ui/content/CopyButton";
import { Markdown } from "@razzui/ui/content/Markdown";
import { MathText, plainMath } from "@razzui/ui/content/Math";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Badge } from "@razzui/ui/feedback/Badge";
import { Skeleton } from "@/components/feedback/EmptyState";
import { SaveStatus, type SaveState } from "@razzui/ui/feedback/SaveStatus";
import { Field } from "@razzui/ui/inputs/Field";
import { InlineCreate } from "@razzui/ui/inputs/InlineCreate";
import { Input } from "@razzui/ui/inputs/Input";
import { StatusPicker } from "@razzui/ui/inputs/StatusCycle";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { ColorDot } from "@razzui/ui/pickers/ColorSelect";
import { Menu, type MenuSection } from "@razzui/ui/overlays/Menu";
import { Dialog } from "@razzui/ui/overlays/Modal";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { exportLibrary, type LibraryItem, type LibraryOverview, type ReadStatus } from "@/lib/api/library";
import { folderPath, plainReference, READ_STATES } from "@/lib/axya/Library";
import type { LibraryState } from "@/lib/axya/LibraryState";
import { failureSentence } from "@razzui/ui/lib/failure";
import { readerHref } from "@/components/products/axya/PdfDocuments";
import { cn } from "@razzui/ui/lib/utils";

/* A saved paper, in the pane beside the list (a sheet on a phone): what it is (title and abstract with their mathematics typeset, every author, where it appeared, its DOI and arXiv id with the category), what to do with it (open the PDF in the reader when it is in a chat, else add it to a chat; open it at the publisher), what the person keeps about it (reading state, star, tags, folders, and a note written in Markdown with TeX, typeset as it is written and saved a moment after the last key), and how to cite it (the library's citation key, the BibTeX entry exactly as an export writes it, and a plain reference in the style of the AMS journals). */

const linkButton = "button inline-flex h-(--control-height) min-h-(--control-height) shrink-0 items-center justify-center gap-2 whitespace-nowrap px-3 no-underline [&>svg]:size-4 [&>svg]:shrink-0";
const sectionTitle = "type-small font-semibold text-foreground";
const NOTE_SAVE_MS = 900;

export function LibraryDetail({
  item,
  state,
  overview,
  library,
  onAddToChat,
  onRemove,
  onRetry,
}: {
  item: LibraryItem | null;
  state: "loading" | "ready" | "missing" | "error";
  overview: LibraryOverview | null;
  library: LibraryState;
  onAddToChat: (item: LibraryItem) => void;
  onRemove: (item: LibraryItem) => void;
  onRetry: () => void;
}) {
  if (state === "loading" || (!item && state === "ready")) return <DetailSkeleton />;
  if (state === "missing" || !item)
    return (
      <div className="p-4">
        <Alert tone={state === "missing" ? "neutral" : "failure"} title={state === "missing" ? "This paper is not in the library" : "Could not open this paper"} actions={state === "error" ? <Button onClick={onRetry}>Try again</Button> : undefined}>
          {state === "missing" ? "It may have been removed, or it belongs to a library you cannot open." : "The paper could not be read. Check the connection and try again."}
        </Alert>
      </div>
    );
  return <Detail key={item.id} item={item} overview={overview} library={library} onAddToChat={onAddToChat} onRemove={onRemove} />;
}

function Detail({ item, overview, library, onAddToChat, onRemove }: { item: LibraryItem; overview: LibraryOverview | null; library: LibraryState; onAddToChat: (item: LibraryItem) => void; onRemove: (item: LibraryItem) => void }) {
  const paper = item.paper;
  const canEdit = overview?.library.can_edit ?? false;
  const title = plainMath(paper.title);
  const [editing, setEditing] = useState(false);
  const tags = overview?.tags ?? [];
  const folders = overview?.folders ?? [];
  const own = paper.origin === "person";
  const people = paper.authors.length ? new Intl.ListFormat("en", { type: "conjunction" }).format(paper.authors) : "Authors not listed";
  const volume = paper.details.volume;
  const placeBits = [paper.venue && !/^arxiv\b/i.test(paper.venue) ? paper.venue : null, volume ? `vol. ${volume}` : null, paper.details.issue ? `no. ${paper.details.issue}` : null, paper.details.pages ? `pp. ${String(paper.details.pages).replace(/\s*-+\s*/, "–")}` : null, typeof paper.details.publisher === "string" ? paper.details.publisher : null, paper.year ? String(paper.year) : null].filter(Boolean);

  const more: MenuSection[] = [
    ...(own && canEdit ? [{ id: "edit", items: [{ id: "details", label: "Edit details", icon: <Pencil />, onSelect: () => setEditing(true) }] }] : []),
    ...(canEdit ? [{ id: "danger", items: [{ id: "remove", label: "Remove from library", icon: <Trash2 />, destructive: true, onSelect: () => onRemove(item) }] }] : []),
  ];

  return (
    <div className="flex flex-col gap-6 px-4 pt-4 pb-10 @container/detail">
      <header className="flex flex-col gap-2">
        <h2 className="type-lead font-semibold leading-snug [&_.katex]:text-[1.02em]!">
          <MathText text={paper.title} />
        </h2>
        <p className="type-small leading-relaxed text-foreground">{people}</p>
        {placeBits.length > 0 && <p className="type-small text-muted-foreground">{placeBits.join(", ")}</p>}
        {(paper.doi || paper.arxiv_id || paper.pmid) && (
          <ul className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 type-tiny text-muted-foreground" aria-label="Identifiers">
            {paper.doi && (
              <li>
                <a className="rounded-(--radius-inset) underline-offset-3 hover:text-foreground hover:underline" href={`https://doi.org/${paper.doi}`} target="_blank" rel="noopener noreferrer">
                  doi:{paper.doi}
                </a>
              </li>
            )}
            {paper.arxiv_id && (
              <li className="inline-flex items-center gap-1.5">
                <a className="rounded-(--radius-inset) underline-offset-3 hover:text-foreground hover:underline" href={`https://arxiv.org/abs/${paper.arxiv_id}`} target="_blank" rel="noopener noreferrer">
                  arXiv:{paper.arxiv_id}
                </a>
                {paper.arxiv_category && <Badge mono>{paper.arxiv_category}</Badge>}
              </li>
            )}
            {paper.pmid && (
              <li>
                <a className="rounded-(--radius-inset) underline-offset-3 hover:text-foreground hover:underline" href={`https://pubmed.ncbi.nlm.nih.gov/${paper.pmid}/`} target="_blank" rel="noopener noreferrer">
                  PMID {paper.pmid}
                </a>
              </li>
            )}
          </ul>
        )}
      </header>

      {(paper.matching || paper.match_error) && (
        <p className="-mt-2 flex items-start gap-2 type-small text-muted-foreground" role="status">
          {paper.matching
            ? `Imported from ${item.zotero ? "Zotero" : "your file"}. Axya is matching it with the paper indexes by its ${paper.doi ? "DOI" : "arXiv id"}; the details from the indexes replace ${item.zotero ? "Zotero's" : "the file's"} when it is found.`
            : paper.match_error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {item.pdf ? (
          <a href={readerHref(item.pdf)} className={cn(linkButton)} data-control="button" data-variant="primary">
            <BookOpen aria-hidden="true" />
            Open in the reader
          </a>
        ) : (
          <Button variant="primary" onClick={() => onAddToChat(item)}>
            <MessageSquarePlus />
            Add to chat
          </Button>
        )}
        {paper.url && (
          <a href={paper.url} target="_blank" rel="noopener noreferrer" className={linkButton} data-control="button" data-variant="framed">
            <ExternalLink aria-hidden="true" />
            {paper.doi ? "Publisher" : paper.arxiv_id ? "arXiv" : "Open"}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
        <span className="flex-1" />
        {/* The star is an action on the paper, beside its other actions, in its own amber. */}
        <StarButton pressed={item.starred} onPressedChange={(starred) => void library.patchItem(item.id, { starred })} label={item.starred ? "Unstar" : "Star"} disabled={!canEdit} />
        {more.length > 0 && (
          <Menu
            label="More actions"
            align="end"
            sections={more}
            trigger={
              <Button variant="quiet" className="w-(--control-height) px-0" aria-label="More actions">
                <MoreHorizontal />
              </Button>
            }
          />
        )}
      </div>
      {item.pdf ? <p className="-mt-4 type-tiny text-muted-foreground">In the chat “{item.pdf.chat_title}”</p> : item.zotero?.pdf && <p className="-mt-4 type-tiny text-muted-foreground">PDF in Zotero</p>}

      <StatusPicker<ReadStatus>
        label="Reading state"
        size="sm"
        states={READ_STATES}
        value={item.read_status}
        onChange={(status) => canEdit && void library.patchItem(item.id, { read_status: status })}
        className="self-start"
      />

      <section aria-labelledby="detail-tags" className="flex flex-col gap-2">
        <h3 id="detail-tags" className={sectionTitle}>
          Tags
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {item.tag_ids.map((id) => {
            const tag = tags.find((entry) => entry.id === id);
            if (!tag) return null;
            return (
              <Badge key={id} tone={tag.color} className="h-6 gap-1 ps-2 pe-1 type-tiny">
                {tag.name}
                {canEdit && (
                  <button type="button" className="flex size-4 items-center justify-center rounded-full opacity-70 hover:opacity-100 focus-visible:opacity-100" aria-label={`Take the tag ${tag.name} off`} onClick={() => void library.patchItem(item.id, { tag_ids: item.tag_ids.filter((tagId) => tagId !== id) })}>
                    <X className="size-3" />
                  </button>
                )}
              </Badge>
            );
          })}
          {item.tag_ids.length === 0 && !canEdit && <span className="type-small text-muted-foreground">None</span>}
          {canEdit && <TagPicker item={item} overview={overview} library={library} />}
        </div>
      </section>

      <section aria-labelledby="detail-folders" className="flex flex-col gap-2">
        <h3 id="detail-folders" className={sectionTitle}>
          Folders
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {item.folder_ids.map((id) => {
            const folder = folders.find((entry) => entry.id === id);
            if (!folder) return null;
            return (
              <Badge key={id} tone="neutral" className="h-6 gap-1 ps-2 pe-1 type-tiny">
                {folderPath(folders, id)}
                {canEdit && (
                  <button type="button" className="flex size-4 items-center justify-center rounded-full opacity-70 hover:opacity-100 focus-visible:opacity-100" aria-label={`Take it out of ${folder.name}`} onClick={() => void library.patchItem(item.id, { folder_ids: item.folder_ids.filter((folderId) => folderId !== id) })}>
                    <X className="size-3" />
                  </button>
                )}
              </Badge>
            );
          })}
          {item.folder_ids.length === 0 && !canEdit && <span className="type-small text-muted-foreground">None</span>}
          {canEdit && folders.length > 0 && (
            <Menu
              label="Folders"
              sections={[
                {
                  id: "folders",
                  items: folders.map((folder) => ({
                    id: folder.id,
                    label: folderPath(folders, folder.id),
                    checked: item.folder_ids.includes(folder.id),
                    keepOpen: true,
                    onSelect: () => void library.patchItem(item.id, { folder_ids: item.folder_ids.includes(folder.id) ? item.folder_ids.filter((id) => id !== folder.id) : [...item.folder_ids, folder.id] }),
                  })),
                },
              ]}
              trigger={
                <Button variant="quiet" className="h-6 min-h-6 px-2 type-tiny text-muted-foreground">
                  {item.folder_ids.length ? "Change" : "Add to a folder"}
                </Button>
              }
            />
          )}
        </div>
      </section>

      <NoteEditor item={item} canEdit={canEdit} library={library} />

      {paper.abstract && (
        <section aria-labelledby="detail-abstract" className="flex flex-col gap-2">
          <h3 id="detail-abstract" className={sectionTitle}>
            Abstract
          </h3>
          <Abstract text={paper.abstract} />
        </section>
      )}

      <Citation item={item} canEdit={canEdit} library={library} />

      <p className="type-tiny text-muted-foreground">
        Added <RelativeTime value={item.added_at} />
        {overview?.library.kind === "project" && item.added_by ? ` by ${item.added_by.full_name}` : ""}
        {own ? ". Its details were described in this library, not read from the indexes." : ""}
      </p>

      {editing && <EditDetails item={item} library={library} onClose={() => setEditing(false)} title={title} />}
    </div>
  );
}

/* Tags as checkable rows, and a new tag made and given at once. */
function TagPicker({ item, overview, library }: { item: LibraryItem; overview: LibraryOverview | null; library: LibraryState }) {
  const [creating, setCreating] = useState(false);
  const tags = overview?.tags ?? [];
  if (creating)
    return (
      <InlineCreate
        className="w-full"
        placeholder="New tag"
        submitLabel="Add tag"
        onCancel={() => setCreating(false)}
        onSubmit={async (name) => {
          setCreating(false);
          const existing = tags.find((tag) => tag.name.toLowerCase() === name.toLowerCase());
          const tag = existing ?? (await library.addTag(name, "blue"));
          if (tag && !item.tag_ids.includes(tag.id)) void library.patchItem(item.id, { tag_ids: [...item.tag_ids, tag.id] });
        }}
      />
    );
  return (
    <Menu
      label="Tags"
      sections={[
        ...(tags.length
          ? [
              {
                id: "tags",
                items: tags.map((tag) => ({
                  id: tag.id,
                  label: tag.name,
                  icon: <ColorDot color={tag.color} className="size-3" />,
                  checked: item.tag_ids.includes(tag.id),
                  keepOpen: true,
                  onSelect: () => void library.patchItem(item.id, { tag_ids: item.tag_ids.includes(tag.id) ? item.tag_ids.filter((id) => id !== tag.id) : [...item.tag_ids, tag.id] }),
                })),
              },
            ]
          : []),
        { id: "new", items: [{ id: "new", label: "New tag", icon: <Plus />, onSelect: () => setCreating(true) }] },
      ]}
      trigger={
        <Button variant="quiet" className="h-6 min-h-6 px-2 type-tiny text-muted-foreground">
          {item.tag_ids.length ? "Change" : "Add a tag"}
        </Button>
      }
    />
  );
}

/* The note: typeset as Markdown with TeX when read; written in a plain field with the typeset result under it, saved a moment after the last key and when the field is left. */
function NoteEditor({ item, canEdit, library }: { item: LibraryItem; canEdit: boolean; library: LibraryState }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.note ?? "");
  const [save, setSave] = useState<SaveState>("idle");
  const timer = useRef<number | null>(null);
  const saved = useRef(item.note ?? "");
  const field = useRef<HTMLDivElement>(null);

  const commit = async (text: string) => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    if (text === saved.current) return;
    setSave("saving");
    const ok = await library.patchItem(item.id, { note: text.trim() ? text : null }, "The note was not saved");
    if (ok) saved.current = text;
    setSave(ok ? "saved" : "error");
  };
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    if (editing) field.current?.querySelector("textarea")?.focus();
  }, [editing]);

  return (
    <section aria-labelledby="detail-note" className="flex flex-col gap-2">
      <div className="flex h-6 items-center justify-between gap-2">
        <h3 id="detail-note" className={sectionTitle}>
          Note
        </h3>
        <span className="flex items-center gap-1">
          {save !== "idle" && <SaveStatus state={save} compact onRetry={() => void commit(draft)} />}
          {canEdit && !editing && (
            <Button variant="quiet" className="h-6 min-h-6 px-2 type-tiny text-muted-foreground" onClick={() => setEditing(true)}>
              {item.note ? "Edit" : "Write a note"}
            </Button>
          )}
          {editing && (
            <Button
              variant="quiet"
              className="h-6 min-h-6 px-2 type-tiny"
              onClick={() => {
                void commit(draft);
                setEditing(false);
              }}
            >
              Done
            </Button>
          )}
        </span>
      </div>
      {editing ? (
        <div ref={field} className="flex flex-col gap-2">
          <Textarea
            aria-label="Note, in Markdown with TeX between dollar signs"
            minRows={4}
            maxRows={14}
            value={draft}
            maxLength={20000}
            placeholder={"What the paper proves, and how. $\\mathfrak{g}$, $$\\int_M \\omega$$, and lists work."}
            onChange={(event) => {
              const text = event.target.value;
              setDraft(text);
              setSave("unsaved");
              if (timer.current) window.clearTimeout(timer.current);
              timer.current = window.setTimeout(() => void commit(text), NOTE_SAVE_MS);
            }}
            onBlur={() => void commit(draft)}
            onKeyDown={(event) => {
              if (event.key === "Escape" || (event.key === "Enter" && (event.metaKey || event.ctrlKey))) {
                event.preventDefault();
                event.stopPropagation();
                void commit(draft);
                setEditing(false);
              }
            }}
          />
          {draft.trim() && (
            <div className="rounded-(--radius-card) border border-dashed border-line px-3 py-2" aria-label="The note as it reads">
              <Markdown source={draft} size="sm" anchors={false} idPrefix={`note-${item.id}-preview`} surface="panel" />
            </div>
          )}
        </div>
      ) : item.note ? (
        <div className="rounded-(--radius-card) border border-line bg-card px-3 py-2.5">
          <Markdown source={item.note} size="sm" anchors={false} idPrefix={`note-${item.id}`} surface="panel" />
        </div>
      ) : (
        <p className="type-small text-muted-foreground">{canEdit ? "Notes take Markdown, with mathematics between dollar signs." : "No note."}</p>
      )}
    </section>
  );
}

/* The abstract at six lines, with Show more when it is longer. */
function Abstract({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 700;
  return (
    <div>
      <div className={cn("type-small leading-relaxed text-[color-mix(in_oklch,var(--foreground)_86%,var(--muted-foreground))]", !open && long && "line-clamp-6")}>
        <MathText text={text} />
      </div>
      {long && (
        <button type="button" className="mt-1 rounded-(--radius-inset) type-small text-muted-foreground underline-offset-3 hover:text-foreground hover:underline" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}

/* The citation key (changed in place), the BibTeX entry exactly as an export writes it, and the plain reference. */
function Citation({ item, canEdit, library }: { item: LibraryItem; canEdit: boolean; library: LibraryState }) {
  /* The entry and what it was written from; while a newer one is written, the last one stays. */
  const [written, setBibtex] = useState<{ signature: string; status: "ready" | "error"; text: string }>({ signature: "", status: "ready", text: "" });
  const [renaming, setRenaming] = useState(false);
  const reference = plainReference(item.paper);
  const signature = `${item.id}:${item.cite_key}:${item.updated_at}:${item.paper.title}`;
  const bibtex = written.signature === signature || written.text ? written : { ...written, status: "loading" as const };
  useEffect(() => {
    let alive = true;
    exportLibrary(null, { format: "bibtex", item_ids: [item.id] })
      .catch(() => exportLibrary(null, { format: "bibtex", item_ids: [item.id] }))
      .then(
        (result) => alive && setBibtex({ signature, status: "ready", text: result.content.trim() }),
        (reason: unknown) => alive && setBibtex({ signature, status: "error", text: failureSentence(reason) }),
      );
    return () => {
      alive = false;
    };
    // The entry is written again when what it is written from changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  return (
    <section aria-labelledby="detail-cite" className="flex flex-col gap-2">
      <div className="flex h-6 items-center justify-between gap-2">
        <h3 id="detail-cite" className={sectionTitle}>
          Cite
        </h3>
      </div>
      <div className="flex min-h-8 items-center gap-2">
        <span className="type-small text-muted-foreground">Key</span>
        {renaming ? (
          <InlineCreate
            className="min-w-0 flex-1"
            placeholder="Citation key"
            initialValue={item.cite_key}
            submitLabel="Save key"
            onCancel={() => setRenaming(false)}
            onSubmit={(key) => {
              setRenaming(false);
              if (key !== item.cite_key) void library.patchItem(item.id, { cite_key: key }, "The key was not changed");
            }}
          />
        ) : (
          <>
            <code className="min-w-0 truncate rounded-(--radius-inset) bg-surface px-1.5 py-0.5 type-small [font-family:ui-monospace,monospace]">{item.cite_key}</code>
            <CopyButton text={item.cite_key} label="Copy the key" />
            {canEdit && (
              <Tooltip content="Change the key" labels>
                <Button variant="quiet" className="size-7 min-h-7 px-0" aria-label="Change the key" onClick={() => setRenaming(true)}>
                  <Pencil />
                </Button>
              </Tooltip>
            )}
          </>
        )}
      </div>
      {bibtex.status === "error" ? (
        <p className="type-small text-muted-foreground">The BibTeX entry could not be written. {bibtex.text}</p>
      ) : (
        <CodeSnippet code={bibtex.text} language="bibtex" title="BibTeX" lineNumbers={false} wrap loading={bibtex.status === "loading"} label="BibTeX entry" />
      )}
      <div className="rounded-(--radius-card) border border-line bg-card px-3 pt-1.5 pb-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="type-tiny font-medium text-muted-foreground">Reference</h4>
          <CopyButton text={reference} label="Copy reference" />
        </div>
        <p className="mt-1 type-small leading-relaxed wrap-anywhere">
          <MathText text={reference} />
        </p>
      </div>
    </section>
  );
}

/* The details of a paper someone in this library described: title, people (one per line), year, and venue. */
function EditDetails({ item, library, onClose, title }: { item: LibraryItem; library: LibraryState; onClose: () => void; title: string }) {
  const [draft, setDraft] = useState({ title: item.paper.title, authors: item.paper.authors.join("\n"), year: item.paper.year ? String(item.paper.year) : "", venue: item.paper.venue ?? "" });
  const [busy, setBusy] = useState(false);
  const year = draft.year.trim() ? Number(draft.year.trim()) : null;
  const yearBad = draft.year.trim() !== "" && (!Number.isInteger(year) || (year ?? 0) < 1000 || (year ?? 0) > new Date().getFullYear() + 2);
  const save = async () => {
    if (!draft.title.trim() || yearBad) return;
    setBusy(true);
    const ok = await library.editPaper(item.id, {
      title: draft.title.trim(),
      authors: draft.authors.split("\n").map((name) => name.trim()).filter(Boolean),
      year,
      venue: draft.venue.trim() || null,
    });
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="Edit details"
      size="md"
      dismissible={false}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={busy || !draft.title.trim() || yearBad}>
            Save details
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        aria-label={`Details of ${title}`}
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Field label="Title" description="Mathematics between dollar signs is typeset.">
          <Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
        </Field>
        <Field label="Authors" description="One per line, given names first.">
          <Textarea minRows={2} maxRows={8} value={draft.authors} onChange={(event) => setDraft({ ...draft, authors: event.target.value })} />
        </Field>
        <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3">
          <Field label="Year" error={yearBad ? "A year, such as 1918." : undefined} optional>
            <Input inputMode="numeric" value={draft.year} onChange={(event) => setDraft({ ...draft, year: event.target.value })} />
          </Field>
          <Field label="Journal or venue" optional>
            <Input value={draft.venue} onChange={(event) => setDraft({ ...draft, venue: event.target.value })} />
          </Field>
        </div>
      </form>
    </Dialog>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-3 p-4" role="status" aria-label="Loading the paper" aria-busy="true">
      <Skeleton className="h-5 w-11/12" />
      <Skeleton className="h-5 w-3/5" />
      <Skeleton className="mt-1 h-3 w-1/2" />
      <Skeleton className="h-3 w-2/5" />
      <div className="mt-4 flex gap-2">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-24" />
      </div>
      <Skeleton className="mt-4 h-24 w-full" />
    </div>
  );
}
