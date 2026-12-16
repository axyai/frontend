"use client";

import { useEffect, useRef, useState, type Ref, type RefObject } from "react";
import type { Editor, JSONContent } from "@tiptap/react";
import { BlockEditor, BlockEditorToolbar } from "@razzui/ui/content/BlockEditor";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { SaveStatus, type SaveState } from "@razzui/ui/feedback/SaveStatus";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { chatNote, saveChatNote } from "@/lib/axya/ChatNotes";

/* The Panels pane's Note tab: the kit's BlockEditor in the same two-row header as every panel (the document line with its save state, then the editor's fixed toolbar), above the A4 frame region, where the note scrolls on the panel. A proposal rather than a port: the product's Note tab is a "Coming soon" placeholder. The note is kept per chat for the session (lib/axya/ChatNotes.ts), saved a second after the last change, which SaveStatus reports; nothing reaches the database. A viewer's note reads and does not change. */
export function AxyaNotePanel({ frameRef, viewportRef, chatId = "c1", readOnly = false }: { frameRef?: Ref<HTMLDivElement>; viewportRef?: RefObject<HTMLDivElement | null>; chatId?: string; readOnly?: boolean }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [initial] = useState(() => chatNote(chatId));
  const [save, setSave] = useState<SaveState>(initial ? "saved" : "idle");
  const pending = useRef<JSONContent | null>(null);
  const [revision, setRevision] = useState(0);

  /* A second after the last change the note is kept, so leaving the tab never loses it. */
  useEffect(() => {
    if (revision === 0) return;
    const timer = window.setTimeout(() => {
      if (pending.current) saveChatNote(chatId, pending.current);
      pending.current = null;
      setSave("saved");
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [revision, chatId]);
  /* Whatever is unsaved when the panel goes is kept too. */
  useEffect(
    () => () => {
      if (pending.current) saveChatNote(chatId, pending.current);
    },
    [chatId],
  );

  return (
    <>
      <div className="flex shrink-0 flex-col" data-axya-document-row="" style={{ height: "calc(var(--control-height) * 2)" }}>
        <div className="flex h-(--control-height) min-w-0 items-center gap-3 px-3">
          <Clamp className="muted min-w-0 flex-1 type-tiny">{readOnly ? "Note, view only" : "Note"}</Clamp>
          {!readOnly && <SaveStatus state={save} />}
        </div>
        <div className="flex h-(--control-height) min-w-0 items-center px-1.5">{!readOnly && <BlockEditorToolbar editor={editor} />}</div>
      </div>
      <div ref={frameRef} className="relative min-h-0 flex-1" data-a4-frame="">
        <ScrollFade fade="none" viewportRef={viewportRef} className="h-full" innerClassName="px-1 py-3" surface="panel" role="region" aria-label="Note">
          <BlockEditor
            label="Note"
            defaultValue={initial}
            readOnly={readOnly}
            onEditor={setEditor}
            onChange={(doc) => {
              pending.current = doc;
              setSave("unsaved");
              setRevision((current) => current + 1);
            }}
          />
        </ScrollFade>
      </div>
    </>
  );
}
