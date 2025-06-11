import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

/* The public pages are open to crawlers; the app behind sign-in (every page under the sidebar, Papers and the library included), sign-in and sign-up, the admin panel, and the API routes are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/chat", "/chats", "/new", "/project", "/projects", "/papers", "/library", "/graph", "/trash", "/settings", "/profile", "/invite", "/login", "/signup"] }],
    sitemap: new URL("/sitemap.xml", siteConfig.url).toString(),
  };
}
