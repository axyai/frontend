"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import { BlockEditor, BlockEditorToolbar } from "@razzui/ui/content/BlockEditor";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Skeleton } from "@/components/feedback/EmptyState";
import { PanelFoot, PanelSave, SaveNotices, ToolRow, ViewOnlyRow } from "@/components/products/axya/panels/PanelParts";
import { setPanelSelection } from "@/components/products/axya/panels/PanelSelection";
import { renderCaret, renderSelection } from "@/components/products/axya/panels/NoteCarets";
import { editPanel, openPanelDocument, type PanelDocument } from "@/lib/axya/panels/PanelStore";
import type { NoteContent } from "@/lib/axya/panels/PanelContent";
import { sharesNotes, useLive } from "@/lib/axya/live/LiveConnection";
import { useLiveNote, type LiveNote } from "@/lib/axya/live/LiveNote";
import { axyaMe } from "@/lib/axya/Me";

/* A note on the desk: the kit's BlockEditor (headings, lists, quotes, code, links, and real mathematics, `$x$` inline and `$$x$$` displayed, typeset by KaTeX as it is typed and edited in a formula field when pressed) under its formatting bar, at a comfortable measure in the middle of the pane. A selection in the note is what "Ask about this" sends with the panel.

When the chat owner's plan includes collaboration (lib/axya/live/LiveConnection.ts `sharesNotes`, the server's answer), the note is one shared document edited by everyone at once (lib/axya/live/LiveNote.ts): each person's caret and selection in their own hue with their name, edits made offline merged on reconnect, and the server saving it as versions by itself (the shared version rule). Otherwise every change goes to the panel's document (lib/axya/panels/PanelStore.ts), which keeps it and saves it, and the editor starts again from the stored note whenever it is replaced from outside (a restore, someone else's save). */
export function NoteDesk({ id, chatId, doc, editable }: { id: string; chatId: string; doc: PanelDocument; editable: boolean }) {
  const { snapshot } = useLive(chatId);
  const note = useLiveNote(sharesNotes(snapshot) ? chatId : null, id);
  const fellBack = useRef(false);
  /* The note stopped being shared (the plan changed) or could not open shared: it saves on its own again, from what the server saved. */
  const refused = note?.status === "refused";
  useEffect(() => {
    if (refused && !fellBack.current) {
      fellBack.current = true;
      void openPanelDocument(id, true);
    }
  }, [refused, id]);
  if (note && !refused) return <SharedNote id={id} note={note} doc={doc} editable={editable} />;
  /* Until the live connection first answers, the page cannot know which way the note saves, so it waits a moment rather than opening it the wrong way. */
  if (snapshot.state === "connecting") return <NoteSkeleton />;
  return <SavedNote id={id} doc={doc} editable={editable} />;
}

function NoteSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[68ch] flex-col gap-3 px-4 pt-[calc(var(--control-height)_+_24px)] @min-[560px]/desk:px-8" aria-hidden="true">
      <Skeleton className="h-7 w-2/5" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-3/5" />
    </div>
  );
}

/* Reports the note's selection for "Ask about this", formulas as their source. */
function useSelectionReport(id: string, editor: Editor | null) {
  useEffect(() => {
    if (!editor) return;
    const read = () => {
      const { from, to } = editor.state.selection;
      return from === to ? "" : editor.state.doc.textBetween(from, to, "\n", (node) => (node.type.name === "inlineMath" || node.type.name === "blockMath" ? `$${String(node.attrs.latex ?? "")}$` : ""));
    };
    return setPanelSelection(id, read);
  }, [editor, id]);
}

function SharedNote({ id, note, doc, editable }: { id: string; note: LiveNote; doc: PanelDocument; editable: boolean }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  useSelectionReport(id, editor);
  const writable = editable && note.canEdit;
  const generation = note.generation;
  /* The binding and the carets for this document; a refused change replaces the document, and the editor starts again on the new one. */
  const extensions = useMemo(
    () => [
      Collaboration.configure({ document: note.doc, field: "default" }),
      CollaborationCaret.configure({ provider: { awareness: note.awareness }, user: { name: axyaMe()?.name ?? "" }, render: renderCaret, selectionRender: renderSelection }),
    ],
    // A new generation is a new document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [note, generation],
  );
  const status = note.status === "offline" ? "Offline: changes merge when you reconnect" : note.status === "joining" ? "Opening" : "Saved";
  return (
    <div className="contents">
      {writable ? (
        <ToolRow
          label="Note tools"
          end={
            <span className="shrink-0 truncate type-tiny text-muted-foreground" role="status">
              {status}
            </span>
          }
        >
          <BlockEditorToolbar key={editor ? "ready" : "waiting"} editor={editor} />
        </ToolRow>
      ) : (
        <ViewOnlyRow />
      )}
      {note.refusal?.reason === "too_large" && (
        <div className="shrink-0 border-b border-b-line p-3">
          <Alert tone="warning" live="polite" title="That change was not kept">
            {note.refusal.message}
          </Alert>
        </div>
      )}
      <SaveNotices id={id} doc={doc} />
      <ScrollFade fade="none" className="min-h-0 flex-1" innerClassName="mx-auto w-full max-w-[68ch] px-4 pt-6 pb-16 @min-[560px]/desk:px-8" surface="panel" role="region" aria-label="Note">
        {note.status === "joining" ? (
          <div className="flex flex-col gap-3 pt-1" aria-hidden="true">
            <Skeleton className="h-7 w-2/5" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
          </div>
        ) : (
          <BlockEditor key={`${id}:shared:${generation}`} label="Note" readOnly={!writable} onEditor={setEditor} extensions={extensions} undoRedo={false} placeholder="Write, or press / for headings, lists, code, and formulas" />
        )}
      </ScrollFade>
    </div>
  );
}

function SavedNote({ id, doc, editable }: { id: string; doc: PanelDocument; editable: boolean }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const content = doc.content as NoteContent | null;
  /* The editor tidies a stored note as it opens it (attributes it fills in), which reads as a change; only a change after the person has typed, pressed, pasted, or dropped in the note is theirs to save, so opening a note never makes a version. */
  const touched = useRef<number | null>(null);
  const touch = () => {
    touched.current = doc.generation;
  };
  useSelectionReport(id, editor);
  if (!content) return null;
  return (
    <div className="contents" onKeyDownCapture={touch} onPointerDownCapture={touch} onPasteCapture={touch} onDropCapture={touch}>
      {editable ? (
        <ToolRow label="Note tools" end={<PanelSave id={id} doc={doc} />}>
          {/* Keyed on the editor, so the bar reads its state from the start rather than after the first change. */}
          <BlockEditorToolbar key={editor ? "ready" : "waiting"} editor={editor} />
        </ToolRow>
      ) : (
        <ViewOnlyRow />
      )}
      <SaveNotices id={id} doc={doc} />
      <ScrollFade fade="none" className="min-h-0 flex-1" innerClassName="mx-auto w-full max-w-[68ch] px-4 pt-6 pb-16 @min-[560px]/desk:px-8" surface="panel" role="region" aria-label="Note">
        <BlockEditor
          key={`${id}:${doc.generation}`}
          label="Note"
          defaultValue={content.doc}
          readOnly={!editable}
          onEditor={setEditor}
          placeholder="Write, or press / for headings, lists, code, and formulas"
          onChange={(next) => editable && touched.current === doc.generation && editPanel(id, { format: "axya.note", version: 1, doc: next })}
        />
      </ScrollFade>
      <PanelFoot eigennote />
    </div>
  );
}
