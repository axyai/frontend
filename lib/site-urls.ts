/**
 * Where everything Axya runs, worked out from one setting: the domain name (NEXT_PUBLIC_DOMAIN_NAME, axya.org when it is not set).
 *
 *   the site   https://<domain>
 *   the API    https://api.<domain>
 *   the admin  https://admin.<domain>
 *   the docs   https://docs.<domain>
 *
 * NEXT_PUBLIC_API_URL overrides the API's address, which is how a machine in development points at http://localhost:2341. With neither set, the API is assumed to be on localhost.
 *
 * The backend applies the same rule to DOMAIN_NAME (backend/src/common/site.ts).
 */
export const DOMAIN_NAME = (process.env.NEXT_PUBLIC_DOMAIN_NAME ?? "")
  .trim()
  .toLowerCase()
  .replace(/^https?:\/\//, "")
  .replace(/\/+$/, "");

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || (DOMAIN_NAME ? `https://api.${DOMAIN_NAME}` : "http://localhost:2341")).replace(/\/+$/, "");

/** The public site, for canonical links, shared links, and the sitemap. */
export const SITE_URL = DOMAIN_NAME ? `https://${DOMAIN_NAME}` : "https://axya.org";

/** The host the operators' panel is served at, or "" when no domain is set (development: the panel is at /admin). */
export const ADMIN_HOST = DOMAIN_NAME ? `admin.${DOMAIN_NAME}` : "";

/** Where the docs are served (proxy.ts), for their canonical links and the sitemap: https://docs.<domain>, or the site's /docs when no domain is set. */
export const DOCS_URL = DOMAIN_NAME ? `https://docs.${DOMAIN_NAME}` : `${SITE_URL}/docs`;
