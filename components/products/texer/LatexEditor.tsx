"use client";

import { useImperativeHandle, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type Ref } from "react";
import { CodeEditor, type CodeDecoration, type CodeEditorHandle, type CodeLineMark } from "@razzui/ui/content/CodeEditor";
import type { EditorSelection } from "@razzui/ui/content/CodeEditorCommands";
import type { GhostSuggest } from "@razzui/ui/content/GhostCompletion";
import { cn } from "@razzui/ui/lib/utils";

/* TeXeR's LaTeX source: the kit's one code field (content/CodeEditor, language `latex`) hosted with TeXeR's own editor themes, typography, and keys, so the kit has one editor rather than two. CodeEditor brings the grouped undo history (Mod+Z, Mod+Shift+Z, Mod+Y, and the host's inserts, completions, replacements, reindents, and applied reviews each one step), read-only, bracket pairing, LaTeX-aware indentation (a level in after \begin, back at \end), Tab and Shift+Tab, Mod+/ commenting with %, line numbers, the diagnostics' underlines and gutter marks with F8 and Shift+F8, and collaborators' selections and pointers; its LaTeX colors are CodeTokenizer's scan (tokenizeLibraryLatex), drawn here in the ten editor themes' own colors. The host's keys run first: Mod+S saves and Mod+Enter compiles through it, and Shift+Space and a completion list take theirs before the editor does. Smart indentation off is this host's own Enter, a bare line break, because CodeEditor always indents; the reader's typography arrives as custom properties. */

/* TeXeR's editor theme list (lib/editor/themes.ts), led by a proposal of the kit's: "Match app theme", the default, colors the source from the palette in use (the base .code-editor tokens in globals.css), so the editor reads right in all six palettes and needs no client knowledge of the mode to render. The frontend instead picks VS Code Dark or Light from the site's mode. The palette for each named id lives in globals.css under [data-editor-theme]. */
export const editorThemes = [
  { id: "app", label: "Match app theme", type: "app" },
  { id: "vscode-dark", label: "VS Code Dark", type: "dark" },
  { id: "github-dark", label: "GitHub Dark", type: "dark" },
  { id: "dracula", label: "Dracula", type: "dark" },
  { id: "monokai", label: "Monokai", type: "dark" },
  { id: "tokyo-night", label: "Tokyo Night", type: "dark" },
  { id: "nord", label: "Nord", type: "dark" },
  { id: "vscode-light", label: "VS Code Light", type: "light" },
  { id: "github-light", label: "GitHub Light", type: "light" },
  { id: "solarized-light", label: "Solarized Light", type: "light" },
  { id: "quietlight", label: "Quiet Light", type: "light" },
] as const;
export type EditorThemeId = (typeof editorThemes)[number]["id"];

/* A collaborator in the same file, supplied by the host: their selection and, optionally, their pointer. */
export type LatexRemote = {
  name: string;
  /* Their selection as offsets into the source, from before to; an empty or missing range shows no selection. */
  from?: number;
  to?: number;
  /* Their pointer on the text grid in lines and columns from the top left of the source; fractions allowed. */
  pointer?: { line: number; column: number };
  idle?: boolean;
};

/* The textarea's combobox state while a completion list is open over it (the list is the host's). */
export type LatexEditorCompletionAria = { expanded: boolean; controls?: string; activeDescendant?: string };

export type LatexEditorProps = {
  value: string;
  onChange: (value: string) => void;
  theme: EditorThemeId;
  onSave?: () => void;
  onCompile?: () => void;
  className?: string;
  remotes?: LatexRemote[];
  /* Milliseconds between the host's pointer updates, for LiveCursor's glide. */
  glide?: number;
  /* Imperative access for the ribbon: insert at the caret and find the caret on screen, as the frontend's LatexEditorHandle. */
  handle?: Ref<LatexEditorHandle>;
  /* Runs before the editor's own keys, for host shortcuts such as Shift+Space; preventing the default wins. */
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  /* The reader's typography (the editor settings): a CSS font stack, a size in pixels, a line height multiplier, and the indent width. */
  fontFamily?: string;
  fontSize?: number;
  lineHeight?: number;
  tabSize?: number;
  /* A viewer's source: selectable and focusable, no edits. */
  readOnly?: boolean;
  /* Close brackets and $ as they are typed; off by default, as the product's editor never pairs them. */
  autoCloseBrackets?: boolean;
  /* Enter keeps the line's indent and steps in after \begin; on by default. */
  smartIndent?: boolean;
  /* The syntax check's underlines and gutter marks. */
  decorations?: readonly CodeDecoration[];
  lineMarks?: readonly CodeLineMark[];
  /* A new key is a different file: the history starts again. */
  documentKey?: string | number;
  /* The file's text is still loading: skeleton lines. */
  loading?: boolean;
  onSelectionChange?: (selection: EditorSelection) => void;
  /* The combobox attributes the textarea carries for a completion list: aria-autocomplete always, the rest while it is open. */
  completion?: LatexEditorCompletionAria;
  describedBy?: string;
  /* Ghost completion at a line's end, CodeEditor's `suggest`: the rest of the line in gray, Tab to take it. A completion list the host opens keeps Tab, since the host's keys run first. */
  suggest?: GhostSuggest;
  suggestDelay?: number;
};

