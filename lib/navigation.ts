/* Where each page lives. Pages name a destination by its id ("axya-chat") and this module turns it into a real address (/chat/<id>), so no page builds an address by hand and a path changes in one place. An id may carry a rest: the chat's id, a project's id, a settings section. */

const ROUTES = {
  "axya-home": () => "/",
  "axya-new": () => "/new",
  "axya-chat": (rest?: string | null) => (rest ? `/chat/${encodePath(rest)}` : "/new"),
  "axya-chats": () => "/chats",
  "axya-projects": () => "/projects",
  "axya-project": (rest?: string | null) => (rest ? `/project/${encodePath(rest)}` : "/projects"),
  "axya-papers": () => "/papers",
  "axya-library": (rest?: string | null) => (rest ? `/papers?view=library&item=${encodeURIComponent(rest)}` : "/papers?view=library"),
  "axya-graph": () => "/graph",
  "axya-cards": () => "/cards",
  "axya-trash": () => "/trash",
  "axya-notifications": () => "/notifications",
  "axya-settings": (rest?: string | null) => (rest ? `/settings/${encodePath(rest)}` : "/settings"),
  "axya-panels": () => "/features#panels",
  "axya-pricing": () => "/pricing",
  "axya-students": () => "/students",
  "axya-features": (rest?: string | null) => (rest ? `/features#${encodeURIComponent(rest)}` : "/features"),
  "axya-changelog": () => "/changelog",
  "axya-about": () => "/about",
  "axya-contact": () => "/contact",
  "axya-careers": () => "/careers",
  "axya-terms": () => "/terms",
  "axya-privacy": () => "/privacy",
  "sign-in": () => "/login",
  "sign-up": () => "/signup",
  docs: (rest?: string | null) => (rest ? `/docs/${encodePath(rest)}` : "/docs"),
} as const;

export type ComponentId = keyof typeof ROUTES;

function encodePath(rest: string) {
  return rest.split("/").map(encodeURIComponent).join("/");
}

function isId(value: string): value is ComponentId {
  return Object.prototype.hasOwnProperty.call(ROUTES, value);
}

/* A target a page passes, tolerating the `#id`, `#id/rest`, and `/id` spellings. */
function parseTarget(target: string): { id: ComponentId | undefined; rest: string | null } {
  const raw = target.replace(/^[#/]+/, "").replace(/\/+$/, "");
  if (!raw) return { id: "axya-home", rest: null };
  const cut = raw.indexOf("/");
  const head = cut < 0 ? raw : raw.slice(0, cut);
  return { id: isId(head) ? head : undefined, rest: cut < 0 ? null : raw.slice(cut + 1) || null };
}

/* The page a target names, or undefined for none. */
export function entryId(target: string): ComponentId | undefined {
  return parseTarget(target).id;
}

/* The address of a page, for a link's href. */
export function entryHref(id: ComponentId, rest?: string | null) {
  return ROUTES[id](rest);
}

/* The absolute address of a page, for copying. */
export function entryUrl(id: ComponentId, rest?: string | null) {
  const href = entryHref(id, rest);
  return typeof window === "undefined" ? href : new URL(href, window.location.href).href;
}

type Router = { push: (href: string) => void };
let router: Router | null = null;

/* The app's router, handed over once by NavigationBridge in the root layout, so code outside React (a store, a toast action) can move between pages without a reload. */
export function registerRouter(next: Router | null) {
  router = next;
}

/* Moves to a page, and optionally a rest inside it, as a new history step. Unknown targets are ignored. Before the router is registered (or outside the app) it falls back to a normal page load. */
export function openEntry(target: string, rest?: string | null) {
  const parsed = parseTarget(target);
  if (!parsed.id || typeof window === "undefined") return;
  const href = entryHref(parsed.id, rest === undefined ? parsed.rest : rest || null);
  if (href === window.location.pathname + window.location.hash) return;
  if (router) router.push(href);
  else window.location.assign(href);
}

/* The absolute address of an element on the page being shown (a theorem, a section), for copying a link that opens the page at that element. */
export function anchorUrl(anchor: string) {
  const fragment = `#${encodeURIComponent(anchor)}`;
  return typeof window === "undefined" ? fragment : new URL(fragment, window.location.href.split("#")[0]).href;
}
