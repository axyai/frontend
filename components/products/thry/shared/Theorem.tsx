"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Copy, FileText, History, Quote, Share2 } from "@razzui/ui/icons";
import { ContextMenu } from "@razzui/ui/overlays/ContextMenu";
import { daysBeforeSeed, HistoryDialog, shortHash } from "@/components/products/thry/shared/History";
import { anchorUrl } from "@/lib/navigation";
import { cn } from "@razzui/ui/lib/utils";

/* A theorem's frame, a proof's frame, and a proof's body, which CellEditor's theorem cell draws while it is edited. */
export const proofBlock = "outline-none";
export const theoremBlock = "theorem-block [.reader[data-theorem-style=classic]_&]:[border-left-width:0] [.reader[data-theorem-style=classic]_&]:pl-0 [.reader[data-theorem-style=classic]_&]:pr-0 [.reader[data-theorem-style=classic]_&]:bg-transparent [.reader[data-theorem-style=modern]_&]:[border-left-width:0] [.reader[data-theorem-style=modern]_&]:rounded-(--radius-surface) [.reader[data-theorem-style=modern]_&]:bg-[color-mix(in_oklch,var(--theorem-color)_8%,var(--panel))] [.reader[data-theorem-style=textbook]_&]:[border-left-width:0] [.reader[data-theorem-style=textbook]_&]:border-t [.reader[data-theorem-style=textbook]_&]:border-t-line [.reader[data-theorem-style=textbook]_&]:border-b [.reader[data-theorem-style=textbook]_&]:border-b-line [.reader[data-theorem-style=textbook]_&]:rounded-none [.reader[data-theorem-style=textbook]_&]:pl-0 [.reader[data-theorem-style=textbook]_&]:pr-0 [.reader[data-theorem-style=textbook]_&]:bg-transparent [.reader[data-theorem-style=card]_&]:border [.reader[data-theorem-style=card]_&]:border-l-3 [.reader[data-theorem-style=card]_&]:border-l-(--theorem-color) [.reader[data-theorem-style=card]_&]:rounded-(--radius) [.reader[data-theorem-style=card]_&]:shadow-(--lit-drop) [--theorem-color:var(--accent)] border-l-3 border-l-(--theorem-color) bg-panel rounded-[0_var(--radius)_var(--radius)_0] outline-none data-[theorem=theorem]:[--theorem-color:var(--theorem-theorem)] data-[theorem=lemma]:[--theorem-color:var(--theorem-lemma)] data-[theorem=proposition]:[--theorem-color:var(--theorem-proposition)] data-[theorem=corollary]:[--theorem-color:var(--theorem-corollary)] data-[theorem=definition]:[--theorem-color:var(--theorem-definition)] data-[theorem=example]:[--theorem-color:var(--theorem-example)] data-[theorem=remark]:[--theorem-color:var(--theorem-remark)]";
export const proofContent = "[&>:first-child]:mt-0! [&>:last-child]:mb-0";

/* Ported from Thry's components/mdx/latex/Theorem.tsx: a colored rule per kind, a header of type, number, and name that collapses the body (chevron appears on hover), and a right-click menu with Copy Text, Copy as LaTeX, Copy Citation, Copy Link, View history. Proofs start collapsed and end with the QED mark. */

export type TheoremKind =
  | "Theorem"
  | "Lemma"
  | "Proposition"
  | "Corollary"
  | "Definition"
  | "Example"
  | "Remark"
  | "Proof";