export type LatexEditorView = { start: number; end: number; scrollTop: number; scrollLeft: number };

export type LatexEditorHandle = {
  /* Replaces the selection (or inserts at the caret) as one undo step, the caret after it. */
  insertSnippet: (text: string) => void;
  focus: () => void;
  getCursorCoords: () => { left: number; top: number; bottom: number } | null;
  /* Puts the caret at a 1-based line's first character and scrolls the line to the middle, as an outline jump does. */
  revealLine: (line: number) => void;
  /* Puts the caret on a 1-based line (and column) and scrolls that line to the middle, as a jump from the log, the paper, or Go to line does. */
  goToLine: (line: number, column?: number) => void;
  /* The source's own field, for hosts that read its selection (a find bar, a completion list). */
  readonly textarea: HTMLTextAreaElement | null;
  /* Replaces the source between two offsets as one undo step; a caret before the range stays, one after it moves with the text. */
  replaceRange: (from: number, to: number, text: string) => void;
  /* Sets the selection after the next render (a completion's caret inside its braces). */
  select: (from: number, to?: number) => void;
  undo: () => void;
  redo: () => void;
  /* The source offset under a point on the screen, on the monospace grid (a drop on the source). */
  offsetAtPoint: (x: number, y: number) => number;
  /* Where the reader is in the source (selection and scroll), kept per file by the host and put back when the file opens again; no view puts the caret at the start. */
  getView: () => LatexEditorView | null;
  restoreView: (view: LatexEditorView | null, focus?: boolean) => void;
};

const DEFAULT_FONT = 'ui-monospace, "Cascadia Code", Consolas, monospace';

