"use client";

import { DEFAULT_SHELL_VARIANT } from "@/lib/axya/ShellStyle";
import { useState } from "react";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Alert } from "@razzui/ui/feedback/Alert";
import { toast } from "@razzui/ui/feedback/Toast";
import { failureSentence } from "@razzui/ui/lib/failure";
import { UNREACHABLE } from "@razzui/ui/lib/failure";
import { Plus, Star } from "@razzui/ui/icons";
import { LoadingBar } from "@razzui/ui/feedback/LoadingBar";
import { ArtifactGlyphs, sumArtifacts } from "@/components/products/axya/ArtifactGlyphs";
import { ListPageHeader, listPageFrame } from "@/components/products/axya/ListPage";
import { Button } from "@razzui/ui/buttons/Button";
import { Field } from "@razzui/ui/inputs/Field";
import { Input } from "@razzui/ui/inputs/Input";
import { Dialog } from "@razzui/ui/overlays/Modal";
import {
  ResourceList,
  type ResourceFilters,
  type ResourceGuardAction,
  type ResourceSort,
} from "@/components/lists/ResourceList";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { ProjectIcon } from "@/components/products/axya/ProjectGlyph";
import {
  AxyaShell,
  useAxyaReadState,
  type AxyaReadState,
  type AxyaShellSession,
} from "@/components/products/axya/Shell";
import {
  canDeleteAxyaProject,
  createAxyaProject,
  navigateAxya,
  retryAxyaSidebar,
  selectAxyaProject,
  setAxyaProjectStarred,
  trashAxyaProject,
  updateAxyaProject,
  useAxyaSidebarState,
  type AxyaProject,
} from "@/lib/axya/SidebarState";
import type { ShellVariant } from "@razzui/ui/lib/workspace";

/* Projects: built like the other list pages (ListPage.tsx). The header has the title and one line about what a project holds; the count ("18 of 18") sits under the toolbar; New project sits in the shell's top bar and opens the dialog with its title and description fields. The listing is the shared ResourceList (lists/ResourceList.tsx), in its list layout by default with the grid one a press away: its toolbar carries the search, Show (all or starred) and Sort by (Activity, Name, Created date, Updated date) inside the Filter menu, the grid or list toggle, and Select; starred projects always sort first. A row is the title, the description on the line under it, the reader's own star (ResourceList's animated StarButton, kept on the server), when it was last updated, and its menu (Star, Select, Rename, Move to trash, with Undo in the toast); a card says "Updated ago" under its description. Every edit asks a signed-out reader to sign in through the list's guard, and only a project's owner may move it to the trash. Opening a project goes to the Project page. The projects are the database's, through the sidebar store: ResourceList takes the store's read state and Retry, a re-read shows the loading bar, and a refused write puts the row back and says why. `state` forces the loading or error look. */

export type AxyaProjectsPageProps = {
  variant?: ShellVariant;
  signedIn?: boolean;
  state?: AxyaReadState;
};

const noun = { one: "project", other: "projects" };

/* Starred projects lead whatever the sort; within them the chosen order stands. Activity is the product's default and, as there, the last update. */
const starredFirst = (a: AxyaProject, b: AxyaProject) =>
  Number(!!b.starred) - Number(!!a.starred);
const newest = (a: string, b: string) => Date.parse(b) - Date.parse(a);
const sorts: ResourceSort<AxyaProject>[] = [
  { value: "activity", label: "Activity", compare: (a, b) => starredFirst(a, b) || newest(a.updatedAt, b.updatedAt) },
  { value: "name", label: "Name", compare: (a, b) => starredFirst(a, b) || a.title.localeCompare(b.title) },
  { value: "created", label: "Created date", compare: (a, b) => starredFirst(a, b) || newest(a.createdAt, b.createdAt) },
  { value: "updated", label: "Updated date", compare: (a, b) => starredFirst(a, b) || newest(a.updatedAt, b.updatedAt) },
];

