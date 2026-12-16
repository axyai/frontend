"use client";

import { LearnPath } from "@/components/products/axya/learn/LearnPath";
import { DEFAULT_SHELL_VARIANT } from "@/lib/axya/ShellStyle";
import { useState, type ReactNode } from "react";
import { Bell, Ellipsis, Pencil, Trash2, UserPlus, VolumeX } from "@razzui/ui/icons";
import { MathText, plainMath } from "@razzui/ui/content/Math";
import { AvatarGroup } from "@razzui/ui/people/Avatar";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { ConfirmDialog } from "@razzui/ui/overlays/Confirm";
import { StarButton } from "@razzui/ui/buttons/ActionButtons";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { InviteDialog, type Collaborator, type InviteRole } from "@razzui/ui/collaboration/InviteDialog";
import { Menu, type MenuSection } from "@razzui/ui/overlays/Menu";
import { Dialog, Modal } from "@razzui/ui/overlays/Modal";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { RenameField } from "@/components/products/axya/RenameField";
import { AxyaReadFailure, AxyaShell } from "@/components/products/axya/Shell";
import { ChatPanel } from "@/components/products/axya/ChatPanel";
import { AxyaModelControl } from "@/components/products/axya/ModelPicker";
import { ListPageHeader } from "@/components/products/axya/ListPage";
import { LoadingBar } from "@razzui/ui/feedback/LoadingBar";
import { Skeleton, emptyState } from "@/components/feedback/EmptyState";
import { ErrorPage } from "@razzui/ui/special/ErrorPage";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { promptCommands, slashCommands } from "@/components/products/axya/SlashCommands";
import { useShellControls } from "@razzui/ui/workspace/Shell";
import { startChatWithMessage } from "@/lib/axya/ChatHandoff";
import { useAxyaMe } from "@/lib/axya/Me";
import { muteRow, useMutes } from "@/lib/axya/Notifications";
import {
  navigateAxya,
  setAxyaProjectStarred,
  trashAxyaProject,
  updateAxyaProject,
  useAxyaSidebarState,
  type AxyaChat,
  type AxyaProject,
} from "@/lib/axya/SidebarState";
import {
  formatBytes,
  inviteToProject,
  removeProjectMemberOf,
  retryProject,
  setProjectInstructions,
  setProjectMemberRoleOf,
  useProjectRecord,
  type Member,
  type ProjectKnowledge,
  type ProjectQuota,
  type ProjectRecord,
} from "@/lib/axya/ProjectData";
import { cn } from "@razzui/ui/lib/utils";
import { UNREACHABLE } from "@razzui/ui/lib/failure";
import type { ShellVariant } from "@razzui/ui/lib/workspace";
import { projectRow } from "@/components/lists/ResourceList";
import { AddFrom } from "@/components/products/axya/connections/AddFrom";
import { FileViewer, type FilePlace } from "@/components/products/axya/connections/FileViewer";
import { SourcesList } from "@/components/products/axya/connections/SourcesList";
import { useLinkedSources } from "@/lib/axya/connections/LinkedSources";

/* Axya's project/[id], on the backend, built as the list pages and the document pages are. The shell's top bar carries what acts on the project: its members as an avatar group, Invite (for those who manage it), and its menu. The page is one column over a composer that starts a new chat inside the project: the header (the name with the reader's own star, the description under it, and at the end how many chats it holds and its storage against the quota), then its instructions, which every chat here reads first, then its chats as rows that open them. The right pane lists what the project is linked to at GitHub, Google Drive, or Dropbox, once something is. The project, its members and their roles, its chats, and its storage quota are the backend's; renaming, describing, the instructions, role changes, removals, the star, and Move to trash (the owner only: a soft confirmation, then Undo in the toast) write to its rows, a refusal put back with a toast carrying the server's sentence. A project the reader cannot see is the general 404 inside the shell. Inviting sends mail in production. */

export type AxyaProjectPageProps = {
  projectId: string;
  variant?: ShellVariant;
};

