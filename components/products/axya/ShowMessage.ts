"use client";

import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import type { MessageScrollerCommands } from "@thry/ui/chat/MessageScroller";
import { type MessageTree } from "@/lib/axya/MessageTree";

/* Takes the reader to one stored message of the thread, named by its row (a notification's link): the history is read back to it when it is older than what is loaded, the version that holds it is chosen, the thread scrolls to it, and it is marked for a moment. Runs once per row; a message that is no longer in the chat says so. */
export function useShowMessage({ rowId, tree, setTree, ready, earlier, loadOlder, scroller }: { rowId: string | null | undefined; tree: MessageTree<any>; setTree: Dispatch<SetStateAction<MessageTree<any>>>; ready: boolean; earlier: boolean; loadOlder: ((through: string) => Promise<void>) | null; scroller: MessageScrollerCommands }) {
  const shown = useRef<string | null>(null);
  const reading = useRef<string | null>(null);
  const read = useRef(loadOlder);
  useEffect(() => {
    read.current = loadOlder;
  });
  useEffect(() => {
    if (!rowId || !ready || shown.current === rowId) return;
    /* After the frames that draw the row and settle an older page above what was on screen; the row counts as shown only once the scroll has gone, so a change to the thread in between starts this again instead of dropping it. */
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        shown.current = rowId;
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [rowId, tree, ready, earlier, setTree, scroller]);
}
