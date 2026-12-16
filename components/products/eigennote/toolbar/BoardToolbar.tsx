"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeftRight, Atom, ChevronDown, Ellipsis, Redo2, Undo2 } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Modal } from "@razzui/ui/overlays/Modal";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Shortcut } from "@razzui/ui/foundations/Shortcut";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { DisclosureBody } from "@razzui/ui/navigation/DisclosureBody";
import { normalizeBoardTool, type BoardTool } from "@/components/products/eigennote/BoardCanvas";
import { ConstantsPanel } from "@/components/products/eigennote/ConstantsPanel";
import { UnitConverter } from "@/components/products/eigennote/UnitConverter";
import { ToolbarDivider } from "@/components/products/eigennote/toolbar/SettingControls";
import { CommentToolStatusContext, type CommentToolStatus } from "@/components/products/eigennote/toolbar/tools/CommentSettings";
import { toolDefinitions, type ToolDefinition } from "@/components/products/eigennote/toolbar/toolDefinitions";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import { DEFAULT_BOARD, DEFAULT_PAGE, redo, undo, useBoardPage } from "@/lib/eigennote/canvas/board";
import { setActiveTool, toolLabel, useToolSettings, type ToolType } from "@/lib/eigennote/ToolSettings";
import { regionBounds } from "@razzui/ui/lib/region";
import { cn } from "@razzui/ui/lib/utils";

/* Port of Eigennote's CanvasToolbar: undo and redo, the twelve tools in Eigennote's order (Calculate is not a drawing tool, so it is not here) and, where the host offers comments, the kit's Comment tool last, and the chevron that opens the quick-settings row for the active tool; a second click on the active tool opens its settings popover. The kit adds placements (any edge of the desk), three modes (floating: a card over the desk, as in Eigennote; docked: a bar along the desk edge that takes its own space, so nothing is covered; inline: the bare tools inside a host's own bar), quick-access buttons for the Unit Converter and Scientific Constants (the sidebar that carries them is gone on tablets and phones), and a compact form under 640px that keeps the active tool and moves the rest behind More. A floating card is exactly as wide as its row of tools: the quick-settings row opens inside that width and scrolls, so choosing a tool never resizes the card. */

export type BoardToolbarPlacement = "top" | "bottom" | "left" | "right";
export const boardToolbarPlacements: readonly BoardToolbarPlacement[] = ["top", "bottom", "left", "right"];
export type BoardToolbarMode = "floating" | "docked" | "inline";
export const boardToolbarModes: readonly BoardToolbarMode[] = ["floating", "docked", "inline"];

type Side = BoardToolbarPlacement;
type QuickTool = "units" | "constants";

const NARROW = 640;
const POPOVER_GAP = 8;
const DESK_MARGIN = 8;
/* A popover opens away from the edge the toolbar is docked to and flips when that side lacks room. */
const awayFrom: Record<BoardToolbarPlacement, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" };
const opposite: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" };
const FOCUSABLE = "button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex='-1'])";

/* What the Comment tool needs from the host: whether the comments have loaded (loading disables the tool, error puts Try again in its settings), and whether the reader is signed in (signed out, choosing the tool asks to sign in instead). */
export type BoardToolbarCommenting = {
  state?: CommentToolStatus["state"];
  onRetry?: () => void;
  signedIn?: boolean;
  onRequireSignIn?: () => void;
};

export type BoardToolbarProps = {
  /* The desk edge the toolbar docks to; left and right stand the tools in a column. */
  placement?: BoardToolbarPlacement;
  /* Controlled active tool; without it the toolbar follows the shared tool store. A controlled tool is also written to the store, which is what the sheets draw with. */
  tool?: BoardTool;
  onToolChange?: (tool: ToolType) => void;
  className?: string;
  /* floating: a card over the desk. docked: a bar along the desk edge in the layout. inline: the bare tools in a host's bar, with no quick settings unless asked. */
  mode?: BoardToolbarMode;
  /* The board and page whose history Undo and Redo walk, unless the host supplies its own. */
  document?: string;
  page?: string;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  /* Offer the quick-settings row; inline hosts have no room to give it. */
  quickSettings?: boolean;
  /* The Unit converter and Scientific constants buttons. */
  quickTools?: boolean;
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  /* Force the compact form; by default it follows the width of the desk. */
  compact?: boolean;
  /* Offer the Comment tool, last; true is a signed-in reader with the comments loaded. Without it the tool is not shown, and an active Comment tool from another host reads as Select. */
  commenting?: boolean | BoardToolbarCommenting;
};

