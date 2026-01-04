"use client";

import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { beginPan, movePan, type PanSession } from "@/lib/eigennote/canvas/pan";

/* Moving around the Board's desk: the Hand dragging the empty paper between and around the sheets (a drag on a sheet is the sheet's own gesture, in useBoardGestures), Mod and wheel or a trackpad pinch for zoom, and two fingers pinching. Zoom is the Board's percentage; the product holds it as a canvas zoom of 0.1 steps. */

export const MIN_ZOOM = 25;
export const MAX_ZOOM = 400;
const clampZoom = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value)));

type Touch = { x: number; y: number };

export function useDeskNavigation({
  desk,
  hand,
  zoom,
  onZoom,
}: {
  desk: RefObject<HTMLElement | null>;
  /* Whether the Hand is the tool, so a drag on bare desk pans. */
  hand: boolean;
  zoom: number;
  onZoom: (percent: number) => void;
}) {
  const latest = useRef({ zoom, onZoom });
  useEffect(() => {
    latest.current = { zoom, onZoom };
  });

  /* A trackpad pinch arrives as a wheel with the ctrl key held, in small steps; a mouse wheel notch is a hundred. Either way one event moves the zoom by at most a fifth. */
  useEffect(() => {
    const node = desk.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const step = Math.max(-25, Math.min(25, event.deltaY));
      latest.current.onZoom(clampZoom(latest.current.zoom * Math.exp(-step * 0.01)));
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [desk]);

  const pan = useRef<PanSession | null>(null);
  const touches = useRef(new Map<number, Touch>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  const spread = () => {
    const [a, b] = [...touches.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch") {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.current.size === 2) pinch.current = { distance: spread() || 1, zoom: latest.current.zoom };
      return;
    }
    if (!hand || event.target !== event.currentTarget || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pan.current = beginPan(event.currentTarget, event.pointerId, event.clientX, event.clientY);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (touches.current.has(event.pointerId)) {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.current.size === 2 && pinch.current) latest.current.onZoom(clampZoom((pinch.current.zoom * spread()) / pinch.current.distance));
      return;
    }
    if (pan.current?.pointerId === event.pointerId) movePan(pan.current, event.clientX, event.clientY);
  };
  const onPointerEnd = (event: ReactPointerEvent<HTMLElement>) => {
    if (touches.current.delete(event.pointerId) && touches.current.size < 2) pinch.current = null;
    if (pan.current?.pointerId === event.pointerId) pan.current = null;
  };

  return { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd };
}
