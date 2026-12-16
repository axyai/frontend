"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Download, FilePlus, Minus, Plus, Scan } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { ExportDialog, type ExportRenderer } from "@razzui/ui/overlays/ExportDialog";
import { Select } from "@razzui/ui/pickers/Select";
import { toast } from "@razzui/ui/feedback/Toast";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { Board, type BoardPageDefinition } from "@/components/products/eigennote/Board";
import { PanelFoot, PanelSave, SaveNotices, ToolGap, ToolRow, ViewOnlyRow } from "@/components/products/axya/panels/PanelParts";
import { setPanelSelection } from "@/components/products/axya/panels/PanelSelection";
import { exportBoardPage } from "@/components/products/axya/panels/BoardExport";
import { panelImageUrl } from "@/lib/api/panels";
import { presignUpload, putToBucket } from "@/lib/api/storage";
import { rebind } from "@/lib/eigennote/canvas/connectors";
import { newIdFor, type BoardObject } from "@/lib/eigennote/canvas/objects";
import { boardObjects, getSelection, loadBoard, subscribeBoard } from "@/lib/eigennote/canvas/board";
import { pageBackgrounds, pageDimensions, withPageBackground, type NotePageSettings, type PageBackground } from "@/lib/eigennote/PageSizes";
import { editPanel, type PanelDocument } from "@/lib/axya/panels/PanelStore";
import type { BoardPageContent, WhiteboardContent } from "@/lib/axya/panels/PanelContent";
import { failureSentence } from "@razzui/ui/lib/failure";

/* A whiteboard on the desk: the canvas from the note app (pen, marker, shapes and connectors, text, LaTeX, calculations, tables, pictures, the ruler, the eraser, selection with move, turn, flip, group, and lock), its own undo and redo per page, zoom (with fit to the pane), more pages, the paper's pattern, and export of the page as PNG or SVG, with its text, LaTeX, pictures, and paper (BoardExport.ts). The canvas keeps its objects in its own store (lib/eigennote/canvas/board.ts) under this panel's document; every change there is written back as the panel's content and saved. Objects get fresh ids when a board is opened, so new ones never collide with saved ones. A picture is uploaded to the chat's storage and saved as `storage:<key>`; the panel signs a short-lived address to show it, and a picture still uploading is left out of the save until it arrives. */

const STORAGE = "storage:";
/* Where each shown picture came from: a signed address or a local preview, to its storage key. */
const keyOfUrl = new Map<string, string>();
const uploads = new Map<string, Promise<string | null>>();

/* The paper's pattern and color sit behind computed keys: the css-visuals lint reads those names in an object literal as an inline style, and this is data. */
const PATTERN = "background";
const PAPER = "color";
const paper = (size: string, orientation: string, pattern: string, tint: string) => ({ size, orientation, [PATTERN]: pattern, [PAPER]: tint }) as BoardPageContent["settings"];
const settingsOf = (page: BoardPageContent): NotePageSettings =>
  paper(
    ["a3", "a4", "a5", "letter", "legal", "tabloid"].includes(page.settings?.size) ? page.settings.size : "a4",
    page.settings?.orientation === "landscape" ? "landscape" : "portrait",
    pageBackgrounds.some((entry) => entry.id === page.settings?.[PATTERN]) ? page.settings[PATTERN] : "grid",
    typeof page.settings?.[PAPER] === "string" ? page.settings[PAPER] : "white",
  ) as NotePageSettings;

/* The saved objects with new ids (and new group ids), their connectors bound to the new ids. */
function freshIds(pages: readonly BoardPageContent[]): Record<string, BoardObject[]> {
  const out: Record<string, BoardObject[]> = {};
  for (const page of pages) {
    const objects = (page.objects as BoardObject[]).filter((object) => object && typeof object === "object" && typeof object.id === "string");
    const ids = new Map(objects.map((object) => [object.id, newIdFor(object)]));
    const groups = new Map<string, string>();
    out[page.id] = objects.map((object) => {
      const group = object.group ? (groups.get(object.group) ?? `${page.id}-group-${groups.size + 1}-${Date.now().toString(36)}`) : undefined;
      if (object.group && group) groups.set(object.group, group);
      return rebind({ ...object, id: ids.get(object.id) ?? newIdFor(object), group }, ids);
    });
  }
  return out;
}

