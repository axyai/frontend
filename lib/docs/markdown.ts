import fs from "node:fs";
import path from "node:path";
import { siteConfig } from "@/config/site";
import { axyaPages } from "@/lib/axya/Site";
import { docBySlug, docGroupOf, docGroups, docHref, docUrl, writtenDocPages, type DocPage } from "@/lib/docs/content";

/* Plain Markdown copies of the docs, for AI assistants and anything else that reads text rather than a page: each page at its own address with .md appended (app/md), and llms.txt and llms-full.txt for the whole site (https://llmstxt.org). They are made from the same MDX the pages render (content/docs, written by scripts/sync-content.mjs), at build time. The components a page may use become ordinary Markdown: a Callout a quotation, Steps a numbered list, Shortcuts a table. Server only: it reads files. */

const CONTENT = path.join(process.cwd(), "content", "docs");

const absoluteUrl = (href: string) => new URL(href, siteConfig.url).toString();

/* Fenced code is set aside while the prose around it is rewritten, so nothing inside code is ever touched, and put back at the end. */
function protectFences(text: string) {
  const fences: string[] = [];
  const out = text.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, (block) => {
    fences.push(block);
    return `\u0000FENCE${fences.length - 1}\u0000`;
  });
  return { text: out, fences };
}

function restoreFences(text: string, fences: string[]) {
  // A fence inside a quotation or a list item takes that line's prefix on each of its lines.
  return text.replace(/^(.*?)\u0000FENCE(\d+)\u0000/gm, (_match, prefix: string, index: string) =>
    fences[Number(index)]
      .split("\n")
      .map((line, row) => (row === 0 ? `${prefix}${line}` : `${prefix.replace(/[^\s>]/g, " ")}${line}`).trimEnd())
      .join("\n"),
  );
}

function dedent(text: string) {
  const lines = text.replace(/^\n+|\s+$/g, "").split("\n");
  const indent = Math.min(...lines.filter((line) => line.trim()).map((line) => /^ */.exec(line)![0].length));
  return lines.map((line) => line.slice(Number.isFinite(indent) ? indent : 0)).join("\n");
}

const attribute = (attributes: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(attributes)?.[1];
const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim();
const calloutLabels: Record<string, string> = { note: "Note", tip: "Tip", warning: "Warning" };

function convertCallouts(text: string) {
  return text.replace(/<Callout\b([^>]*)>([\s\S]*?)<\/Callout>/g, (_match, attributes: string, body: string) => {
    const kind = attribute(attributes, "kind") ?? "note";
    const heading = `**${attribute(attributes, "title") ?? calloutLabels[kind] ?? "Note"}**`;
    return [heading, "", ...dedent(body).split("\n")].map((line) => (line ? `> ${line}` : ">")).join("\n");
  });
}

function convertSteps(text: string) {
  return text.replace(/<Steps>([\s\S]*?)<\/Steps>/g, (_match, body: string) => {
    const steps = [...body.matchAll(/<Step\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Step>)/g)];
    return steps
      .map((step, index) => {
        const title = attribute(step[1], "title") ?? "";
        const inner = step[2] ? dedent(step[2]) : "";
        const marker = `${index + 1}. `;
        return [`${marker}**${title}**`, ...(inner ? ["", ...inner.split("\n").map((line) => (line ? `${" ".repeat(marker.length)}${line}` : ""))] : [])].join("\n");
      })
      .join("\n\n");
  });
}

/* Mod is Control on Windows and Linux and Command on a Mac; in text both are named. */
const keysText = (keys: string) => (keys.includes("Mod") ? `${keys.replace(/Mod/g, "Ctrl")} (${keys.replace(/Mod/g, "Cmd")} on a Mac)` : keys);

