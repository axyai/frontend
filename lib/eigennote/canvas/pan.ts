/* Hand panning, after the frontend's useHandPanning: a drag moves the view. The product pans a Fabric viewport transform; here the pages sit on a desk that scrolls (the Board's .canvas-desk, or the panel an embedded sheet lives in), so a drag scrolls that. The session keeps where the drag began and where the scroll was, so the pointer stays on the same spot of the paper even though the page moves under it. */

export type PanSession = { pointerId: number; x: number; y: number; left: number; top: number; container: HTMLElement };

const SCROLLING = /auto|scroll|overlay/;

/* The desk a sheet lies on: the Board's own, else the nearest ancestor that actually overflows. */
export function scrollerOf(node: Element | null): HTMLElement | null {
  for (let element = node?.parentElement ?? null; element; element = element.parentElement) {
    if (element.classList.contains("canvas-desk")) return element;
    const { overflowX, overflowY } = getComputedStyle(element);
    if ((SCROLLING.test(overflowX) && element.scrollWidth > element.clientWidth) || (SCROLLING.test(overflowY) && element.scrollHeight > element.clientHeight)) return element;
  }
  return null;
}

export function beginPan(container: HTMLElement, pointerId: number, clientX: number, clientY: number): PanSession {
  return { pointerId, x: clientX, y: clientY, left: container.scrollLeft, top: container.scrollTop, container };
}

export function movePan(session: PanSession, clientX: number, clientY: number) {
  session.container.scrollLeft = session.left - (clientX - session.x);
  session.container.scrollTop = session.top - (clientY - session.y);
}
