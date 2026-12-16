"use client";

import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import type { MessageScrollerCommands } from "@razzui/ui/chat/MessageScroller";
import { toast } from "@razzui/ui/feedback/Toast";
import type { ChatMessage } from "@/components/products/axya/ChatPanel";
import { nodeOfRow } from "@/lib/axya/live/ThreadFeed";
import { reveal } from "@/lib/axya/MessageJump";
import { slotOf, type MessageTree } from "@/lib/axya/MessageTree";

/* Takes the reader to one stored message of the thread, named by its row (a notification's link): the history is read back to it when it is older than what is loaded, the version that holds it is chosen, the thread scrolls to it, and it is marked for a moment. Runs once per row; a message that is no longer in the chat says so. */
export function useShowMessage({ rowId, tree, setTree, ready, earlier, loadOlder, scroller }: { rowId: string | null | undefined; tree: MessageTree<ChatMessage>; setTree: Dispatch<SetStateAction<MessageTree<ChatMessage>>>; ready: boolean; earlier: boolean; loadOlder: ((through: string) => Promise<void>) | null; scroller: MessageScrollerCommands }) {
  const shown = useRef<string | null>(null);
  const reading = useRef<string | null>(null);
  const read = useRef(loadOlder);
  useEffect(() => {
    read.current = loadOlder;
  });
  useEffect(() => {
    if (!rowId || !ready || shown.current === rowId) return;
    const node = nodeOfRow(tree, rowId);
    if (!node) {
      if (reading.current === rowId) return;
      if (earlier && read.current) {
        reading.current = rowId;
        read.current(rowId).then(
          () => {
            reading.current = null;
          },
          () => {
            reading.current = null;
            shown.current = rowId;
            toast({ title: "Could not go to that message", description: "The earlier part of this chat could not be read.", tone: "failure" });
          },
        );
        return;
      }
      shown.current = rowId;
      toast({ title: "That message is no longer in this chat" });
      return;
    }
    const revealed = reveal(tree, node);
    if (revealed !== tree) {
      setTree(revealed);
      return;
    }
    const slot = slotOf(tree, node);
    /* After the frames that draw the row and settle an older page above what was on screen; the row counts as shown only once the scroll has gone, so a change to the thread in between starts this again instead of dropping it. */
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (!scroller.scrollToMessage(slot)) return;
        shown.current = rowId;
        scroller.markMessage(slot);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [rowId, tree, ready, earlier, setTree, scroller]);
}
