"use client";

import { createElement, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@razzui/ui/feedback/Alert";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { Button } from "@razzui/ui/buttons/Button";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { cn } from "@razzui/ui/lib/utils";

type TokenKind =
  | "command"
  | "environment"
  | "delimiter"
  | "math"
  | "align"
  | "comment"
  | "text";

type Token = { kind: TokenKind; value: string };

const TOKEN_CLASSES: Record<TokenKind, string> = {
  command: "[.lib-latex-code_&]:text-(--lib-latex-command)",
  environment: "[.lib-latex-code_&]:text-(--lib-latex-environment)",
  delimiter: "[.lib-latex-code_&]:text-[color-mix(in_oklch,var(--lib-latex-muted)_55%,transparent)]",
  math: "[.lib-latex-code_&]:text-(--lib-latex-math)",
  align: "[.lib-latex-code_&]:text-(--lib-latex-align)",
  comment: "[.lib-latex-code_&]:text-[color-mix(in_oklch,var(--lib-latex-muted)_50%,transparent)] [.lib-latex-code_&]:italic",
  text: "",
};

// Exact grammar from TeXeR frontend/components/essential/LatexCode.tsx. Environment and row-break rules must precede generic commands; escaped characters intentionally share the command token.
const PATTERN = new RegExp(
  [
    "(%[^\\n]*)", // 1 comment
    "(\\\\(?:begin|end)\\s*)(\\{)([^}]*)(\\})", // 2-5 environment
    "(\\\\\\\\\\*?)", // 6 row break
    "(\\\\[a-zA-Z@]+\\*?)", // 7 command
    "(\\\\.)", // 8 escaped character
    "(\\$[^$\\n]*\\$)", // 9 inline maths
    "([{}\\[\\]])", // 10 delimiter
    "(&)", // 11 cell separator
  ].join("|"),
  "g",
);

export function tokenizeLibraryLatex(source: string): Token[] {
  const tokens: Token[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  PATTERN.lastIndex = 0;
  while ((match = PATTERN.exec(source)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        kind: "text",
        value: source.slice(lastIndex, match.index),
      });
    }

    if (match[1]) tokens.push({ kind: "comment", value: match[1] });
    else if (match[2]) {
      tokens.push({ kind: "command", value: match[2] });
      tokens.push({ kind: "delimiter", value: match[3] });
      tokens.push({ kind: "environment", value: match[4] });
      tokens.push({ kind: "delimiter", value: match[5] });
    } else if (match[6]) tokens.push({ kind: "align", value: match[6] });
    else if (match[7]) tokens.push({ kind: "command", value: match[7] });
    else if (match[8]) tokens.push({ kind: "command", value: match[8] });
    else if (match[9]) tokens.push({ kind: "math", value: match[9] });
    else if (match[10]) tokens.push({ kind: "delimiter", value: match[10] });
    else if (match[11]) tokens.push({ kind: "align", value: match[11] });

    lastIndex = PATTERN.lastIndex;
  }

  if (lastIndex < source.length) {
    tokens.push({ kind: "text", value: source.slice(lastIndex) });
  }
  return tokens;
}

export function renderLibraryLatex(source: string) {
  return tokenizeLibraryLatex(source).map((token, index) =>
    token.kind === "text"
      ? token.value
      : createElement(
          "span",
          { key: index, "data-kind": token.kind, className: TOKEN_CLASSES[token.kind] },
          token.value,
        ),
  );
}