function convertShortcuts(text: string) {
  return text.replace(/<Shortcuts>([\s\S]*?)<\/Shortcuts>/g, (_match, body: string) => {
    const rows = [...body.matchAll(/<Shortcut\b([^>]*?)>([\s\S]*?)<\/Shortcut>/g)].map((row) => ({ keys: keysText(attribute(row[1], "keys") ?? ""), where: attribute(row[1], "where"), action: cell(row[2]) }));
    const withWhere = rows.length > 0 && rows.every((row) => row.where);
    const head = withWhere ? "| Keys | Action | Where |\n|---|---|---|" : "| Keys | Action |\n|---|---|";
    return [head, ...rows.map((row) => (withWhere ? `| ${cell(row.keys)} | ${row.action} | ${cell(row.where ?? "")} |` : `| ${cell(row.keys)} | ${row.action} |`))].join("\n");
  });
}

/* Site links become absolute, so the text still points somewhere once it is copied out of the site; a link to a section of the page names the page. */
function absoluteLinks(text: string, pagePath: string) {
  return text.replace(/\]\((\/[^)\s]*|#[^)\s]*)\)/g, (_match, href: string) => `](${absoluteUrl(href.startsWith("#") ? `${pagePath}${href}` : href)})`);
}

/* A page's Markdown body without its own title, which the header repeats. */
function pageBody(slug: string): string | null {
  const file = path.join(CONTENT, `${slug}.mdx`);
  if (!fs.existsSync(file)) return null;
  const source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").replace(/^\s*# [^\n]*\n+/, "");
  const { text, fences } = protectFences(source);
  let out = convertCallouts(text);
  out = convertSteps(out);
  out = convertShortcuts(out);
  out = absoluteLinks(out, docHref(slug));
  // MDX comments go. Escapes such as \< and \{ stay: Markdown reads them as the plain characters too.
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
  return restoreFences(out, fences).replace(/\n{3,}/g, "\n\n").trim();
}

function header(page: DocPage) {
  const group = docGroupOf(page.slug);
  return `# ${page.title}\n\n> ${page.summary ?? page.description}\n\nFrom the ${siteConfig.name} docs${group ? ` (${group})` : ""}: ${docUrl(page.slug)}\n`;
}

/* The Markdown copy of a docs page, or null when there is no such page. */
export function docMarkdown(slug: string): string | null {
  const page = docBySlug(slug);
  if (!page || page.builtIn) return null;
  const body = pageBody(slug);
  return body === null ? null : `${header(page)}\n${body}\n`;
}

const link = (page: DocPage) => `- [${page.title}](${docUrl(page.slug)}.md): ${page.summary ?? page.description}`;

/* llms.txt: the site in a few lines, then every docs page as Markdown, by the sidebar's groups, then the site's main pages. */
export function llmsTxt(): string {
  const groups = docGroups.map((group) => ({ title: group.title, pages: group.items.filter((page) => !page.builtIn) })).filter((group) => group.pages.length);
  const site = (["features", "pricing", "students", "changelog", "about", "contact"] as const).map((id) => `- [${axyaPages[id].title}](${absoluteUrl(axyaPages[id].path)}): ${axyaPages[id].description}`);
  return [
    `# ${siteConfig.name}`,
    "",
    `> ${siteConfig.description}`,
    "",
    `Axya runs in the browser at ${absoluteUrl("/")}. Its documentation is listed below, each page as plain Markdown; the same address without .md is the page on the site. Every page in one file: ${absoluteUrl("/llms-full.txt")}.`,
    "",
    ...(groups.length ? groups.flatMap((group) => [`## ${group.title}`, "", ...group.pages.map(link), ""]) : ["## Docs", "", "The docs were not available when this copy of the site was built.", ""]),
    "## Optional",
    "",
    ...site,
    "",
  ].join("\n");
}

/* llms-full.txt: every docs page in full, in the sidebar's order. */
export function llmsFullTxt(): string {
  const parts = [`# ${siteConfig.name} docs`, "", `> ${siteConfig.description}`, "", `The index of these pages is at ${absoluteUrl("/llms.txt")}.`];
  for (const page of writtenDocPages) {
    const text = docMarkdown(page.slug);
    // A rule between pages; each then opens with its own title and address.
    if (text) parts.push("", "---", "", text.trim());
  }
  return `${parts.join("\n")}\n`;
}
