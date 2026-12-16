import { Children, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import Link from "next/link";
import type { MDXComponents } from "mdx/types";
import { Link2 } from "@razzui/ui/icons";
import { Callout as KitCallout, CodeBlock, ReferenceTable, ShortcutTable, Step as KitStep, Steps as KitSteps, type CalloutKind } from "@razzui/ui/docs/Blocks";
import { Shortcut as Keys } from "@razzui/ui/foundations/Shortcut";
import { DocsArtifact } from "@/components/products/axya/site/DocsArtifact";
import { fenceNames } from "@/lib/axya/artifacts/Fence";
import { cn } from "@razzui/ui/lib/utils";

/* How a docs page's Markdown is drawn (mdx-components.tsx hands this to every page), and the few components a page may use by name. The pages are written in the docs repository and cannot import anything, so what is listed in `docsPageComponents` is the whole vocabulary beyond Markdown; lib/docs/allowed.mjs lists the same names with their attributes, and the sync refuses anything else. Headings arrive with their ids from lib/docs/anchors.mjs, the same ids the contents beside the page and the search use. */

/* The flow of a page: the title, its first paragraph as the lead, then sections, each heading close to what it introduces and well clear of what came before. Blocks (code, tables, callouts, steps) keep the paragraph rhythm. */
export const docsProse = cn(
  "min-w-0 type-large leading-[1.75] text-foreground",
  "[&>*]:mt-5 [&>*:first-child]:mt-0 [&>h2]:mt-14 [&>h3]:mt-10 [&>h2+*]:mt-3 [&>h3+*]:mt-2",
  "[&>h1+p]:mt-4 [&>h1+p]:text-[19px] @max-[639px]/docs:[&>h1+p]:text-[17px] [&>h1+p]:leading-[1.6] [&>h1+p]:text-pretty [&>h1+p]:text-[color-mix(in_oklch,var(--foreground)_72%,var(--muted-foreground))] [&>h1+p+*]:mt-10",
);

/* A heading carries a link to itself, shown on hover and on keyboard focus, as the kit's Markdown headings do. The margin under the sticky bar of a narrow frame keeps a jumped-to heading in view. */
function Heading({ level, id, children }: { level: 2 | 3; id?: string; children?: ReactNode }) {
  const Tag = level === 2 ? "h2" : "h3";
  return (
    <Tag id={id} className={cn("group/docs-heading scroll-mt-8 font-semibold text-balance text-foreground @max-[999px]/docs:scroll-mt-20", level === 2 ? "text-[23px] leading-[1.3] tracking-[-0.015em]" : "text-[18px] leading-[1.4] tracking-[-0.01em]")}>
      {children}
      {id && (
        <a href={`#${id}`} aria-label="Link to this section" className="ms-[0.35em] inline-flex rounded-(--radius-inset) align-middle text-muted-foreground opacity-0 transition-[opacity,color] duration-(--motion-control-duration) ease-(--motion-ease) group-hover/docs-heading:opacity-100 hover:text-foreground focus-visible:opacity-100 [@media(hover:none)]:opacity-60 [&_svg]:size-[0.8em]">
          <Link2 aria-hidden="true" />
        </a>
      )}
    </Tag>
  );
}

const linkStyle = "rounded-(--radius-inset) font-medium text-foreground underline decoration-[color-mix(in_oklch,var(--foreground)_30%,transparent)] underline-offset-3 transition-[text-decoration-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:decoration-current";

/* A link to another page of the site moves through the router; a section of this page is a plain fragment; anything else opens in a new tab. */
function DocsLink({ href = "", children }: ComponentProps<"a">) {
  if (href.startsWith("/"))
    return (
      <Link href={href} className={linkStyle}>
        {children}
      </Link>
    );
  if (href.startsWith("#"))
    return (
      <a href={href} className={linkStyle}>
        {children}
      </a>
    );
  return (
    <a href={href} target="_blank" rel="noreferrer" className={linkStyle}>
      {children}
    </a>
  );
}

type CodeProps = { className?: string; children?: ReactNode };

/* The answer blocks Axya draws (lib/axya/artifacts/Fence.ts), but for TikZ and LaTeX, whose Compile asks the server for a signed-in person: a docs page shows those as source only. */
const drawn = new Set(fenceNames.filter((name) => !["tikz", "latex"].includes(name)));

/* Fenced code is the kit's CodeBlock, with its copy button; the fence's language names the highlighting. A block in one of Axya's answer formats is followed by the piece as a reply draws it (site/DocsArtifact.tsx). */
function DocsPre({ children }: ComponentProps<"pre">) {
  const code = isValidElement(children) ? (children as ReactElement<CodeProps>).props : null;
  const text = typeof code?.children === "string" ? code.children.replace(/\n$/, "") : "";
  const language = /language-([\w+-]+)/.exec(code?.className ?? "")?.[1] ?? "text";
  const block = <CodeBlock variants={[{ id: "code", label: language, language, code: text }]} />;
  if (!drawn.has(language)) return block;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {block}
      <DocsArtifact language={language} code={text} />
    </div>
  );
}