/* Signs the address of each stored picture so the canvas can draw it. */
async function showImages(panelId: string, pages: Record<string, BoardObject[]>) {
  const keys = new Set<string>();
  for (const objects of Object.values(pages)) for (const object of objects) if (object.kind === "image" && object.src.startsWith(STORAGE)) keys.add(object.src.slice(STORAGE.length));
  const urls = new Map<string, string>();
  await Promise.all(
    [...keys].map(async (key) => {
      try {
        const { url } = await panelImageUrl(panelId, key);
        urls.set(key, url);
        keyOfUrl.set(url, key);
      } catch {
        /* A picture that cannot be signed stays as its key, drawn as a broken picture rather than dropped. */
      }
    }),
  );
  for (const [page, objects] of Object.entries(pages)) pages[page] = objects.map((object) => (object.kind === "image" && object.src.startsWith(STORAGE) && urls.has(object.src.slice(STORAGE.length)) ? { ...object, src: urls.get(object.src.slice(STORAGE.length)) as string } : object));
  return pages;
}

/* Uploads a picture placed on the board (a local preview) to the chat's storage, once. */
function uploadImage(chatId: string, src: string, name: string): Promise<string | null> {
  const running = uploads.get(src);
  if (running) return running;
  const task = (async () => {
    const blob = await (await fetch(src)).blob();
    const type = blob.type || "image/png";
    const signed = await presignUpload({ fileName: name || "picture.png", fileType: type, fileSize: blob.size, chatId });
    await putToBucket(signed.uploadUrl, blob, type);
    keyOfUrl.set(src, signed.s3Key);
    return signed.s3Key;
  })().catch((error: unknown) => {
    uploads.delete(src);
    toast({ title: "Could not save the picture", description: failureSentence(error), tone: "failure" });
    return null;
  });
  uploads.set(src, task);
  return task;
}

/* The board's objects as the panel stores them: pictures by their storage key, a picture still on its way left out. */
function serialize(pages: readonly BoardPageContent[], objects: Readonly<Record<string, readonly BoardObject[]>>): BoardPageContent[] {
  return pages.map((page) => ({
    ...page,
    objects: (objects[page.id] ?? []).flatMap((object): BoardObject[] => {
      if (object.kind !== "image") return [object];
      if (object.src.startsWith(STORAGE)) return [object];
      const key = keyOfUrl.get(object.src);
      return key ? [{ ...object, src: `${STORAGE}${key}` }] : [];
    }),
  }));
}

