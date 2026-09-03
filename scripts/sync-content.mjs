// Brings the docs into the site. The guides at /docs are written in their own repository, `docs`; this copies its pages into content/docs/, checks them, and writes content/docs.json, the list the sidebar, the search, the contents beside each page, the overview, and the Markdown copies for AI assistants are all built from.
//
//   node scripts/sync-content.mjs            once (before `next build`, and by scripts/dev.mjs before `next dev`)
//   node scripts/sync-content.mjs --watch    and again whenever a file in ../docs changes (scripts/dev.mjs runs this beside the dev server)
//   node scripts/sync-content.mjs --soft     never fail: on any problem, keep what is there, or write an empty list (after `npm install`, and in watch mode)
//
// Where the docs come from, first match wins:
//   1. The folder beside this one, ../docs, when it has a nav.json. This is the setup for writing: edit a page there and the dev server shows it.
//   2. A Git repository, cloned at build time: DOCS_REPO (any address `git clone` accepts; the GitHub mirror by default) at DOCS_REF (main by default). For a private repository over SSH, put a read-only deploy key in DOCS_DEPLOY_KEY (the private key's text, or that text in base64).
// CONTENT_SOURCE=git skips the sibling folder.
//
// Two kinds of problem, treated differently. A page that is wrong (bad front matter, a component pages cannot use, MDX that does not compile, TeX that does not typeset) stops the build, so a broken page never reaches the site; the docs repository runs the same kind of check before it publishes. Docs that cannot be reached (no sibling folder and the clone failed) only warn, and the site is built with an empty docs section that says so, because the site must not depend on the docs repository existing. DOCS_REQUIRED=1 makes an unreachable source stop the build too, for a production build that should never go out without its docs.
//
// content/ and .content-cache/ are generated and not committed.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { compile } from "@mdx-js/mdx";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { parse as parseYaml } from "yaml";
import rehypeAnchors from "../lib/docs/anchors.mjs";
import { allowedComponents } from "../lib/docs/allowed.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "content");
const PAGES_OUT = path.join(OUT, "docs");
const MANIFEST = path.join(OUT, "docs.json");
const CACHE = path.join(ROOT, ".content-cache");
const SIBLING = path.resolve(ROOT, "../docs");
const REPO = process.env.DOCS_REPO || "https://github.com/axyai/docs.git";
const REF = process.env.DOCS_REF || "main";
const KEY = process.env.DOCS_DEPLOY_KEY;
const REQUIRED = process.env.DOCS_REQUIRED === "1" || process.env.DOCS_REQUIRED === "true";

const SLUG = /^[a-z0-9][a-z0-9-]*(\/[a-z0-9][a-z0-9-]*)*$/;
const args = new Set(process.argv.slice(2));

/** The pages are wrong: the author has something to fix. */
class ContentError extends Error {}
/** The pages could not be reached. */
class SourceError extends Error {}

/** An address with any credentials taken out, safe to print. */
const printable = (url) => url.replace(/\/\/[^@/]+@/, "//");

/** The folder to read the docs from: the sibling when there is one, otherwise a fresh shallow clone. */
function locate() {
  if (process.env.CONTENT_SOURCE !== "git" && fs.existsSync(path.join(SIBLING, "nav.json"))) return { dir: SIBLING, from: "../docs" };

  const target = path.join(CACHE, "docs");
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(CACHE, { recursive: true });
  const env = { ...process.env, GIT_TERMINAL_PROMPT: "0" };
  const keyFile = path.join(CACHE, "docs.key");
  if (KEY) {
    const text = KEY.includes("BEGIN") ? KEY : Buffer.from(KEY, "base64").toString("utf8");
    fs.writeFileSync(keyFile, text.replace(/\\n/g, "\n").trim() + "\n", { mode: 0o600 });
    env.GIT_SSH_COMMAND = `ssh -i "${keyFile}" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new`;
  }
  try {
    execFileSync("git", ["clone", "--quiet", "--depth", "1", "--branch", REF, REPO, target], { env, stdio: ["ignore", "ignore", "pipe"] });
  } catch (err) {
    if (err.code === "ENOENT") throw new SourceError("git is not installed, so the docs could not be cloned.");
    const reason = String(err.stderr || err.message).trim().split("\n").find((line) => line.startsWith("fatal:")) ?? "git clone failed";
    throw new SourceError(`${process.env.CONTENT_SOURCE === "git" ? "CONTENT_SOURCE=git is set" : "there is no ../docs folder"}, and the docs could not be cloned from ${printable(REPO)} at ${REF}: ${reason}`);
  } finally {
    fs.rmSync(keyFile, { force: true });
  }
  return { dir: target, from: `${printable(REPO)}#${REF}` };
}