/* The quick settings beside a vertical toolbar: a small panel of its own, over the board, that opens sideways. */
const quickSide = "[contain:none]! absolute top-0 max-h-full grid-rows-[minmax(0,1fr)] grid-cols-[0fr] border border-line rounded-(--radius-tray) bg-[color-mix(in_srgb,var(--panel)_max(10%,calc(100%_-_10%_*_var(--glass-scale))),transparent)] [-webkit-backdrop-filter:var(--glass-filter)] [backdrop-filter:var(--glass-filter)] [border-color:var(--glass-edge)] [border-top-color:var(--glass-edge-top)] shadow-(--popover-shadow) [transition:grid-template-columns_var(--pane-motion-duration)_var(--motion-ease),opacity_var(--pane-motion-duration)_var(--motion-ease),visibility_0s_linear_var(--pane-motion-duration)] data-[open=true]:grid-rows-[minmax(0,1fr)] data-[open=true]:grid-cols-[1fr] data-[open=true]:delay-[0s]!";

/* A tool's settings are padded 16px (SettingsPanel), so the surface tier; the More list is a p-1 menu, so the popover tier. Its body scrolls in a ScrollFade and the card clips it to its corners. */
export function BoardToolbar({
  placement = "top",
  tool,
  onToolChange,
  className,
  mode = "floating",
  document = DEFAULT_BOARD,
  page = DEFAULT_PAGE,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  quickSettings = mode !== "inline",
  quickTools = true,
  expanded: expandedProp,
  defaultExpanded = false,
  onExpandedChange,
  compact: compactProp,
  commenting,
}: BoardToolbarProps) {
  const settings = useToolSettings();
  const { motion } = useAppearance();
  const controlled = tool ? normalizeBoardTool(tool) : null;
  useEffect(() => {
    if (controlled) setActiveTool(controlled);
  }, [controlled]);
  /* The Comment tool is offered only by a host with comments; elsewhere an active Comment tool is shown as Select, as the sheets read it, and the store keeps it for the host that offered it. */
  const offer: BoardToolbarCommenting | null = commenting === true ? {} : commenting || null;
  const commentStatus: CommentToolStatus = { state: offer?.state ?? "ready", onRetry: offer?.onRetry };
  const commentUsable = offer !== null && commentStatus.state !== "loading" && offer.signedIn !== false;
  const definitions = offer ? toolDefinitions : toolDefinitions.filter((entry) => entry.id !== "comment");
  const toolDefinition = (id: ToolType) => definitions.find((entry) => entry.id === id) ?? definitions[0];
  const chosen = controlled ?? settings.activeTool;
  const active: ToolType = chosen === "comment" && !commentUsable ? "lasso" : chosen;
  const { history } = useBoardPage(document, page);
  const undoEnabled = canUndo ?? history.undo.length > 0;
  const redoEnabled = canRedo ?? history.redo.length > 0;
  const runUndo = onUndo ?? (() => undo(document, page));
  const runRedo = onRedo ?? (() => redo(document, page));

  const vertical = placement === "left" || placement === "right";
  const orientation = vertical ? "vertical" : "horizontal";
  const floating = mode === "floating";
  const wrapper = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef(false);
  const quickId = useId();

  /* A floating horizontal card is sized to its row of tools, measured, never to the quick settings of whichever tool is active. The full row's width (measured whenever the row is not compact) also decides when the compact form is needed: when that row would not fit its host. */
  const [rowWidth, setRowWidth] = useState<number | null>(null);
  const [fullWidth, setFullWidth] = useState<number | null>(null);
  useEffect(() => {
    const node = row.current;
    if (!node || vertical) return;
    const measure = () => {
      setRowWidth(node.offsetWidth);
      if (wrapper.current?.dataset.compact === undefined) setFullWidth(node.offsetWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [vertical]);

  const [ownExpanded, setOwnExpanded] = useState(defaultExpanded);
  const expanded = expandedProp ?? ownExpanded;
  const toggleExpanded = () => {
    if (expandedProp === undefined) setOwnExpanded(!expanded);
    onExpandedChange?.(!expanded);
  };

  /* The desk's width decides the compact form, so the toolbar answers to the space it floats in rather than to the window. */
  const [hostWidth, setHostWidth] = useState<number | null>(null);
  useEffect(() => {
    const host = mode === "inline" ? wrapper.current?.parentElement : wrapper.current?.offsetParent;
    if (!(host instanceof HTMLElement)) return;
    const observer = new ResizeObserver(() => setHostWidth(host.clientWidth));
    observer.observe(host);
    return () => observer.disconnect();
  }, [mode]);
  const fits = vertical || fullWidth === null || hostWidth === null ? null : hostWidth >= fullWidth + (floating ? 32 : 2);
  const compact = compactProp ?? (fits === null ? hostWidth !== null && hostWidth < NARROW : !fits);

  const [panel, setPanel] = useState<QuickTool | null>(null);

  /* The popover asked for (a tool id, or "more") and the one on screen, which outlives the request while it fades out. */
  const [popover, setPopover] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  if (popover !== null && popover !== shown) setShown(popover);
  if (popover === null && shown !== null && motion === "off") setShown(null);
  const closing = popover === null && shown !== null;
  /* A tool chosen from elsewhere (a shortcut, the host) closes the popover of the one it replaced. */
  const [seenActive, setSeenActive] = useState(active);
  if (seenActive !== active) {
    setSeenActive(active);
    if (popover !== null && popover !== "more") setPopover(null);
  }

  const anchorFor = (key: string) => wrapper.current?.querySelector<HTMLElement>(`[data-anchor="${key}"]`) ?? null;
  const toggle = (key: string, keyboard: boolean) => {
    if (popover === key) {
      setPopover(null);
      return;
    }
    focusOnOpen.current = keyboard;
    setPopover(key);
  };
  const choose = (next: ToolType) => {
    if (next === "comment" && offer?.signedIn === false) {
      offer.onRequireSignIn?.();
      return;
    }
    setActiveTool(next);
    onToolChange?.(next);
  };
  /* Eigennote's click: a new tool is selected and any popover closes; the active tool's second click toggles its settings. */
  const select = (next: ToolType, keyboard: boolean) => {
    if (next !== active) {
      setPopover(null);
      choose(next);
      return;
    }
    if (toolDefinition(next).Settings) toggle(next, keyboard);
  };
  const pickFromMore = (next: ToolType) => {
    setPopover(null);
    if (next !== active) choose(next);
    requestAnimationFrame(() => anchorFor(next)?.focus());
  };
  const openPanel = (next: QuickTool) => {
    setPopover(null);
    setPanel(next);
  };

  /* Place the popover beside its button inside the desk: centered on the button along the bar, flipped to the other side when the preferred one lacks room, and never taller than the desk. */
  useLayoutEffect(() => {
    const element = popoverRef.current;
    const frame = wrapper.current;
    if (!shown || !element || !frame) return;
    const place = () => {
      const anchor = frame.querySelector<HTMLElement>(`[data-anchor="${shown}"]`);
      if (!anchor) return;
      /* An inline toolbar has no desk; its popovers stay inside the page it sits in (@razzui/ui/lib/region), not the window. */
      const desk = (mode !== "inline" ? frame.offsetParent : null)?.getBoundingClientRect() ?? regionBounds(frame);
      element.style.maxHeight = `${Math.max(160, desk.height - DESK_MARGIN * 2)}px`;
      /* On a desk narrower than the card, the card narrows with it rather than running off its far side. */
      element.style.maxWidth = `${Math.max(200, desk.width - DESK_MARGIN * 2)}px`;
      const box = anchor.getBoundingClientRect();
      const origin = frame.getBoundingClientRect();
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      const room: Record<Side, number> = { top: box.top - desk.top, bottom: desk.bottom - box.bottom, left: box.left - desk.left, right: desk.right - box.right };
      let side = awayFrom[placement];
      const need = (side === "top" || side === "bottom" ? height : width) + POPOVER_GAP + DESK_MARGIN;
      if (room[side] < need && room[opposite[side]] > room[side]) side = opposite[side];
      const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));
      let x: number;
      let y: number;
      if (side === "top" || side === "bottom") {
        x = clamp(box.left + box.width / 2 - width / 2, desk.left + DESK_MARGIN, desk.right - DESK_MARGIN - width);
        y = side === "bottom" ? box.bottom + POPOVER_GAP : box.top - POPOVER_GAP - height;
      } else {
        y = clamp(box.top + box.height / 2 - height / 2, desk.top + DESK_MARGIN, desk.bottom - DESK_MARGIN - height);
        x = side === "right" ? box.right + POPOVER_GAP : box.left - POPOVER_GAP - width;
      }
      element.style.left = `${x - origin.left - frame.clientLeft}px`;
      element.style.top = `${y - origin.top - frame.clientTop}px`;
      element.dataset.side = side;
    };
    place();
    if (focusOnOpen.current) {
      focusOnOpen.current = false;
      element.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    }
    const observer = new ResizeObserver(place);
    observer.observe(element);
    observer.observe(frame);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [shown, placement, mode, compact]);

  /* Close on a pointer press anywhere outside the toolbar, except inside a Radix popper (a Select list) or a dialog (the color picker) the popover itself opened. */
  useEffect(() => {
    if (!popover) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target || wrapper.current?.contains(target)) return;
      if (target.closest("[data-radix-popper-content-wrapper], dialog")) return;
      setPopover(null);
    };
    window.document.addEventListener("pointerdown", onPointerDown);
    return () => window.document.removeEventListener("pointerdown", onPointerDown);
  }, [popover]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || !popover) return;
    const target = event.target as Element;
    if (!event.currentTarget.contains(target) || target.closest("[data-radix-popper-content-wrapper], dialog")) return;
    event.stopPropagation();
    anchorFor(popover)?.focus();
    setPopover(null);
  };

  /* Roving focus: the toolbar is one Tab stop, the last focused button (or the active tool), and the arrows along its orientation walk the rest. */
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const present = [
    undoEnabled ? "undo" : null,
    redoEnabled ? "redo" : null,
    ...(compact ? [`tool-${active}`, "more"] : definitions.map((entry) => `tool-${entry.id}`)),
    ...(quickTools ? ["units", "constants"] : []),
    quickSettings && !compact ? "expand" : null,
  ];
  const roving = focusKey && present.includes(focusKey) ? focusKey : `tool-${active}`;
  const rove = (key: string) => ({ "data-roving": key, tabIndex: roving === key ? 0 : -1 });
  const onToolbarKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const rtl = !vertical && getComputedStyle(event.currentTarget).direction === "rtl";
    const back = vertical ? "ArrowUp" : rtl ? "ArrowRight" : "ArrowLeft";
    const forward = vertical ? "ArrowDown" : rtl ? "ArrowLeft" : "ArrowRight";
    if (![back, forward, "Home", "End"].includes(event.key)) return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-roving]:not(:disabled)"));
    const index = items.indexOf(event.target as HTMLElement);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (index + (event.key === forward ? 1 : -1) + items.length) % items.length;
    items[next].focus();
    items[next].scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const buttonClass = "size-8 min-h-8 [.tool-palette_&]:[&.button]:rounded-(--radius-item)! [.tool-palette_&]:[&.button]:[&_svg]:w-4.5 [.tool-palette_&]:[&.button]:[&_svg]:h-4.5 [.tool-palette_&]:[&.button]:data-[variant=quiet]:text-[color-mix(in_oklch,var(--foreground)_70%,transparent)]! [.tool-palette_&]:[&.button]:data-[variant=quiet]:hover:not-disabled:bg-surface-hover! [.tool-palette_&]:[&.button]:data-[variant=quiet]:hover:not-disabled:text-foreground! [.tool-palette_&]:[&.button]:disabled:opacity-30! [.tool-palette_&]:[&.button]:disabled:pointer-events-none [.tool-palette_&]:[&.button]:[&.tool-active]:data-[variant=quiet]:bg-foreground! [.tool-palette_&]:[&.button]:[&.tool-active]:data-[variant=quiet]:text-background! [.tool-palette_&]:[&.button]:[&.tool-active]:data-[variant=quiet]:shadow-(--lit-drop)! [.tool-palette_&]:[&.button]:[&.tool-active]:data-[variant=quiet]:hover:not-disabled:bg-foreground! [.tool-palette_&]:[&.button]:[&.tool-active]:data-[variant=quiet]:hover:not-disabled:text-background! [.tool-palette_&]:[&.button]:[&.tool-active]:data-[variant=quiet]:hover:not-disabled:shadow-(--lit-drop)!";
  const divider = <ToolbarDivider orientation={orientation} />;
  /* While the comments load, the Comment tool waits, disabled and named so. */
  const waiting = (entry: ToolDefinition) => entry.id === "comment" && commentStatus.state === "loading";
  const toolButton = (entry: ToolDefinition) => {
    const pressed = active === entry.id;
    const Icon = entry.icon;
    const opens = pressed && Boolean(entry.Settings);
    const label = waiting(entry) ? `${entry.label}, loading` : entry.label;
    /* The name stays the tool's label; the Tooltip describes it with its keys, which it also writes as aria-keyshortcuts ("1 / P" becomes "1 P"). */
    return (
      <Tooltip key={entry.id} content={label} shortcut={entry.shortcuts.join(" / ") || undefined}>
        <Button
          icon
          variant="quiet"
          aria-label={label}
          aria-pressed={pressed}
          aria-haspopup={opens ? "dialog" : undefined}
          aria-expanded={opens ? popover === entry.id : undefined}
          data-anchor={entry.id}
          disabled={waiting(entry)}
          {...rove(`tool-${entry.id}`)}
          className={cn(buttonClass, pressed && "tool-active [.tool-palette_&]:[&_svg]:fill-current [.tool-palette_&]:[&_svg]:[fill-opacity:0.15]")}
          onClick={(event) => select(entry.id, event.detail === 0)}
        >
          <Icon aria-hidden="true" />
        </Button>
      </Tooltip>
    );
  };

  const activeEntry = toolDefinition(active);
  const Quick = activeEntry.Quick;
  const shownEntry = shown && shown !== "more" ? toolDefinition(shown as ToolType) : null;
  const Settings = shownEntry?.Settings;

  return (
    <CommentToolStatusContext value={commentStatus}>
      <div
        ref={wrapper}
        className={cn(
          "tool-palette flex group/tool-palette border border-line rounded-(--radius-popover) bg-[color-mix(in_srgb,var(--panel)_90%,transparent)] glass shadow-(--popover-shadow) select-none data-[placement=top]:flex-col data-[orientation=vertical]:flex-col data-[placement=bottom]:flex-col-reverse! data-[mode=docked]:border-0 data-[mode=docked]:rounded-none data-[mode=docked]:bg-panel data-[mode=docked]:[-webkit-backdrop-filter:none] data-[mode=docked]:[backdrop-filter:none] data-[mode=docked]:shadow-none data-[mode=docked]:data-[placement=top]:border-b data-[mode=docked]:data-[placement=top]:border-b-line data-[mode=docked]:data-[placement=bottom]:border-t data-[mode=docked]:data-[placement=bottom]:border-t-line data-[mode=docked]:data-[placement=left]:border-e data-[mode=docked]:data-[placement=left]:border-e-line data-[mode=docked]:data-[placement=right]:border-s data-[mode=docked]:data-[placement=right]:border-s-line data-[mode=inline]:border-0 data-[mode=inline]:rounded-none data-[mode=inline]:bg-transparent data-[mode=inline]:[-webkit-backdrop-filter:none] data-[mode=inline]:[backdrop-filter:none] data-[mode=inline]:shadow-none [--tool-chevron-turn:0deg] data-[placement=bottom]:[--tool-chevron-turn:180deg] data-[placement=left]:[--tool-chevron-turn:-90deg] data-[placement=right]:[--tool-chevron-turn:90deg] data-[placement=left]:[&_.tool-palette-quick-side]:left-[calc(100%_+_8px)]! data-[placement=right]:[&_.tool-palette-quick-side]:right-[calc(100%_+_8px)]!",
          floating && "absolute z-20 data-[orientation=horizontal]:inset-x-4 data-[orientation=horizontal]:w-[fit-content] data-[orientation=horizontal]:max-w-[calc(100%_-_32px)] data-[orientation=horizontal]:mx-auto data-[placement=top]:top-3.5 data-[placement=bottom]:bottom-3.5 [&&]:data-[orientation=vertical]:inset-y-3.5 [&&]:data-[orientation=vertical]:h-[fit-content] [&&]:data-[orientation=vertical]:max-h-[calc(100%_-_28px)] [&&]:data-[orientation=vertical]:my-auto data-[placement=left]:left-3.5 data-[placement=right]:right-3.5",
          mode === "docked" && cn("tool-palette-docked relative shrink-0", vertical ? "h-full" : "w-full"),
          mode === "inline" && "relative min-w-0 flex-1",
          className,
        )}
        style={floating && !vertical && rowWidth ? { width: rowWidth + 2 } : undefined}
        data-placement={placement}
        data-orientation={orientation}
        data-mode={mode}
        data-compact={compact || undefined}
        onKeyDown={onKeyDown}
      >
        <ScrollFade axis={vertical ? "vertical" : "horizontal"} className={vertical ? "flex-1" : "min-w-0"}>
          <div
            ref={row}
            role="toolbar"
            aria-label="Tools"
            aria-orientation={orientation}
            className={cn(
              "flex items-center gap-0.5",
              vertical ? "h-max flex-col" : "w-max",
              /* p-1 inside the card's 1px border: the popover tier, so the card's corner runs parallel to its buttons'. */
              mode !== "inline" && "p-1",
              mode === "docked" && !vertical && "mx-auto",
            )}
            onKeyDown={onToolbarKeyDown}
            onFocus={(event) => {
              const key = (event.target as HTMLElement).dataset.roving;
              if (key) setFocusKey(key);
            }}
          >
            <TooltipGroup>
            <Tooltip content="Undo" shortcut="Mod+Z">
              <Button icon variant="quiet" aria-label="Undo" {...rove("undo")} className={buttonClass} disabled={!undoEnabled} onClick={runUndo}>
                <Undo2 aria-hidden="true" />
              </Button>
            </Tooltip>
            <Tooltip content="Redo" shortcut="Mod+Shift+Z">
              <Button icon variant="quiet" aria-label="Redo" {...rove("redo")} className={buttonClass} disabled={!redoEnabled} onClick={runRedo}>
                <Redo2 aria-hidden="true" />
              </Button>
            </Tooltip>
            {divider}
            {compact ? (
              <>
                {toolButton(activeEntry)}
                <Tooltip content="More tools" labels>
                  <Button
                    icon
                    variant="quiet"
                    aria-haspopup="dialog"
                    aria-expanded={popover === "more"}
                    data-anchor="more"
                    {...rove("more")}
                    className={buttonClass}
                    onClick={(event) => toggle("more", event.detail === 0)}
                  >
                    <Ellipsis aria-hidden="true" />
                  </Button>
                </Tooltip>
              </>
            ) : (
              definitions.map(toolButton)
            )}
            {quickTools && (
              <>
                {divider}
                <Tooltip content="Unit converter" labels>
                  <Button icon variant="quiet" aria-haspopup="dialog" {...rove("units")} className={buttonClass} onClick={() => openPanel("units")}>
                    <ArrowLeftRight aria-hidden="true" />
                  </Button>
                </Tooltip>
                <Tooltip content="Scientific constants" labels>
                  <Button icon variant="quiet" aria-haspopup="dialog" {...rove("constants")} className={buttonClass} onClick={() => openPanel("constants")}>
                    <Atom aria-hidden="true" />
                  </Button>
                </Tooltip>
              </>
            )}
            {quickSettings && !compact && (
              <>
                {divider}
                <Tooltip content={expanded ? "Hide quick settings" : "Show quick settings"} labels>
                  <Button
                    icon
                    variant="quiet"
                    aria-expanded={expanded}
                    aria-controls={quickId}
                    {...rove("expand")}
                    className={cn(buttonClass, "[.tool-palette_&]:[&_svg]:[rotate:var(--tool-chevron-turn)] [.tool-palette_&]:[&_svg]:transition-[rotate] [.tool-palette_&]:[&_svg]:duration-(--pane-motion-duration) [.tool-palette_&]:[&_svg]:ease-(--motion-ease) [.tool-palette_&]:aria-expanded:[&_svg]:[rotate:calc(var(--tool-chevron-turn)_+_180deg)]")}
                    onClick={toggleExpanded}
                  >
                    <ChevronDown aria-hidden="true" />
                  </Button>
                </Tooltip>
              </>
            )}
            </TooltipGroup>
          </div>
        </ScrollFade>
        {quickSettings && !compact && (
          <DisclosureBody open={expanded} id={quickId} className={cn("[contain:inline-size] [&_[role=radiogroup]]:flex-nowrap", vertical && quickSide, vertical && "tool-palette-quick-side [&>div]:flex [&>div]:min-w-0 [&>div]:flex-col")}>
            <ScrollFade axis={vertical ? "vertical" : "horizontal"} className="min-h-0 flex-1 group-data-[placement=top]/tool-palette:border-t group-data-[placement=top]/tool-palette:border-t-line group-data-[placement=bottom]/tool-palette:border-b group-data-[placement=bottom]/tool-palette:border-b-line" innerClassName={cn("flex", !vertical && "items-center")}>
              {Quick && (
                <div role="group" aria-label="Quick settings" className={cn("flex gap-3 px-3 py-2", vertical ? "tool-quick-column flex-col items-start w-61" : "w-max items-center")}>
                  <Quick />
                </div>
              )}
            </ScrollFade>
          </DisclosureBody>
        )}
        <span className="sr-only" role="status">
          {toolLabel(active)} tool selected
        </span>
        {shown && (
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={shown === "more" ? "More tools" : `${toolLabel(shown as ToolType)} settings`}
            className="tool-popover absolute z-30 flex w-72 flex-col [--tool-popover-x:0px] [--tool-popover-y:calc(-0.5_*_var(--motion-distance))] overflow-hidden bg-panel text-foreground border border-line rounded-(--radius-surface) shadow-(--popover-shadow) [animation:tool-popover-enter_var(--motion-fade-duration)_var(--motion-ease)] [&_.scroll-fade-viewport]:[overscroll-behavior:contain]! data-[side=top]:[--tool-popover-y:calc(0.5_*_var(--motion-distance))] data-[side=right]:[--tool-popover-x:calc(-0.5_*_var(--motion-distance))] data-[side=right]:[--tool-popover-y:0px] data-[side=left]:[--tool-popover-x:calc(0.5_*_var(--motion-distance))] data-[side=left]:[--tool-popover-y:0px] data-[state=closed]:pointer-events-none data-[state=closed]:[animation:tool-popover-exit_var(--motion-fade-duration)_var(--motion-ease)_forwards] data-[kind=menu]:rounded-(--radius-popover)"
            data-kind={shown === "more" ? "menu" : "settings"}
            data-state={closing ? "closed" : "open"}
            aria-hidden={closing || undefined}
            inert={closing || undefined}
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget && closing) setShown(null);
            }}
          >
            {/* The card is held under the desk's height; a taller body scrolls inside it under a fade. */}
            <ScrollFade surface="panel">
              {shown === "more" ? <MoreTools definitions={definitions} active={active} isWaiting={waiting} onPick={pickFromMore} /> : Settings ? <Settings /> : null}
            </ScrollFade>
          </div>
        )}
      </div>
      {quickTools && (
        <>
          {/* The bodies are the sidebar drawers' own; in a dialog they sit 16px under its title bar, as the drawers' do under their line of description. */}
          <Modal open={panel === "units"} onClose={() => setPanel(null)} title="Unit Converter">
            <div className="pt-4">
              <UnitConverter />
            </div>
          </Modal>
          <Modal open={panel === "constants"} onClose={() => setPanel(null)} title="Scientific Constants" className="h-160">
            <div className="flex min-h-0 flex-1 flex-col pt-4">
              <ConstantsPanel />
            </div>
          </Modal>
        </>
      )}
    </CommentToolStatusContext>
  );
}

