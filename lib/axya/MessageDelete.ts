"use client";

import { toast } from "@razzui/ui/feedback/Toast";
import type { ChatMessage } from "@/components/products/axya/ChatPanel";
import { deleteMessageRow, restoreMessageRow } from "@/lib/api/messages";
import type { ThreadChange } from "@/lib/axya/live/ThreadFeed";
import { failureSentence } from "@razzui/ui/lib/failure";

/* Deletes a message from a chat at once, for everyone in it, with Undo in its toast. `rows` is everything that goes (a question takes every version of its reply), the message itself last; `apply` changes this page's thread without waiting for the live connection to say so. The server keeps what was deleted for 30 days, so Undo puts back exactly what left; a refusal puts it back at once with the server's sentence. */
export function deleteMessage(message: ChatMessage, rows: readonly ChatMessage[], apply: (change: ThreadChange) => void) {
  const rowId = message.rowId;
  if (!rowId) return;
  const putBack = () => apply({ kind: "restored", messages: [...rows] });
  for (const row of rows) if (row.rowId) apply({ kind: "deleted", rowId: row.rowId });
  deleteMessageRow(rowId).then(
    () =>
      toast({
        title: rows.length > 1 ? "Question and reply deleted" : "Message deleted",
        action: {
          label: "Undo",
          onClick: () =>
            void restoreMessageRow(rowId).then(putBack, (error: unknown) => toast({ title: "Could not put the message back", description: failureSentence(error), tone: "failure" })),
        },
      }),
    (error: unknown) => {
      putBack();
      toast({ title: "Could not delete the message", description: failureSentence(error), tone: "failure" });
    },
  );
}