/* Show: every project, or only the reader's starred ones. */
const shows = [
  { value: "all", label: "All projects" },
  { value: "starred", label: "Starred", icon: <Star />, test: (project: AxyaProject) => !!project.starred },
];

const guardReasons: Record<ResourceGuardAction, (count: number) => string> = {
  rename: () => "to rename a project",
  favorite: () => "to edit your projects",
  trash: (count) => (count > 1 ? "to move projects to the trash" : "to move a project to the trash"),
};

export function AxyaProjectsPage({
  variant = DEFAULT_SHELL_VARIANT,
  signedIn = true,
  state,
}: AxyaProjectsPageProps) {
  /* New project lives in the shell's top bar; the dialog it opens lives with the list. */
  const [createOpen, setCreateOpen] = useState(false);
  const requestCreate = () => setCreateOpen(true);
  return (
    <AxyaShell
      active="projects"
      variant={variant}
      signedIn={signedIn}
      actions={(session) => (
        <Button variant="primary" onClick={() => session.requireSignIn("to create a project") && requestCreate()}>
          <Plus />
          New project
        </Button>
      )}
    >
      {(session) => <ProjectsContent session={session} forced={state} createOpen={createOpen} setCreateOpen={setCreateOpen} />}
    </AxyaShell>
  );
}

