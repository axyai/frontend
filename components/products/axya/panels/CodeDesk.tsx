"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Play, Search, WrapText } from "@razzui/ui/icons";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Button } from "@razzui/ui/buttons/Button";
import { CodeEditor, type CodeEditorHandle, type CodeRemote } from "@razzui/ui/content/CodeEditor";
import type { EditorSelection } from "@razzui/ui/content/CodeEditorCommands";
import { Skeleton } from "@/components/feedback/EmptyState";
import { CopyButton } from "@razzui/ui/content/CopyButton";
import { FindReplaceBar, type FindReplaceHandle } from "@razzui/ui/navigation/FindReplaceBar";
import { Loader } from "@razzui/ui/feedback/Loader";
import { Select } from "@razzui/ui/pickers/Select";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { PdfFirstPage } from "@/components/products/axya/artifacts/LatexArtifact";
import { PanelFoot, PanelSave, SaveNotices, ToolGap, ToolRow, ViewOnlyRow } from "@/components/products/axya/panels/PanelParts";
import { setPanelSelection } from "@/components/products/axya/panels/PanelSelection";
import { normalizeLanguage } from "@razzui/ui/content/CodeTokenizer";
import { compileLatex, latexDocument } from "@/lib/api/compile";
import { ApiError, errorMessage } from "@/lib/api/http";
import { editPanel, flushPanel, openPanelDocument, type PanelDocument } from "@/lib/axya/panels/PanelStore";
import { sharesNotes, useLive } from "@/lib/axya/live/LiveConnection";
import { useLiveNote, type LiveNote } from "@/lib/axya/live/LiveNote";
import { useSharedCode } from "@/lib/axya/live/LiveCode";
import type { CodeContent } from "@/lib/axya/panels/PanelContent";

/* Code on the desk: the kit's CodeEditor (highlighting for every language the tokenizer knows, line numbers, its own undo or, edited together, Yjs's, brackets, and indentation) with find and replace (Mod+F, or the search button), soft wrap, copy, and the language. LaTeX and TikZ get Compile, which sends the source, made into a whole document, to Axya's compiler and shows the first page of the PDF it returns, or the compiler's own error lines, or the server's sentence when compiling is not set up, the same states a LaTeX answer has. Axya does not run code, and the panel says so where a Run button would be. Mod+S saves at once. */

const languages = [
  { value: "python", label: "Python" },
  { value: "latex", label: "LaTeX" },
  { value: "tikz", label: "TikZ" },
  { value: "lean", label: "Lean" },
  { value: "ts", label: "TypeScript" },
  { value: "js", label: "JavaScript" },
  { value: "c", label: "C" },
  { value: "cpp", label: "C++" },
  { value: "sql", label: "SQL" },
  { value: "bash", label: "Bash" },
  { value: "json", label: "JSON" },
  { value: "yaml", label: "YAML" },
  { value: "css", label: "CSS" },
  { value: "ruby", label: "Ruby" },
  { value: "php", label: "PHP" },
  { value: "dafny", label: "Dafny" },
  { value: "text", label: "Plain text" },
];

/* A stored language as one of the choices: an alias the tokenizer knows ("py", "tex") becomes its name, TikZ stays TikZ. */
export function codeChoice(language: string) {
  const key = language.trim().toLowerCase();
  if (key === "tikz") return "tikz";
  if (languages.some((entry) => entry.value === key)) return key;
  return normalizeLanguage(key);
}

type Compiled = { state: "idle" } | { state: "compiling" } | { state: "done"; pdf: string } | { state: "errors"; errors: string[] } | { state: "refused"; message: string; setup: boolean };

/* What the editor reads and writes: the panel's stored content (saved as before), or its shared document when the chat's notes and code are edited together. */
type CodeBinding = {
  language: string;
  source: string;
  setSource: (source: string) => void;
  setLanguage: (language: string) => void;
  /* Shared: Yjs's undo over this person's own changes, the others' cursors, and where this person's selection is. */
  history?: { undo: () => void; redo: () => void };
  remotes?: CodeRemote[];
  onSelectionChange?: (selection: EditorSelection) => void;
  /* What the row says at its end: the save state, or for a shared panel that it saves for everyone. */
  status: ReactNode;
  /* The editor starts again when this changes (a document replaced from outside). */
  documentKey: string;
};

