/* Axya's public website, the data its pages share: every page's address, title, and description (for the header, the footer, the sitemap, and each page's metadata), the footer's site map and links out, the questions, and the papers the home page cites. Outside addresses and contact addresses come from config/site.ts only. The site states no numbers beyond prices; the papers it cites are real, and each passage it shows paraphrases the paper's own abstract. */

import type { Metadata } from "next";
import { siteConfig } from "@/config/site";

/* What a link preview or a search result says about Axya. */
export const axyaSummary = "Axya is a research assistant for mathematics and the sciences: ask about your papers and get answers with typeset mathematics and citations that open on the exact passage.";

/* Every public page: its address, the title a tab shows (the template adds "| Axya"), and its description. The motto is the home page's headline and nowhere else, so the home page's title says what Axya is. */
export const axyaPages = {
  home: { path: "/", title: "Axya: research at the speed of thought", description: axyaSummary },
  features: { path: "/features", title: "Features", description: "Cited answers, web search and deep research, fusion answers, PDF reading with highlights and comments, answers you can check, paper search and a library, panels beside the chat, and projects you share." },
  pricing: { path: "/pricing", title: "Pricing", description: "Free, Pro, Max, and Ultra, monthly or yearly, with every plan compared row by row. Enterprise is arranged with you." },
  students: { path: "/students", title: "Students", description: "Axya for coursework, seminars, and a thesis: read papers beside the chat, check proofs step by step, and pay half of Pro, Max, or Ultra while you study." },
  docs: { path: "/docs", title: "Documentation", description: "How to use Axya: chats and citations, reading papers, answer artifacts, finding and keeping papers, panels, projects, plans and limits, keys, and your account." },
  changelog: { path: "/changelog", title: "Changelog", description: "What is new in Axya, newest first." },
  about: { path: "/about", title: "About", description: "What Axya is, who it is for, and where its source lives." },
  contact: { path: "/contact", title: "Contact", description: "Write to the people who build Axya: questions, help with an account, plans and billing." },
  careers: { path: "/careers", title: "Careers", description: "Work on Axya with the people who build it." },
  terms: { path: "/terms", title: "Terms of service", description: "The terms for using Axya." },
  privacy: { path: "/privacy", title: "Privacy policy", description: "What Axya keeps, why, and what you can do about it." },
} as const;

export type AxyaPageId = keyof typeof axyaPages;

/* The picture a shared link shows: the brand's Open Graph banner (the lockup over the home page's title on the dark ground) at public/og/axya.png, twice the size link previews ask for. */
const axyaShareImage = { url: "/og/axya.png", width: 2400, height: 1260, alt: "Axya: research at the speed of thought" };

/* A page's metadata from the registry above, with its canonical address and the share picture. */
export function axyaPageMetadata(id: AxyaPageId): Metadata {
  const page = axyaPages[id];
  const title = id === "home" ? { absolute: page.title } : page.title;
  const shared = id === "home" ? "Axya" : `${page.title} | Axya`;
  return {
    title,
    description: page.description,
    alternates: { canonical: page.path },
    openGraph: { title: shared, description: page.description, url: page.path, siteName: siteConfig.name, type: "website", images: [axyaShareImage] },
    twitter: { card: "summary_large_image", title: shared, description: page.description, images: [axyaShareImage] },
  };
}

/* The product's parts, each a section of the features page; the header's Features panel and the footer link to them. `line` is the panel's one-line version of the description. Each is built and working in the app. */
export const axyaParts = [
  { id: "chats", label: "Citations", description: "Answers that cite the passage they rest on", line: "Every claim opens on its passage" },
  { id: "pdf-reading", label: "PDF reading", description: "Read beside the chat, highlight, and comment", line: "Highlight, comment, and ask" },
  { id: "artifacts", label: "Answer artifacts", description: "Proofs, circuits, quantum states, and plots", line: "Proofs and circuits that compute" },
  { id: "papers", label: "Papers and library", description: "Five indexes in one search, and a library", line: "Search, save, and cite papers" },
  { id: "panels", label: "Panels", description: "Notes, graphs, boards, and code", line: "Notes, graphs, and code beside" },
  { id: "projects", label: "Projects", description: "Papers, instructions, and people", line: "Papers and instructions, shared" },
] as const;