/* The longest instructions the backend takes. */
const INSTRUCTIONS_MAX = 20_000;

type Dialog = { kind: "invite" } | { kind: "delete" } | null;

const writes = (role: AxyaProject["role"]) => role === "owner" || role === "admin" || role === "editor";
const manages = (role: AxyaProject["role"]) => role === "owner" || role === "admin";

export function AxyaProjectPage({ projectId, variant = DEFAULT_SHELL_VARIANT }: AxyaProjectPageProps) {
  const { projects, chats } = useAxyaSidebarState();
  const record = useProjectRecord(projectId);
  const listed = projects.find((entry) => entry.id === projectId);
  /* The rail's row carries renames made here at once; the page's own read stands in for a project the rail does not list. */
  const me = useAxyaMe();
  /* The reader's role: the project's own read, else the rail's, else ownership by id once the reader is known. */
  const ownerId = record.project?.ownerId ?? listed?.ownerId;
  const role = record.role ?? listed?.role ?? (me.user && ownerId === me.user.id ? "owner" : null);
  const base = listed ? { ...record.project, ...listed } : record.project;
  const project: AxyaProject | null = base ? { ...base, role } : null;
  /* The owner has no member row; when the reader owns the project and the read did not know them yet, they lead the members. */
  const knowledge: ProjectKnowledge =
    role === "owner" && me.user && !record.knowledge.members.some((member) => member.role === "owner")
      ? { ...record.knowledge, members: [{ memberId: null, userId: me.user.id, name: me.user.name, username: me.user.username, initials: me.user.initials, avatarUrl: me.user.avatarUrl, role: "owner", status: "active" }, ...record.knowledge.members] }
      : record.knowledge;
  const [dialog, setDialog] = useState<Dialog>(null);
  const [renaming, setRenaming] = useState(false);
  /* The description is edited in place under the title, as the title is (the menu's Edit description, or a click on it). */
  const [describing, setDescribing] = useState(false);
  const missing = record.status === "missing";
  const shown = record.status === "ready" && project !== null;
  /* The pane lists what the project is linked to at GitHub, Google Drive, or Dropbox (connections/SourcesList.tsx), so it exists only once something is. A file pressed there opens over the page. */
  const linked = useLinkedSources(shown ? { projectId } : null);
  const [file, setFile] = useState<{ place: FilePlace; name: string } | null>(null);
  const members = knowledge.members.filter((member) => member.status === "active");
  /* The project's chats from every member, with the reader's own as the rail has them (renamed, or started here since the read), newest first. */
  const own = chats.filter((chat) => chat.projectId === projectId && !chat.archived);
  const ownIds = new Set(own.map((chat) => chat.id));
  const projectChats = [...own, ...record.chats.filter((chat) => !ownIds.has(chat.id))].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));

  return (
    <AxyaShell
      active="project"
      variant={variant}
      selectedProjectId={projectId}
      defaultRightOpen
      defaultRightWidth={320}
      actions={shown && project ? <ProjectActions project={project} members={members} onDialog={setDialog} onRename={() => setRenaming(true)} onDescribe={() => setDescribing(true)} /> : undefined}
      right={shown && linked.sources.length > 0 ? { title: "Sources", body: <SourcesList className="px-1 py-2" owner={{ projectId }} onOpenFile={(entry, source) => setFile({ place: { fileId: entry.id }, name: `${source.title} / ${entry.path}` })} /> } : undefined}
    >
      {missing ? (
        <ErrorPage status={404} onBack={() => navigateAxya("projects")} onNavigate={() => navigateAxya("projects")} />
      ) : record.status === "error" && !shown ? (
        <div className="mx-auto w-full max-w-280 px-4 @min-[720px]/content:px-8 py-8">
          <AxyaReadFailure fill title="Could not load the project" message={record.error ?? UNREACHABLE} onRetry={() => void retryProject(projectId)} />
        </div>
      ) : !shown || !project ? (
        <ProjectSkeleton />
      ) : (
        <div className="relative flex h-full min-h-0 flex-col" aria-busy={record.refreshing || undefined}>
          {/* A re-read after a refused write keeps the page as it is, under the list pages' loading bar. */}
          <LoadingBar active={record.refreshing} label="Refreshing the project" />
          <ProjectContent key={project.id} project={project} knowledge={knowledge} members={members} quota={record.quota} projectChats={projectChats} ownIds={ownIds} path={record.path} chatMessages={record.chatMessages} renaming={renaming} onRenamed={() => setRenaming(false)} onRename={() => setRenaming(true)} describing={describing} onDescribed={() => setDescribing(false)} onDescribe={() => setDescribing(true)} dialog={dialog} setDialog={setDialog} />
        </div>
      )}
      <Modal open={file !== null} onClose={() => setFile(null)} title={file?.name ?? ""} size="lg">
        {file && <FileViewer named className="h-160 min-h-0" place={file.place} onOpenFile={(fileId) => setFile({ ...file, place: { fileId } })} />}
      </Modal>
    </AxyaShell>
  );
}

