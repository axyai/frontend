"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, MessageSquare } from "@razzui/ui/icons";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { MathText, plainMath } from "@razzui/ui/content/Math";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Skeleton } from "@/components/feedback/EmptyState";
import { RadioGroup } from "@razzui/ui/inputs/RadioGroup";
import { SearchField } from "@razzui/ui/navigation/SearchResults";
import { Dialog } from "@razzui/ui/overlays/Modal";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { errorMessage } from "@/lib/api/http";
import { paperImportOf, type PaperRow } from "@/lib/api/papers";
import { fetchArxivPdf, fetchDoiPdf } from "@/lib/api/pdfs";
import { zoteroPdfToChat } from "@/lib/api/connections";
import { deleteAxyaChat, startAxyaChat, useAxyaSidebarState } from "@/lib/axya/SidebarState";
import { openEntry } from "@/lib/navigation";

/* Add to chat: choose one of your chats or a new one, then the paper is brought in through the routes that already do it (POST /arxiv/fetch for a paper on arXiv, POST /doi/fetch for one with a DOI and a free copy), which download the PDF and attach it to the chat. A saved paper with a PDF in the person's Zotero (`zotero`, the library item's id) brings that copy in instead, their own, whatever the publisher allows. While it runs the dialog says what is happening and cannot be dismissed by a stray click; when it is done it offers to open the chat; when the server refuses, its own sentence is shown with Try again. A new chat made for a paper that then could not be brought in is removed again when the dialog closes, so no empty chat is left behind. A paper with neither an arXiv id nor a known free copy is not offered the routes at all: the dialog says so plainly and links to where it is published. */

const NEW = "__new__";

type Phase = { kind: "choose" } | { kind: "working"; chatTitle: string } | { kind: "done"; chatId: string; chatTitle: string } | { kind: "failed"; message: string };

export function PaperAddToChat({ paper, zotero = null, onClose }: { paper: PaperRow | null; zotero?: { itemId: string } | null; onClose: () => void }) {
  /* The dialog keeps the last paper while it plays its exit. A new paper mounts a fresh dialog (its choices start over), and that dialog mounts closed and opens a frame later, so it plays its entrance rather than appearing already open. */
  const [shown, setShown] = useState<{ paper: PaperRow | null; zotero: { itemId: string } | null }>({ paper, zotero });
  if (paper && paper !== shown.paper) setShown({ paper, zotero });
  const [opened, setOpened] = useState<string | null>(null);
  const id = paper?.id ?? null;
  useEffect(() => {
    if (id === null) {
      setOpened(null);
      return;
    }
    const frame = requestAnimationFrame(() => setOpened(id));
    return () => cancelAnimationFrame(frame);
  }, [id]);
  return <AddDialog key={shown.paper?.id ?? "none"} open={paper !== null && opened === paper.id} paper={shown.paper} zotero={shown.zotero} onClose={onClose} />;
}

