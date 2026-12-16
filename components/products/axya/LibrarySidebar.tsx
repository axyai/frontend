"use client";

import { useMemo, useState, type DragEvent, type ReactNode } from "react";
import { Download, FileText, Folder, FolderOpen, FolderPlus, Inbox, Library as LibraryGlyph, Plus, Star, Tag, Trash2 } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { TreeView, type TreeNode } from "@razzui/ui/data-display/TreeView";
import { Skeleton } from "@/components/feedback/EmptyState";
import { InlineCreate } from "@razzui/ui/inputs/InlineCreate";
import { SidebarNav, sidebarNavSectionTitle } from "@razzui/ui/navigation/SidebarNav";
import { ConfirmDialog } from "@razzui/ui/overlays/Confirm";
import type { MenuSection } from "@razzui/ui/overlays/Menu";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { ColorDot, ColorSelect, hues } from "@razzui/ui/pickers/ColorSelect";
import { Select } from "@razzui/ui/pickers/Select";
import { TAG_COLORS, type LibraryChoice, type LibraryOverview, type LibraryQuery, type TagColor } from "@/lib/api/library";
import { folderAndBelow, folderTree, LIBRARY_DRAG_TYPE, type FolderNode } from "@/lib/axya/Library";
import type { LibraryState } from "@/lib/axya/LibraryState";
import { cn } from "@razzui/ui/lib/utils";

/* The library's places, beside the list (a drawer on a narrow page): which library (the person's own, or a project's they are in), the places every library has (All papers, Starred, With a PDF in a chat, Not in a folder), the folder tree, and the tags. Folders and tags are the kit's TreeView, so they are one tab stop each with arrows, F2 renames, folders move by dragging or by Cut and Paste, and every row has a right-click menu (the menu key from the keyboard). Papers dragged from the list drop onto a folder (filed there) or a tag (tagged), with the row ringed while they are held over it; the keyboard does the same from a paper's menu. A viewer of a project's library sees all of it and changes none of it. */

type Place = "all" | "starred" | "pdf" | "none";

const countFormat = new Intl.NumberFormat("en-US");

export function placeOf(query: LibraryQuery): Place | null {
  if (query.folder === "none") return "none";
  if (query.folder) return null;
  if (query.starred) return "starred";
  if (query.pdf) return "pdf";
  return "all";
}

type Confirming = { kind: "folder"; id: string; name: string; inside: number } | { kind: "tag"; id: string; name: string; count: number } | { kind: "merge"; id: string; name: string; into: string; intoName: string; count: number };

/* Folders and tags on the same columns as the places above them: one row recipe, TeXeR's file tree's (SidebarNav and TreeView): the icon 8px in, the label 6px after it, muted until hovered or chosen. A folder has no arrow and no guide line: its own icon, closed or open, shows whether it is open and opens or closes it when pressed, and its folders sit one step in. */
const treeRows = "[--tree-inset:8px]";

