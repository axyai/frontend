"use client";

import { DEFAULT_SHELL_VARIANT } from "@/lib/axya/ShellStyle";
import { useEffect, useRef, useState } from "react";
import { Archive, ArchiveRestore, FolderPlus, MessageSquare, Plus, Settings, Smile, Star, Trash2 } from "@razzui/ui/icons";
import { TrashButton } from "@razzui/ui/buttons/ActionButtons";
import { BusyButton, type BusyState } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { plainMath } from "@razzui/ui/content/Math";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Badge } from "@razzui/ui/feedback/Badge";
import { LoadingBar } from "@razzui/ui/feedback/LoadingBar";
import { toast } from "@razzui/ui/feedback/Toast";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { ManageLabelsDialog, labelSection, useItemLabels, useLabels } from "@razzui/ui/lists/Labels";
import { ResourceList, type ResourceFilters, type ResourceShow, type ResourceSort } from "@/components/lists/ResourceList";
import { Menu, type MenuSection } from "@razzui/ui/overlays/Menu";
import { EmojiPickerDialog, ItemIcon } from "@razzui/ui/pickers/EmojiPicker";
import { ChatSettingsDialog } from "@/components/products/axya/ChatSettings";
import { ArtifactGlyphs } from "@/components/products/axya/ArtifactGlyphs";
import { ListPageHeader, listPageFrame } from "@/components/products/axya/ListPage";
import { AxyaShell, useAxyaReadState, type AxyaReadState, type AxyaShellSession } from "@/components/products/axya/Shell";
import {
  canDeleteAxyaChat,
  loadMoreAxyaChats,
  navigateAxya,
  retryAxyaSidebar,
  selectAxyaChat,
  setAxyaChatStarred,
  trashAxyaChat,
  trashAxyaChats,
  updateAxyaChat,
  useAxyaSidebarState,
  type AxyaChat,
} from "@/lib/axya/SidebarState";
import { UNREACHABLE } from "@razzui/ui/lib/failure";
import type { ShellVariant } from "@razzui/ui/lib/workspace";

/* Chats: every conversation of the reader's, as the shared ResourceList in its list layout, built like the other list pages (ListPage.tsx). The header has the title, one line about stars, and the count ("37 of 48 · 11 archived"); New chat sits in the shell's top bar and goes to Home, which starts a chat with its first message. The toolbar has the search (over titles, as they are typed), Filter (Show all or starred chats, Sort by starred first, most recent, or title), the Archived switch (which lists the archived chats instead), and Select. A row is the title, the project it belongs to on the line under it, the reader's own star, when it was last active, and the row's menu (also on a right-click): Open chat, Star, Select, Rename, Archive or Unarchive, and Move to trash for the chats the reader owns, which goes at once with Undo in the toast. Selecting offers Select all, Archive or Unarchive, Add to project, and Move to trash (only the chats the reader owns). The chats are the database's, through the sidebar store: the list takes the store's read state and Retry, a re-read shows the loading bar, and every write shows at once and is put back with the server's sentence when refused. `state` forces the loading or error look. */

export type AxyaChatsPageProps = {
  variant?: ShellVariant;
  signedIn?: boolean;
  state?: AxyaReadState;
};

/* The signed-in sample account; its labels are private to it and never stored on the chats. */
const axyaAccountOwner = "chris@axya.ai";

type ChatItem = AxyaChat & { title: string };

const plural = (count: number, one: string, other: string) => `${count} ${count === 1 ? one : other}`;

const shows: ResourceShow<ChatItem>[] = [
  { value: "all", label: "All chats" },
  { value: "starred", label: "Starred", icon: <Star />, test: (chat) => !!chat.starred },
];
/* The store keeps the most recent first; starred first keeps that order within the starred and the rest. */
const sorts: ResourceSort<ChatItem>[] = [
  { value: "starred", label: "Starred first", compare: (a, b) => Number(!!b.starred) - Number(!!a.starred) },
  { value: "recent", label: "Most recent" },
  { value: "title", label: "Title", compare: (a, b) => plainMath(a.title).localeCompare(plainMath(b.title)) },
];