export type AxyaPartId = (typeof axyaParts)[number]["id"];
export const axyaPartHref = (id: AxyaPartId) => `${axyaPages.features.path}#${id}`;

/* A link of the header or the footer: a page of the site, or an address elsewhere, which opens in a new tab. */
export type AxyaSiteLink = { label: string; href: string; external?: boolean };

/* The header's Resources menu: what a visitor looks for once they know what Axya is. Each has a short line for the panel. */
export const axyaResources = [
  { id: "docs", label: "Docs", description: "How to use every part of Axya", href: axyaPages.docs.path },
  { id: "changelog", label: "Changelog", description: "What changed, and when", href: axyaPages.changelog.path },
  { id: "about", label: "About", description: "Why Axya exists and what it holds to", href: axyaPages.about.path },
  { id: "contact", label: "Contact", description: "Write to the people who build it", href: axyaPages.contact.path },
  { id: "source", label: "Source code", description: "Every repository, on Forgejo", href: siteConfig.links.source, external: true },
] as const;

/* The footer's site map, in the order a reader scans it. Every address is a page that exists. */
export const axyaFooterColumns: readonly { id: string; label: string; links: readonly AxyaSiteLink[] }[] = [
  {
    id: "product",
    label: "Product",
    links: [
      { label: "Features", href: axyaPages.features.path },
      { label: "Citations", href: axyaPartHref("chats") },
      { label: "PDF reading", href: axyaPartHref("pdf-reading") },
      { label: "Answer artifacts", href: axyaPartHref("artifacts") },
      { label: "Papers and library", href: axyaPartHref("papers") },
      { label: "Panels", href: axyaPartHref("panels") },
      { label: "Pricing", href: axyaPages.pricing.path },
    ],
  },
  {
    id: "resources",
    label: "Resources",
    links: [
      { label: "Docs", href: axyaPages.docs.path },
      { label: "Students", href: axyaPages.students.path },
      { label: "Changelog", href: axyaPages.changelog.path },
      { label: "Source code", href: siteConfig.links.source, external: true },
      { label: "GitHub mirror", href: siteConfig.links.github, external: true },
    ],
  },
  {
    id: "company",
    label: "Company",
    links: [
      { label: "About", href: axyaPages.about.path },
      { label: "Careers", href: axyaPages.careers.path },
      { label: "Contact", href: axyaPages.contact.path },
    ],
  },
  {
    id: "legal",
    label: "Legal",
    links: [
      { label: "Terms of service", href: axyaPages.terms.path },
      { label: "Privacy policy", href: axyaPages.privacy.path },
    ],
  },
];

/* The links out in the footer's bottom bar: where the source lives, then where Axya is elsewhere. */
export const axyaSocials = [
  { id: "forgejo", label: "Source on Forgejo", href: siteConfig.links.source },
  { id: "github", label: "Mirror on GitHub", href: siteConfig.links.github },
  { id: "linkedin", label: "Axya on LinkedIn", href: siteConfig.links.linkedin },
  { id: "x", label: "Axya on X", href: siteConfig.links.x },
  { id: "mail", label: `Write to ${siteConfig.contact.email}`, href: `mailto:${siteConfig.contact.email}` },
] as const;

/* A source the home page cites by name rather than by number: the chip's label, the paper's title and where it appeared, the passage, and the sentences around it on the page. The passages paraphrase each paper's abstract; `$...$` is typeset. */
export type AxyaSiteSource = { key: string; label: string; title: string; detail: string; passage: string; before: string; after: string; file: string };

