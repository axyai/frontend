import Cookies from "js-cookie";

/**
 * The two cookies that hold a session: `accessToken` (sent as the bearer token on every request) and `refreshToken` (traded for a new pair when the access token expires). They are written here in the browser, from the token pair the API answers sign-in and refresh with, and nowhere else.
 *
 * Which hosts see them is NEXT_PUBLIC_SESSION_COOKIE_DOMAIN. Unset (the default), each cookie belongs to the host that set it alone: a session on axya.org is not seen at admin.axya.org, so the operators' panel signs in on its own. Set to the site's domain (".axya.org"), they are written for the domain and every subdomain, so one sign-in covers the site and the panel. A page on a host outside that domain (localhost, a preview address) still writes host-only cookies, since the browser would refuse the others. Secure in production, SameSite=Lax always, as before.
 */

export const ACCESS_COOKIE = "accessToken";
export const REFRESH_COOKIE = "refreshToken";
const NAMES = [ACCESS_COOKIE, REFRESH_COOKIE] as const;

/** NEXT_PUBLIC_SESSION_COOKIE_DOMAIN as a cookie domain: lower case, without a scheme, a path, or a port, and with its leading dot (".axya.org"); "" when it is not set or is not a domain. */
export function configuredCookieDomain(value: string | undefined = process.env.NEXT_PUBLIC_SESSION_COOKIE_DOMAIN): string {
  const name = (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/[/:].*$/, "")
    .replace(/^\.+/, "");
  // A bare name ("localhost") or a public suffix alone cannot carry a shared cookie; a domain needs at least one dot.
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(name)) return "";
  return `.${name}`;
}

/** The domain to write on `host`: the configured one when the host is that domain or under it, else "" (host-only). */
export function cookieDomainFor(host: string, configured: string = configuredCookieDomain()): string {
  if (!configured) return "";
  const bare = configured.slice(1);
  const here = host.trim().toLowerCase();
  return here === bare || here.endsWith(configured) ? configured : "";
}

const currentHost = () => (typeof window === "undefined" ? "" : window.location.hostname);

/** The attributes a session cookie is written with on `host`. */
export function sessionCookieOptions(kind: "access" | "refresh", host: string = currentHost()): Cookies.CookieAttributes {
  const domain = cookieDomainFor(host);
  return {
    // The access cookie outlives several access tokens, which the refresh replaces; the refresh cookie matches the refresh token's seven days.
    expires: kind === "access" ? 1 : 7,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    ...(domain ? { domain } : {}),
  };
}

/** Stores a fresh token pair. With a shared domain, any host-only copies are removed first, so the browser never holds two cookies of one name and sends the older one. */
export function setSessionCookies(accessToken: string, refreshToken: string, host: string = currentHost()): void {
  if (cookieDomainFor(host)) for (const name of NAMES) Cookies.remove(name);
  Cookies.set(ACCESS_COOKIE, accessToken, sessionCookieOptions("access", host));
  Cookies.set(REFRESH_COOKIE, refreshToken, sessionCookieOptions("refresh", host));
}

/** Forgets the session on this host and, when a shared domain is set, on the domain too, whichever of them holds it. */
export function clearSessionCookies(host: string = currentHost()): void {
  const domain = cookieDomainFor(host);
  for (const name of NAMES) {
    Cookies.remove(name);
    if (domain) Cookies.remove(name, { domain });
  }
}

/** Forgets only the access token (the live connection does, when the server refuses it), on the host and the domain. */
export function clearAccessCookie(host: string = currentHost()): void {
  const domain = cookieDomainFor(host);
  Cookies.remove(ACCESS_COOKIE);
  if (domain) Cookies.remove(ACCESS_COOKIE, { domain });
}