export function LatexEditor({
  value,
  onChange,
  theme,
  onSave,
  onCompile,
  className,
  remotes,
  glide,
  handle,
  onKeyDown,
  fontFamily,
  fontSize = 13,
  lineHeight = 1.6,
  tabSize = 2,
  readOnly = false,
  autoCloseBrackets = false,
  smartIndent = true,
  decorations,
  lineMarks,
  documentKey,
  loading = false,
  onSelectionChange,
  completion,
  describedBy,
  suggest,
  suggestDelay,
}: LatexEditorProps) {
  const inner = useRef<CodeEditorHandle | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const current = useRef({ value });
  useLayoutEffect(() => {
    current.current = { value };
  });
  /* A selection asked for by the host lands after CodeEditor has put back its own. */
  const pendingSelection = useRef<{ from: number; to: number } | null>(null);
  useLayoutEffect(() => {
    const wanted = pendingSelection.current;
    const node = inner.current?.textarea;
    if (!wanted || !node || node.value !== value) return;
    pendingSelection.current = null;
    node.setSelectionRange(wanted.from, wanted.to);
  });
  /* The combobox attributes go on CodeEditor's textarea directly, since it takes no textarea props of its own. */
  useLayoutEffect(() => {
    const node = inner.current?.textarea;
    if (!node) return;
    const set = (name: string, next: string | undefined) => (next === undefined ? node.removeAttribute(name) : node.setAttribute(name, next));
    set("aria-autocomplete", completion ? "list" : undefined);
    set("aria-expanded", completion ? String(completion.expanded) : undefined);
    set("aria-controls", completion?.expanded ? completion.controls : undefined);
    set("aria-activedescendant", completion?.expanded ? completion.activeDescendant : undefined);
  }, [completion, loading]);

  const scroller = () => inner.current?.textarea?.closest<HTMLElement>(".scroll-fade-viewport") ?? null;

  useImperativeHandle(
    handle,
    () => ({
      insertSnippet(text) {
        inner.current?.insertSnippet(text);
      },
      focus() {
        inner.current?.focus();
      },
      getCursorCoords() {
        return inner.current?.getCaretRect() ?? null;
      },
      revealLine(line) {
        inner.current?.revealLine(line);
      },
      goToLine(line, column) {
        inner.current?.revealLine(line, column ?? 1);
      },
      get textarea() {
        return inner.current?.textarea ?? null;
      },
      replaceRange(from, to, text) {
        inner.current?.replaceRange(from, to, text);
      },
      select(from, to = from) {
        pendingSelection.current = { from, to };
      },
      undo() {
        inner.current?.undo();
      },
      redo() {
        inner.current?.redo();
      },
      offsetAtPoint(x, y) {
        const node = inner.current?.textarea;
        if (!node) return 0;
        const text = current.current.value;
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        const line = parseFloat(style.lineHeight) || 20;
        const probe = root.current?.querySelector<HTMLElement>(".code-field-probe > span");
        const charWidth = probe && probe.textContent ? probe.getBoundingClientRect().width / probe.textContent.length : (parseFloat(style.fontSize) || 13) * 0.6;
        const lines = text.split("\n");
        const row = Math.max(0, Math.min(lines.length - 1, Math.floor((y - box.top - (parseFloat(style.paddingTop) || 0)) / line)));
        const column = Math.max(0, Math.min(lines[row].length, Math.round((x - box.left - (parseFloat(style.paddingLeft) || 0)) / Math.max(1, charWidth))));
        return lines.slice(0, row).reduce((sum, entry) => sum + entry.length + 1, 0) + column;
      },
      getView() {
        const node = inner.current?.textarea;
        if (!node) return null;
        const port = scroller();
        return { start: node.selectionStart, end: node.selectionEnd, scrollTop: port?.scrollTop ?? 0, scrollLeft: port?.scrollLeft ?? 0 };
      },
      restoreView(view, focus = false) {
        const node = inner.current?.textarea;
        if (!node) return;
        if (focus) node.focus({ preventScroll: true });
        node.setSelectionRange(view?.start ?? 0, view?.end ?? 0);
        const port = scroller();
        if (port) {
          port.scrollTop = view?.scrollTop ?? 0;
          port.scrollLeft = view?.scrollLeft ?? 0;
        }
      },
    }),
    [],
  );

  const style = {
    "--editor-font-family": fontFamily ?? DEFAULT_FONT,
    "--editor-font-size": `${fontSize}px`,
    "--editor-line": `${Math.round(fontSize * lineHeight * 10) / 10}px`,
  } as CSSProperties;

  return (
    /* LaTeX source runs left to right whatever the interface language; CodeEditor keeps its own direction too. */
    <div ref={root} className={cn("code-editor latex-editor flex min-h-0 min-w-0 flex-1 flex-col bg-(--code-bg) text-(--code-fg) [font-family:ui-monospace,'Cascadia_Code',Consolas,monospace] type-small leading-[1.6] [tab-size:2] [&_.code-field]:[--code-field-bg:var(--code-bg)]! [&_.code-field]:[--code-field-line:var(--editor-line)]! [&_.code-field]:[--latex-gutter-bg:color-mix(in_srgb,var(--code-bg)_92%,var(--code-fg))]! [&_.code-field]:border-0! [&_.code-field]:rounded-none! [&_.code-field]:shadow-none! [&_.code-field]:text-(--code-fg)! [&_.code-field]:[font-family:var(--editor-font-family)]! [&_.code-field]:text-[length:var(--editor-font-size)]! [&_.code-field[data-gutter]]:[--latex-text-gap:6px]!", className)} data-editor-theme={theme} style={style} dir="ltr">
      <CodeEditor
        handle={inner}
        value={value}
        onChange={onChange}
        language="latex"
        label="LaTeX source"
        readOnly={readOnly}
        loading={loading}
        tabSize={tabSize}
        autoClose={autoCloseBrackets}
        remotes={remotes}
        glide={glide}
        decorations={decorations}
        lineMarks={lineMarks}
        documentKey={documentKey}
        onSave={onSave}
        onRun={onCompile}
        onSelectionChange={onSelectionChange}
        describedBy={describedBy}
        suggest={suggest}
        suggestDelay={suggestDelay}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented || smartIndent || readOnly) return;
          /* Smart indentation off: Enter is a bare line break, one step of its own. */
          if (event.key === "Enter" && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            inner.current?.insertSnippet("\n");
          }
        }}
      />
    </div>
  );
}

/* Section outline parsed from the source, mirroring TeXeR's TableOfContents numbering. */
export type OutlineEntry = {
  level: 0 | 1 | 2;
  label: string;
  line: number;
  number: string;
};
export function outlineFromLatex(source: string): OutlineEntry[] {
  const counters = [0, 0, 0];
  const entries: OutlineEntry[] = [];
  source.split("\n").forEach((text, index) => {
    const match = /^\s*\\(section|subsection|subsubsection)\*?\{([^}]*)\}/.exec(text);
    if (!match) return;
    const level = (["section", "subsection", "subsubsection"].indexOf(match[1]) as 0 | 1 | 2) ?? 0;
    counters[level] += 1;
    for (let deeper = level + 1; deeper < 3; deeper += 1) counters[deeper] = 0;
    entries.push({
      level,
      label: match[2],
      line: index + 1,
      number: counters.slice(0, level + 1).join("."),
    });
  });
  return entries;
}
