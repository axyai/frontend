import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocsArticle } from "@/components/products/axya/site/DocsArticle";
import { axyaPageMetadata } from "@/lib/axya/Site";
import { docBySlug, docUrl, writtenDocPages } from "@/lib/docs/content";

/* Every guide. The pages are written in the docs repository and copied into content/docs by scripts/sync-content.mjs; each is built once, at build time, from that copy. The overview at /docs is the page beside this folder. An address that names no page gets the docs' own not-found page. */

type Params = { params: Promise<{ slug: string[] }> };

export function generateStaticParams() {
  return writtenDocPages.map((page) => ({ slug: page.slug.split("/") }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const page = docBySlug((await params).slug.join("/"));
  if (!page || page.builtIn) return {};
  const base = axyaPageMetadata("docs");
  const description = page.summary ?? page.description;
  const path = docUrl(page.slug);
  const shared = `${page.title} | Axya docs`;
  return {
    ...base,
    title: page.title,
    description,
    alternates: { canonical: path },
    openGraph: { ...base.openGraph, title: shared, description, url: path, type: "article" },
    twitter: { ...base.twitter, title: shared, description },
  };
}

export default async function DocPage({ params }: Params) {
  const slug = (await params).slug.join("/");
  const page = docBySlug(slug);
  if (!page || page.builtIn) notFound();
  const { default: Content } = await import(`@/content/docs/${slug}.mdx`);
  return (
    <DocsArticle page={page}>
      <Content />
    </DocsArticle>
  );
}