/* The end of the top bar, as a document page has it: who is in the project, Invite for those who manage it (its word shows once the column has room), and the project's menu as a quiet button. */
function ProjectActions({ project, members, onDialog, onRename, onDescribe }: { project: AxyaProject; members: Member[]; onDialog: (next: Dialog) => void; onRename: () => void; onDescribe: () => void }) {
  const { mobile } = useShellControls();
  const canWrite = writes(project.role);
  /* Muting this project's notifications, here as in the sidebar's menus (lib/axya/Notifications.ts). */
  const muting = useMutes();
  const mute = muteRow(muting, "project", project.id, project.title);
  const menu: MenuSection[] = [
    {
      id: "edit",
      items: [
        { id: "rename", label: "Rename", icon: <Pencil />, disabled: !canWrite, onSelect: onRename },
        { id: "describe", label: project.description ? "Edit description" : "Add a description", icon: <Pencil />, disabled: !canWrite, onSelect: onDescribe },
        { ...mute, icon: mute.muted ? <Bell /> : <VolumeX /> },
      ],
    },
    ...(project.role === "owner"
      ? [{ id: "danger", items: [{ id: "delete", label: "Move to trash", icon: <Trash2 />, destructive: true, onSelect: () => onDialog({ kind: "delete" }) }] }]
      : []),
  ];
  return (
    <TooltipGroup>
      {members.length > 0 && (
        <AvatarGroup
          people={members.map((member) => ({ name: member.name, initials: member.initials, src: member.avatarUrl ?? undefined }))}
          size="sm"
          max={5}
          label={`${members.length} ${members.length === 1 ? "member" : "members"}: ${members.map((member) => member.name).join(", ")}`}
          className={mobile ? undefined : "hidden @min-[560px]/content:flex"}
        />
      )}
      {manages(project.role) && (
        <Button aria-label="Invite" onClick={() => onDialog({ kind: "invite" })}>
          <UserPlus />
          <span className={mobile ? undefined : "hidden @min-[720px]/content:inline"}>Invite</span>
        </Button>
      )}
      <Tooltip content="Project actions" labels>
        <Menu
          label="Project actions"
          align="end"
          sections={menu}
          trigger={
            <Button icon variant="quiet">
              <Ellipsis />
            </Button>
          }
        />
      </Tooltip>
    </TooltipGroup>
  );
}