function readJson(file, name) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    throw new ContentError(`${name} is missing.`);
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new ContentError(`${name} is not valid JSON: ${err.message}`);
  }
}

/** Every .mdx under a folder, as slugs. */
function slugsIn(dir, prefix = "") {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? slugsIn(path.join(dir, entry.name), `${prefix}${entry.name}/`) : entry.name.endsWith(".mdx") ? [`${prefix}${entry.name.slice(0, -4)}`] : []));
}

/** A remark plugin that holds a page to what pages may contain: a title heading first, no import or export, no {…} expressions but comments, no images, and only the components in lib/docs/allowed.mjs, each with its own attributes and in its place. Problems are collected rather than thrown, so the author sees all of them at once. */
function remarkPageRules({ problems, at }) {
  const names = Object.keys(allowedComponents).join(", ");
  return (tree) => {
    const first = tree.children.find((node) => !(node.type === "mdxFlowExpression" && isComment(node.value)));
    if (!first || first.type !== "heading" || first.depth !== 1) problems.push(at(first, "a page starts with its title as a level-one heading (# Title)."));
    const walk = (node, parent) => {
      switch (node.type) {
        case "mdxjsEsm":
          problems.push(at(node, `${/^\s*export\b/.test(node.value) ? "an export" : "an import"} statement. Pages cannot import or export anything; use the components listed in the README.`));
          return;
        case "mdxFlowExpression":
        case "mdxTextExpression":
          if (!isComment(node.value)) problems.push(at(node, "a {…} expression. Pages hold text and the listed components only; to show a brace, write \\{."));
          return;
        case "image":
          problems.push(at(node, "an image. Images are not published with the docs yet; describe what it shows in words."));
          return;
        case "heading":
          if (node.depth === 1 && node !== first) problems.push(at(node, "a second level-one heading. A page has one, its title; use ## for its sections."));
          break;
        case "mdxJsxFlowElement":
        case "mdxJsxTextElement": {
          const name = node.name;
          const rule = name ? allowedComponents[name] : undefined;
          if (!rule) {
            problems.push(at(node, `${name ? `<${name}>` : "a <> fragment"}, which pages cannot use. The components a page can use: ${names}.`));
            return;
          }
          if (rule.parent && parent !== rule.parent) problems.push(at(node, `<${name}> outside <${rule.parent}>. It belongs inside one.`));
          const given = new Set();
          for (const attribute of node.attributes) {
            if (attribute.type !== "mdxJsxAttribute") {
              problems.push(at(node, `<${name}> with a {…} spread. Write each attribute as name="text".`));
              continue;
            }
            given.add(attribute.name);
            const allowed = rule.attributes[attribute.name];
            if (allowed === undefined) problems.push(at(node, `<${name}> with ${attribute.name}=, which it does not take.${Object.keys(rule.attributes).length ? ` It takes ${Object.keys(rule.attributes).join(", ")}.` : " It takes no attributes."}`));
            else if (typeof attribute.value !== "string") problems.push(at(node, `<${name}> with ${attribute.name} not written as text. Write ${attribute.name}="…".`));
            else if (Array.isArray(allowed) && !allowed.includes(attribute.value)) problems.push(at(node, `<${name} ${attribute.name}="${attribute.value}">. It is one of ${allowed.map((value) => `"${value}"`).join(", ")}.`));
          }
          for (const field of rule.required) if (!given.has(field)) problems.push(at(node, `<${name}> without ${field}=, which it needs.`));
          for (const child of node.children ?? []) walk(child, name);
          return;
        }
      }
      for (const child of node.children ?? []) walk(child, parent);
    };
    walk(tree, null);
    // <Steps> holds only <Step>s and <Shortcuts> only <Shortcut>s, so each converts cleanly to a list or a table.
    const containers = { Steps: "Step", Shortcuts: "Shortcut" };
    const check = (node) => {
      if (node.type === "mdxJsxFlowElement" && containers[node.name]) {
        for (const child of node.children ?? []) if (child.type !== "mdxJsxFlowElement" || child.name !== containers[node.name]) problems.push(at(child, `<${node.name}> holding something other than <${containers[node.name]}>. Put each item in its own <${containers[node.name]}>.`));
      }
      for (const child of node.children ?? []) check(child);
    };
    check(tree);
  };
}