export function LibrarySidebar({
  library,
  overview,
  libraries,
  query,
  searching = false,
  onQuery,
  onDropItems,
  onExportFolder,
  only,
  className,
}: {
  library: LibraryState;
  overview: LibraryOverview | null;
  libraries: LibraryChoice[];
  query: LibraryQuery;
  /* An index search is shown in the list's place (Papers): no place is selected. */
  searching?: boolean;
  onQuery: (patch: Partial<LibraryQuery>) => void;
  /* Papers dropped on a folder or a tag. */
  onDropItems: (ids: string[], target: { folder?: string; tag?: string }) => void;
  onExportFolder: (folderId: string) => void;
  /* `tags`: the tag list alone, with its New tag and each tag's menu (Papers' Tags dialog). */
  only?: "tags";
  className?: string;
}) {
  const [creating, setCreating] = useState<"folder" | "tag" | null>(null);
  const [newTagColor, setNewTagColor] = useState<TagColor>("blue");
  const [confirming, setConfirming] = useState<Confirming | null>(null);
  const [dropTarget, setDropTarget] = useState<{ kind: "folder" | "tag"; id: string } | null>(null);
  const [expanded, setExpanded] = useState<string[] | null>(null);
  const canEdit = overview?.library.can_edit ?? false;
  const folders = useMemo(() => overview?.folders ?? [], [overview]);
  const tags = overview?.tags ?? [];
  const tree = useMemo(() => folderTree(folders), [folders]);
  const counts = overview?.counts;
  const place = placeOf(query);
  /* Every folder with folders inside starts open. */
  const open = expanded ?? folders.filter((folder) => folders.some((other) => other.parent_id === folder.id)).map((folder) => folder.id);

  const folderNodes = (nodes: FolderNode[]): TreeNode[] =>
    nodes.map((node) => ({
      id: node.id,
      label: node.name,
      icon: <Folder />,
      openIcon: <FolderOpen />,
      meta: node.count ? countFormat.format(node.count) : undefined,
      /* Always a group, empty or not, so a folder dragged onto any folder goes inside it; an empty one shows no disclosure arrow (TreeView's isParent). */
      children: folderNodes(node.children),
    }));
  const tagNodes: TreeNode[] = tags.map((tag) => ({ id: tag.id, label: tag.name, icon: (
      /* The dot centered in the 16px icon column the sidebar's other rows use. */
      <span className="flex size-4 items-center justify-center">
        <ColorDot color={tag.color} className="size-2.5" />
      </span>
    ), meta: tag.count ? countFormat.format(tag.count) : undefined }));

  const folderMenu = (node: TreeNode): MenuSection[] => {
    const folder = folders.find((entry) => entry.id === node.id);
    if (!folder) return [];
    const inside = folderAndBelow(folders, folder.id).size - 1;
    return [
      {
        id: "folder",
        items: [
          { id: "export", label: "Export this folder", icon: <Download />, onSelect: () => onExportFolder(folder.id) },
          ...(canEdit
            ? [
                {
                  id: "inside",
                  label: "New folder inside",
                  icon: <FolderPlus />,
                  onSelect: () => {
                    void library.addFolder("New folder", folder.id).then((made) => {
                      if (made) setExpanded([...new Set([...open, folder.id])]);
                    });
                  },
                },
              ]
            : []),
        ],
      },
      ...(canEdit ? [{ id: "danger", items: [{ id: "delete", label: "Delete folder", icon: <Trash2 />, destructive: true, onSelect: () => setConfirming({ kind: "folder", id: folder.id, name: folder.name, inside }) }] }] : []),
    ];
  };

  const tagMenu = (node: TreeNode): MenuSection[] => {
    const tag = tags.find((entry) => entry.id === node.id);
    if (!tag || !canEdit) return [];
    const others = tags.filter((entry) => entry.id !== tag.id);
    return [
      {
        id: "tag",
        items: [
          {
            id: "color",
            label: "Color",
            icon: <ColorDot color={tag.color} />,
            submenu: { sections: [{ id: "colors", items: TAG_COLORS.map((color) => ({ id: color, label: hues.find((hue) => hue.id === color)?.name ?? color, icon: <ColorDot color={color} />, checked: tag.color === color, onSelect: () => void library.recolorTag(tag.id, color) })) }] },
          },
          ...(others.length
            ? [
                {
                  id: "merge",
                  label: "Merge into",
                  icon: <Tag />,
                  submenu: { search: "Find a tag", sections: [{ id: "into", items: others.map((other) => ({ id: other.id, label: other.name, icon: <ColorDot color={other.color} className="size-3" />, searchable: true, onSelect: () => setConfirming({ kind: "merge", id: tag.id, name: tag.name, into: other.id, intoName: other.name, count: tag.count }) })) }] },
                },
              ]
            : []),
        ],
      },
      { id: "danger", items: [{ id: "delete", label: "Delete tag", icon: <Trash2 />, destructive: true, onSelect: () => setConfirming({ kind: "tag", id: tag.id, name: tag.name, count: tag.count }) }] },
    ];
  };

  /* Papers held over a folder or tag row: the row is found from the pointer, and the drag says it can drop only on rows. */
  const dragOver = (kind: "folder" | "tag") => (event: DragEvent<HTMLDivElement>) => {
    if (!canEdit || !Array.from(event.dataTransfer.types).includes(LIBRARY_DRAG_TYPE)) return;
    const row = (event.target as HTMLElement).closest<HTMLElement>("[data-node-id]");
    const id = row?.dataset.nodeId ?? null;
    if (!id) {
      if (dropTarget?.kind === kind) setDropTarget(null);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    if (dropTarget?.id !== id) setDropTarget({ kind, id });
  };
  const drop = (kind: "folder" | "tag") => (event: DragEvent<HTMLDivElement>) => {
    const target = dropTarget;
    setDropTarget(null);
    if (!target || target.kind !== kind) return;
    event.preventDefault();
    try {
      const ids = JSON.parse(event.dataTransfer.getData(LIBRARY_DRAG_TYPE)) as unknown;
      if (Array.isArray(ids) && ids.every((id) => typeof id === "string")) onDropItems(ids, kind === "folder" ? { folder: target.id } : { tag: target.id });
    } catch {
      /* Something else was dropped: nothing to do. */
    }
  };
  const leave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null);
  };

  const placeItems = [
    { id: "all", label: "All papers", leading: <LibraryGlyph className="size-4" />, trailing: counts ? countFormat.format(counts.all) : undefined },
    { id: "starred", label: "Starred", leading: <Star className="size-4" />, trailing: counts?.starred ? countFormat.format(counts.starred) : undefined },
    { id: "pdf", label: "With a PDF in a chat", leading: <FileText className="size-4" />, trailing: counts?.with_pdf ? countFormat.format(counts.with_pdf) : undefined },
    { id: "none", label: "Not in a folder", leading: <Inbox className="size-4" />, trailing: counts?.unfiled ? countFormat.format(counts.unfiled) : undefined },
  ];

  const sectionHead = (title: string, id: string, add: () => void, addLabel: string, glyph: ReactNode) => (
    <div className="flex h-8 items-center justify-between ps-2 pe-0.5">
      <h3 id={id} className={sidebarNavSectionTitle}>
        {title}
      </h3>
      {canEdit && (
        <Tooltip content={addLabel} labels>
          <Button variant="quiet" className="size-7 min-h-7 px-0" aria-label={addLabel} onClick={add}>
            {glyph}
          </Button>
        </Tooltip>
      )}
    </div>
  );

  return (
    <nav aria-label="Library" className={className}>
      {only !== "tags" && (
        <>
      {libraries.length > 1 && (
        <div className="mb-3">
          <Select
            aria-label="Library"
            value={query.project ?? "own"}
            onValueChange={(value) => onQuery({ project: value === "own" ? null : value, folder: null, tags: [] })}
            options={libraries.map((choice) => ({
              value: choice.project?.id ?? "own",
              label: choice.project ? choice.project.title : "My library",
              description: choice.project ? `${choice.role === "viewer" ? "Read only" : "Shared with the project"}, ${countFormat.format(choice.count)} ${choice.count === 1 ? "paper" : "papers"}` : `${countFormat.format(choice.count)} ${choice.count === 1 ? "paper" : "papers"}`,
            }))}
          />
        </div>
      )}
      <SidebarNav
        label="Places"
        items={placeItems}
        selectedId={searching ? undefined : (place ?? undefined)}
        onSelect={(id) => onQuery({ folder: id === "none" ? "none" : null, starred: id === "starred", pdf: id === "pdf" })}
      />

      <section className="mt-5" aria-labelledby="library-folders">
        {sectionHead("Folders", "library-folders", () => setCreating("folder"), "New folder", <FolderPlus />)}
        {creating === "folder" && (
          <InlineCreate
            className="mb-1"
            placeholder="Folder name"
            onCancel={() => setCreating(null)}
            onSubmit={(name) => {
              setCreating(null);
              void library.addFolder(name, null);
            }}
          />
        )}
        {!overview ? (
          <SidebarRowsSkeleton rows={3} />
        ) : tree.length === 0 && creating !== "folder" ? (
          <p className="px-2 py-1.5 type-small text-muted-foreground">{canEdit ? "A paper can sit in several folders." : "No folders yet."}</p>
        ) : (
          <div onDragOver={dragOver("folder")} onDrop={drop("folder")} onDragLeave={leave}>
            <TreeView
              label="Folders"
              chevron="none"
              guides={false}
              className={treeRows}
              nodes={folderNodes(tree)}
              selectionMode="single"
              selected={query.folder && query.folder !== "none" ? [query.folder] : []}
              onSelectedChange={(ids) => {
                if (ids[0]) onQuery({ folder: ids[0], starred: false, pdf: false });
              }}
              expanded={open}
              onExpandedChange={setExpanded}
              onRename={canEdit ? (node, name) => void library.changeFolder(node.id, { name }) : undefined}
              onMove={
                canEdit
                  ? (ids, target) => {
                      const siblings = folders.filter((folder) => folder.parent_id === target.parent && !ids.includes(folder.id)).sort((a, b) => a.position - b.position);
                      const at = target.before ? siblings.findIndex((folder) => folder.id === target.before) : siblings.length;
                      for (const [offset, id] of ids.entries()) void library.changeFolder(id, { parent_id: target.parent, position: Math.max(0, at) + offset });
                    }
                  : undefined
              }
              sections={folderMenu}
              dropInto={dropTarget?.kind === "folder" ? dropTarget.id : null}
            />
          </div>
        )}
      </section>

        </>
      )}
      <section className={cn(only !== "tags" && "mt-5")} aria-labelledby="library-tags">
        {sectionHead("Tags", "library-tags", () => setCreating("tag"), "New tag", <Plus />)}
        {creating === "tag" && (
          <InlineCreate
            className="mb-1"
            placeholder="Tag name"
            leading={
              <span className="flex items-center ps-0.5">
                <TagColorButton value={newTagColor} onChange={setNewTagColor} />
              </span>
            }
            onCancel={() => setCreating(null)}
            onSubmit={(name) => {
              setCreating(null);
              void library.addTag(name, newTagColor);
            }}
          />
        )}
        {!overview ? (
          <SidebarRowsSkeleton rows={4} />
        ) : tags.length === 0 && creating !== "tag" ? (
          <p className="px-2 py-1.5 type-small text-muted-foreground">{canEdit ? "Tags mark papers across folders." : "No tags yet."}</p>
        ) : (
          <div onDragOver={dragOver("tag")} onDrop={drop("tag")} onDragLeave={leave}>
            <TreeView
              label="Tags"
              chevron="end"
              className={treeRows}
              nodes={tagNodes}
              selectionMode="multiple"
              guides={false}
              selected={query.tags}
              onSelectedChange={(ids) => onQuery({ tags: ids })}
              onRename={canEdit ? (node, name) => void library.changeTag(node.id, { name }) : undefined}
              sections={tagMenu}
              dropInto={dropTarget?.kind === "tag" ? dropTarget.id : null}
            />
            {query.tags.length > 1 && <p className="px-2 pt-1 type-tiny text-muted-foreground">Papers with every chosen tag.</p>}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        destructive={confirming?.kind !== "merge"}
        title={
          confirming?.kind === "folder" ? `Delete the folder “${confirming.name}”?` : confirming?.kind === "tag" ? `Delete the tag “${confirming.name}”?` : confirming?.kind === "merge" ? `Merge “${confirming.name}” into “${confirming.intoName}”?` : ""
        }
        description={
          confirming?.kind === "folder"
            ? `${confirming.inside ? `The ${confirming.inside === 1 ? "folder" : `${confirming.inside} folders`} inside it ${confirming.inside === 1 ? "is" : "are"} deleted too. ` : ""}The papers in it stay in your library and in any other folder they are in.`
            : confirming?.kind === "tag"
              ? confirming.count === 0
                ? "No paper carries it."
                : `It comes off ${confirming.count === 1 ? "the 1 paper" : `the ${countFormat.format(confirming.count)} papers`} that carry it. The papers stay in your library.`
              : confirming?.kind === "merge"
                ? confirming.count === 0
                  ? `No paper is tagged ${confirming.name}, so it is simply deleted.`
                  : `${confirming.count === 1 ? "The paper tagged" : `The ${countFormat.format(confirming.count)} papers tagged`} ${confirming.name} ${confirming.count === 1 ? "gets" : "get"} ${confirming.intoName}, and ${confirming.name} is deleted.`
                : ""
        }
        confirmLabel={confirming?.kind === "folder" ? "Delete folder" : confirming?.kind === "tag" ? "Delete tag" : "Merge tags"}
        onConfirm={() => {
          const current = confirming;
          setConfirming(null);
          if (!current) return;
          if (current.kind === "folder") {
            if (query.folder && folderAndBelow(folders, current.id).has(query.folder)) onQuery({ folder: null });
            void library.removeFolder(current.id);
          } else if (current.kind === "tag") {
            if (query.tags.includes(current.id)) onQuery({ tags: query.tags.filter((tag) => tag !== current.id) });
            void library.removeTag(current.id);
          } else {
            if (query.tags.includes(current.id)) onQuery({ tags: [...new Set(query.tags.map((tag) => (tag === current.id ? current.into : tag)))] });
            void library.combineTags(current.id, current.into);
          }
        }}
      />
    </nav>
  );
}

/* The new tag's color: the swatch alone, as a small ring at the field's start (ColorSelect), opening the tag colors; its Tooltip names the color. */
function TagColorButton({ value, onChange }: { value: TagColor; onChange: (color: TagColor) => void }) {
  return <ColorSelect size="sm" label="Tag color" value={value} onChange={(next) => onChange(next as TagColor)} colors={hues.filter((hue) => (TAG_COLORS as readonly string[]).includes(hue.id))} />;
}

function SidebarRowsSkeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-2 px-2 py-1" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex h-5 items-center gap-2">
          <Skeleton className="size-4" />
          <Skeleton className={index % 2 ? "h-3 w-24" : "h-3 w-32"} />
        </div>
      ))}
    </div>
  );
}