/* While the project is first read: the header, the chat rows, and the instructions as placeholders, at the column the page will have. */
function ProjectSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-280 flex-col gap-6 px-4 py-6 @min-[720px]/content:px-8" role="status" aria-label="Loading the project" aria-busy="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="h-3.5 w-96 max-w-full" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-16" />
        <ul className="flex flex-col gap-2" aria-hidden="true">
          {["w-3/5", "w-2/5", "w-1/2"].map((width) => (
            /* Each row holds a zero-width character in the row's own type, so the loaded list takes the height its placeholders did. */
            <li key={width} className={cn("flex items-center gap-3 px-3 py-3", projectRow)}>
              <span className="flex min-w-0 flex-1 items-center type-base">
                <Skeleton className={cn("h-3.5", width)} />
                {"​"}
              </span>
              <Skeleton className="h-3 w-14 shrink-0" />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* One part of the page, as a dashboard section is: its heading with what acts on it at the row's end, then its body. */
function ProjectSection({ id, title, end, children }: { id: string; title: string; end?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby={id}>
      <header className="flex min-h-7 items-center justify-between gap-3">
        <h2 id={id} className="type-base font-semibold">
          {title}
        </h2>
        {end}
      </header>
      {children}
    </section>
  );
}

function ProjectContent({
  project,
  knowledge,
  path,
  chatMessages,
  members,
  quota,
  projectChats,
  ownIds,
  renaming,
  onRenamed,
  onRename,
  describing,
  onDescribed,
  onDescribe,
  dialog,
  setDialog,
}: {
  project: AxyaProject;
  knowledge: ProjectKnowledge;
  path: ProjectRecord["path"];
  chatMessages: Record<string, number>;
  members: Member[];
  quota: ProjectQuota | null;
  projectChats: AxyaChat[];
  ownIds: Set<string>;
  renaming: boolean;
  onRenamed: () => void;
  onRename: () => void;
  describing: boolean;
  onDescribed: () => void;
  onDescribe: () => void;
  dialog: Dialog;
  setDialog: (next: Dialog) => void;
}) {
  const canWrite = writes(project.role);
  const rename = (title: string | null) => {
    if (title && title !== project.title) updateAxyaProject(project.id, { title });
    onRenamed();
  };
  /* An empty description clears it. */
  const describe = (text: string | null) => {
    if (text !== null && text !== (project.description ?? "")) updateAxyaProject(project.id, { description: text || undefined });
    onDescribed();
  };
  /* The title and the description edit in place on a click, for those who may write: the same field, the same keys (Enter saves, Escape leaves it as it was, leaving the field saves). */
  const editable = "cursor-text rounded-(--radius-inset) border-0 bg-transparent p-0 text-start text-inherit transition-[background-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:bg-surface-hover";
  const collaborators: Collaborator[] = members.map((member) => ({
    id: member.memberId ?? `owner-${member.userId}`,
    name: member.name,
    email: `@${member.username}`,
    initials: member.initials,
    role: member.role,
  }));
  const byCollaborator = new Map(collaborators.map((entry, index) => [entry.id, members[index]]));
  /* Roles the reader may hand out: never above their own. */
  const grantable: InviteRole[] = project.role === "owner" || project.role === "admin" ? ["viewer", "editor", "admin"] : ["viewer", "editor"];
  const closeIf = (kind: NonNullable<Dialog>["kind"]) => () => {
    if (dialog?.kind === kind) setDialog(null);
  };
  const chatCount = `${projectChats.length} ${projectChats.length === 1 ? "chat" : "chats"}`;

  return (
    <>
      {/* The same panel as a chat, with the project in place of the empty thread. Sending starts a chat inside the project and opens it. */}
      <ChatPanel
        key={project.id}
        className="min-h-0 flex-1"
        /* The project reads as a page from its header down; the composer waits at the foot. */
        leadPage
        placeholder={`Ask about ${plainMath(project.title)}. Type / for commands, @ for a paper or an author`}
        commands={[...promptCommands, ...slashCommands]}
        attach={false}
        onStart={(text) => startChatWithMessage(text, project.id)}
        modelPicker={<AxyaModelControl />}
        /* Add from GitHub, Google Drive, or Dropbox, where a chat has it; what is added here is the project's, read by every chat in it. */
        composerTools={canWrite ? <AddFrom owner={{ projectId: project.id }} /> : undefined}
        composerBlock={
          canWrite ? undefined : (
            <p className={cn("muted px-4 py-3 type-small", emptyState)}>Ask the owner for editor access to start chats here.</p>
          )
        }
        lead={
          <>
            <ListPageHeader
              className="pt-2"
              title={
                renaming ? (
                  <RenameField value={project.title} label="Project title" className="page-title h-10 w-full px-2" onDone={rename} />
                ) : (
                  <span className="flex min-w-0 items-center gap-2">
                    {canWrite ? (
                      <button type="button" className={cn("min-w-0 px-1 -mx-1", editable)} aria-label={`Rename ${plainMath(project.title)}`} onClick={onRename}>
                        <Clamp className="min-w-0">
                          <MathText text={project.title} />
                        </Clamp>
                      </button>
                    ) : (
                      <Clamp className="min-w-0">
                        <MathText text={project.title} />
                      </Clamp>
                    )}
                    <StarButton size="sm" pressed={!!project.starred} onPressedChange={(next) => setAxyaProjectStarred(project.id, next)} label={project.starred ? `Unstar ${plainMath(project.title)}` : `Star ${plainMath(project.title)}`} />
                  </span>
                )
              }
              description={
                describing ? (
                  <RenameField value={project.description ?? ""} label="Project description" allowEmpty placeholder="What the project is about, in a sentence or two" className="h-8 w-full px-2 type-small" onDone={describe} />
                ) : canWrite ? (
                  <button type="button" className={cn("max-w-full px-1 -mx-1", editable, !project.description && "text-muted-foreground")} aria-label={project.description ? "Edit the description" : "Add a description"} onClick={onDescribe}>
                    {project.description ? <MathText text={project.description} /> : "Add a description"}
                  </button>
                ) : project.description ? (
                  <MathText text={project.description} />
                ) : undefined
              }
              count={
                <>
                  {chatCount}
                  <StorageLine quota={quota} />
                </>
              }
            />

            {/* Project-level instructions sit with the project, not in the pane: every chat here reads them first. */}
            {/* A reader of a project with none has nothing to read or change here, so the part is left out. */}
            {(canWrite || knowledge.instructions) && <InstructionsSection instructions={knowledge.instructions} editable={canWrite} onSave={(instructions) => setProjectInstructions(project.id, instructions)} />}

            {/* A learning path's steps, as the trail to its goal; each step is one of the chats below (learn/LearnPath.tsx). */}
            {path && (
              <ProjectSection id="project-path" title="The path">
                <LearnPath path={path} chatMessages={chatMessages} />
              </ProjectSection>
            )}

            <ProjectSection id="project-chats" title="Chats">
              {projectChats.length === 0 ? (
                <p className={cn("muted px-6 py-10 align-center type-small", emptyState)}>{canWrite ? "Ask something below to start the first chat here." : "Nobody has started a chat here yet."}</p>
              ) : (
                <ul className="flex flex-col gap-2" aria-label="Project chats">
                  {projectChats.map((chat) => (
                    <li key={chat.id}>
                      <button type="button" className={cn("flex w-full cursor-pointer items-center gap-3 px-3 py-3 align-start text-foreground", projectRow)} onClick={() => navigateAxya("chat", chat.id)}>
                        <Clamp className="min-w-0 flex-1 type-base font-medium">
                          <MathText text={chat.label} />
                        </Clamp>
                        <span className="muted shrink-0 type-tiny">
                          {/* Another member's chat says when it was started, which is all the project's read knows of it. */}
                          {ownIds.has(chat.id) ? "" : "Started "}
                          {chat.updatedAt ? <RelativeTime value={chat.updatedAt} absoluteAfterDays={30} details={false} /> : "just now"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </ProjectSection>
          </>
        }
      />

      {/* Members are the project's rows: a role change or a removal is written at once and put back when refused; an invitation is sent by email. */}
      <InviteDialog
        open={dialog?.kind === "invite"}
        onClose={closeIf("invite")}
        noun="project"
        resource={project.title}
        collaborators={collaborators}
        pending={[]}
        roles={grantable}
        link={false}
        note={false}
        onCollaboratorsChange={(next) => {
          for (const entry of collaborators) {
            const member: Member | undefined = byCollaborator.get(entry.id);
            if (!member?.memberId) continue;
            const after = next.find((candidate) => candidate.id === entry.id);
            if (!after) removeProjectMemberOf(project.id, member.memberId, member.name);
            else if (after.role !== entry.role && after.role !== "owner") setProjectMemberRoleOf(project.id, member.memberId, after.role);
          }
        }}
        onInvite={(emails, role) => inviteToProject(project.id, emails, role === "admin" ? "admin" : role)}
      />
      <ConfirmDialog
        open={dialog?.kind === "delete"}
        onClose={closeIf("delete")}
        title={`Move “${project.title}” to the trash?`}
        description={`${projectChats.length === 0 ? "It" : `It and its ${projectChats.length} ${projectChats.length === 1 ? "chat" : "chats"}`} leave everyone's lists now${members.length > 1 ? `, including its ${members.length - 1} other ${members.length === 2 ? "member" : "members"}'` : ""}. You can restore ${projectChats.length === 0 ? "it" : "them"} from the trash for 30 days.`}
        confirmLabel="Move to trash"
        destructive
        icon={<AnimatedIcon name="trash" />}
        onConfirm={() => {
          trashAxyaProject(project.id, project.title);
          navigateAxya("projects");
        }}
      />
    </>
  );
}

/* The project's storage against its quota, as the backend counts it, after the chat count in the header's count line; colored once the quota is nearly used. */
function StorageLine({ quota }: { quota: ProjectQuota | null }) {
  const [used, cap] = quota?.storage ?? [0, 0];
  if (!cap) return null;
  const ratio = Math.min(1, used / cap);
  return (
    <>
      {", "}
      <span className={cn(ratio > 0.9 ? "text-danger" : ratio > 0.7 ? "text-warning" : undefined)} role="meter" aria-label="Storage" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={used} aria-valuetext={`${formatBytes(used)} of ${formatBytes(cap)}`}>
        {formatBytes(used)} of {formatBytes(cap)}
      </span>
    </>
  );
}

function InstructionsSection({ instructions, editable, onSave }: { instructions: string; editable: boolean; onSave: (instructions: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(instructions);
  const save = () => {
    if (draft.trim() !== instructions) onSave(draft.trim());
    setEditing(false);
  };
  /* The shared autosizing Textarea, with its own counter against the backend's limit; Mod+Enter saves and Escape cancels. */
  return (
    <ProjectSection
      id="project-instructions"
      title="Instructions"
      end={
        editing ? (
          <span className="flex items-center gap-1">
            <Button variant="quiet" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button onClick={save}>Save</Button>
          </span>
        ) : editable ? (
          <Button
            variant="quiet"
            /* The word ends where the card below it ends. */
            className="-me-2"
            aria-label={instructions ? "Edit instructions" : "Add instructions"}
            onClick={() => {
              setDraft(instructions);
              setEditing(true);
            }}
          >
            <Pencil />
            {instructions ? "Edit" : "Add"}
          </Button>
        ) : undefined
      }
    >
      {editing ? (
        <Textarea
          aria-label="Project instructions"
          className="type-small"
          minRows={4}
          maxRows={14}
          value={draft}
          maxLength={INSTRUCTIONS_MAX}
          showCount
          autoFocus
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              setEditing(false);
            }
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              save();
            }
          }}
        />
      ) : instructions ? (
        <p className="whitespace-pre-wrap border border-line rounded-(--radius) bg-card px-3 py-3 type-small leading-relaxed">
          <MathText text={instructions} />
        </p>
      ) : (
        <p className={cn("muted px-6 py-6 align-center type-small", emptyState)}>Tell every chat here what to cite and how to write.</p>
      )}
    </ProjectSection>
  );
}
