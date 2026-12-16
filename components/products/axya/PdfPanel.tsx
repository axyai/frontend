"use client";

import { ToolGap } from "@/components/products/axya/panels/PanelParts";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type RefCallback,
  type RefObject,
} from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowUp, ChevronLeft, ChevronRight, Contrast, Copy, Expand, FilePlus, FileText, Link, ListFilter, MessageCircle, MessageSquarePlus, Minus, MoreVertical, Pencil, Plus, Scan, Search, StickyNote, Trash2, Upload, X } from "@razzui/ui/icons";
import { Flashcards } from "@/components/AxyaIcons";
import { toast } from "@razzui/ui/feedback/Toast";
import { saveCardRows } from "@/lib/api/cards";
import { errorMessage } from "@/lib/api/http";
import { refreshCardsDue } from "@/lib/axya/CardsDue";
import { ColorSearchModal } from "@/components/products/axya/ColorSearch";
import { CommentCard } from "@/components/products/axya/CommentCard";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Avatar } from "@razzui/ui/people/Avatar";
import { Button } from "@razzui/ui/buttons/Button";
import { Input } from "@razzui/ui/inputs/Input";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { OPEN_DIALOGS } from "@razzui/ui/overlays/Dialog";
import { DropOverlay } from "@razzui/ui/inputs/DropOverlay";
import { EmptyState } from "@/components/feedback/EmptyState";
import { Loader } from "@razzui/ui/feedback/Loader";
import { Progress } from "@razzui/ui/feedback/Progress";
import { useDropTarget } from "@razzui/ui/lib/useDropTarget";
import { Menu, type MenuSection } from "@razzui/ui/overlays/Menu";
import { ColorDot, ColorSelect, swatchProps } from "@razzui/ui/pickers/ColorSelect";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { AxyaReadFailure } from "@/components/products/axya/Shell";
import { SheetPlaceholder } from "@/components/products/axya/PdfSheet";
import { useShellControls } from "@razzui/ui/workspace/Shell";
import { findPassage, percentRects } from "@/components/products/axya/PdfLocate";
import { canRetryUpload, dismissUpload, readChatPdfs, readerHref, retryReading, retryUpload, uploadChatPdfs, useChatPdfs, type ReaderDoc } from "@/components/products/axya/PdfDocuments";
import { scanPage } from "@/components/products/axya/PdfScan";
import {
  addPdfHighlight,
  defaultHighlightColor,
  highlightColors,
  pdfChatDetail,
  removePdfHighlight,
  retryPdfHighlights,
  updatePdfHighlight,
  usePdfHighlights,
  usePdfHighlightsStatus,
  type HighlightColor,
  type HighlightRect,
  type PdfHighlight,
} from "@/lib/axya/PdfAnnotations";
import { getPdfPageText, getPdfRow } from "@/lib/api/pdfs";
import { ApiError } from "@/lib/api/http";
import { MAX_UPLOAD_LABEL } from "@/lib/api/storage";
import { openPlans, sizeLabel, uploadAllowance, usePlanUsage } from "@/lib/axya/PlanUsage";
import { useAxyaMe } from "@/lib/axya/Me";
import { regionBounds } from "@razzui/ui/lib/region";
import { cn } from "@razzui/ui/lib/utils";
import { failureSentence, UNREACHABLE } from "@razzui/ui/lib/failure";
import { PdfLibraryButton } from "@/components/products/axya/PdfLibraryButton";
import { PdfTrashButton } from "@/components/products/axya/PdfTrashButton";
import { PdfFetchDialog } from "@/components/products/axya/PdfFetchDialog";

/* The reader: a chat's real PDFs beside the conversation, after Axya's PDFPanel, PDFViewer, HighlightPopup, ExistingHighlightPopup, HighlightTooltip, and CommentInput. Pages are drawn by pdf.js in the browser only (PdfViewer.tsx, loaded with ssr off) with its text layer for selection, in one continuous scroll that draws only the pages near the view. Select text to highlight it in one of the six colors, comment on it, copy it, or add it to the chat as a quote; hover or focus a mark for who made it and when, press it to edit its comment, recolor, copy, or delete it (at once, with Undo in its toast); filter by color, search by color, and list every annotation. Marks are stored through the backend (lib/axya/PdfAnnotations.ts) as page percentages, so they hold at any zoom. Zoom, fit width, fit page, paging with the page count, and inversion act on the pages; the paper stays white in every theme. A chat's papers are tabs (PdfDocuments.ts); a PDF dropped anywhere on the panel, or chosen with Upload, is uploaded for real and shows at once from the file while it uploads, then "Reading the paper" while the server reads its text, then ready. A cited source or a quoted passage opens here (`goTo`): the reader switches to its PDF, scrolls to its page, and marks the exact passage from its stored offsets (the page's text from the server, found in the text layer), pulsing it briefly; when it cannot be found, the page opens and a quiet line says so. `state` forces a look for the library; without it the panel shows what its data says. */

const PdfViewer = dynamic(() => import("@/components/products/axya/PdfViewer").then((mod) => mod.PdfViewer), {
  ssr: false,
  loading: () => null,
});

/* A request from outside to show a page of a PDF, such as a cited source: by its id when known (else by file name), with the passage to mark (its text, and its offsets in the server's text of the page). The id changes per request so the same passage can be asked for twice. */
export type PdfGoTo = { id: number; fileName: string; page: number; pdfId?: string; text?: string; start?: number | null; end?: number | null };

/* `detail` says where the passage came from: the PDF's id, and for a passage that is already a mark, its highlight id and color (a highlight color id or a custom hex), so a host can turn it into a context chip and a quote. */
export type PdfAddToChat = (
  text: string,
  page: number,
  fileName: string,
  detail?: { documentId: string; highlightId?: string; color?: string },
) => void;

/* What the panel shows: the pages (ready), the chat's papers being read (loading), no papers yet (empty), every tab closed (no-selection), a paper whose text the server is reading (extracting), or one it could not read (extraction-failed). */
export const axyaPdfStates = ["ready", "loading", "empty", "no-selection", "extracting", "extraction-failed"] as const;
export type AxyaPdfState = (typeof axyaPdfStates)[number];

const PDF_ACCEPT = ".pdf,application/pdf";
const ZOOM_STEP = 10;
const MIN_ZOOM = 25;
const MAX_ZOOM = 400;
/* How long the "ready" line stays after a paper is read, and how long a mark pulses. */
const READY_NOTE_MS = 6000;
const PULSE_MS = 2400;

type Point = { x: number; y: number };
type Selection = {
  text: string;
  pageNumber: number;
  rects: HighlightRect[];
  at: Point;
};
type Popover =
  | { kind: "new"; selection: Selection }
  | { kind: "existing"; highlight: PdfHighlight; at: Point }
  | null;

/* The passage a source or quote asked for: what to find, where, and once looked for, its rectangles and whether it was found whole. It is drawn on the white paper in a fixed blue with a darker ring, the same in every theme, since the paper is. */
type Mark = {
  key: number;
  pdfId: string;
  page: number;
  text: string | null;
  near: number | null;
  rects: HighlightRect[] | null;
  /* "page": a scan, whose words have no positions, so its page is marked whole. */
  found: "looking" | "whole" | "part" | "missing" | "page";
};

const reduceMotion = () => typeof document !== "undefined" && (document.documentElement.dataset.motion === "reduced" || document.documentElement.dataset.motion === "off");

function CommentInput({
  value,
  onChange,
  onSave,
  onCancel,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
  placeholder: string;
}) {
  return (
    <form
      className="flex w-64 items-end gap-1 p-1"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <textarea
        autoFocus
        aria-label="Comment"
        className="min-h-8 w-full resize-none px-2 py-1.5 type-small border-0 bg-transparent text-foreground outline-none [field-sizing:content] placeholder:text-muted-foreground"
        rows={1}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            onSave();
          }
          if (event.key === "Escape") {
            /* Escape leaves the comment, not the whole popover. */
            event.stopPropagation();
            onCancel();
          }
        }}
      />
      <Button
        icon
        type="submit"
        className="size-8 min-h-8"
        aria-label="Save comment"
        disabled={!value.trim()}
      >
        <ArrowUp />
      </Button>
    </form>
  );
}