function AddDialog({ open, paper, zotero, onClose }: { open: boolean; paper: PaperRow | null; zotero: { itemId: string } | null; onClose: () => void }) {
  const { chats, status } = useAxyaSidebarState();
  const [target, setTarget] = useState<string>(NEW);
  const [filter, setFilter] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "choose" });
  /* A chat this dialog made for the paper; removed on close unless the paper reached it. */
  const madeChat = useRef<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  if (!paper) return null;
  const route: ReturnType<typeof paperImportOf> | { kind: "zotero"; itemId: string } = zotero ? { kind: "zotero", itemId: zotero.itemId } : paperImportOf(paper);
  const title = plainMath(paper.title);
  const active = chats.filter((chat) => !chat.archived);
  const term = filter.trim().toLowerCase();
  const listed = term ? active.filter((chat) => chat.label.toLowerCase().includes(term)) : active;
  const working = phase.kind === "working";

  const close = () => {
    if (working) return;
    if (madeChat.current && phase.kind !== "done") deleteAxyaChat(madeChat.current);
    madeChat.current = null;
    onClose();
  };

  const bring = async () => {
    if (route.kind === "none") return;
    const existing = active.find((chat) => chat.id === target);
    const chatTitle = existing?.label ?? title.slice(0, 200);
    setPhase({ kind: "working", chatTitle });
    try {
      let chatId = existing?.id ?? madeChat.current;
      if (!chatId) {
        chatId = (await startAxyaChat(chatTitle)).id;
        madeChat.current = chatId;
      }
      if (route.kind === "zotero") await zoteroPdfToChat(route.itemId, chatId);
      else if (route.kind === "arxiv") await fetchArxivPdf(chatId, route.id);
      else await fetchDoiPdf(chatId, route.doi);
      /* A chat made on an earlier try, before the person chose another, is not left behind empty. */
      if (madeChat.current && madeChat.current !== chatId) deleteAxyaChat(madeChat.current);
      madeChat.current = null;
      if (alive.current) setPhase({ kind: "done", chatId, chatTitle });
    } catch (reason) {
      if (alive.current) setPhase({ kind: "failed", message: errorMessage(reason, "The paper could not be brought in. Try again.") });
    }
  };

  const where = route.kind === "zotero" ? "Zotero" : route.kind === "arxiv" ? "arXiv" : "its open-access copy";
  const footer =
    route.kind === "none" ? (
      <>
        <Button onClick={close}>Close</Button>
        {paper.url && (
          <a href={paper.url} target="_blank" rel="noopener noreferrer" className="button inline-flex h-(--control-height) min-h-(--control-height) shrink-0 items-center justify-center gap-2 whitespace-nowrap px-3 no-underline [&>svg]:size-4" data-control="button" data-variant="primary">
            <ExternalLink aria-hidden="true" />
            Open where it is published
          </a>
        )}
      </>
    ) : phase.kind === "done" ? (
      <>
        <Button onClick={close}>Close</Button>
        <Button
          variant="primary"
          onClick={() => {
            const id = phase.chatId;
            madeChat.current = null;
            onClose();
            openEntry("axya-chat", id);
          }}
        >
          <MessageSquare />
          Open chat
        </Button>
      </>
    ) : (
      <>
        <Button onClick={close} disabled={working}>
          Cancel
        </Button>
        <BusyButton variant="primary" state={working ? "busy" : "idle"} busyLabel="Adding" onClick={() => void bring()} disabled={status === "loading" && target !== NEW}>
          {phase.kind === "failed" ? "Try again" : "Add to chat"}
        </BusyButton>
      </>
    );

  return (
    <Dialog open={open} onClose={close} title="Add to chat" description={<Clamp lines={2}>{<MathText text={paper.title} />}</Clamp>} size="md" dismissible={!working} footer={footer}>
      {route.kind === "none" ? (
        <p className="type-small leading-relaxed">
          No index has a free copy of this paper. Download the PDF from its publisher and upload it to a chat.
        </p>
      ) : phase.kind === "done" ? (
        <Alert tone="success" title={`Added to “${phase.chatTitle}”`}>
          The PDF is attached to the chat. Axya reads its text in the background, so the first answers about it may take a moment.
        </Alert>
      ) : working ? (
        <div className="flex flex-col gap-1.5 py-2" role="status">
          <p className="type-small font-medium">Bringing the paper in from {where}</p>
          <p className="type-small text-muted-foreground">
            Downloading the PDF and adding it to “{phase.chatTitle}”. This usually takes a few seconds.
          </p>
        </div>
      ) : (
        <div className="flex min-h-0 flex-col gap-3">
          {phase.kind === "failed" && (
            <Alert tone="failure" title="The paper was not added">
              {phase.message}
            </Alert>
          )}
          {active.length > 7 && <SearchField value={filter} onChange={setFilter} label="Find a chat" placeholder="Find a chat" />}
          {status === "loading" ? (
            <div className="flex flex-col gap-2" role="status" aria-label="Loading your chats" aria-busy="true">
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} className="h-9 w-full" />
              ))}
            </div>
          ) : (
            /* Room around the options for their focus rings; a long list scrolls inside the dialog. */
            <div className="-mx-1.5 max-h-[min(332px,45dvh)] overflow-y-auto px-1.5 py-1">
              <RadioGroup
                label="Chat to add the paper to"
                value={target}
                onChange={(value) => {
                  setTarget(value);
                  if (phase.kind === "failed") setPhase({ kind: "choose" });
                }}
                options={[
                  {
                    value: NEW,
                    label: "New chat",
                    description: "Named after the paper",
                  },
                  ...listed.map((chat) => ({
                    value: chat.id,
                    label: <Clamp>{chat.label}</Clamp>,
                    description: chat.updatedAt ? (
                      <span>
                        Last message <RelativeTime value={chat.updatedAt} absoluteAfterDays={30} details={false} />
                      </span>
                    ) : undefined,
                  })),
                ]}
              />
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
