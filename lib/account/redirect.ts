/* Where sign-in returns a visitor: the `next` the proxy remembered, when it is a path on this site, and otherwise the new chat. Only a single leading slash is allowed (no `//host` or `/\host`, which browsers read as another site), no scheme, no control characters, and never the sign-in pages themselves, so a crafted link cannot send someone away from Axya after they sign in. Pure, so the proxy and the pages share it. */

export const AFTER_SIGN_IN = "/new";

export function safeNext(value: string | null | undefined): string | null {
  if (!value) return null;
  let next = value.trim();
  try {
    if (/%2f|%5c/i.test(next.slice(0, 6))) next = decodeURIComponent(next);
  } catch {
    return null;
  }
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return null;
  let parsed: URL;
  try {
    parsed = new URL(next, "https://axya.invalid");
  } catch {
    return null;
  }
  if (parsed.origin !== "https://axya.invalid") return null;
  const path = parsed.pathname;
  if (path === "/login" || path.startsWith("/login/") || path === "/signup" || path.startsWith("/signup/")) return null;
  return path + parsed.search + parsed.hash;
}

/* The sign-in page's address for a visitor headed to `path`. */
export function signInHref(path: string | null | undefined, page: "/login" | "/signup" = "/login") {
  const next = safeNext(path);
  return next && next !== "/" ? `${page}?next=${encodeURIComponent(next)}` : page;
}