export function AxyaPdfPanel({
  frameRef,
  viewportRef,
  pageWidth,
  onAddToChat,
  goTo,
  state: forced,
  chatId = "",
  viewOnly = false,
}: {
  frameRef: RefCallback<HTMLDivElement>;
  viewportRef: RefObject<HTMLDivElement | null>;
  /* Unzoomed A4 width from the shared frame measurement: 100% zoom fits an A4 page in the frame. */
  pageWidth: number;
  onAddToChat?: PdfAddToChat;
  goTo?: PdfGoTo | null;
  /* Forces a look for the library; by default the panel shows what its data says. */
  state?: AxyaPdfState;
  /* Accepted for the library's sake; the reader draws no sample people on real papers. */
  presence?: boolean;
  /* The chat whose papers these are. */
  chatId?: string;
  /* A viewer reads, selects, and adds to the chat, but marks nothing and uploads nothing. */
  viewOnly?: boolean;
}) {
  const library = useChatPdfs(chatId);
  const me = useAxyaMe().user;
  /* The largest file the person's plan uploads, for the empty reader's line; the server's ceiling until the plan is known. */
  const planUsage = usePlanUsage(Boolean(me));
  const uploadLabel = planUsage.status === "ready" ? sizeLabel(uploadAllowance(planUsage.usage).bytes) : MAX_UPLOAD_LABEL;
  const { mobile } = useShellControls();
  const docs = library.docs;
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const tabs = docs.filter((doc) => !closed.has(doc.id));
  const doc: ReaderDoc | null = tabs.find((entry) => entry.id === documentId) ?? tabs[tabs.length - 1] ?? null;
  const pdfId = doc && !doc.id.startsWith("upload-") ? doc.id : "";
  const highlights = usePdfHighlights(pdfId);
  const marks = usePdfHighlightsStatus(pdfId);
  const [zoom, setZoom] = useState(100);
  /* The pages fit the pane's width (never past 100%) until the reader zooms; from then the chosen zoom holds. */
  const [autoFit, setAutoFit] = useState(true);
  const zoomTo = (next: number | ((value: number) => number)) => {
    setAutoFit(false);
    setZoom(next);
  };
  const [inverted, setInverted] = useState(false);
  const [color, setColor] = useState<HighlightColor>(defaultHighlightColor);
  const [filter, setFilter] = useState<HighlightColor | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [info, setInfo] = useState<{ docId: string; pages: number; aspect: number } | null>(null);
  const [openError, setOpenError] = useState<{ docId: string; message: string } | null>(null);
  const [popover, setPopover] = useState<Popover>(null);
  const [hovered, setHovered] = useState<{ highlight: PdfHighlight; at: Point } | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [pulsing, setPulsing] = useState<string | null>(null);
  /* A mark has no trash: it goes at once, and its toast's Undo brings it back (lib/axya/PdfAnnotations.ts). */
  const deleteMark = (highlight: PdfHighlight) => {
    removePdfHighlight(pdfId, highlight.id);
    setPopover(null);
  };
  const [colorSearch, setColorSearch] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [scroll, setScroll] = useState<{ key: number; page: number } | null>(null);
  const [mark, setMark] = useState<Mark | null>(null);
  const [markPulse, setMarkPulse] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const pagesRef = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const panelRoot = useRef<HTMLDivElement>(null);
  const notesId = useId();
  const scale = zoom / 100;
  const width = Math.max(0, pageWidth * scale);
  const pages = info && doc && info.docId === doc.id ? info.pages : null;
  const aspect = info && doc && info.docId === doc.id ? info.aspect : 297 / 210;
  const visible = filter ? highlights.filter((entry) => entry.tone === filter) : highlights;
  const failedOpen = openError && doc && openError.docId === doc.id ? openError.message : null;

  /* A paper just added (an upload from here or from the composer) is shown. */
  const [seenFocus, setSeenFocus] = useState<number | null>(null);
  if (library.focus && library.focus.key !== seenFocus) {
    setSeenFocus(library.focus.key);
    setDocumentId(library.focus.id);
    if (closed.has(library.focus.id)) setClosed((current) => new Set([...current].filter((id) => id !== library.focus?.id)));
    setCurrentPage(1);
  }

  const realState: AxyaPdfState =
    library.status === "loading" ? "loading" : docs.length === 0 ? "empty" : tabs.length === 0 ? "no-selection" : doc?.status === "pending" ? "extracting" : doc?.status === "failed" ? "extraction-failed" : "ready";
  const view = forced ?? realState;
  /* A paper is on screen. */
  const showing = view !== "empty" && view !== "no-selection" && view !== "loading" && doc !== null;
  const textReady = showing && doc?.status === "ready";
  const markable = !viewOnly && textReady && Boolean(pdfId);
  const paging = !showing || pages === null || failedOpen !== null;

  /* The "read" line shows for a moment after this paper's text becomes ready while it is open. */
  const [readyNote, setReadyNote] = useState<string | null>(null);
  const lastStatus = useRef<{ id: string | null; status: string | null }>({ id: null, status: null });
  useEffect(() => {
    const before = lastStatus.current;
    lastStatus.current = { id: doc?.id ?? null, status: doc?.status ?? null };
    if (!doc || before.id !== doc.id || before.status === doc.status) return;
    if (doc.status === "ready" && before.status === "pending") {
      setReadyNote(doc.id);
      setAnnouncement(`${doc.fileName} is read. You can ask about it in the chat.`);
      const timer = window.setTimeout(() => setReadyNote(null), READY_NOTE_MS);
      return () => window.clearTimeout(timer);
    }
  }, [doc]);

  const openFiles = (files: File[]) => {
    if (files.length === 0 || !chatId) return;
    uploadChatPdfs(chatId, files);
    setPopover(null);
    setAnnouncement(files.length === 1 ? `Uploading ${files[0].name}` : `Uploading ${files.length} PDFs`);
  };
  const drop = useDropTarget({
    accept: PDF_ACCEPT,
    typeReason: "Only PDF files",
    disabled: viewOnly,
    disabledReason: "You can read this chat but not add papers to it",
    onDrop: (accepted, refused) => {
      openFiles(accepted);
      if (refused.length > 0) toast({ title: "Only PDF files can be added here", tone: "failure" });
    },
  });

  const selectDocument = (id: string) => {
    setDocumentId(id);
    setCurrentPage(1);
    setPopover(null);
    setFilter(null);
  };
  const closeTab = (id: string) => {
    setClosed((current) => new Set(current).add(id));
    setPopover(null);
    const entry = docs.find((item) => item.id === id);
    if (entry?.status === "upload-failed") dismissUpload(chatId, id);
  };
  const reopen = () => {
    setClosed(new Set());
    const last = docs[docs.length - 1];
    if (last) selectDocument(last.id);
  };

  const router = useRouter();
  const openElsewhere = (request: PdfGoTo) => {
    if (!request.pdfId) return;
    getPdfRow(request.pdfId).then(
      (row) => {
        if (row.chat_id === chatId) {
          void readChatPdfs(chatId);
          return;
        }
        setAnnouncement(`Opening ${row.file_name} in the chat that holds it.`);
        router.push(readerHref({ id: row.id, chat_id: row.chat_id }, request.page, request.start != null && request.end != null ? { start: request.start, end: request.end } : null));
      },
      (error: unknown) => {
        const gone = error instanceof ApiError && error.status === 404;
        toast(
          gone
            ? { title: "That paper is in a chat you cannot open", description: `${request.fileName || "The paper"} is in a chat you are not in, so it cannot open here. Ask whoever added it to add you to that chat, or to add the paper to this one.`, tone: "neutral" }
            : { title: "Could not open the paper", description: failureSentence(error), tone: "failure" },
        );
      },
    );
  };

  /* Honour a go-to once per request id, once the chat's papers are known: switch to its PDF, scroll to its page, and look for its passage. */
  const seenGoTo = useRef<number | null>(null);
  const papersKnown = library.status !== "loading";
  useEffect(() => {
    if (!goTo || goTo.id === seenGoTo.current || !papersKnown) return;
    /* Applied on the next frame, as a request from outside the panel. */
    const frame = requestAnimationFrame(() => {
      seenGoTo.current = goTo.id;
      const target = docs.find((entry) => (goTo.pdfId ? entry.id === goTo.pdfId : entry.fileName === goTo.fileName));
      if (!target && goTo.pdfId) {
        /* A source from another chat of the project (answers search the papers of every chat the asker may read): that chat opens on the paper with the passage marked, for someone who may read it. */
        setMark(null);
        openElsewhere(goTo);
        return;
      }
      if (!target) {
        setMark(null);
        setAnnouncement(`${goTo.fileName || "That paper"} is not among this chat's papers any more.`);
        toast({ title: "That paper is not in this chat any more", description: goTo.fileName || undefined, tone: "failure" });
        return;
      }
      setDocumentId(target.id);
      setFilter(null);
      setClosed((current) => (current.has(target.id) ? new Set([...current].filter((id) => id !== target.id)) : current));
      setCurrentPage(goTo.page);
      setScroll({ key: goTo.id, page: goTo.page });
      setPopover(null);
      setMark(goTo.text || goTo.start != null ? { key: goTo.id, pdfId: target.id, page: goTo.page, text: goTo.text ?? null, near: null, rects: target.scan ? [] : null, found: target.scan ? "page" : "looking" } : null);
    });
    return () => cancelAnimationFrame(frame);
    // A go-to is read once per id; the list it is looked up in is current at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo, papersKnown]);

  /* With stored offsets, the exact passage is the server's text of the page between them; the snippet stands in until it arrives (or if it cannot). */
  useEffect(() => {
    if (!goTo || !mark || mark.key !== goTo.id || goTo.start == null || goTo.end == null || !goTo.pdfId) return;
    const controller = new AbortController();
    const { start, end } = goTo;
    getPdfPageText(goTo.pdfId, goTo.page, controller.signal).then(
      (page) => {
        const passage = page.text.slice(start, end);
        if (!passage.trim()) return;
        setMark((current) => (current && current.key === goTo.id && current.found !== "page" ? { ...current, text: passage, near: page.text.length ? start / page.text.length : null, rects: null, found: "looking" } : current));
      },
      () => undefined,
    );
    return () => controller.abort();
    // The request is per go-to; the mark's own changes must not ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo?.id, mark?.key]);

  /* Look for the mark's passage in its page's text layer, now if the page is drawn, else when it is (onTextLayer). */
  const locateMark = useCallback((page: number, sheet: HTMLElement) => {
    setMark((current) => {
      if (!current || current.page !== page || !current.text || current.rects) return current;
      const layer = sheet.querySelector(".textLayer");
      if (!layer || !(layer.textContent ?? "").trim()) return current;
      const found = findPassage(layer, current.text, current.near);
      if (!found) return { ...current, rects: [], found: "missing" };
      const rects = percentRects(sheet, found.range);
      return { ...current, rects, found: rects.length ? (found.whole ? "whole" : "part") : "missing" };
    });
  }, []);
  useEffect(() => {
    if (!mark || mark.rects || !mark.text) return;
    const sheet = pagesRef.current?.querySelector<HTMLElement>(`[data-pdf-sheet][data-page-number="${mark.page}"]`);
    if (sheet) locateMark(mark.page, sheet);
  }, [mark, locateMark]);

  /* Once found, the passage is brought to the middle of the view and pulses; when it cannot be found, a quiet line says so. */
  const centred = useRef<number | null>(null);
  useEffect(() => {
    if (!mark || mark.rects === null || centred.current === mark.key) return;
    centred.current = mark.key;
    if (mark.found === "missing") return;
    /* A scan's page is marked whole: the reader is already at the page, so its outline pulses and nothing is centred. */
    if (mark.found === "page") {
      const start = requestAnimationFrame(() => setMarkPulse(true));
      const stop = window.setTimeout(() => setMarkPulse(false), PULSE_MS);
      return () => {
        cancelAnimationFrame(start);
        window.clearTimeout(stop);
      };
    }
    /* A phone's sheet opens at half height over a full-height pane, so there the passage goes to the top of the view, where it is seen. */
    const centre = (behavior: ScrollBehavior) => pagesRef.current?.querySelector<HTMLElement>("[data-pdf-passage]")?.scrollIntoView({ block: mobile ? "start" : "center", inline: "nearest", behavior });
    const frame = requestAnimationFrame(() => {
      setMarkPulse(true);
      centre(reduceMotion() ? "auto" : "smooth");
    });
    /* Pages around it are still being drawn (and a phone's sheet still opening), which can move it; it is brought back once things settle, unless the reader has scrolled away. */
    const viewport = viewportRef.current;
    let moved = false;
    const away = () => {
      moved = true;
    };
    viewport?.addEventListener("wheel", away, { passive: true });
    viewport?.addEventListener("touchmove", away, { passive: true });
    const settle = window.setTimeout(() => {
      if (!moved) centre("auto");
    }, 900);
    const timer = window.setTimeout(() => setMarkPulse(false), PULSE_MS);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      window.clearTimeout(timer);
      viewport?.removeEventListener("wheel", away);
      viewport?.removeEventListener("touchmove", away);
    };
  }, [mark, mobile, viewportRef]);

  useEffect(() => {
    if (!pulsing) return;
    const timer = window.setTimeout(() => setPulsing(null), PULSE_MS);
    return () => window.clearTimeout(timer);
  }, [pulsing]);
  useEffect(
    () => () => {
      if (hoverTimer.current) clearTimeout(hoverTimer.current);
    },
    [],
  );

  const scrollToPage = (pageNumber: number) => {
    const target = Math.min(Math.max(1, pageNumber), pages ?? pageNumber);
    setScroll((current) => ({ key: (current?.key ?? 0) + 1, page: target }));
    setCurrentPage(target);
  };
  const fitWidth = () => {
    const viewport = viewportRef.current;
    if (!viewport || pageWidth <= 0) return;
    zoomTo(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.floor(((viewport.clientWidth - 24) / pageWidth) * 100))));
  };
  /* While fitting, the zoom follows the pane: the page's width less the 12px padding each side, never past 100%. */
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!autoFit || !viewport || pageWidth <= 0) return;
    const fit = () => setZoom(Math.min(100, Math.max(MIN_ZOOM, Math.floor(((viewport.clientWidth - 24) / pageWidth) * 100))));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [autoFit, pageWidth]);
  const fitPage = () => {
    const viewport = viewportRef.current;
    if (!viewport || pageWidth <= 0) return;
    const byWidth = (viewport.clientWidth - 24) / pageWidth;
    const byHeight = (viewport.clientHeight - 24) / (pageWidth * aspect);
    zoomTo(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.floor(Math.min(byWidth, byHeight) * 100))));
    requestAnimationFrame(() => scrollToPage(currentPage));
  };

  /* Ctrl or Cmd with the wheel zooms the pages (a trackpad's pinch arrives the same way), and so does a two-finger pinch on a touch screen; the point under the pointer or between the fingers stays where it is. */
  const anchor = useRef<{ x: number; y: number; from: number } | null>(null);
  const zoomRef = useRef(zoom);
  const zoomAround = useCallback((next: number, x: number, y: number) => {
    const target = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(next)));
    if (target === zoomRef.current) return;
    anchor.current = { x, y, from: zoomRef.current };
    zoomRef.current = target;
    setAutoFit(false);
    setZoom(target);
  }, [setZoom]);
  useLayoutEffect(() => {
    zoomRef.current = zoom;
    const viewport = viewportRef.current;
    const at = anchor.current;
    if (!viewport || !at) return;
    anchor.current = null;
    const ratio = zoom / at.from;
    viewport.scrollLeft = (viewport.scrollLeft + at.x) * ratio - at.x;
    viewport.scrollTop = (viewport.scrollTop + at.y) * ratio - at.y;
  }, [zoom, viewportRef]);
  /* Listened for on the panel, which outlives the scroller inside it (a pane that opens or turns into a sheet draws a new one), and acted on only over the pages while a paper is shown. */
  const pagingRef = useRef(paging);
  useLayoutEffect(() => {
    pagingRef.current = paging;
  }, [paging]);
  useEffect(() => {
    const root = panelRoot.current;
    if (!root) return;
    const over = (target: EventTarget | null) => {
      const viewport = viewportRef.current;
      return !pagingRef.current && viewport && target instanceof Node && viewport.contains(target) ? viewport : null;
    };
    const local = (viewport: HTMLElement, clientX: number, clientY: number) => {
      const box = viewport.getBoundingClientRect();
      return { x: clientX - box.left, y: clientY - box.top };
    };
    const onWheel = (event: WheelEvent) => {
      const viewport = over(event.target);
      if (!viewport || (!event.ctrlKey && !event.metaKey)) return;
      event.preventDefault();
      const { x, y } = local(viewport, event.clientX, event.clientY);
      /* A mouse wheel's notch is about 100 pixels and moves one step; a trackpad's pinch sends many small deltas and zooms smoothly. */
      const factor = Math.exp(-Math.max(-100, Math.min(100, event.deltaY)) / 100 * (ZOOM_STEP / 100) * 1.1);
      zoomAround(zoomRef.current * factor, x, y);
    };
    let pinch: { distance: number; zoom: number } | null = null;
    const spread = (touches: TouchList) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2 && over(event.target)) pinch = { distance: spread(event.touches), zoom: zoomRef.current };
    };
    const onTouchMove = (event: TouchEvent) => {
      const viewport = over(event.target);
      if (!pinch || !viewport || event.touches.length !== 2) return;
      event.preventDefault();
      const { x, y } = local(viewport, (event.touches[0].clientX + event.touches[1].clientX) / 2, (event.touches[0].clientY + event.touches[1].clientY) / 2);
      /* In steps of five percent, so the pages are not drawn again for every pixel the fingers move. */
      zoomAround(Math.round((pinch.zoom * spread(event.touches)) / pinch.distance / 5) * 5, x, y);
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) pinch = null;
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("touchstart", onTouchStart, { passive: true });
    root.addEventListener("touchmove", onTouchMove, { passive: false });
    root.addEventListener("touchend", onTouchEnd, { passive: true });
    root.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("touchstart", onTouchStart);
      root.removeEventListener("touchmove", onTouchMove);
      root.removeEventListener("touchend", onTouchEnd);
      root.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [viewportRef, zoomAround]);

  /* On a phone the reader is a sheet, whose height would make a whole page tiny, so each paper opens at its width instead. */
  const fitted = useRef<string | null>(null);
  useEffect(() => {
    if (!mobile || !info || fitted.current === info.docId) return;
    fitted.current = info.docId;
    fitWidth();
    // fitWidth reads the viewport as it is when the paper opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mobile, info]);

  /* Whether text on the pages is being selected, which shows the text layer (PdfViewer hides it otherwise). It is written straight onto the pages' element, never through state: a render on the press would rebuild the pages' text layer under the pointer, so the span the press began on would be gone before the browser could start the selection, and nothing could be selected or highlighted. */
  useEffect(() => {
    const mark = (on: boolean) => pagesRef.current?.toggleAttribute("data-selecting", on);
    const check = () => {
      const selection = document.getSelection();
      mark(Boolean(selection && !selection.isCollapsed && selection.anchorNode && pagesRef.current?.contains(selection.anchorNode)));
    };
    const start = (event: PointerEvent) => {
      if (pagesRef.current?.contains(event.target as Node)) mark(true);
    };
    document.addEventListener("selectionchange", check);
    document.addEventListener("pointerdown", start, true);
    return () => {
      document.removeEventListener("selectionchange", check);
      document.removeEventListener("pointerdown", start, true);
    };
  }, []);

  const closePopover = () => {
    setPopover(null);
    window.getSelection()?.removeAllRanges();
  };

  const captureSelection = (event: ReactMouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("[data-pdf-highlight]")) return;
    const selection = window.getSelection();
    const text = selection?.toString().replace(/\s+/g, " ").trim() ?? "";
    if (!selection || !text || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    const start = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
    const page = start?.closest<HTMLElement>("[data-pdf-sheet]");
    if (!page || !pagesRef.current?.contains(page)) return;
    const rects = percentRects(page, range);
    if (rects.length === 0) return;
    const bounds = range.getBoundingClientRect();
    setHovered(null);
    setPopover({
      kind: "new",
      selection: { text, pageNumber: Number(page.dataset.pageNumber), rects, at: { x: bounds.left + bounds.width / 2, y: bounds.bottom + 8 } },
    });
  };

  const addToChat = (text: string, pageNumber: number, highlight?: PdfHighlight) => {
    if (!doc || !pdfId) return;
    onAddToChat?.(text, pageNumber, doc.fileName, pdfChatDetail(pdfId, highlight && !highlight.id.startsWith("local-") ? highlight : highlight ? { id: "", tone: highlight.tone } : undefined));
    setAnnouncement(`Added the passage from page ${pageNumber} to the message`);
    closePopover();
  };

  /* A card from a passage, kept with this chat (lib/api/cards.ts). */
  const makeCard = async (front: string, back: string) => {
    try {
      await saveCardRows([{ front, back }], chatId || null);
      void refreshCardsDue();
      toast({ title: "Card saved", description: "It is on your Cards page, due for review now.", tone: "success" });
      setAnnouncement("Saved a card from the passage");
      closePopover();
    } catch (error) {
      toast({ title: "The card was not saved", description: errorMessage(error), tone: "failure" });
    }
  };

  const copyText = (text: string) => {
    if (!navigator.clipboard) {
      toast({ title: "Could not copy", tone: "failure" });
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => toast({ title: "Copied", tone: "success" }),
      () => toast({ title: "Could not copy", tone: "failure" }),
    );
  };
  /* A menu item has no copied state of its own, so the toast says so, and only once the clipboard has taken the text. */
  const copyContents = (highlight: PdfHighlight) => copyText(highlight.note ? `${highlight.text}\n\nComment: ${highlight.note}` : highlight.text);

  /* Take the reader to a mark: past a color filter that hides it, then to its page with the pulse. */
  const jumpTo = (highlight: PdfHighlight) => {
    if (filter && filter !== highlight.tone) setFilter(null);
    scrollToPage(highlight.pageNumber);
    setPulsing(highlight.id);
  };

  const mine = (highlight: PdfHighlight) => !highlight.authorId || highlight.authorId === me?.id;
  const author = { id: me?.id ?? null, name: me?.name ?? "You" };
  const highlightSelection = (selection: Selection, tone: HighlightColor, note?: string) => {
    if (!pdfId) return;
    setColor(tone);
    const id = addPdfHighlight(pdfId, { pageNumber: selection.pageNumber, text: selection.text, rects: selection.rects, tone, note, isComment: Boolean(note) }, author);
    if (note) setPulsing(id);
    setAnnouncement(note ? "Comment added" : `Highlighted in ${highlightColors.find((entry) => entry.id === tone)?.name.toLowerCase() ?? "a custom color"}`);
    closePopover();
  };

  const existingSections = (highlight: PdfHighlight): MenuSection[] => [
    {
      id: "actions",
      items: [
        { id: "copy", label: "Copy contents", icon: <Copy />, onSelect: () => copyContents(highlight) },
        ...(viewOnly || !mine(highlight)
          ? []
          : [{ id: "delete", label: highlight.isComment ? "Delete comment" : "Delete highlight", icon: <Trash2 />, destructive: true, onSelect: () => deleteMark(highlight) }]),
      ],
    },
  ];

  /* The paper shown keeps its tab in view: one just added sits at the end of the strip, past the edge when the chat has several. */
  const tabStrip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabStrip.current?.querySelector<HTMLElement>("[role=tab][aria-selected=true]")?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
  }, [doc?.id, tabs.length]);

  const tabItems = tabs.map((entry) => ({ id: entry.id, label: entry.fileName, title: entry.fileName }));
  const textTool = !textReady ? { disabled: true } : {};
  const markRects = mark && doc && mark.pdfId === doc.id && mark.rects ? mark.rects : [];

  const overlay = (pageNumber: number) => (
    <>
      {mark && doc && mark.pdfId === doc.id && mark.page === pageNumber && mark.found === "page" && (
        <span
          aria-hidden="true"
          data-pdf-page-mark=""
          data-pulsing={markPulse || undefined}
          className="pointer-events-none absolute inset-0 z-[1] [--hl:color-mix(in_oklch,var(--highlight-blue),black_25%)] border-2 border-(--hl) data-pulsing:[animation:pdf-pulse_1.2s_var(--motion-ease)_2] motion-reduced:data-pulsing:[animation:none] motion-off:data-pulsing:[animation:none]"
        />
      )}
      {mark && doc && mark.pdfId === doc.id && mark.page === pageNumber && markRects.length > 0 && (
        <>
          {markRects.map((rect, index) => (
            <span
              key={`mark-${mark.key}-${index}`}
              aria-hidden="true"
              data-pdf-passage={index === 0 ? "" : undefined}
              data-pulsing={markPulse || undefined}
              className="pointer-events-none absolute z-[1] scroll-mt-12 left-(--x) top-(--y) w-(--w) h-(--h) [--hl:color-mix(in_oklch,var(--highlight-blue),black_25%)] rounded-[2px] bg-[color-mix(in_oklch,var(--highlight-blue)_60%,transparent)] mix-blend-multiply data-pulsing:[animation:pdf-pulse_1.2s_var(--motion-ease)_2] motion-reduced:data-pulsing:[animation:none] motion-off:data-pulsing:[animation:none]"
              style={{ "--x": `${rect.x}%`, "--y": `${rect.y}%`, "--w": `${rect.width}%`, "--h": `${rect.height}%` } as React.CSSProperties}
            />
          ))}
          {/* A rule in the margin beside the whole passage, so it is found at a glance at any zoom. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute z-[1] left-[max(0.4%,calc(var(--x)_-_1.6%))] top-(--y) h-(--h) w-[3px] rounded-full bg-[color-mix(in_oklch,var(--highlight-blue),black_30%)]"
            style={
              {
                "--x": `${Math.min(...markRects.map((rect) => rect.x))}%`,
                "--y": `${Math.min(...markRects.map((rect) => rect.y))}%`,
                "--h": `${Math.max(...markRects.map((rect) => rect.y + rect.height)) - Math.min(...markRects.map((rect) => rect.y))}%`,
              } as React.CSSProperties
            }
          />
        </>
      )}
      {visible
        .filter((highlight) => highlight.pageNumber === pageNumber)
        .map((highlight) =>
          /* A highlight across lines is several rectangles but one mark: only its first is a tab stop and named, the rest answer the pointer. */
          (highlight.rects ?? []).map((rect, rectIndex) => (
            <button
              key={`${highlight.id}-${rectIndex}`}
              type="button"
              tabIndex={rectIndex === 0 ? undefined : -1}
              aria-hidden={rectIndex === 0 ? undefined : true}
              className="absolute z-[2] left-(--x) top-(--y) w-(--w) h-(--h) [--hl:var(--muted-foreground)] data-[color=custom]:[--hl:var(--swatch,var(--muted-foreground))] data-[color=yellow]:[--hl:var(--highlight-yellow)] data-[color=green]:[--hl:var(--highlight-green)] data-[color=blue]:[--hl:var(--highlight-blue)] data-[color=red]:[--hl:var(--highlight-red)] data-[color=purple]:[--hl:var(--highlight-purple)] data-[color=orange]:[--hl:var(--highlight-orange)] border-0 p-0 rounded-none bg-[color-mix(in_oklch,var(--hl)_40%,transparent)] mix-blend-multiply cursor-pointer data-comment:after:content-[''] data-comment:after:absolute data-comment:after:inset-x-0 data-comment:after:top-full data-comment:after:h-[3px] data-comment:after:bg-(--hl) data-pulsing:[animation:pdf-pulse_1.2s_var(--motion-ease)_2] motion-reduced:data-pulsing:[animation:none] motion-reduced:data-pulsing:outline-2 motion-reduced:data-pulsing:outline-(--hl) motion-off:data-pulsing:[animation:none] motion-off:data-pulsing:outline-2 motion-off:data-pulsing:outline-(--hl)"
              data-pdf-highlight={highlight.id}
              data-color={swatchProps(highlight.tone, highlightColors)["data-color"]}
              data-comment={highlight.isComment || undefined}
              data-pulsing={pulsing === highlight.id || undefined}
              style={{ ...swatchProps(highlight.tone, highlightColors).style, "--x": `${rect.x}%`, "--y": `${rect.y}%`, "--w": `${rect.width}%`, "--h": `${rect.height}%` } as React.CSSProperties}
              aria-label={highlight.isComment ? `Comment by ${highlight.createdBy}: ${highlight.note}` : `Highlight by ${highlight.createdBy}: ${highlight.text}`}
              onClick={(event) => {
                event.stopPropagation();
                const box = event.currentTarget.getBoundingClientRect();
                setHovered(null);
                setPopover({ kind: "existing", highlight, at: { x: box.left + box.width / 2, y: box.bottom + 8 } });
              }}
              onMouseEnter={(event) => {
                if (hoverTimer.current) clearTimeout(hoverTimer.current);
                const box = event.currentTarget.getBoundingClientRect();
                setHovered({ highlight, at: { x: box.left + box.width / 2, y: box.bottom + 6 } });
              }}
              onFocus={(event) => {
                if (rectIndex !== 0) return;
                const box = event.currentTarget.getBoundingClientRect();
                setHovered({ highlight, at: { x: box.left + box.width / 2, y: box.bottom + 6 } });
              }}
              onBlur={() => setHovered(null)}
              onMouseLeave={() => {
                hoverTimer.current = setTimeout(() => setHovered(null), 150);
              }}
            />
          )),
        )}
    </>
  );

  const onPageChange = setCurrentPage;
  const onTextLayer = useCallback((page: number, sheet: HTMLElement) => locateMark(page, sheet), [locateMark]);
  const onDocument = useCallback((next: { pages: number; aspect: number }) => {
    if (doc) setInfo({ docId: doc.id, ...next });
    // The document is the one this viewer was keyed for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id]);
  const onOpenError = useCallback((message: string) => {
    if (doc) setOpenError({ docId: doc.id, message });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id]);

  return (
    /* The whole panel takes a dropped PDF; the overlay is a direct child of this non-scrolling frame. */
    <div ref={panelRoot} className="relative flex min-h-0 flex-1 flex-col" data-pdf-mark={mark ? `${mark.found}:${mark.page}:${mark.text?.length ?? 0}:${mark.rects?.length ?? "none"}` : undefined} {...drop.dropProps}>
      <input
        ref={chooser}
        type="file"
        accept={PDF_ACCEPT}
        multiple
        hidden
        onChange={(event) => {
          if (event.target.files) drop.add(event.target.files);
          event.target.value = "";
        }}
      />
      <span className="sr-only" aria-live="polite">
        {mark && mark.rects !== null ? (mark.found === "page" ? `Opened page ${mark.page}.` : mark.found === "missing" ? `Opened page ${mark.page}. The exact passage could not be found on it.` : `Opened page ${mark.page} with the passage marked.`) : announcement}
      </span>
      {/* One row of tools, as every panel on the desk has (panels/PanelParts.tsx): the page and its view, then the highlighter, then what acts on the paper at the end. The papers themselves are chosen in the desk's switcher, so the reader has no tab row of its own. With no paper in the chat there is nothing for the tools to act on, so the empty state below stands alone and carries the ways to add one. */}
      {view !== "empty" && (
      <div className="flex min-h-(--control-height) shrink-0 flex-wrap items-center border-b border-b-line [&>*]:min-h-(--control-height) @max-[460px]/desk:[&>.pdf-tools]:basis-full @max-[460px]/desk:[&>.pdf-tools]:order-2 @max-[460px]/desk:[&>.pdf-tools]:border-t @max-[460px]/desk:[&>.pdf-tools]:border-t-line" data-axya-document-row="">
        {/* The row's icon-only buttons are named by their Tooltips, one group so the next opens at once along the bar. */}
        <TooltipGroup>
          <ScrollFade fade="none" axis="horizontal" role="toolbar" aria-label="Paper tools" className="pdf-tools h-(--control-height) min-w-0 flex-1" innerClassName="flex h-full items-center gap-0.5 ps-1.5 pe-1">
            <Tooltip content="Previous page" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" disabled={paging || currentPage <= 1} onClick={() => scrollToPage(currentPage - 1)}>
                <ChevronLeft />
              </Button>
            </Tooltip>
            <PageField page={currentPage} pages={paging ? null : pages} onGo={scrollToPage} />
            <Tooltip content="Next page" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" disabled={paging || currentPage >= (pages ?? 1)} onClick={() => scrollToPage(currentPage + 1)}>
                <ChevronRight />
              </Button>
            </Tooltip>
            <ToolGap />
            <Tooltip content="Zoom out" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" disabled={paging || zoom <= MIN_ZOOM} onClick={() => zoomTo((value) => Math.max(MIN_ZOOM, value - ZOOM_STEP))}>
                <Minus />
              </Button>
            </Tooltip>
            <span className="muted w-11 shrink-0 tabular-nums align-center type-tiny">{paging ? "" : `${zoom}%`}</span>
            <Tooltip content="Zoom in" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" disabled={paging || zoom >= MAX_ZOOM} onClick={() => zoomTo((value) => Math.min(MAX_ZOOM, value + ZOOM_STEP))}>
                <Plus />
              </Button>
            </Tooltip>
            <Tooltip content="Fit width" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" disabled={paging} onClick={fitWidth}>
                <Scan />
              </Button>
            </Tooltip>
            <Tooltip content="Fit page" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" disabled={paging} onClick={fitPage}>
                <Expand />
              </Button>
            </Tooltip>
            <Tooltip content="Invert colors" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" aria-pressed={inverted} disabled={!showing} onClick={() => setInverted((value) => !value)}>
                <Contrast />
              </Button>
            </Tooltip>
            <ToolGap />
            {!viewOnly && (
              <ColorSelect
                label="Highlighter color"
                value={color}
                onChange={setColor}
                colors={highlightColors}
                allowCustom
                trigger={
                  <Button
                    icon
                    variant="quiet"
                    className="size-8 min-h-8 [--hl:var(--muted-foreground)] data-[color=custom]:[--hl:var(--swatch,var(--muted-foreground))] data-[color=yellow]:[--hl:var(--highlight-yellow)] data-[color=green]:[--hl:var(--highlight-green)] data-[color=blue]:[--hl:var(--highlight-blue)] data-[color=red]:[--hl:var(--highlight-red)] data-[color=purple]:[--hl:var(--highlight-purple)] data-[color=orange]:[--hl:var(--highlight-orange)] [&>svg]:text-(--hl)"
                    {...swatchProps(color, highlightColors)}
                    {...textTool}
                  >
                    <ColorDot color={color} colors={highlightColors} className="size-4" />
                  </Button>
                }
              />
            )}
            <Tooltip content="Filter by color" labels>
              <Menu
                label="Filter by color"
                align="start"
                sections={[
                  {
                    id: "filter",
                    items: [
                      { id: "all", label: "All colors", checked: filter === null, onSelect: () => setFilter(null) },
                      ...highlightColors.map((entry) => ({
                        id: entry.id,
                        label: entry.name,
                        checked: filter === entry.id,
                        description: `${highlights.filter((h) => h.tone === entry.id).length} in this paper`,
                        icon: <ColorDot color={entry.id} colors={highlightColors} />,
                        onSelect: () => setFilter(entry.id),
                      })),
                    ],
                  },
                ]}
                trigger={
                  <Button icon variant="quiet" className="size-8 min-h-8" aria-pressed={filter !== null} {...textTool}>
                    <ListFilter />
                  </Button>
                }
              />
            </Tooltip>
            <Tooltip content="Search by color" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" {...textTool} onClick={() => setColorSearch(true)}>
                <Search />
              </Button>
            </Tooltip>
          </ScrollFade>
          {/* On a narrow pane the actions keep the first line, at its end, and the tools take the line under it. */}
          <div className="flex shrink-0 items-center gap-0.5 border-s border-s-line ps-1 pe-2 @max-[460px]/desk:ms-auto @max-[460px]/desk:border-s-0">
            {!viewOnly && (
              <Tooltip content="Add a PDF" labels>
                <Menu
                  label="Add a PDF"
                  align="end"
                  sections={[
                    {
                      id: "add",
                      items: [
                        { id: "upload", label: "Upload a PDF", description: `From this device, up to ${uploadLabel}`, icon: <Upload />, onSelect: () => chooser.current?.click() },
                        { id: "fetch", label: "Add by arXiv id or DOI", description: "Or a link to either", icon: <Link />, onSelect: () => setFetching(true) },
                      ],
                    },
                  ]}
                  trigger={
                    <Button icon variant="quiet" className="size-8 min-h-8 shrink-0" disabled={!chatId} data-pdf-add="">
                      <FilePlus />
                    </Button>
                  }
                />
              </Tooltip>
            )}
            {showing && doc && <PdfLibraryButton pdfId={doc.id} />}
            {showing && doc && !viewOnly && <PdfTrashButton chatId={chatId} doc={doc} />}
            <Tooltip content="Annotations" labels>
              <Button icon variant="quiet" className="size-8 min-h-8 shrink-0" aria-pressed={notesOpen} aria-controls={notesId} disabled={!textReady} onClick={() => setNotesOpen((value) => !value)}>
                <StickyNote />
              </Button>
            </Tooltip>
          </div>
        </TooltipGroup>
      </div>
      )}
      <div ref={frameRef} className="relative min-h-0 flex-1" data-a4-frame="">
        <ScrollFade
          viewportRef={viewportRef}
          className="h-full"
          innerClassName="p-3"
          axis="both"
          surface="panel"
          /* No fade at the edges: a paper in the right pane scrolls plainly, with no gradient or blur over its pages. */
          fade="none"
          role="region"
          aria-label={showing && doc ? `Pages of ${doc.fileName}` : "PDF reader"}
        >
          {view === "loading" && <SheetPlaceholder width={pageWidth} aspect={297 / 210} label="Opening the papers in this chat" />}
          {library.status === "error" && !forced && (
            <AxyaReadFailure className="mb-3" title="Could not load the papers in this chat" message={library.error ?? UNREACHABLE} onRetry={library.retry} />
          )}
          {view === "empty" && library.status !== "error" && (
            <EmptyState
              className="min-h-full border-[color-mix(in_oklch,var(--line)_80%,transparent)]"
              icon={<FileText />}
              title="No papers yet"
              description={viewOnly ? "No papers have been added to this chat." : `Drop a PDF here, up to ${uploadLabel}, or add one by its arXiv id or DOI.`}
              action={
                viewOnly ? undefined : (
                  <div className="flex min-w-0 max-w-full flex-wrap items-center justify-center gap-2">
                    <Button variant="primary" disabled={!chatId} onClick={() => chooser.current?.click()}>
                      <Upload />
                      Upload PDF
                    </Button>
                    <Button disabled={!chatId} onClick={() => setFetching(true)}>
                      <Link />
                      Add by arXiv id or DOI
                    </Button>
                  </div>
                )
              }
            />
          )}
          {view === "no-selection" && (
            <EmptyState
              className="min-h-full border-[color-mix(in_oklch,var(--line)_80%,transparent)]"
              icon={<FileText />}
              title="No paper open"
              description="Open this chat's papers again, or add a new one."
              action={
                <div className="flex min-w-0 max-w-full flex-wrap items-center justify-center gap-2">
                  {!viewOnly && (
                    <Button onClick={() => chooser.current?.click()}>
                      <Upload />
                      Upload PDF
                    </Button>
                  )}
                  <Button variant="primary" onClick={reopen}>
                    <FileText />
                    {docs.length === 1 ? "Open the paper" : `Open ${docs.length} papers`}
                  </Button>
                </div>
              }
            />
          )}
          {showing && doc && <ReadingStatus doc={doc} forced={forced} readyNote={readyNote === doc.id} chatId={chatId} />}
          {showing && pdfId && marks.status === "error" && (
            <AxyaReadFailure className="mb-3" title="Could not load the highlights" message={marks.error ?? UNREACHABLE} onRetry={() => void retryPdfHighlights(pdfId)} />
          )}
          {showing && mark && doc && mark.pdfId === doc.id && mark.found === "missing" && (
            <p className="muted mx-auto mb-3 max-w-prose align-center type-tiny" role="status">
              The passage is not marked on this page
            </p>
          )}
          {showing && doc && failedOpen && (
            <Alert
              tone="failure"
              className="mb-3"
              title={`Could not open ${doc.fileName}`}
              actions={
                <Button
                  onClick={() => {
                    setOpenError(null);
                    void readChatPdfs(chatId);
                  }}
                >
                  Retry
                </Button>
              }
            >
              {failedOpen}
            </Alert>
          )}
          {showing && doc?.url && !failedOpen && width > 0 && (
            <PdfViewer
              key={`${doc.id}:${doc.url}`}
              url={doc.url}
              fileName={doc.fileName}
              width={width}
              inverted={inverted}
              root={viewportRef}
              goTo={scroll}
              onDocument={onDocument}
              onError={onOpenError}
              onPageChange={onPageChange}
              onTextLayer={onTextLayer}
              overlay={overlay}
              onMouseUp={captureSelection}
              pagesRef={pagesRef}
            />
          )}
        </ScrollFade>
        {notesOpen && textReady && (
          /* A p-3 card of p-2 rows: its list sits 4px in, so a row's tray corner runs parallel to the card's. */
          <aside
            id={notesId}
            className="absolute inset-y-3 end-3 flex w-72 max-w-[calc(100%-24px)] flex-col border border-line rounded-(--radius-card) bg-[color-mix(in_srgb,var(--panel)_96%,transparent)] glass shadow-(--popover-shadow)"
            aria-label="Annotations"
          >
            <div className="flex items-center justify-between gap-2 py-2 ps-3 pe-2">
              <span className="type-small font-medium">
                Annotations <span className="muted tabular-nums">{visible.length}</span>
              </span>
              <Button icon variant="quiet" className="size-7 min-h-7" aria-label="Close annotations" onClick={() => setNotesOpen(false)}>
                <X />
              </Button>
            </div>
            <ScrollFade fade="none" className="min-h-0 flex-1">
              {visible.length === 0 ? (
                <p className="muted px-3 pb-3 type-tiny">{filter ? "No annotations in this color." : "Select text on a page to highlight it or comment on it."}</p>
              ) : (
                <ul className="flex flex-col gap-0.5 px-1 pb-1">
                  {[...visible]
                    .sort((a, b) => a.pageNumber - b.pageNumber || (a.rects?.[0]?.y ?? 0) - (b.rects?.[0]?.y ?? 0))
                    .map((highlight) => (
                      <li key={highlight.id}>
                        {highlight.isComment ? (
                          <CommentCard
                            key={`${highlight.id}-${highlight.note}`}
                            highlight={highlight}
                            currentUser={highlight.createdBy}
                            readOnly={viewOnly || !mine(highlight)}
                            onColor={(tone) => updatePdfHighlight(pdfId, highlight.id, { tone })}
                            onEdit={(note) => updatePdfHighlight(pdfId, highlight.id, { note })}
                            onDelete={() => deleteMark(highlight)}
                            onCopy={() => copyContents(highlight)}
                            onAddToChat={() => addToChat(highlight.text, highlight.pageNumber, highlight)}
                            onJump={() => jumpTo(highlight)}
                          />
                        ) : (
                          <button
                            type="button"
                            className="flex w-full flex-col gap-1 px-2 py-2 align-left border-0 rounded-(--radius-tray) bg-transparent text-foreground transition-[background-color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover"
                            onClick={() => jumpTo(highlight)}
                          >
                            <span className="flex items-center gap-1.5 type-micro">
                              <ColorDot color={highlight.tone} colors={highlightColors} className="size-2" />
                              <span className="muted">
                                {highlight.createdBy}{", "}p. {highlight.pageNumber}
                              </span>
                            </span>
                            <Clamp lines={2} className="type-tiny text-muted-foreground italic">
                              {highlight.text}
                            </Clamp>
                          </button>
                        )}
                      </li>
                    ))}
                </ul>
              )}
            </ScrollFade>
          </aside>
        )}
      </div>

      {hovered && !popover && (
        <HighlightTooltip
          highlight={hovered.highlight}
          at={hovered.at}
          onEnter={() => {
            if (hoverTimer.current) clearTimeout(hoverTimer.current);
          }}
          onLeave={() => setHovered(null)}
        />
      )}

      {popover?.kind === "new" && (
        <SelectionPopover
          selection={popover.selection}
          color={color}
          markable={markable}
          onClose={closePopover}
          onAddToChat={onAddToChat ? () => addToChat(popover.selection.text, popover.selection.pageNumber) : undefined}
          onCopy={() => {
            copyText(popover.selection.text);
            closePopover();
          }}
          onHighlight={(tone) => highlightSelection(popover.selection, tone)}
          onComment={(note) => highlightSelection(popover.selection, color, note)}
          cardSource={doc ? `${doc.fileName}, page ${popover.selection.pageNumber}` : undefined}
          onMakeCard={chatId ? (front, back) => makeCard(front, back) : undefined}
        />
      )}

      {popover?.kind === "existing" && (
        <ExistingPopover
          highlight={highlights.find((entry) => entry.id === popover.highlight.id) ?? popover.highlight}
          at={popover.at}
          markable={!viewOnly && mine(popover.highlight)}
          onClose={closePopover}
          onAddToChat={() => addToChat(popover.highlight.text, popover.highlight.pageNumber, highlights.find((entry) => entry.id === popover.highlight.id) ?? popover.highlight)}
          onColor={(next) => updatePdfHighlight(pdfId, popover.highlight.id, { tone: next })}
          onNote={(note) => {
            updatePdfHighlight(pdfId, popover.highlight.id, { note });
            closePopover();
          }}
          sections={existingSections(popover.highlight)}
        />
      )}

      <ColorSearchModal open={colorSearch} onClose={() => setColorSearch(false)} highlights={highlights} topOf={(highlight) => highlight.rects?.[0]?.y ?? 0} onSelect={jumpTo} />

      <DropOverlay drag={drop.drag} label="Drop to add the PDF to this chat" reason={drop.reason} detail={drop.detail} />
      {!viewOnly && chatId && <PdfFetchDialog open={fetching} chatId={chatId} onClose={() => setFetching(false)} onAdded={(label) => setAnnouncement(`Fetching ${label}`)} />}
    </div>
  );
}

/* The page number in the toolbar, as a field: type a page and press Enter to go there; a page past either end says so and stays in the field to be fixed. Escape or leaving the field puts back the page shown. */
function PageField({ page, pages, onGo }: { page: number; pages: number | null; onGo: (page: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  if (pages === null) return <span className="w-18 shrink-0" aria-hidden="true" />;
  const go = (field: HTMLInputElement) => {
    const text = (draft ?? "").trim();
    const wanted = Number(text);
    if (!text || !Number.isInteger(wanted) || wanted < 1 || wanted > pages) {
      setWrong(true);
      toast({ title: !text || !Number.isInteger(wanted) ? `Type a page from 1 to ${pages}` : `There is no page ${wanted}`, tone: "warning" });
      return;
    }
    setWrong(false);
    setDraft(null);
    onGo(wanted);
    /* Back to the pages, so the next press in the field starts a new number. */
    field.blur();
  };
  return (
    <span className="flex shrink-0 items-center gap-1 type-tiny text-muted-foreground tabular-nums">
      <Input
        aria-label={`Page, 1 to ${pages}`}
        inputMode="numeric"
        enterKeyHint="go"
        autoComplete="off"
        tone={wrong ? "failure" : undefined}
        className="h-7 w-11 px-1 align-center type-tiny tabular-nums"
        value={draft ?? String(page)}
        onFocus={(event) => event.currentTarget.select()}
        onClick={(event) => {
          if (draft === null) event.currentTarget.select();
        }}
        onChange={(event) => {
          setWrong(false);
          setDraft(event.target.value.replace(/[^0-9]/g, "").slice(0, 6));
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            go(event.currentTarget);
          } else if (event.key === "Escape" && draft !== null) {
            event.stopPropagation();
            setDraft(null);
            setWrong(false);
          }
        }}
        onBlur={() => {
          setDraft(null);
          setWrong(false);
        }}
      />
      <span aria-hidden="true">/ {pages}</span>
    </span>
  );
}

/* One line over the pages for what is happening to this paper: uploading (with its progress), the upload failed (with Remove), reading its text (with a loader; a scan says which page it is on), read a moment ago, or reading failed (with the server's sentence and Retry, which for a scan goes on from the pages already read). */
function ReadingStatus({ doc, forced, readyNote, chatId }: { doc: ReaderDoc; forced?: AxyaPdfState; readyNote: boolean; chatId: string }) {
  const status = forced === "extracting" ? "pending" : forced === "extraction-failed" ? "failed" : doc.status;
  if (status === "uploading")
    return (
      <div className="mx-auto mb-3 flex w-full max-w-md flex-col gap-1.5 px-1" role="status">
        {doc.fetchedFrom ? (
          <Progress value={null} label={`Fetching ${doc.fileName} from ${doc.fetchedFrom}`} tone="primary" size="sm" />
        ) : (
          <Progress value={Math.round(doc.progress * 100)} label={`Uploading ${doc.fileName}`} showValue tone="primary" size="sm" />
        )}
      </div>
    );
  if (status === "upload-failed")
    return (
      <Alert
        tone="failure"
        className="mb-3"
        title={doc.fetchedFrom ? `Could not add ${doc.fileName}` : `Could not upload ${doc.fileName}`}
        actions={
          <>
            {!doc.fetchedFrom && canRetryUpload(doc.id) && <Button onClick={() => retryUpload(chatId, doc.id)}>Try again</Button>}
            <Button variant="quiet" onClick={() => dismissUpload(chatId, doc.id)}>
              Remove
            </Button>
          </>
        }
      >
        {doc.error ?? (doc.fetchedFrom ? "The paper could not be fetched." : "The upload failed.")} {doc.fetchedFrom ? "Check the id, or upload the PDF if you have it." : "The pages below are your copy; nothing was saved to the chat."}
      </Alert>
    );
  if (status === "pending")
    return (
      <div className="mx-auto mb-3 flex w-fit max-w-full items-center gap-2 px-3 py-1.5 border border-line rounded-full bg-panel type-tiny text-muted-foreground" role="status">
        <Loader size="sm" tone="muted" decorative />
        {/* A scan is read from its pictures a few pages at a time, so it says how far it has got. */}
        <span>{doc.scan ? (doc.scan.total ? `Reading the scan: page ${scanPage(doc.scan)} of ${doc.scan.total}` : "Reading the scan") : "Reading the paper so answers can cite it."}</span>
      </div>
    );
  if (status === "failed")
    return (
      <Alert tone="failure" className="mb-3" title={doc.scan ? "The scan could not be read" : "The paper's text could not be read"} actions={<Button onClick={() => retryReading(chatId, doc.id)}>Retry</Button>}>
        {doc.error ?? "Reading it failed."}
      </Alert>
    );
  if (status === "ready" && doc.notice)
    return (
      <Alert tone="warning" className="mb-3" title="Part of this paper was read" actions={<Button onClick={openPlans}>See plans</Button>}>
        {doc.notice}
      </Alert>
    );
  if (readyNote)
    return (
      <p className="mx-auto mb-3 w-fit max-w-full px-3 py-1.5 border border-[color-mix(in_oklch,var(--success)_30%,var(--line))] rounded-full bg-[color-mix(in_oklch,var(--success)_8%,transparent)] type-tiny text-foreground" role="status">
        Read {doc.totalPages ? `${doc.totalPages} ${doc.totalPages === 1 ? "page" : "pages"}` : "the paper"}. Ask about it in the chat.
      </p>
    );
  return null;
}

/* Ported from HighlightTooltip: who marked the passage and when, and the comment or the passage itself. Placed and kept inside the page like the popovers; the pointer may cross into it without it closing. */
function HighlightTooltip({
  highlight,
  at,
  onEnter,
  onLeave,
}: {
  highlight: PdfHighlight;
  at: Point;
  onEnter: () => void;
  onLeave: () => void;
}) {
  const root = useClamped(at, false);
  /* Rendered at the document's root: a pane or a container query above the page would otherwise contain this fixed surface and clip it at the pane's edge. */
  return createPortal(
    <div
      ref={root}
      className="fixed z-50 w-64 p-3 border border-line rounded-(--radius-card) bg-(--popover) glass text-foreground shadow-(--popover-shadow) [animation:popover-enter_var(--motion-fade-duration)_var(--motion-ease)]"
      role="tooltip"
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <div className="flex items-center gap-2">
        <Avatar
          name={highlight.createdBy}
          size="sm"
          aria-hidden="true"
          role={undefined}
        />
        <span className="flex min-w-0 flex-col">
          <Clamp className="type-small font-medium">{highlight.createdBy}</Clamp>
          <span className="muted type-micro">
            <RelativeTime value={highlight.createdAt} absoluteAfterDays={7} details={false} />
          </span>
        </span>
      </div>
      {highlight.note ? (
        <Clamp as="p" lines={4} className="mt-2 type-small">
          {highlight.note}
        </Clamp>
      ) : (
        <Clamp as="p" lines={3} className="muted mt-2 type-tiny">
          {highlight.text}
        </Clamp>
      )}
    </div>,
    document.body
  );
}

/* Make a card from a passage: the reader writes the question the passage answers (the front), and the passage is the back, with the paper and page it came from, both editable. Enter in the front moves on; Save card keeps it on the Cards page. Escape goes back to the row. */
function CardInput({ passage, source, onSave, onCancel }: { passage: string; source: string; onSave: (front: string, back: string) => Promise<void>; onCancel: () => void }) {
  const [front, setFront] = useState("");
  const [back, setBack] = useState(() => `${passage.replace(/\s+/g, " ").trim().slice(0, 3600)}\n\n*${source}*`);
  const [saving, setSaving] = useState(false);
  const field = "w-full resize-none rounded-(--radius-inset) border border-line bg-background px-2 py-1.5 type-small text-foreground outline-none [field-sizing:content] placeholder:text-muted-foreground focus-visible:border-[color-mix(in_srgb,var(--focus)_55%,transparent)]";
  const escape = (event: ReactKeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onCancel();
    }
  };
  return (
    <form
      className="flex w-80 flex-col gap-1.5 p-2"
      aria-label="Make a card"
      onSubmit={(event) => {
        event.preventDefault();
        if (!front.trim() || !back.trim() || saving) return;
        setSaving(true);
        void onSave(front.trim(), back.trim()).finally(() => setSaving(false));
      }}
    >
      <label className="type-tiny font-medium text-muted-foreground" htmlFor="card-front">
        Front
      </label>
      <textarea id="card-front" autoFocus rows={1} className={cn(field, "min-h-9 max-h-32")} placeholder="A question this passage answers" value={front} onChange={(event) => setFront(event.target.value)} onKeyDown={escape} maxLength={4000} />
      <label className="type-tiny font-medium text-muted-foreground" htmlFor="card-back">
        Back
      </label>
      <textarea id="card-back" rows={3} className={cn(field, "min-h-16 max-h-40")} value={back} onChange={(event) => setBack(event.target.value)} onKeyDown={escape} maxLength={4000} />
      <div className="flex justify-end gap-1 pt-0.5">
        <Button variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!front.trim() || !back.trim() || saving}>
          {saving ? "Saving" : "Save card"}
        </Button>
      </div>
    </form>
  );
}

/* Ported from HighlightPopup, widened: over a fresh selection, the six named colors (one press highlights in that color), then Comment (in the current color), Copy, Add to chat, and Make a card; Comment and Make a card swap the row for their input. A viewer, or a paper whose text is not read yet, gets Copy and Add to chat only. Closes on outside pointer down and Escape. */
function SelectionPopover({
  selection,
  color,
  markable,
  onClose,
  onAddToChat,
  onCopy,
  onHighlight,
  onComment,
  cardSource,
  onMakeCard,
}: {
  selection: Selection;
  color: HighlightColor;
  markable: boolean;
  onClose: () => void;
  onAddToChat?: () => void;
  onCopy: () => void;
  onHighlight: (color: HighlightColor) => void;
  onComment: (note: string) => void;
  /* Where the passage is from, written under it on the card's back ("Hilbert 1890.pdf, page 3"). */
  cardSource?: string;
  /* Make a card from the selection; left out where cards cannot be kept (the website's demo). */
  onMakeCard?: (front: string, back: string) => Promise<void>;
}) {
  const [commenting, setCommenting] = useState(false);
  const [carding, setCarding] = useState(false);
  const [note, setNote] = useState("");
  const root = useClamped(selection.at, commenting || carding);
  useDismiss(root, onClose);
  /* Rendered at the document's root: a pane or a container query above the page would otherwise contain this fixed surface and clip it at the pane's edge. */
  return createPortal(
    <div
      ref={root}
      className="fixed z-50 border border-line bg-(--popover) glass text-foreground shadow-(--popover-shadow) [animation:popover-enter_var(--motion-fade-duration)_var(--motion-ease)] motion-off:[animation:none] rounded-(--radius-popover) [&_.button]:rounded-(--radius-item)!"
      role="dialog"
      aria-label="Selection actions"
      onMouseDown={(event) => event.stopPropagation()}
    >
      {carding && onMakeCard ? (
        <CardInput passage={selection.text} source={cardSource ?? `Page ${selection.pageNumber}`} onSave={onMakeCard} onCancel={() => setCarding(false)} />
      ) : commenting ? (
        <CommentInput value={note} onChange={setNote} placeholder="Add a comment" onSave={() => note.trim() && onComment(note.trim())} onCancel={onClose} />
      ) : (
        <div className="flex items-center gap-0.5 p-1">
          <TooltipGroup>
            {markable && (
              <>
                <div className="flex items-center" role="group" aria-label="Highlight in">
                  {highlightColors.map((entry) => (
                    <Tooltip key={entry.id} content={`Highlight ${entry.name.toLowerCase()}`} labels>
                      <Button icon variant="quiet" className="size-8 min-h-8" aria-pressed={entry.id === color} onClick={() => onHighlight(entry.id)}>
                        <ColorDot color={entry.id} colors={highlightColors} className={cn("size-4", entry.id === color && "outline-2 outline-offset-2 outline-[color-mix(in_oklch,var(--foreground)_45%,transparent)]")} />
                      </Button>
                    </Tooltip>
                  ))}
                </div>
                <span className="mx-0.5 h-5 w-px shrink-0 bg-line" aria-hidden="true" />
                <Tooltip content="Comment" labels>
                  <Button icon variant="quiet" className="size-8 min-h-8" onMouseDown={(event) => event.preventDefault()} onClick={() => setCommenting(true)}>
                    <MessageCircle />
                  </Button>
                </Tooltip>
              </>
            )}
            <Tooltip content="Copy" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" onClick={onCopy}>
                <Copy />
              </Button>
            </Tooltip>
            {onAddToChat && (
              <Tooltip content="Add to chat" labels>
                <Button icon variant="quiet" className="size-8 min-h-8" onClick={onAddToChat}>
                  <MessageSquarePlus />
                </Button>
              </Tooltip>
            )}
            {onMakeCard && (
              <Tooltip content="Make a card" labels>
                <Button icon variant="quiet" className="size-8 min-h-8" onMouseDown={(event) => event.preventDefault()} onClick={() => setCarding(true)}>
                  <Flashcards />
                </Button>
              </Tooltip>
            )}
          </TooltipGroup>
        </div>
      )}
    </div>,
    document.body
  );
}

/* Ported from ExistingHighlightPopup: add to chat, edit the note, change color, and the copy and delete actions behind the menu. Saving an empty note turns a comment back into a plain highlight. */
function ExistingPopover({
  highlight,
  at,
  markable,
  onClose,
  onAddToChat,
  onColor,
  onNote,
  sections,
}: {
  highlight: PdfHighlight;
  at: Point;
  /* False for a viewer: Add to chat and the menu's Copy contents only. */
  markable: boolean;
  onClose: () => void;
  onAddToChat: () => void;
  onColor: (color: HighlightColor) => void;
  onNote: (note: string) => void;
  sections: MenuSection[];
}) {
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(highlight.note ?? "");
  const root = useClamped(at, editing);
  useDismiss(root, onClose);
  /* Rendered at the document's root: a pane or a container query above the page would otherwise contain this fixed surface and clip it at the pane's edge. */
  return createPortal(
    <div
      ref={root}
 className="fixed z-50 border border-line bg-(--popover) glass text-foreground shadow-(--popover-shadow) [animation:popover-enter_var(--motion-fade-duration)_var(--motion-ease)] rounded-(--radius-popover) [&_.button]:rounded-(--radius-item)!"
      role="dialog"
      aria-label={highlight.isComment ? "Comment actions" : "Highlight actions"}
      onMouseDown={(event) => event.stopPropagation()}
    >
      {editing ? (
        <CommentInput
          value={note}
          onChange={setNote}
          placeholder={highlight.isComment ? "Edit comment" : "Add a comment"}
          onSave={() => onNote(note)}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="flex items-center gap-0.5 p-1">
          <TooltipGroup>
            <Tooltip content="Add to chat" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" onClick={onAddToChat}>
                <MessageSquarePlus />
              </Button>
            </Tooltip>
            {markable && (
              <>
                <Tooltip content={highlight.isComment ? "Edit comment" : "Add comment"} labels>
                  <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => setEditing(true)}>
                    <Pencil />
                  </Button>
                </Tooltip>
                {/* ColorSelect's own Tooltip names the trigger: Change color, then the color. */}
                <ColorSelect
                  label="Change color"
                  value={highlight.tone}
                  onChange={onColor}
                  colors={highlightColors}
                  allowCustom
                  trigger={
                    <Button icon variant="quiet" className="size-8 min-h-8">
                      <ColorDot color={highlight.tone} colors={highlightColors} className="size-4" />
                    </Button>
                  }
                />
              </>
            )}
            <Tooltip content="More" labels>
              <Menu
                label="More"
                align="end"
                sections={sections}
                trigger={
                  <Button icon variant="quiet" className="size-8 min-h-8">
                    <MoreVertical />
                  </Button>
                }
              />
            </Tooltip>
          </TooltipGroup>
        </div>
      )}
    </div>,
    document.body
  );
}

