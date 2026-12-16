"use client";

import { useEffect, useState } from "react";
import { Button } from "@razzui/ui/buttons/Button";
import { StarButton } from "@razzui/ui/buttons/ActionButtons";
import { ErrorPage } from "@razzui/ui/special/ErrorPage";
import { EmptyState } from "@/components/feedback/EmptyState";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { getChatRow } from "@/lib/api/chats";
import { navigateAxya, setAxyaChatStarred, useAxyaSidebarState } from "@/lib/axya/SidebarState";
import { starShown } from "@/lib/axya/StarShown";
import { openEntry } from "@/lib/navigation";

/* What a person sees when the chat they have open goes away while they read it: its owner moved it to the trash (or its project), it was deleted with an account, or their access was removed. The live connection says so once and closes, so the page asks again quietly every 15 seconds while it is in view: when the chat answers again (its owner restored it), the page says so and offers to open it. */

const CHECK_EVERY_MS = 15_000;

export function ChatGone({ chatId, denied, owner }: { chatId: string; denied: boolean; owner: boolean }) {
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (denied || restored) return;
    let stopped = false;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      getChatRow(chatId).then(
        () => {
          if (!stopped) setRestored(true);
        },
        () => undefined,
      );
    };
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [chatId, denied, restored]);

  if (restored)
    return (
      <div className="flex h-full items-center justify-center px-4">
        <EmptyState
          icon={<AnimatedIcon name="undo" size={22} />}
          title="This chat is back"
          description="It was restored from the trash with its messages, papers, and panels."
          action={
            <span className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" onClick={() => window.location.reload()}>
                Open it
              </Button>
              <Button variant="quiet" onClick={() => navigateAxya("chats")}>
                Back to chats
              </Button>
            </span>
          }
        />
      </div>
    );
  return (
    <ErrorPage
      status={404}
      title={denied ? "You no longer have access to this chat" : "This chat is gone"}
      description={
        denied
          ? "Ask its owner to add you again."
          : owner
            ? "It is in the trash for 30 days, with its messages, papers, and panels."
            : "Its owner moved it to the trash, or deleted it."
      }
      actions={
        <>
          {owner && !denied && (
            <Button variant="primary" onClick={() => openEntry("axya-trash")}>
              Open the trash
            </Button>
          )}
          <Button variant={owner && !denied ? "quiet" : "primary"} onClick={() => navigateAxya("chats")}>
            Back to chats
          </Button>
        </>
      }
    />
  );
}

/* The reader's own star on the chat they have open, beside its title: the design system's animated star, kept on the server. A chat the sidebar does not list (a project chat the reader is not in) shows what the server said of it (`initial`, which arrives after the page has moved to the chat), then what the reader pressed here; the press is remembered for that chat only, so moving to another chat never carries it over. */
export function ChatStar({ chatId, title, initial = false }: { chatId: string; title: string; initial?: boolean }) {
  const { chats } = useAxyaSidebarState();
  const listed = chats.find((chat) => chat.id === chatId);
  const [pressedHere, setPressedHere] = useState<{ chatId: string; starred: boolean } | null>(null);
  const pressed = starShown(listed ? !!listed.starred : null, pressedHere, chatId, initial);
  return (
    <StarButton
      size="sm"
      pressed={pressed}
      onPressedChange={(next) => {
        if (!listed) setPressedHere({ chatId, starred: next });
        setAxyaChatStarred(chatId, next);
      }}
      label={pressed ? `Unstar ${title}` : `Star ${title}`}
    />
  );
}