export function LatexCode({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  const content = useMemo(() => renderLibraryLatex(children), [children]);
  return <code className={cn("lib-latex-code [--lib-latex-command:var(--hue-blue)] [--lib-latex-environment:var(--hue-green)] [--lib-latex-math:var(--hue-purple)] [--lib-latex-align:var(--hue-amber)] [--lib-latex-muted:var(--muted-foreground)] [--lib-latex-foreground:var(--foreground)] light:[--lib-latex-command:color-mix(in_oklch,var(--hue-blue)_80%,var(--foreground))] light:[--lib-latex-environment:color-mix(in_oklch,var(--hue-green)_80%,var(--foreground))] light:[--lib-latex-math:color-mix(in_oklch,var(--hue-purple)_80%,var(--foreground))] light:[--lib-latex-align:color-mix(in_oklch,var(--hue-amber)_80%,var(--foreground))] [font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Liberation_Mono','Courier_New',monospace] text-[12.5px] leading-relaxed text-(--lib-latex-foreground) whitespace-pre [overflow-wrap:normal] [word-break:normal]", className)}>{content}</code>;
}

type SourceBlockProps = { title: string; code: string; filename?: string };

function SourceHeader({ title, code, filename }: SourceBlockProps) {
  const [state, setState] = useState<"idle" | "copying" | "copied" | "error">(
    "idle",
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const request = useRef(0);

  useEffect(
    () => () => {
      request.current += 1;
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    const id = ++request.current;
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    setState("copying");
    try {
      await navigator.clipboard.writeText(code);
      if (request.current !== id) return;
      setState("copied");
      timer.current = setTimeout(() => {
        timer.current = null;
        if (request.current === id) setState("idle");
      }, 1500);
    } catch {
      if (request.current === id) setState("error");
    }
  }

  return (
    <>
      <div className="flex min-h-9 items-center justify-between gap-2 px-4 py-1 border-b border-b-line bg-[color-mix(in_oklch,var(--panel)_40%,transparent)]">
        <span
          className={cn("lib-source-title type-tiny min-w-0 wrap-anywhere font-medium text-muted-foreground", filename && "[font-family:ui-monospace,monospace]")}
        >
          {filename ?? title}
        </span>
        <Button
          variant="quiet"
          className="h-7 min-h-7 px-2 type-tiny [&>svg]:size-3.5 data-[copy-state=copied]:not-[:hover:not(:disabled)]:text-(--lib-latex-environment)!"
          aria-label={
            state === "copied" ? "Copied" : `Copy ${title.toLowerCase()}`
          }
          data-copy-state={state}
          disabled={state === "copying"}
          onClick={() => void copy()}
        >
          <AnimatedIcon name="copy" active={state === "copied"} />
          {state === "copied"
            ? "Copied"
            : state === "copying"
              ? "Copying…"
              : "Copy"}
        </Button>
        <span className="sr-only" role="status" aria-live="polite">
          {state === "copied" ? `${title} copied.` : ""}
        </span>
      </div>
      {state === "error" && (
        <Alert tone="failure" className="px-4 pb-2">
          Could not copy. Select the source and copy it manually.
        </Alert>
      )}
    </>
  );
}

// SourceBlock from TeXeR's library example page, with shared controls, bounded scrolling, and clipboard completion/error handling instead of optimistic success.
export function LibrarySourceBlock({
  title,
  code,
  filename,
}: SourceBlockProps) {
  return (
    <section className="lib-source-block [--lib-latex-command:var(--hue-blue)] [--lib-latex-environment:var(--hue-green)] [--lib-latex-math:var(--hue-purple)] [--lib-latex-align:var(--hue-amber)] [--lib-latex-muted:var(--muted-foreground)] [--lib-latex-foreground:var(--foreground)] light:[--lib-latex-command:color-mix(in_oklch,var(--hue-blue)_80%,var(--foreground))] light:[--lib-latex-environment:color-mix(in_oklch,var(--hue-green)_80%,var(--foreground))] light:[--lib-latex-math:color-mix(in_oklch,var(--hue-purple)_80%,var(--foreground))] light:[--lib-latex-align:color-mix(in_oklch,var(--hue-amber)_80%,var(--foreground))] min-w-0 max-w-full overflow-hidden border border-line rounded-(--radius-card) bg-background" aria-label={title}>
      {/* A different source gets fresh feedback and cancels the previous header's pending clipboard result and reset timer. */}
      <SourceHeader key={code} title={title} code={code} filename={filename} />
      <ScrollFade
        axis="both"
        surface="background"
        className="max-h-[32rem]"
        innerClassName="lib-source-viewport max-h-[32rem]"
      >
        <pre className="w-[max-content] min-w-full m-0 p-[1rem] align-left whitespace-pre [overflow-wrap:normal] [word-break:normal]" dir="ltr" tabIndex={0}>
          <LatexCode>{code}</LatexCode>
        </pre>
      </ScrollFade>
    </section>
  );
}