/* Ported from the popups' viewport adjustment: centre on the anchor, then keep the whole surface inside the page (@razzui/ui/lib/region: the page shell, not the window, so a narrowed preview clamps as a phone would), flipping above the anchor when there is no room below. Re-measured when the content switches to the comment input. */
function useClamped(anchor: Point, variant: boolean) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    node.style.left = `${anchor.x}px`;
    node.style.top = `${anchor.y}px`;
    const box = node.getBoundingClientRect();
    const region = regionBounds(node);
    const margin = 10;
    let x = anchor.x - box.width / 2;
    let y = anchor.y;
    if (x + box.width > region.right - margin)
      x = region.right - margin - box.width;
    if (x < region.left + margin) x = region.left + margin;
    if (y + box.height > region.bottom - margin)
      y = anchor.y - box.height - 16;
    if (y < region.top + margin) y = region.top + margin;
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
  }, [anchor, variant]);
  return root;
}

/* Outside pointer-down or Escape closes a popover; menus and dialogs opened from it portal elsewhere, so their surfaces count as inside. */
function useDismiss(
  root: RefObject<HTMLDivElement | null>,
  onClose: () => void,
) {
  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (root.current?.contains(target)) return;
      if (
        target.closest(
          "[role='menu'], dialog, [data-radix-popper-content-wrapper]",
        )
      )
        return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector(OPEN_DIALOGS))
        onClose();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [root, onClose]);
}