/* When the chat owner's plan includes collaboration (the same single check as notes), the code is one shared document edited by everyone at once (lib/axya/live/LiveCode.ts), with each person's selection shown to the others and an undo that never undoes their typing; otherwise it saves on its own as before. */
export function CodeDesk({ id, chatId, doc, editable }: { id: string; chatId: string; doc: PanelDocument; editable: boolean }) {
  const { snapshot } = useLive(chatId);
  const note = useLiveNote(sharesNotes(snapshot) ? chatId : null, id);
  const refused = note?.status === "refused";
  const fellBack = useRef(false);
  useEffect(() => {
    if (refused && !fellBack.current) {
      fellBack.current = true;
      void openPanelDocument(id, true);
    }
  }, [refused, id]);
  if (note && !refused) return note.status === "joining" ? <CodeSkeleton /> : <SharedCodeDesk id={id} doc={doc} note={note} editable={editable} />;
  if (snapshot.state === "connecting") return <CodeSkeleton />;
  return <SavedCodeDesk id={id} doc={doc} editable={editable} />;
}

function CodeSkeleton() {
  return (
    <div className="flex flex-col gap-2.5 p-4" aria-busy="true" aria-label="Opening the code">
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}

function SharedCodeDesk({ id, doc, note, editable }: { id: string; doc: PanelDocument; note: LiveNote; editable: boolean }) {
  const shared = useSharedCode(note);
  const writable = editable && note.canEdit;
  const status = note.status === "offline" ? "Offline: changes merge when you reconnect" : "Saved";
  return (
    <CodeBody
      id={id}
      doc={doc}
      editable={writable}
      binding={{
        ...shared,
        status: (
          <span className="shrink-0 truncate type-tiny text-muted-foreground" role="status">
            {status}
          </span>
        ),
        documentKey: `${id}:shared:${note.generation}`,
      }}
    />
  );
}

function SavedCodeDesk({ id, doc, editable }: { id: string; doc: PanelDocument; editable: boolean }) {
  const content = doc.content as CodeContent | null;
  if (!content) return null;
  const change = (next: Partial<CodeContent>) => editPanel(id, { ...content, ...next });
  return (
    <CodeBody
      id={id}
      doc={doc}
      editable={editable}
      binding={{ language: content.language, source: content.source, setSource: (source) => change({ source }), setLanguage: (language) => change({ language }), status: <PanelSave id={id} doc={doc} />, documentKey: `${id}:${doc.generation}` }}
    />
  );
}

function CodeBody({ id, doc, editable, binding }: { id: string; doc: PanelDocument; editable: boolean; binding: CodeBinding }) {
  const editor = useRef<CodeEditorHandle>(null);
  const input = useRef<HTMLTextAreaElement | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const find = useRef<FindReplaceHandle>(null);
  const [wrap, setWrap] = useState(false);
  const [compiled, setCompiled] = useState<Compiled>({ state: "idle" });
  const [view, setView] = useState<"source" | "pdf">("source");
  const language = codeChoice(binding.language || "python");
  const latex = language === "latex" || language === "tikz";
  useEffect(
    () =>
      setPanelSelection(id, () => {
        const field = input.current;
        return field ? field.value.slice(field.selectionStart, field.selectionEnd) : "";
      }),
    [id],
  );
  const content = { source: binding.source };

  const compile = async () => {
    setCompiled({ state: "compiling" });
    try {
      const result = await compileLatex(latexDocument(content.source, language === "tikz" ? "tikz" : "latex"));
      if (result.success && result.pdf) {
        setCompiled({ state: "done", pdf: result.pdf });
        setView("pdf");
      } else setCompiled({ state: "errors", errors: result.errors.length ? result.errors : ["The compiler produced no PDF."] });
    } catch (reason) {
      const status = reason instanceof ApiError ? reason.status : 0;
      const message = errorMessage(reason, "The document could not be compiled.");
      setCompiled({ state: "refused", message, setup: status === 503 && /not set up|not reachable|cannot be reached|unavailable/i.test(message) });
    }
  };
  const showing = view === "pdf" && compiled.state === "done" ? "pdf" : "source";

  return (
    <>
      {editable ? (
        <ToolRow label="Code tools" end={binding.status}>
          <TooltipGroup>
            <Select aria-label="Language" value={language} onValueChange={binding.setLanguage} options={languages} variant="quiet" fit className="shrink-0" />
            <ToolGap />
            <Tooltip content="Find and replace" shortcut="Mod+F" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => find.current?.open()}>
                <Search />
              </Button>
            </Tooltip>
            <Tooltip content="Wrap long lines" shortcut="Alt+Z" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" aria-pressed={wrap} onClick={() => setWrap((value) => !value)}>
                <WrapText />
              </Button>
            </Tooltip>
            <CopyButton text={content.source} label="Copy code" copiedMessage="Code copied" className="size-8 min-h-8" />
            {latex && (
              <>
                <ToolGap />
                <Button variant="quiet" className="h-8 min-h-8 shrink-0 gap-1.5 px-2 [&>svg]:size-3.5" onClick={compile} disabled={compiled.state === "compiling" || !content.source.trim()}>
                  {compiled.state === "compiling" ? <Loader size="sm" label="Compiling" /> : <Play />}
                  {compiled.state === "compiling" ? "Compiling" : compiled.state === "done" || compiled.state === "errors" ? "Compile again" : "Compile"}
                </Button>
                {compiled.state === "done" && <TabStrip size="sm" label="Show" value={showing} onChange={setView} items={tabItems([{ value: "source", label: "Source" }, { value: "pdf", label: "PDF" }] as const)} className="shrink-0" />}
              </>
            )}
          </TooltipGroup>
        </ToolRow>
      ) : (
        <ViewOnlyRow>
          <CopyButton text={content.source} label="Copy code" copiedMessage="Code copied" className="size-8 min-h-8" />
        </ViewOnlyRow>
      )}
      <SaveNotices id={id} doc={doc} />
      {compiled.state === "refused" && (
        <div className="shrink-0 border-b border-b-line p-3">
          <Alert tone={compiled.setup ? "neutral" : "failure"} live="polite" title={compiled.message} actions={compiled.setup ? undefined : <Button variant="raised" className="h-7 min-h-7 px-2.5" onClick={compile}>Retry</Button>}>
            {compiled.setup ? "The source stays here to edit and copy." : undefined}
          </Alert>
        </div>
      )}
      {compiled.state === "errors" && (
        <div className="shrink-0 border-b border-b-line p-3">
          <Alert tone="failure" live="polite" title="The document did not compile.">
            <ul className="m-0 flex list-none flex-col gap-1 p-0 [font-family:ui-monospace,monospace] text-[12px]">
              {compiled.errors.slice(0, 8).map((line, index) => (
                <li key={index} className="wrap-anywhere">
                  {line}
                </li>
              ))}
            </ul>
          </Alert>
        </div>
      )}
      <div ref={area} className="relative flex min-h-0 flex-1 flex-col">
        {showing === "pdf" && compiled.state === "done" ? (
          <ScrollFade fade="none" className="min-h-0 flex-1" surface="panel" role="region" aria-label="Compiled PDF">
            <PdfFirstPage pdf={compiled.pdf} />
          </ScrollFade>
        ) : (
          <>
            {editable && (
              <FindReplaceBar
                handle={find}
                placement="docked"
                label="Find in code"
                shortcutScope={area}
                target={{ kind: "textarea", ref: input, value: content.source, onChange: binding.setSource }}
              />
            )}
            <CodeEditor
              key={binding.documentKey}
              handle={editor}
              inputRef={input}
              label="Code"
              value={content.source}
              onChange={binding.setSource}
              history={binding.history}
              remotes={binding.remotes}
              remoteTags="moving"
              onSelectionChange={binding.onSelectionChange}
              language={language === "tikz" ? "latex" : normalizeLanguage(language)}
              lineNumbers
              wrap={wrap}
              onWrapChange={setWrap}
              readOnly={!editable}
              placeholder={latex ? "Write LaTeX or TikZ, then Compile" : "Write or paste code"}
              onSave={() => void flushPanel(id)}
              className="min-h-0 flex-1 rounded-none border-0"
            />
          </>
        )}
      </div>
      <PanelFoot>{latex ? "Compile sends this source to Axya's LaTeX compiler and shows the first page here." : "Ask about it in the chat, or copy it to run where you work."}</PanelFoot>
    </>
  );
}