const isComment = (value) => /^\s*\/\*[\s\S]*\*\/\s*$/.test(value);

/** One page: its front matter as data, its body as MDX, and its headings, after compiling it once exactly as the site will, so a page that would break the build is reported here with its line. */
async function readPage(dir, slug) {
  if (!SLUG.test(slug)) throw new ContentError(`nav.json: "${slug}" is not a usable page name. Use lower-case letters, digits, and hyphens.`);
  const file = path.join(dir, "pages", `${slug}.mdx`);
  if (!fs.existsSync(file)) throw new ContentError(`nav.json lists "${slug}", but pages/${slug}.mdx does not exist.`);
  const text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (!match) throw new ContentError(`pages/${slug}.mdx has no front matter. It starts with a title and a description between two --- lines.`);
  let meta;
  try {
    meta = parseYaml(match[1]) ?? {};
  } catch (err) {
    throw new ContentError(`pages/${slug}.mdx: the front matter is not valid YAML (${err.message.split("\n")[0]}).`);
  }
  for (const field of ["title", "description"]) if (typeof meta[field] !== "string" || !meta[field].trim()) throw new ContentError(`pages/${slug}.mdx: the front matter needs a ${field}.`);
  if (meta.summary !== undefined && (typeof meta.summary !== "string" || !meta.summary.trim())) throw new ContentError(`pages/${slug}.mdx: summary is text, or left out.`);
  if (meta.keywords !== undefined && !(Array.isArray(meta.keywords) && meta.keywords.every((word) => typeof word === "string"))) throw new ContentError(`pages/${slug}.mdx: keywords is a list of words, such as ["stream", "regenerate"].`);

  const body = text.slice(match[0].length);
  // Lines in the body are counted from the top of the file, so a reported line is the one the author sees.
  const offset = match[0].split("\n").length - 1;
  const at = (node, message) => `pages/${slug}.mdx${node?.position ? `, line ${node.position.start.line + offset}` : ""}: ${message.charAt(0).toUpperCase()}${message.slice(1)}`;
  const problems = [];
  const headings = [];
  let compiled;
  try {
    compiled = await compile(
      { value: body, path: `${slug}.mdx` },
      {
        remarkPlugins: [remarkGfm, remarkMath, [remarkPageRules, { problems, at }]],
        rehypePlugins: [[rehypeAnchors, { onHeadings: (list) => headings.push(...list) }], rehypeKatex],
      },
    );
  } catch (err) {
    const line = err.line ?? err.place?.line ?? err.place?.start?.line;
    throw new ContentError(`pages/${slug}.mdx${line ? `, line ${line + offset}` : ""}: the page is not valid MDX: ${err.reason ?? err.message}`);
  }
  // rehype-katex reports TeX it cannot typeset as a message and draws it in red; here it is a problem to fix.
  for (const message of compiled.messages) if (message.source === "rehype-katex") problems.push(`pages/${slug}.mdx${message.line ? `, line ${message.line + offset}` : ""}: Mathematics that does not typeset: ${String(message.cause?.message ?? message.reason).split("\n")[0]}`);
  if (problems.length) throw new ContentError(problems.join("\n"));

  const page = { slug, title: meta.title.trim(), description: meta.description.trim() };
  if (typeof meta.summary === "string") page.summary = meta.summary.trim();
  if (Array.isArray(meta.keywords) && meta.keywords.length) page.keywords = meta.keywords.map((word) => word.trim()).filter(Boolean);
  page.headings = headings;
  return { page, body };
}

/** The overview at /docs is drawn by the site itself; nav.json lists it so it has its place in the sidebar. It is the only page built into the site. */
function builtIn(entry) {
  if (!entry || typeof entry !== "object" || entry.builtIn !== true) throw new ContentError('nav.json: a page is either a name ("chats") or the overview, written as an object with "builtIn": true.');
  if ((entry.slug ?? "") !== "") throw new ContentError(`nav.json: the site has no built-in page at /docs/${entry.slug}. The only built-in page is the overview, with "slug": "".`);
  if (typeof entry.title !== "string" || !entry.title.trim()) throw new ContentError("nav.json: the overview needs a title.");
  return { slug: "", title: entry.title.trim(), description: typeof entry.description === "string" ? entry.description.trim() : "", keywords: Array.isArray(entry.keywords) ? entry.keywords.map(String) : [], builtIn: true };
}

