"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { ChartSpline, FileCode, NotebookPen, PenTool } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { CodeSnippet } from "@razzui/ui/content/CodeSnippet";
import type { MarkdownFence } from "@razzui/ui/content/Markdown";
import { toast } from "@razzui/ui/feedback/Toast";
import { useShellActions } from "@razzui/ui/workspace/Shell";
import type { SlashCommand } from "@/components/products/axya/SlashCommands";
import { newPanel, TOOL_KINDS, usePanelTools, type Desk } from "@/components/products/axya/panels/PanelDesk";
import { openPlans, planUsageNow } from "@/lib/axya/PlanUsage";
import type { PanelKind } from "@/lib/api/panels";
import { codeContent, graphFromPlot, noteFromMarkdown, titleFrom, type AnyPanelContent } from "@/lib/axya/panels/PanelContent";
import { createPanel, useChatPanels } from "@/lib/axya/panels/PanelStore";
import { fitGraphView } from "@/lib/axya/panels/Graph";
import { failureSentence } from "@razzui/ui/lib/failure";

/* From an answer to the desk: a reply's plot opens as a graph, a LaTeX or TikZ block or any code block as code, and the reply's prose can be kept as a note. Each is a quiet action under what it acts on, offered only inside a chat whose panels the person may edit (the context below is provided by the chat's page); the panel is made on the server with the answer's content as its first, sealed version, and opens on the desk. Also the slash commands that make a panel from the message box. */

type Opener = { open: (kind: PanelKind, content: AnyPanelContent, title: string) => Promise<void> };
const OpenerContext = createContext<Opener | null>(null);

export function PanelOpenProvider({ desk, children }: { desk: Desk; children: ReactNode }) {
  const { openRight } = useShellActions();
  const panels = useChatPanels(desk.chatId);
  const opener: Opener | null =
    panels.status === "ready" && panels.canEdit
      ? {
          open: async (kind, content, title) => {
            try {
              const made = await createPanel(desk.chatId, kind, { content, title });
              desk.select(made.id);
              openRight();
            } catch (error) {
              toast({ title: "Could not open it as a panel", description: failureSentence(error), tone: "failure" });
            }
          },
        }
      : null;
  return <OpenerContext.Provider value={opener}>{children}</OpenerContext.Provider>;
}

/* The quiet action itself: its words alone, busy while the panel is made. */
function OpenButton({ kind, label, make }: { kind: PanelKind; label: string; make: () => { content: AnyPanelContent; title: string } }) {
  const opener = useContext(OpenerContext);
  const [busy, setBusy] = useState(false);
  const tools = usePanelTools();
  if (!opener) return null;
  /* On a plan without the tools, a graph or whiteboard action says so and leads to the plans instead of failing after the press. */
  if (!tools && TOOL_KINDS.includes(kind))
    return (
      <Button variant="quiet" className="h-7 min-h-7 px-2 type-tiny text-muted-foreground" onClick={openPlans}>
        {label}: comes with Pro
      </Button>
    );
  return (
    <Button
      variant="quiet"
      className="h-7 min-h-7 px-2 type-tiny text-muted-foreground"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const { content, title } = make();
        await opener.open(kind, content, title);
        setBusy(false);
      }}
    >
      {busy ? "Opening" : label}
    </Button>
  );
}