export function AxyaChatsPage({ variant = DEFAULT_SHELL_VARIANT, signedIn = true, state }: AxyaChatsPageProps) {
  return (
    <AxyaShell
      active="chats"
      variant={variant}
      signedIn={signedIn}
      actions={(session) => (
        <Button variant="primary" onClick={() => session.requireSignIn("to start a chat") && navigateAxya("new")}>
          <Plus />
          New chat
        </Button>
      )}
    >
      {(session) => <ChatsContent session={session} forced={state} />}
    </AxyaShell>
  );
}

function ChatsContent({ session, forced }: { session: AxyaShellSession; forced?: AxyaReadState }) {
  const { chats, projects, status, error, refreshing, nextOffset, live } = useAxyaSidebarState();
  const read = useAxyaReadState(forced, status, retryAxyaSidebar);
  const owner = session.signedIn ? axyaAccountOwner : null;
  const labels = useLabels("axya", owner);
  const itemLabels = useItemLabels("axya", owner);
  const [labelsDialog, setLabelsDialog] = useState<"create" | "manage" | null>(null);
  const [filters, setFilters] = useState<ResourceFilters>({ query: "", show: "all", sort: "starred", label: null });
  const [showArchived, setShowArchived] = useState(false);
  const [iconFor, setIconFor] = useState<string | null>(null);
  const [settingsFor, setSettingsFor] = useState<string | null>(null);

  const all: ChatItem[] = chats.map((chat) => ({ ...chat, title: chat.label }));
  const active = all.filter((chat) => !chat.archived);
  const archived = all.filter((chat) => chat.archived);
  const items = showArchived ? archived : active;
  /* The header's count follows the same search and Show the list applies. */
  const term = filters.query.trim().toLowerCase();
  const show = shows.find((entry) => entry.value === filters.show);
  const shown = items.filter((chat) => (!show?.test || show.test(chat)) && (!term || chat.title.toLowerCase().includes(term))).length;
  const projectTitle = (id?: string) => projects.find((project) => project.id === id)?.title;

  /* Load more: the next page joins the list, focus moves to its first row, and a polite line says how many came. */
  const [more, setMore] = useState<BusyState>("idle");
  const [announcement, setAnnouncement] = useState("");
  const focusAfter = useRef<string | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = focusAfter.current;
    if (!id) return;
    const target = frame.current?.querySelector<HTMLElement>(`[data-resource-title="${CSS.escape(id)}"]`);
    if (!target) return;
    focusAfter.current = null;
    target.focus();
  });
  /* A failed load shows Not loaded for a moment, then Load more again; the wait ends with the page. */
  useEffect(() => {
    if (more !== "error") return;
    const timer = window.setTimeout(() => setMore("idle"), 2000);
    return () => window.clearTimeout(timer);
  }, [more]);
  const loadMore = () => {
    setMore("busy");
    loadMoreAxyaChats().then(
      (arrived) => {
        setMore("idle");
        const listed = arrived.filter((chat) => Boolean(chat.archived) === showArchived);
        focusAfter.current = listed[0]?.id ?? null;
        setAnnouncement(`${plural(listed.length, "more chat", "more chats")} loaded.`);
      },
      (failure: unknown) => {
        setMore("error");
        toast({ title: "Could not load more chats", description: failure instanceof Error ? failure.message : undefined, tone: "failure" });
      },
    );
  };

  const guard = (reason: string, action: () => void) => {
    if (session.requireSignIn(reason)) action();
  };
  const open = (chat: AxyaChat) => {
    selectAxyaChat(chat.id);
    if (live) navigateAxya("chat", chat.id);
    else navigateAxya("chat");
  };
  const newChat = () => guard("to start a chat", () => navigateAxya("new"));
  const setArchived = (list: ChatItem[], next: boolean) => guard(next ? "to archive chats" : "to unarchive chats", () => list.forEach((chat) => updateAxyaChat(chat.id, { archived: next })));
  /* A chat goes to the trash at once (its owner only), and the toast's Undo brings it back. */
  const trash = (list: ChatItem[]) => {
    const ids = list.filter((chat) => !live || canDeleteAxyaChat(chat)).map((chat) => chat.id);
    if (ids.length === 0) return;
    guard(ids.length > 1 ? "to move chats to the trash" : "to move a chat to the trash", () => {
      if (ids.length === 1 || !live) ids.forEach((id) => trashAxyaChat(id));
      else trashAxyaChats(ids);
    });
  };

  const sections = (chat: ChatItem): MenuSection[] => [
    {
      id: "edit",
      items: [
        ...(live
          ? []
          : [
              { id: "icon", label: chat.icon ? "Change icon" : "Add icon", icon: <Smile />, onSelect: () => guard("to change a chat icon", () => setIconFor(chat.id)) },
              { id: "settings", label: "Chat settings", icon: <Settings />, onSelect: () => guard("to change chat settings", () => setSettingsFor(chat.id)) },
            ]),
        { id: "archive", label: chat.archived ? "Unarchive" : "Archive", icon: chat.archived ? <ArchiveRestore /> : <Archive />, onSelect: () => setArchived([chat], !chat.archived) },
      ],
    },
    ...(live
      ? []
      : [
          labelSection({
            namespace: "axya",
            owner,
            labels,
            value: itemLabels.of(chat.id),
            onChange: (next) => itemLabels.set(chat.id, next),
            onManage: setLabelsDialog,
            onSignIn: () => session.requireSignIn("to use your labels"),
          }),
        ]),
    ...(live && !canDeleteAxyaChat(chat)
      ? []
      : [{ id: "danger", items: [{ id: "trash", label: "Move to trash", icon: <Trash2 />, destructive: true, onSelect: () => trash([chat]) }] }]),
  ];

  const byId = new Map(all.map((chat) => [chat.id, chat]));

  return (
    <>
      <ScrollFade className="h-full" surface="background">
        <div ref={frame} className={listPageFrame} aria-busy={refreshing || undefined}>
          <LoadingBar active={refreshing} label="Refreshing chats" />
          <ListPageHeader title="Chats" description="Starred chats stay at the top of the sidebar." />
          <ResourceList<ChatItem>
            className="mt-6"
            count={all.length > 0 ? (showArchived ? `${shown} of ${archived.length} archived` : `${shown} of ${active.length}`) : undefined}
            items={items}
            label="Chats"
            noun={{ one: "chat", other: "chats" }}
            state={read.state}
            onRetry={read.retry}
            errorDescription={read.forced ? UNREACHABLE : (error ?? UNREACHABLE)}
            defaultView="list"
            viewToggle={false}
            filters={filters}
            onFiltersChange={setFilters}
            shows={shows}
            sorts={sorts}
            labels={live ? undefined : { all: labels, idsOf: (chat) => itemLabels.of(chat.id) }}
            onManageLabels={live ? undefined : () => setLabelsDialog("manage")}
            renderIcon={live ? undefined : (chat) => <ItemIcon emoji={chat.icon} className="size-5" />}
            renderDescription={(chat) => (projectTitle(chat.projectId) ? `In ${projectTitle(chat.projectId)}` : undefined)}
            renderMeta={(chat) => chat.archived && <Badge>Archived</Badge>}
            /* What the chat holds (its papers, panels, and recordings), as glyphs between the title and the date. */
            renderBadges={(chat) => <ArtifactGlyphs artifacts={chat.artifacts} />}
            renderAside={(chat) => (chat.updatedAt ? <RelativeTime value={chat.updatedAt} absoluteAfterDays={7} /> : "Just now")}
            itemClassName={(chat) => (chat.archived ? "project-row-archived" : undefined)}
            onOpen={open}
            openLabel="Open chat"
            onRename={(chat, title) => updateAxyaChat(chat.id, { label: title })}
            renameLabel="Chat title"
            guard={(action) => session.requireSignIn(action === "rename" ? "to rename a chat" : action === "favorite" ? "to star a chat" : "to move a chat to the trash")}
            favorite={{
              is: (chat) => !!chat.starred,
              set: (list, next) => list.forEach((chat) => setAxyaChatStarred(chat.id, next)),
              addLabel: "Star",
              removeLabel: "Unstar",
              buttonLabel: (chat, on) => `${on ? "Unstar" : "Star"} ${plainMath(chat.title)}`,
            }}
            sections={sections}
            bulkActions={[
              showArchived
                ? { id: "unarchive", label: "Unarchive", icon: <ArchiveRestore />, onRun: (list) => setArchived(list, false) }
                : { id: "archive", label: "Archive", icon: <Archive />, onRun: (list) => setArchived(list, true) },
            ]}
            renderBulk={(list) => {
              const owned = list.filter((chat) => !live || canDeleteAxyaChat(chat));
              return (
                <>
                  {/* Files the selected chats under one project. */}
                  <Menu
                    label="Add to project"
                    align="end"
                    sections={[
                      {
                        id: "projects",
                        label: "Add to project",
                        items: projects.map((project) => ({
                          id: project.id,
                          label: project.title,
                          checked: list.length > 0 && list.every((chat) => chat.projectId === project.id),
                          onSelect: () => guard("to group chats", () => list.forEach((chat) => updateAxyaChat(chat.id, { projectId: project.id }))),
                        })),
                      },
                    ]}
                    trigger={
                      <Button variant="quiet" disabled={list.length === 0 || projects.length === 0}>
                        <FolderPlus />
                        Add to project
                      </Button>
                    }
                  />
                  <TrashButton label={owned.length < list.length ? "Move to trash the chats you own" : "Move to trash"} disabled={owned.length === 0} onClick={() => trash(owned)}>
                    Move to trash
                  </TrashButton>
                </>
              );
            }}
            toolbarEnd={
              <Button variant={showArchived ? "raised" : "quiet"} aria-pressed={showArchived} onClick={() => setShowArchived((value) => !value)}>
                <Archive />
                <span className="hidden @min-[560px]/resources:inline">Archived</span>
              </Button>
            }
            empty={
              showArchived
                ? { icon: <Archive />, title: "No archived chats", description: "Archive a chat from its menu to keep it out of the sidebar." }
                : {
                    icon: <MessageSquare />,
                    title: "No chats yet",
                    description: "Ask a question on Home and the chat starts here.",
                    action: (
                      <Button onClick={newChat}>
                        <Plus />
                        New chat
                      </Button>
                    ),
                  }
            }
          />
          {read.state === "ready" && !term && nextOffset !== null && (
            <div className="mt-6 flex justify-center">
              <BusyButton state={more} busyLabel="Loading" errorLabel="Not loaded" onClick={loadMore}>
                Load more
              </BusyButton>
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
        </div>
      </ScrollFade>
      <EmojiPickerDialog open={iconFor !== null} onClose={() => setIconFor(null)} value={byId.get(iconFor ?? "")?.icon} onChange={(icon) => iconFor && updateAxyaChat(iconFor, { icon })} />
      <ChatSettingsDialog open={settingsFor !== null} onClose={() => setSettingsFor(null)} chat={byId.get(settingsFor ?? "")} />
      <ManageLabelsDialog
        namespace="axya"
        owner={owner}
        labels={labels}
        open={labelsDialog !== null}
        intent={labelsDialog ?? "manage"}
        onClose={() => setLabelsDialog(null)}
        itemIds={chats.map((chat) => chat.id)}
        noun="chats"
      />
    </>
  );
}