async function sync() {
  const { dir, from } = locate();
  const nav = readJson(path.join(dir, "nav.json"), "nav.json");
  if (!nav || !Array.isArray(nav.groups)) throw new ContentError('nav.json needs a "groups" list.');
  const bodies = new Map();
  const groups = [];
  for (const [index, group] of nav.groups.entries()) {
    if (!group || typeof group.title !== "string" || !group.title.trim()) throw new ContentError(`nav.json: group ${index + 1} needs a title.`);
    if (!Array.isArray(group.pages)) throw new ContentError(`nav.json: the group "${group.title}" needs a "pages" list.`);
    const items = [];
    for (const entry of group.pages) {
      if (typeof entry !== "string") {
        if (items.some((item) => item.builtIn) || groups.some((g) => g.items.some((item) => item.builtIn))) throw new ContentError("nav.json lists the overview twice.");
        items.push(builtIn(entry));
        continue;
      }
      if (bodies.has(entry)) throw new ContentError(`nav.json lists "${entry}" twice.`);
      const { page, body } = await readPage(dir, entry);
      bodies.set(entry, body);
      items.push(page);
    }
    groups.push({ title: group.title.trim(), items });
  }

  const unlisted = slugsIn(path.join(dir, "pages")).filter((slug) => !bodies.has(slug));
  if (unlisted.length) console.warn(`content: docs: nav.json does not list ${unlisted.map((slug) => `pages/${slug}.mdx`).join(", ")}, so the site will not show ${unlisted.length === 1 ? "it" : "them"}.`);

  // Only what changed is written and only what is gone is removed, so a running dev server recompiles one page, not all of them.
  for (const [slug, body] of bodies) writeIfChanged(path.join(PAGES_OUT, `${slug}.mdx`), body);
  fs.mkdirSync(PAGES_OUT, { recursive: true });
  for (const slug of slugsIn(PAGES_OUT)) if (!bodies.has(slug)) fs.rmSync(path.join(PAGES_OUT, `${slug}.mdx`));
  writeIfChanged(MANIFEST, JSON.stringify({ groups }, null, 2) + "\n");
  console.log(`content: docs: ${bodies.size} ${bodies.size === 1 ? "page" : "pages"} from ${from}`);
}

/** The manifest is imported by the site, so rewriting it unchanged would rebuild every page that reads it. */
function writeIfChanged(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text) fs.writeFileSync(file, text);
}

/** Whatever happened, the site needs the manifest and the pages folder to exist: type checking imports the one and the page route imports from the other. What is already there is kept. */
function keepOrEmpty() {
  fs.mkdirSync(PAGES_OUT, { recursive: true });
  if (!fs.existsSync(MANIFEST)) writeIfChanged(MANIFEST, JSON.stringify({ groups: [] }, null, 2) + "\n");
}

async function run(soft) {
  try {
    await sync();
    return true;
  } catch (err) {
    if (!(err instanceof ContentError || err instanceof SourceError)) throw err;
    const fatal = !soft && (err instanceof ContentError || REQUIRED);
    if (fatal) {
      console.error(`content: docs: ${err.message}`);
      process.exit(1);
    }
    console.warn(`content: docs: ${err.message}`);
    const kept = fs.existsSync(MANIFEST);
    keepOrEmpty();
    console.warn(kept ? "content: docs: keeping the docs from the last sync that worked." : "content: docs: the site has no docs until this is fixed; /docs says so.");
    return false;
  }
}

const soft = args.has("--soft");
await run(soft);

if (args.has("--watch")) {
  if (process.env.CONTENT_SOURCE === "git" || !fs.existsSync(path.join(SIBLING, "nav.json"))) {
    console.log("content: docs: there is no ../docs folder to watch.");
  } else {
    let timer;
    let running = Promise.resolve();
    fs.watch(SIBLING, { recursive: true }, (_event, file) => {
      if (!file || file.startsWith(".git") || file.includes("node_modules")) return;
      clearTimeout(timer);
      // A save is often several writes; wait for them to stop. A page that is broken mid-edit is reported and the last good version stays.
      timer = setTimeout(() => {
        running = running.then(() => run(true));
      }, 150);
    });
    console.log("content: docs: watching ../docs");
  }
}
