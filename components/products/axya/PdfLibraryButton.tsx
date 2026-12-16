"use client";

import { useEffect, useState } from "react";
import { Bookmark } from "@razzui/ui/icons";
import { BookmarkCheck } from "@/components/AxyaIcons";
import { Button } from "@razzui/ui/buttons/Button";
import { toast } from "@razzui/ui/feedback/Toast";
import { Field } from "@razzui/ui/inputs/Field";
import { Input } from "@razzui/ui/inputs/Input";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { Dialog } from "@razzui/ui/overlays/Modal";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { libraryForPdf, saveItem, saveOwnItem, type LibraryItem } from "@/lib/api/library";
import { rememberSaved } from "@/lib/axya/LibrarySaved";
import { failureSentence } from "@razzui/ui/lib/failure";
import { openEntry } from "@/lib/navigation";

/* The reader's quiet link to the library, beside Add a PDF: for the paper open in the reader, a filled bookmark when it is in the person's library (a press opens it there), else Save to library. A PDF brought in from arXiv or by its DOI is saved by that identifier, with the details the indexes give; a PDF the person uploaded is described in a short form (its title and authors start as the file names them in its own details, else the title starts as the file's name), and the saved paper opens this PDF in the reader. */

const ID = /^[0-9a-f-]{36}$/i;

type Known = { pdfId: string; item: LibraryItem | null; paperId: string | null; title: string; authors: string[]; fromFile: boolean };

export function PdfLibraryButton({ pdfId }: { pdfId: string | null | undefined }) {
  const [known, setKnown] = useState<Known | null>(null);
  const [busy, setBusy] = useState(false);
  const [describing, setDescribing] = useState(false);
  const ready = pdfId && ID.test(pdfId) ? pdfId : null;

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    libraryForPdf(ready, controller.signal).then(
      (answer) => setKnown({ pdfId: ready, item: answer.item, paperId: answer.paper_id, title: answer.suggestion.title, authors: answer.suggestion.authors ?? [], fromFile: answer.suggestion.from === "file" }),
      () => undefined,
    );
    return () => controller.abort();
  }, [ready]);

  const current = known && known.pdfId === ready ? known : null;
  if (!ready || !current) return null;

  if (current.item) {
    const item = current.item;
    return (
      <Tooltip content="In your library: open it there" labels>
        <Button icon variant="quiet" className="size-8 min-h-8 shrink-0" onClick={() => openEntry("axya-library", item.id)}>
          <BookmarkCheck />
        </Button>
      </Tooltip>
    );
  }

  const saved = (item: LibraryItem) => {
    rememberSaved(item);
    setKnown({ ...current, item });
    toast({ title: "Saved to your library", description: "The library opens this PDF in the reader.", tone: "success", action: { label: "Open", onClick: () => openEntry("axya-library", item.id) } });
  };

  const save = async () => {
    if (!current.paperId) {
      setDescribing(true);
      return;
    }
    setBusy(true);
    try {
      saved((await saveItem(current.paperId)).item);
    } catch (reason) {
      toast({ title: "The paper was not saved", description: failureSentence(reason), tone: "failure" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Tooltip content="Save to library" labels>
        <Button icon variant="quiet" className="size-8 min-h-8 shrink-0" disabled={busy} onClick={save}>
          <Bookmark />
        </Button>
      </Tooltip>
      {describing && <DescribeDialog pdfId={ready} initialTitle={current.title} initialAuthors={current.authors} fromFile={current.fromFile} onClose={() => setDescribing(false)} onSaved={saved} />}
    </>
  );
}

/* A paper uploaded without a DOI or arXiv id: its title, people, and year, typed. */
function DescribeDialog({ pdfId, initialTitle, initialAuthors, fromFile, onClose, onSaved }: { pdfId: string; initialTitle: string; initialAuthors: string[]; fromFile: boolean; onClose: () => void; onSaved: (item: LibraryItem) => void }) {
  const [title, setTitle] = useState(initialTitle);
  const [authors, setAuthors] = useState(initialAuthors.join("\n"));
  const [year, setYear] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const yearNumber = year.trim() ? Number(year.trim()) : undefined;
  const yearBad = year.trim() !== "" && (!Number.isInteger(yearNumber) || (yearNumber ?? 0) < 1000);
  const submit = async () => {
    if (!title.trim() || yearBad || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { item } = await saveOwnItem({ title: title.trim(), authors: authors.split("\n").map((name) => name.trim()).filter(Boolean), year: yearNumber, pdf_id: pdfId });
      onSaved(item);
      onClose();
    } catch (reason) {
      setError(failureSentence(reason));
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="Save this PDF to your library"
      description={fromFile ? "It has no DOI or arXiv id. The title and authors below are the ones the file gives itself; check them before saving. Mathematics between dollar signs is typeset." : "It has no DOI or arXiv id, so say what it is. Mathematics between dollar signs is typeset."}
      size="md"
      dismissible={false}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit} disabled={busy || !title.trim() || yearBad}>
            Save to library
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field label="Title" error={error ?? undefined}>
          <Input value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Authors" description="One per line, given names first." optional>
          <Textarea minRows={2} maxRows={6} value={authors} onChange={(event) => setAuthors(event.target.value)} />
        </Field>
        <Field label="Year" error={yearBad ? "A year, such as 1918." : undefined} optional>
          <Input inputMode="numeric" className="w-32" value={year} onChange={(event) => setYear(event.target.value)} />
        </Field>
      </form>
    </Dialog>
  );
}
