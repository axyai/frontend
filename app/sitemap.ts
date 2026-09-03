import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { axyaPages } from "@/lib/axya/Site";
import { docUrl, writtenDocPages } from "@/lib/docs/content";

/* Every public page of the site, from the page registry in lib/axya/Site.ts, then every docs page, from the docs the site was built with (lib/docs/content.ts). */
export default function sitemap(): MetadataRoute.Sitemap {
  const pages: MetadataRoute.Sitemap = Object.entries(axyaPages).map(([id, page]) => ({
    url: new URL(page.path, siteConfig.url).toString(),
    changeFrequency: id === "changelog" ? "weekly" : "monthly",
    priority: id === "home" ? 1 : id === "terms" || id === "privacy" ? 0.3 : 0.7,
  }));
  const docs: MetadataRoute.Sitemap = writtenDocPages.map((page) => ({ url: docUrl(page.slug), changeFrequency: "monthly", priority: 0.6 }));
  return [...pages, ...docs];
}