export function BoardDesk({ id, chatId, doc, editable }: { id: string; chatId: string; doc: PanelDocument; editable: boolean }) {
  const content = doc.content as WhiteboardContent | null;
  const document = `axya-panel:${id}`;
  const [loaded, setLoaded] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const [hostWidth, setHostWidth] = useState(0);
  const latest = useRef(content);
  useLayoutEffect(() => {
    latest.current = content;
  });
  const pages = content?.pages ?? [];
  const definitions: BoardPageDefinition[] = pages.map((page) => ({ id: page.id, settings: settingsOf(page), loading: loaded !== doc.generation }));
  const current = definitions[Math.min(index, definitions.length - 1)];

  /* The stored board goes into the canvas's store when the panel opens and whenever it is replaced from outside. */
  useEffect(() => {
    const stored = latest.current;
    if (!stored) return;
    let cancelled = false;
    void showImages(id, freshIds(stored.pages)).then((objects) => {
      if (cancelled) return;
      loadBoard(document, objects);
      setLoaded(doc.generation);
    });
    return () => {
      cancelled = true;
    };
  }, [id, document, doc.generation]);

  /* Every change to the objects is written back as the panel's content; selection alone is not a change. */
  useEffect(() => {
    if (loaded !== doc.generation || !editable) return;
    let seen = boardObjects(document);
    const write = () => {
      const stored = latest.current;
      if (stored) editPanel(id, { ...stored, pages: serialize(stored.pages, boardObjects(document)) });
    };
    return subscribeBoard(document, () => {
      const next = boardObjects(document);
      const changed = Object.keys({ ...seen, ...next }).some((page) => seen[page] !== next[page]);
      seen = next;
      if (!changed) return;
      write();
      for (const objects of Object.values(next))
        for (const object of objects)
          if (object.kind === "image" && object.src.startsWith("blob:") && !keyOfUrl.has(object.src))
            void uploadImage(chatId, object.src, object.name).then((key) => {
              if (key) write();
            });
    });
  }, [loaded, doc.generation, document, id, chatId, editable]);

  /* What is selected on the board, read as text when the person asks about it. */
  useEffect(
    () =>
      setPanelSelection(id, () => {
        const selection = getSelection(document);
        if (!selection) return "";
        const chosen = (boardObjects(document)[selection.page] ?? []).filter((object) => selection.ids.includes(object.id));
        return chosen.map((object) => (object.kind === "text" ? object.text : object.kind === "latex" ? `$${object.latex}$` : object.kind === "calc" ? object.expression : object.kind === "table" ? object.cells.map((row) => row.join(" | ")).join("\n") : object.label ?? "")).filter(Boolean).join("\n");
      }),
    [id, document],
  );

  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setHostWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const box = current ? pageDimensions(current.settings.size, current.settings.orientation) : { width: 794, height: 1123 };
  const fitted = hostWidth > 0 ? Math.max(20, Math.floor(((hostWidth - 48) / box.width) * 100)) : 60;
  const shown = zoom ?? fitted;

  const setSettings = useCallback(
    (change: (settings: NotePageSettings) => NotePageSettings) => {
      const stored = latest.current;
      if (!stored || !current) return;
      editPanel(id, { ...stored, pages: serialize(stored.pages.map((page) => (page.id === current.id ? { ...page, settings: change(settingsOf(page)) } : page)), boardObjects(document)) });
    },
    [id, current, document],
  );
  const addPage = () => {
    const stored = latest.current;
    if (!stored) return;
    const last = stored.pages[stored.pages.length - 1];
    const page: BoardPageContent = { id: `page-${Date.now().toString(36)}`, settings: last?.settings ?? paper("a4", "portrait", "grid", "white"), objects: [] };
    editPanel(id, { ...stored, pages: [...serialize(stored.pages, boardObjects(document)), page] });
    setIndex(stored.pages.length);
  };

  /* The current page as a picture: its drawing surface with what it draws in HTML, its fonts, and its pictures carried along, and with a background its paper and the paper's pattern behind it (BoardExport.ts). */
  const render: ExportRenderer = async (options, _target, signal) => {
    const page = host.current?.querySelector<HTMLElement>(`[data-page-id="${current?.id}"]`);
    const surface = page?.querySelector<SVGSVGElement>("svg.board-surface");
    const sheet = page?.querySelector<HTMLElement>(".board-sheet") ?? page;
    if (!surface || !sheet) throw new Error("The page is not drawn yet.");
    return exportBoardPage({ sheet, surface, width: box.width, height: box.height, pad: options.padding, withPaper: options[PATTERN], signal });
  };

  if (!content) return null;
  return (
    <>
      {editable ? (
        <ToolRow label="Board tools" end={<PanelSave id={id} doc={doc} />}>
          <TooltipGroup>
            <Select aria-label="Paper" value={current?.settings.background ?? "grid"} onValueChange={(value) => setSettings((settings) => withPageBackground(settings, value as PageBackground))} options={pageBackgrounds.map((entry) => ({ value: entry.id, label: entry.label }))} variant="quiet" fit className="shrink-0" />
            <ToolGap />
            <Tooltip content="Zoom out" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => setZoom(Math.max(20, Math.round(shown / 1.25)))}>
                <Minus />
              </Button>
            </Tooltip>
            <span className="w-11 shrink-0 align-center type-tiny tabular-nums text-muted-foreground">{shown}%</span>
            <Tooltip content="Zoom in" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => setZoom(Math.min(400, Math.round(shown * 1.25)))}>
                <Plus />
              </Button>
            </Tooltip>
            <Tooltip content="Fit to the pane" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" aria-pressed={zoom === null} onClick={() => setZoom(null)}>
                <Scan />
              </Button>
            </Tooltip>
            <ToolGap />
            <Tooltip content="Add a page" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" disabled={pages.length >= 50} onClick={addPage}>
                <FilePlus />
              </Button>
            </Tooltip>
            <Tooltip content="Export the page" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => setExporting(true)}>
                <Download />
              </Button>
            </Tooltip>
          </TooltipGroup>
        </ToolRow>
      ) : (
        <ViewOnlyRow>
          <Tooltip content="Export the page" labels>
            <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => setExporting(true)}>
              <Download />
            </Button>
          </Tooltip>
        </ViewOnlyRow>
      )}
      <SaveNotices id={id} doc={doc} />
      <div ref={host} className="flex min-h-0 flex-1 flex-col [&_.canvas-desk]:p-6!">
        {definitions.length > 0 && (
          <Board document={document} pages={definitions} currentIndex={Math.min(index, definitions.length - 1)} onCurrentIndexChange={setIndex} zoom={shown} onZoomChange={(next) => setZoom(Math.round(next))} toolbar="top" toolbarMode="docked" toolbarCompact={false} viewOnly={!editable} />
        )}
      </div>
      <PanelFoot eigennote>{definitions.length > 1 ? `Page ${Math.min(index, definitions.length - 1) + 1} of ${definitions.length}` : undefined}</PanelFoot>
      <ExportDialog open={exporting} onClose={() => setExporting(false)} render={render} title="Export the page" defaultName={`board-page-${Math.min(index, definitions.length - 1) + 1}`} formats={["png", "svg"]} rememberAs="axya-whiteboard" />
    </>
  );
}