function DocsCode({ className, children }: CodeProps) {
  return <code className={cn("rounded-(--radius-inset) bg-surface px-[5px] py-px font-mono text-[0.88em]", className)}>{children}</code>;
}

/* Tables read as the kit's reference tables: small muted column heads, rows between hairlines, no frame, sideways scrolling when wider than the column. */
function DocsTable({ children }: ComponentProps<"table">) {
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full border-collapse [&_tbody_tr]:border-t [&_tbody_tr]:border-[color-mix(in_oklch,var(--line)_65%,transparent)]">{children}</table>
    </div>
  );
}

const alignment = (align: unknown) => (align === "center" ? "text-center" : align === "right" ? "text-end" : "text-start");

function DocsTh({ align, children }: ComponentProps<"th">) {
  return (
    <th scope="col" className={cn("px-3 py-2 align-bottom type-micro font-semibold text-muted-foreground first:ps-0", alignment(align))}>
      {children}
    </th>
  );
}

function DocsTd({ align, children }: ComponentProps<"td">) {
  return <td className={cn("px-3 py-2.5 align-top type-small leading-[1.6] first:ps-0 first:font-medium", alignment(align))}>{children}</td>;
}

/* The components a page may use. */

function Callout({ kind = "note", title, children }: { kind?: CalloutKind; title?: string; children?: ReactNode }) {
  return (
    <KitCallout kind={kind} title={title}>
      <div className="flex flex-col gap-2 [&_p]:m-0">{children}</div>
    </KitCallout>
  );
}

function Steps({ children }: { children?: ReactNode }) {
  return <KitSteps>{children}</KitSteps>;
}

function Step({ title, children }: { title: string; children?: ReactNode }) {
  return <KitStep title={title}>{children}</KitStep>;
}

type ShortcutProps = { keys: string; where?: string; children?: ReactNode };

/* One row of a Shortcuts table; it is read by its table, never drawn alone. */
function Shortcut(_props: ShortcutProps): ReactNode {
  return null;
}

/* Keys and what they do, each key drawn in the reader's platform (Mod is Command on a Mac, Control elsewhere): the kit's ShortcutTable when every row says where it works, a two-column reference table otherwise. */
function Shortcuts({ children }: { children?: ReactNode }) {
  const rows = Children.toArray(children).flatMap((child) => (isValidElement<ShortcutProps>(child) && typeof child.props.keys === "string" ? [child.props] : []));
  if (rows.length && rows.every((row) => row.where)) return <ShortcutTable rows={rows.map((row) => ({ keys: row.keys, action: row.children, where: row.where }))} />;
  return (
    <ReferenceTable
      columns={["Keys", "Action"]}
      widths={["32%", "68%"]}
      rows={rows.map((row) => [
        <span key="keys" className="whitespace-nowrap">
          <Keys keys={row.keys} />
        </span>,
        row.children,
      ])}
    />
  );
}

export const docsPageComponents = { Callout, Steps, Step, Shortcuts, Shortcut };

export const docsMdxComponents: MDXComponents = {
  ...docsPageComponents,
  h1: ({ children }) => <h1 className="m-0 text-[clamp(32px,4cqi,42px)] leading-[1.12] font-[650] tracking-[-0.025em] text-balance text-foreground">{children}</h1>,
  h2: ({ id, children }) => (
    <Heading level={2} id={id}>
      {children}
    </Heading>
  ),
  h3: ({ id, children }) => (
    <Heading level={3} id={id}>
      {children}
    </Heading>
  ),
  p: ({ children }) => <p className="m-0 text-pretty">{children}</p>,
  a: DocsLink,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  ul: ({ children }) => <ul className="m-0 list-disc ps-5 marker:text-muted-foreground [&>li+li]:mt-1.5 [&_p]:m-0">{children}</ul>,
  ol: ({ children }) => <ol className="m-0 list-decimal ps-5 marker:text-muted-foreground [&>li+li]:mt-1.5 [&_p]:m-0">{children}</ol>,
  li: ({ children }) => <li className="ps-1">{children}</li>,
  code: DocsCode,
  pre: DocsPre,
  table: DocsTable,
  th: DocsTh,
  td: DocsTd,
  blockquote: ({ children }) => <blockquote className="m-0 border-s-2 border-line ps-4 text-muted-foreground [&_p]:m-0">{children}</blockquote>,
  hr: () => <hr className="my-12 border-0 border-t border-line" />,
};