function ProjectsContent({
  session,
  forced,
  createOpen,
  setCreateOpen,
}: {
  session: AxyaShellSession;
  forced?: AxyaReadState;
  createOpen: boolean;
  setCreateOpen: (open: boolean) => void;
}) {
  const { projects, chats, status, error, refreshing, live } = useAxyaSidebarState();
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const read = useAxyaReadState(forced, status, retryAxyaSidebar);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [filters, setFilters] = useState<ResourceFilters>({ query: "", show: "all", sort: "activity", label: null });
  /* The header's count follows the same search and Show the list applies. */
  const term = filters.query.trim().toLowerCase();
  const shown = projects.filter((project) => (filters.show !== "starred" || project.starred) && (!term || project.title.toLowerCase().includes(term))).length;
  const update = (id: string, patch: Partial<AxyaProject>) => {
    if (!session.requireSignIn("to edit your projects")) return;
    updateAxyaProject(id, patch);
  };

  /* Create waits for the backend, so the new card has its real row; a refusal stays in the dialog with the server's sentence. */
  const create = () => {
    const name = title.trim();
    if (!name || creating || !session.requireSignIn("to create a project")) return;
    setCreating(true);
    setCreateError(null);
    createAxyaProject(name, description.trim() || undefined).then(
      () => {
        setCreateOpen(false);
        setTitle("");
        setDescription("");
      },
      (reason: unknown) => setCreateError(failureSentence(reason)),
    ).finally(() => setCreating(false));
  };

  return (
    <>
      <ScrollFade className="h-full" surface="background">
        <div className={listPageFrame} aria-busy={refreshing || undefined}>
          <LoadingBar active={refreshing} label="Refreshing projects" />
          <ListPageHeader title="Projects" description="Chats and papers around one question." />
          <ResourceList
            className="mt-6"
            count={projects.length > 0 ? `${shown} of ${projects.length}` : undefined}
            items={projects}
            label="Projects"
            noun={noun}
            state={read.state}
            onRetry={read.retry}
            errorDescription={read.forced ? UNREACHABLE : (error ?? UNREACHABLE)}
            sorts={sorts}
            shows={live ? shows : undefined}
            filters={filters}
            onFiltersChange={setFilters}
            defaultView="list"
            renderAside={(project) => <RelativeTime value={project.updatedAt} absoluteAfterDays={7} />}
            columns="wide"
            roomy
            itemClassName={(_, view) => (view === "grid" ? "border border-line rounded-(--radius) bg-card bg-none transition-[border-color] duration-(--motion-control-duration) ease-[ease] hover:border-[color-mix(in_oklch,var(--line),var(--foreground)_15%)] data-selecting:cursor-pointer" : undefined)}
            renderDescription={(project) => project.description}
            /* What the project's chats hold together (their papers, panels, and recordings), as glyphs between the title and the date. */
            renderBadges={(project) => <ArtifactGlyphs artifacts={sumArtifacts(chats.filter((chat) => chat.projectId === project.id).map((chat) => chat.artifacts))} />}
            renderMeta={(project, view) =>
              /* A live row has nothing to add under its title (the time has its own column), so it says nothing and keeps its blank second line. */
              view === "list" && live ? null : (
              <>
                {/* A row has the time in its own column; a card says it here. */}
                {view === "grid" && (
                  <span className="whitespace-nowrap">
                    Updated <RelativeTime value={project.updatedAt} absoluteAfterDays={30} details={false} />
                  </span>
                )}
                {/* The project list does not say how many chats or papers a project holds, so the app leaves the counts out rather than guess. */}
                {!live && (
                  <>
                    {view === "grid" && ", "}
                    <span className="whitespace-nowrap tabular-nums">
                      {project.chats} {project.chats === 1 ? "chat" : "chats"}
                    </span>
                    {", "}
                    <span className="whitespace-nowrap tabular-nums">
                      {project.papers} {project.papers === 1 ? "paper" : "papers"}
                    </span>
                  </>
                )}
              </>
            )}
            guard={(action, items) => {
              if (!session.requireSignIn(guardReasons[action](items.length))) return false;
              /* Moving to the trash is for each project's owner only. */
              if (live && action === "trash" && items.some((item) => !canDeleteAxyaProject(item))) {
                toast({ title: "Only a project's owner can move it to the trash", description: items.length > 1 ? "Choose only projects you own." : undefined, tone: "failure" });
                return false;
              }
              return true;
            }}
            onOpen={(project) => {
              selectAxyaProject(project.id);
              if (live) navigateAxya("project", project.id);
              else navigateAxya("project");
            }}
            onRename={(project, next) => update(project.id, { title: next })}
            favorite={{
              is: (project) => !!project.starred,
              set: (list, next) =>
                list.forEach((project) => (live ? setAxyaProjectStarred(project.id, next) : update(project.id, { starred: next }))),
              addLabel: "Star",
              removeLabel: "Unstar",
              buttonLabel: (project, on) =>
                `${on ? "Unstar" : "Star"} ${project.title}`,
            }}
            onTrash={(list) => list.forEach((project) => trashAxyaProject(project.id))}
            trashDescription={live ? "Their chats go with them. Restore them from the trash within 30 days." : undefined}
            empty={(filters) =>
              filters.show === "starred" && projects.length > 0
                ? { icon: <Star />, title: "No starred projects", description: "Star a project from its card to keep it at the top of the sidebar." }
                : { icon: <ProjectIcon />, title: "No projects yet" }
            }
          />
        </div>
      </ScrollFade>

      <Dialog
        open={session.signedIn && createOpen}
        onClose={() => setCreateOpen(false)}
        title="New project"
        size="md"
        dismissible={false}
        footer={
          <>
            <Button variant="quiet" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <BusyButton disabled={!title.trim() && !creating} state={creating ? "busy" : "idle"} busyLabel="Creating" onClick={create}>
              Create project
            </BusyButton>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {createError && (
            <Alert tone="failure" title="Could not create the project">
              {createError}
            </Alert>
          )}
          <Field label="Project title">
            {(control) => (
              <Input
                {...control}
                placeholder="Zeta zeros reading group"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    create();
                  }
                }}
              />
            )}
          </Field>
          <Field label="Description" optional>
            {(control) => (
              <Textarea
                {...control}
                minRows={3}
                maxRows={8}
                placeholder="What the project is about"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            )}
          </Field>
        </div>
      </Dialog>
    </>
  );
}
