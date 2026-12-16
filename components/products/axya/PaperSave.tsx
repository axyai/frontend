"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, ChevronDown, Library, Users } from "@razzui/ui/icons";
import { BookmarkCheck } from "@/components/AxyaIcons";
import { Button } from "@razzui/ui/buttons/Button";
import { plainMath } from "@razzui/ui/content/Math";
import { toast } from "@razzui/ui/feedback/Toast";
import { Menu } from "@razzui/ui/overlays/Menu";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { listLibraries, saveItem, type LibraryChoice } from "@/lib/api/library";
import type { PaperRow } from "@/lib/api/papers";
import { emptyLibraryQuery, libraryQueryParams } from "@/lib/axya/LibraryAddress";
import { markSaved, rememberSaved, savedItemOf, useSavedVersion } from "@/lib/axya/LibrarySaved";
import { failureSentence } from "@razzui/ui/lib/failure";
import { entryHref, openEntry } from "@/lib/navigation";

/* Stands in for the item's id while the save is on its way. */
const PENDING = "pending";

/* The project libraries the person may add to, read once per page and shared by every result's Save. */
let projects: LibraryChoice[] | null = null;
let asking: Promise<void> | null = null;
const listeners = new Set<() => void>();
function useProjectLibraries(): LibraryChoice[] {
  useEffect(() => {
    if (projects !== null || asking) return;
    asking = listLibraries().then(
      (answer) => {
        projects = answer.libraries.filter((choice) => choice.kind === "project" && choice.can_edit && choice.project);
        listeners.forEach((listener) => listener());
      },
      () => {
        asking = null;
      },
    );
  }, []);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => projects ?? none,
    () => none,
  );
}
const none: LibraryChoice[] = [];

/* Save, on a search result: one press keeps the paper in the person's library and the button becomes Saved at once; the server is then asked (only the result's id is sent, and it writes the details from what it fetched itself), and a refusal turns the button back with the server's sentence in a toast. Saved is one press from the paper in the library. Whether each result is saved comes from one request for the whole page (lib/axya/LibrarySaved.ts). When the person can change a project's library, a chevron beside Save offers it too: the paper is added there, and the toast opens it in that library. */
export function PaperSave({ paper }: { paper: PaperRow }) {
  useSavedVersion();
  const known = savedItemOf(paper);
  const [busy, setBusy] = useState(false);
  const title = plainMath(paper.title);
  const shared = useProjectLibraries();
  const router = useRouter();

  const save = async () => {
    if (busy) return;
    setBusy(true);
    /* The press shows at once; the item id arrives with the answer. */
    markSaved(paper.id, PENDING);
    try {
      const { item } = await saveItem(paper.id);
      markSaved(paper.id, item.id);
      rememberSaved(item);
    } catch (reason) {
      markSaved(paper.id, null);
      toast({ title: "The paper was not saved", description: failureSentence(reason), tone: "failure" });
    } finally {
      setBusy(false);
    }
  };

  const saveTo = async (choice: LibraryChoice) => {
    const project = choice.project!;
    try {
      const { item, created } = await saveItem(paper.id, project.id);
      const href = `${entryHref("axya-papers")}?${libraryQueryParams({ ...emptyLibraryQuery, project: project.id }, item.id)}`;
      toast({ title: created ? `Saved to ${project.title}` : `Already in ${project.title}`, description: title, tone: "success", action: { label: "Open", onClick: () => router.push(href) } });
    } catch (reason) {
      toast({ title: `Not saved to ${project.title}`, description: failureSentence(reason), tone: "failure" });
    }
  };

  const main = known ? (
    <Tooltip content="Open it in your library">
      <Button variant="quiet" onClick={() => known !== PENDING && openEntry("axya-library", known)} aria-label={`Saved: open “${title}” in your library`} data-paper-saved="">
        <BookmarkCheck className="text-success" />
        <span className="hidden @min-[480px]/content:inline">Saved</span>
      </Button>
    </Tooltip>
  ) : (
    <Button variant="quiet" onClick={save} aria-label={`Save “${title}” to your library`} data-paper-save="">
      <Bookmark />
      <span className="hidden @min-[480px]/content:inline">Save</span>
    </Button>
  );
  if (shared.length === 0) return main;
  return (
    <span className="inline-flex items-center">
      {main}
      <Menu
        label={`Save “${title}” to a library`}
        align="end"
        sections={[
          { id: "own", items: [{ id: "own", label: known ? "In your library" : "Your library", icon: <Library />, checked: Boolean(known), disabled: Boolean(known), onSelect: () => void save() }] },
          { id: "projects", label: "A project's library", items: shared.map((choice) => ({ id: choice.project!.id, label: choice.project!.title, description: `${choice.count} ${choice.count === 1 ? "paper" : "papers"}`, icon: <Users />, onSelect: () => void saveTo(choice) })) },
        ]}
        trigger={
          <Button variant="quiet" className="w-7 px-0 -ms-1" aria-label={`More places to save “${title}”`} data-paper-save-to="">
            <ChevronDown className="size-3.5" />
          </Button>
        }
      />
    </span>
  );
}