/* The compact toolbar's overflow: every tool as a row with its name and first shortcut, the active one pressed. */
function MoreTools({ definitions, active, isWaiting, onPick }: { definitions: readonly ToolDefinition[]; active: ToolType; isWaiting: (entry: ToolDefinition) => boolean; onPick: (tool: ToolType) => void }) {
  return (
    <div className="grid grid-cols-2 gap-0.5 p-1">
      {definitions.map((entry) => {
        const Icon = entry.icon;
        return (
          <button
            key={entry.id}
            type="button"
            className="flex h-9 min-w-0 items-center gap-2 px-2.5 type-small group/tool-more-item rounded-(--radius-item) text-[color-mix(in_oklch,var(--foreground)_80%,transparent)] transition-[background-color,color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover hover:text-foreground aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:shadow-(--lit-drop)"
            aria-label={isWaiting(entry) ? `${entry.label}, loading` : entry.label}
            aria-pressed={entry.id === active}
            disabled={isWaiting(entry)}
            aria-keyshortcuts={entry.shortcuts.join(" ") || undefined}
            onClick={() => onPick(entry.id)}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <Clamp className="flex-1 align-start">{entry.label}</Clamp>
            {entry.shortcuts[0] && <Shortcut keys={entry.shortcuts[0]} className="rounded-(--radius-inset) px-1 text-muted-foreground type-micro tabular-nums group-aria-pressed/tool-more-item:text-[color-mix(in_oklch,var(--background)_70%,transparent)]" />}
          </button>
        );
      })}
    </div>
  );
}