export function TheoremBlock({
  kind,
  number,
  name,
  id,
  children,
  latex,
  defaultOpen,
  className,
}: {
  kind: TheoremKind;
  number?: string;
  name?: ReactNode;
  id?: string;
  children: ReactNode;
  latex?: string;
  defaultOpen?: boolean;
  className?: string;
}) {
  const proof = kind === "Proof";
  const [open, setOpen] = useState(defaultOpen ?? !proof);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const bodyId = useId();
  const anchor =
    id ??
    `${kind.toLowerCase()}${number ? `-${number.replace(/\W+/g, "-")}` : ""}`;
  const label = `${kind}${number ? ` ${number}` : ""}`;
  const noticeTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);
  /* The status line says copied only once the clipboard has taken the text. */
  const copy = (text: string, done: string) => {
    void navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setNotice(done);
        window.clearTimeout(noticeTimer.current);
        noticeTimer.current = window.setTimeout(() => setNotice(""), 1500);
      })
      .catch(() => {});
  };
  const sections = [
    {
      id: "copy",
      items: [
        {
          id: "text",
          label: "Copy Text",
          icon: <Copy />,
          onSelect: () =>
            copy(
              document.getElementById(bodyId)?.textContent ?? "",
              "Text copied",
            ),
        },
        {
          id: "latex",
          label: "Copy as LaTeX",
          icon: <FileText />,
          onSelect: () =>
            copy(
              latex ??
                `\\begin{${kind.toLowerCase()}}${typeof name === "string" ? `[${name}]` : ""}\n  ...\n\\end{${kind.toLowerCase()}}`,
              "LaTeX copied",
            ),
        },
      ],
    },
    ...(proof
      ? []
      : [
          {
            id: "cite",
            items: [
              {
                id: "citation",
                label: "Copy Citation",
                icon: <Quote />,
                onSelect: () =>
                  copy(
                    `${label}${typeof name === "string" ? ` (${name})` : ""}, Thry, Linear Algebra.`,
                    "Citation copied",
                  ),
              },
              {
                id: "link",
                label: "Copy Link",
                icon: <Share2 />,
                onSelect: () =>
                  copy(
                    anchorUrl(anchor),
                    "Link copied",
                  ),
              },
            ],
          },
          {
            id: "history",
            items: [
              {
                id: "view-history",
                label: "View history",
                icon: <History />,
                onSelect: () => setHistoryOpen(true),
              },
            ],
          },
        ]),
  ];
  return (
    <>
      <ContextMenu asChild label={`${label} actions`} sections={sections}>
        <aside
          id={anchor}
          className={cn(proof ? proofBlock : `p-4 ${theoremBlock}`, className)}
          data-theorem={kind.toLowerCase()}
          data-state={open ? "open" : "closed"}
          tabIndex={-1}
        >
          <button
            type="button"
            className={cn(
              "flex w-full items-center gap-1.5 align-left group/theorem-toggle border-0 text-inherit cursor-pointer select-none",
              proof ? "proof-header" : "theorem-header",
            )}
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => setOpen((value) => !value)}
          >
            {proof ? (
              <span className="italic font-medium">Proof.</span>
            ) : (
              <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5">
                <span className="theorem-type [.reader[data-theorem-style=modern]_&]:text-[11px] [.reader[data-theorem-style=modern]_&]:tracking-[0.08em] [.reader[data-theorem-style=modern]_&]:uppercase [.reader[data-theorem-style=textbook]_&]:text-foreground text-(--theorem-color) font-bold whitespace-nowrap">{kind}</span>
                {number && <span className="theorem-number [.reader[data-theorem-style=textbook]_&]:text-foreground text-(--theorem-color) font-semibold whitespace-nowrap">{number}</span>}
                {name && <span className="theorem-name text-foreground italic opacity-80">({name})</span>}
              </span>
            )}
            <ChevronDown
              className={cn(
                "size-4 shrink-0",
                proof ? "ms-2 text-muted-foreground transition-[transform] duration-(--motion-fade-duration) ease-(--motion-ease)" : "ms-auto text-muted-foreground opacity-0 transition-[opacity,transform] duration-(--motion-fade-duration) ease-(--motion-ease) [.theorem-block:hover_&]:opacity-100 group-focus-visible/theorem-toggle:opacity-100",
                open && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>
          <div
            id={bodyId}
            className={cn(
              "grid grid-rows-[0fr] transition-[grid-template-rows] duration-(--pane-motion-duration) ease-(--motion-ease) [&>div]:invisible [&>div]:[transition:visibility_0s_var(--pane-motion-duration)]",
              open ? "grid-rows-[1fr] [&>div]:visible [&>div]:delay-[0s]!" : "",
            )}
            aria-hidden={!open}
            inert={!open}
          >
            <div className="min-h-0 overflow-hidden">
              <div
                data-part={proof ? "proof-content" : undefined}
                className={cn(
                  proof ? `mt-2 ${proofContent}` : "theorem-content mt-1 [.reader[data-theorem-style=classic]_&]:italic [&>:first-child]:mt-0 [&>:last-child]:mb-0",
                )}
              >
                {children}
              </div>
              {proof && (
                <div
                  className="proof-qed mt-1 align-right text-[1.25em] leading-none"
                  role="img"
                  aria-label="End of proof"
                >
                  ■
                </div>
              )}
            </div>
          </div>
          <output role="status" className="sr-only">
            {notice}
          </output>
        </aside>
      </ContextMenu>
      <HistoryDialog
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        label={label}
        blockId={shortHash(`block:${anchor}`)}
        entries={[
          {
            hash: shortHash(`${anchor}:3`),
            summary: "Reword the statement for operators rather than matrices",
            author: "Razz",
            at: daysBeforeSeed(2),
            kind: "statement",
            diff: {
              /* The block's source, so the diff shows its LaTeX as written. */
              before:
                "$\\lambda$ is an eigenvalue of the matrix $A$ if and only if $\\det(A - \\lambda I) = 0$.",
              after: "$\\lambda$ is an eigenvalue of $A$ if and only if $\\det(A - \\lambda I) = 0$.",
            },
          },
          {
            hash: shortHash(`${anchor}:2`),
            summary: "Add the name in parentheses",
            author: "Pats",
            at: daysBeforeSeed(21),
            kind: "name",
            diff: {
              after:
                typeof name === "string"
                  ? `(${name})`
                  : "(Eigenvalue criterion)",
            },
          },
          {
            hash: shortHash(`${anchor}:1`),
            summary: `Create ${label}`,
            author: "Razz",
            at: daysBeforeSeed(61),
            kind: "created",
          },
        ]}
      />
    </>
  );
}
