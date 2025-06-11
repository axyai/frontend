"use client";

import { useEffect, type RefObject } from "react";

/* A product window is inert, so the browser hands a wheel over it to the page. This hands it back to the window's own scrolling panels: the innermost panel under the pointer that can still move that way scrolls by the wheel's distance, at the window's scale, and the page scrolls on only once that panel has reached its end. Nothing in the window takes focus or a press. */

const SCROLLS = /(auto|scroll)/;

function scrollers(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>("*")].filter((element) => element.scrollHeight > element.clientHeight + 1 && SCROLLS.test(getComputedStyle(element).overflowY));
}

export function useWheelThrough(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let cache: HTMLElement[] | null = null;
    let stale = 0;
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      if (!cache || event.timeStamp - stale > 1000) {
        cache = scrollers(element);
        stale = event.timeStamp;
      }
      const under = cache
        .filter((panel) => {
          const box = panel.getBoundingClientRect();
          return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
        })
        .reverse();
      for (const panel of under) {
        const scale = panel.getBoundingClientRect().height / panel.clientHeight || 1;
        const room = event.deltaY > 0 ? panel.scrollHeight - panel.clientHeight - panel.scrollTop : panel.scrollTop;
        if (room < 1) continue;
        const pixels = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * panel.clientHeight : event.deltaY;
        panel.scrollTop += pixels / scale;
        event.preventDefault();
        return;
      }
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [root]);
}

/* The same for a press: a click on an inert window falls through to its host, so this finds the innermost of the window's tabs under the pointer and hands it to `onPress`, and marks the host while the pointer is over one so it shows the hand. Only tabs answer; every other control in the window stays a picture. */
const TABS = "[role=tab][id]";

function tabAt(root: HTMLElement, x: number, y: number) {
  const under = [...root.querySelectorAll<HTMLElement>(TABS)].filter((tab) => {
    const box = tab.getBoundingClientRect();
    return box.width > 0 && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  });
  return under[under.length - 1] ?? null;
}

export function usePressThrough(root: RefObject<HTMLElement | null>, onPress: (tab: HTMLElement) => void) {
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const click = (event: MouseEvent) => {
      const tab = tabAt(element, event.clientX, event.clientY);
      if (tab) onPress(tab);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      if (tabAt(element, event.clientX, event.clientY)) element.dataset.pointing = "";
      else delete element.dataset.pointing;
    };
    const leave = () => delete element.dataset.pointing;
    element.addEventListener("click", click);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerleave", leave);
    return () => {
      element.removeEventListener("click", click);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerleave", leave);
    };
  }, [root, onPress]);
}