/* Under an artifact in a reply: a plot opens as a graph, LaTeX and TikZ as code. */
export function ArtifactPanelAction({ type, content }: { type: string; content: string }) {
  if (type === "plot") return <OpenButton kind="graph" label="Open as a graph" make={() => ({ content: plotAsGraph(content), title: titleFrom(safeTitle(content), "Graph") })} />;
  if (type === "latex" || type === "tikz") return <OpenButton kind="code" label="Open in a code panel" make={() => ({ content: codeContent(type, content), title: type === "tikz" ? "TikZ figure" : titleFrom(content.replace(/\\[a-z]+\{?/gi, " "), "LaTeX") })} />;
  return null;
}

/* A plot as a graph, its view fitted to what it draws when the plot left its axes to be chosen. */
function plotAsGraph(json: string) {
  const graph = graphFromPlot(json);
  const axes = /"(min|max)"\s*:/.test(json);
  return axes ? graph : { ...graph, view: fitGraphView(graph.items, graph.view) };
}

function safeTitle(json: string) {
  try {
    const parsed = JSON.parse(json) as { title?: unknown };
    return typeof parsed.title === "string" ? parsed.title : "";
  } catch {
    return "";
  }
}

/* Markdown's own spacing for a code block in a reply, kept when the block gains its action. */
const fenceSpacing = "[&&]:[.markdown-list>li>&]:my-[0.5em] [&&]:[.markdown-flow>&]:mt-[1.1em] [.markdown-flow>&]:[&+*]:mt-[1.1em]";

/* A plain code block in a reply, drawn as Markdown draws it; inside a chat whose panels the person may edit, Open in a code panel sits under it. */
export function CodeFenceWithPanel({ fence }: { fence: MarkdownFence }) {
  const opener = useContext(OpenerContext);
  const title = /title="([^"]*)"/.exec(fence.meta)?.[1];
  const snippet = (className: string) => <CodeSnippet className={className} code={fence.code} language={fence.language} title={title} bar={Boolean(title)} lineNumbers={/\bshowLineNumbers\b/.test(fence.meta)} />;
  if (!opener || !fence.complete || !fence.code.trim()) return snippet(fenceSpacing);
  return (
    <div className={`flex min-w-0 flex-col items-start gap-1 ${fenceSpacing}`}>
      {snippet("w-full")}
      <OpenButton kind="code" label="Open in a code panel" make={() => ({ content: codeContent(fence.language, fence.code), title: title || `${fence.language ? fence.language[0].toUpperCase() + fence.language.slice(1) : "Code"} from the chat` })} />
    </div>
  );
}

/* Beside a finished reply's actions: keep its text as a note. */
export function ReplyNoteAction({ text }: { text: string }) {
  if (!text.trim()) return null;
  return <OpenButton kind="note" label="Save as a note" make={() => ({ content: noteFromMarkdown(text), title: titleFrom(text, "Note from the chat") })} />;
}

/* The slash commands that make a panel at once, rather than going with the message. */
export const panelCommands: SlashCommand[] = [
  { id: "note", label: "New note", description: "Writing with real mathematics", icon: <NotebookPen />, aliases: ["notes", "write"], category: "panel", parameters: [], immediate: true },
  { id: "graph", label: "New graph", description: "Curves, points, and sliders", icon: <ChartSpline />, aliases: ["desmos", "plotter"], category: "panel", parameters: [], immediate: true },
  { id: "board", label: "New board", description: "Ink, shapes, and diagrams", icon: <PenTool />, aliases: ["whiteboard", "eigennote", "draw", "sketch"], category: "panel", parameters: [], immediate: true },
  { id: "codefile", label: "New code panel", description: "Code, LaTeX, and TikZ", icon: <FileCode />, aliases: ["codefile", "editor", "tex", "tikz"], category: "panel", parameters: [], immediate: true },
];

const commandKinds: Record<string, PanelKind> = { note: "note", graph: "graph", board: "whiteboard", whiteboard: "whiteboard", codefile: "code" };

/* Runs a panel command; returns false for any other command, which stays a chip on the message. */
export function runPanelCommand(id: string, desk: Desk, open: () => void): boolean {
  const kind = commandKinds[id];
  if (!kind) return false;
  const plan = planUsageNow();
  if (TOOL_KINDS.includes(kind) && plan.status === "ready" && !plan.usage.entitlements.tools) {
    toast({ title: `${kind === "graph" ? "Graphs" : "Boards"} come with Pro`, description: "Notes and code panels are on every plan.", action: { label: "See plans", onClick: openPlans } });
    return true;
  }
  void newPanel(desk, kind).then((made) => {
    if (made) open();
  });
  return true;
}