export const axyaSiteSources: readonly AxyaSiteSource[] = [
  {
    key: "ben-arous-bourgade",
    label: "2013",
    title: "Extreme gaps between eigenvalues of random matrices",
    detail: "G. Ben Arous and P. Bourgade, Annals of Probability, 2013",
    file: "ben-arous-bourgade-2013.pdf",
    before: "We study the smallest and the largest gaps between consecutive eigenvalues of Haar distributed unitary matrices and of the Gaussian unitary ensemble.",
    passage: "Normalized by $n^{-4/3}$, the $k$-th smallest gap has a limiting density proportional to $x^{3k-1}e^{-x^3}$.",
    after: "The largest gaps, normalized by $n/\\sqrt{\\log n}$, converge to a constant, and both results are compared with the extreme gaps between zeros of the Riemann zeta function.",
  },
  {
    key: "bourgade",
    label: "2022",
    title: "Extreme gaps between eigenvalues of Wigner matrices",
    detail: "P. Bourgade, Journal of the European Mathematical Society, 2022",
    file: "bourgade-2022.pdf",
    before: "The question is whether the extreme gaps of a Wigner matrix behave as those of the Gaussian ensembles do.",
    passage: "The distribution of the smallest and the largest gaps of generalized Wigner matrices is universal, under a smoothness assumption on the density of the entries.",
    after: "The proof follows the dynamical approach of Erdős, Schlein, and Yau, with an observable that reduces the local relaxation of Dyson Brownian motion to a maximum principle.",
  },
];

/* The reply the home page cites: [@key] marks a citation of that source. */
export const axyaSiteQuestion = "What is known about the smallest gaps between eigenvalues of a Wigner matrix?";
export const axyaSiteAnswer =
  "Ben Arous and Bourgade [@ben-arous-bourgade] showed that for the Gaussian unitary ensemble the smallest gaps in the bulk live on the scale $n^{-4/3}$, and that the $k$-th smallest has an explicit limiting density. Bourgade [@bourgade] then proved that this limit is universal: generalized Wigner matrices have the same extreme gaps, provided their entries have a smooth density.";

export const axyaFaq: readonly { id: string; question: string; answer: string }[] = [
  { id: "what", question: "What is Axya?", answer: "A research assistant for mathematics and the sciences. Ask about a paper, a field, or your own notes, and get an answer with typeset mathematics and sources you can open." },
  { id: "pdfs", question: "Can it read my PDFs?", answer: "Yes. Add a PDF to a chat and every answer about it cites the passages it used. Each citation opens the paper on that page." },
  { id: "search", question: "Can it search the web and the literature?", answer: "Yes. Turn on search and Axya reads papers and the web before it answers. Deep research plans a question, reads the sources, and writes a report that cites each one." },
  { id: "fields", question: "What can an answer contain besides text?", answer: "Proofs, circuits, plots, molecules, diagrams, tables, and compiled LaTeX, each one something you can check or keep working on." },
  { id: "papers", question: "Where does Axya find papers?", answer: "Papers searches OpenAlex, Crossref, arXiv, Semantic Scholar, and PubMed at once. Save a result to your library, cite it, or bring it into a chat." },
  { id: "keys", question: "Which models answer, and can I use my own key?", answer: "Axya's models answer within your plan. Add a key from your own provider, and answers on it are billed by that provider and never count against your plan." },
  { id: "training", question: "Do my chats train models?", answer: "No. Your chats and files are sent to a model provider only to answer what you asked, and Axya does not sell your data." },
  { id: "together", question: "Can I work with other people?", answer: "Yes. On Max and Ultra you invite people to your projects, and on Ultra you edit and chat together, live." },
  { id: "security", question: "How is my account kept safe?", answer: "You sign in with a code sent to your email, so there is no password to steal. Add an authenticator app for a second step, and sign out any device from Settings." },
  { id: "source", question: "Where is the source code?", answer: "On Axya's own Git server, with a mirror on GitHub. Both are linked in the footer." },
];
