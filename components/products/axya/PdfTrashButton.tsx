"use client";

import { useState } from "react";
import { TrashButton } from "@thry/ui/buttons/ActionButtons";
import { useAxyaMe } from "@/lib/axya/Me";
import { useAxyaSidebarState } from "@/lib/axya/SidebarState";

/* The reader's Move to trash for the paper open in it, beside Save to library: the design system's animated trash, for the person who added the paper and the chat's owner (the server says so too). The paper leaves the reader and the assistant's reach at once, for everyone in the chat; the toast's Undo brings it back with its highlights. It is deleted for good only from the trash. */
export function PdfTrashButton({ chatId, doc }: { chatId: string; doc: any }) {
  const me = useAxyaMe().user;
  const { chats } = useAxyaSidebarState();
  const ownerId = chats.find((chat) => chat.id === chatId)?.ownerId ?? null;
  const [busy, setBusy] = useState(false);
  const ready = doc.status !== "uploading" && doc.status !== "upload-failed";
  if (!me || !ready || (doc.uploaderId !== me.id && ownerId !== me.id)) return null;
  return (
    <TrashButton
      size="sm"
      tone="neutral"
      disabled={busy}
      label={`Move ${doc.fileName} to the trash`}
      onClick={() => {
        setBusy(true);
      }}
    />
  );
}
