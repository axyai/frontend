"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { AlertCircle, BookOpen, Slash, ChartLine, CheckCircle, CircleHelp, FileText, FunctionSquare, GitCompare, GraduationCap, Library, Lightbulb, ListChecks, ListTree, Microscope, PenLine, PencilRuler, Quote, RotateCcw, Route, ScrollText, Search, Shapes, Sigma, Telescope, X } from "@razzui/ui/icons";
import { Flashcards } from "@/components/AxyaIcons";
import { entryHref } from "@/lib/navigation";
import { BrandMark } from "@/components/products/Shared";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Loader } from "@razzui/ui/feedback/Loader";
import { Shortcut } from "@razzui/ui/foundations/Shortcut";
import { cn } from "@razzui/ui/lib/utils";

/* Ported from Axya's hooks/useSlashCommands.ts, chat/CommandPalette.tsx, and chat/CommandChip.tsx. Typing "/" at the start of a word opens a grouped menu above the composer; picking a command removes the typed text and adds a chip whose parameters are filled inline. Chips validate as you type and block sending while invalid. */
/* Menu above the composer, parameter badges, chips tinted by validation state. The menu is the kit's popover surface (the same translucent, blurred panel, border, and lifted shadow as menu-content) at the popover tier, because its list is p-1 around item-radius rows; the footer fills it edge to edge and takes its corners through the clip. */
/* On the light palettes the warning tone on its own tint is 3.1 to 3.6:1 and the primary about 4.4:1, under AA for chip text and 10px parameter badges, so every chip's text leans a fifth toward the foreground (4.6:1 and up); borders and grounds keep the tone. */

export type CommandParameter = {
  name: string;
  type: string;
  required: boolean;
  /* What the option wants, in a few words: the option bar above the composer shows it while the option is being filled. */
  description?: string;
  /* A fixed set to choose from (a citation style, a number of questions): listed in the option bar, picked with the arrows and Enter or a click. */
  choices?: { value: string; label: string; description?: string }[];
};
export type SlashCommand = {
  id: string;
  label: string;
  description: string;
  icon: ReactNode;
  aliases?: string[];
  category: "panel" | "research" | "project" | "math" | "code" | "ai" | "media";
  parameters: CommandParameter[];
  /* Acts at once when picked (makes a panel beside the chat, opens a page) instead of becoming a chip that goes with the message. */
  immediate?: boolean;
  /* For a command that opens a page: its address, given the words typed beside the command. */
  href?: (text: string) => string;
  /* A prompt command: picked, it becomes a chip with its options to fill (as Discord's commands do); sent, the chip becomes this instruction, built from the options, at the head of the message (ChatPanel's commandLines), while the bubble shows the chip. */
  template?: (values: Record<string, string>) => string;
};
export type ValidationState = "idle" | "validating" | "valid" | "invalid";
export type ActiveCommand = {
  id: string;
  command: string;
  parameters: CommandParameter[];
  values: Record<string, string>;
  validationState?: ValidationState;
  validationError?: string;
  metadata?: { title: string };
};

export const categoryLabels = {
  panel: "Panels",
  research: "Research",
  project: "Project",
  math: "Mathematics",
  code: "Code & Data",
  ai: "AI Tools",
  media: "Media",
} as const;

/* What the composer offers after "/": only commands that do something real. Each acts at once when picked, with the words typed beside it: Search opens paper search on them, Library opens the saved papers, and in a chat Add a paper fetches one by its arXiv id or DOI into the reader (ChatRoute.tsx), beside the panel commands (panels/PanelOpen.tsx). A command that would only have put a line of text in the question is not offered. */
export const slashCommands: SlashCommand[] = [
  {
    id: "search",
    label: "Search papers",
    description: "Search the paper indexes for what you typed",
    icon: <Search />,
    aliases: ["papers", "lit", "literature"],
    category: "research",
    parameters: [],
    immediate: true,
    href: (text) => `${entryHref("axya-papers")}${text ? `?${new URLSearchParams({ q: text.slice(0, 300) })}` : ""}`,
  },
  {
    id: "library",
    label: "Library",
    description: "Open your saved papers",
    icon: <Library />,
    aliases: ["saved", "bib", "references"],
    category: "research",
    parameters: [],
    immediate: true,
    href: (text) => `${entryHref("axya-library")}${text ? `&${new URLSearchParams({ find: text.slice(0, 300) })}` : ""}`,
  },
];

/* In a chat: brings a paper into the reader by its arXiv id or DOI, typed beside the command or in the dialog it opens (ChatRoute.tsx runs it). */
/* Prompt commands: each is a chip with its options, as Discord's commands are (/explain [topic], /cite [paper] [style]), and sent, it becomes a precise instruction built from them, so a student or a researcher gets the right kind of answer in one step: explained, defined, proved, checked, solved, hinted, compared, summarized, refereed, outlined, quizzed, turned into flashcards (with Save to my cards), cited, formalized in Lean, typeset in LaTeX or TikZ, plotted, or rewritten. Search (Auto by default) finds the papers a question about the literature needs. Offered on Home, in every chat, and on project pages. */
const option = (name: string, description: string, required = true, choices?: CommandParameter["choices"]): CommandParameter => ({ name, type: "text", required, description, choices });
const ask = (id: string, label: string, description: string, icon: ReactNode, category: SlashCommand["category"], parameters: CommandParameter[], template: (values: Record<string, string>) => string, aliases?: string[]): SlashCommand => ({
  id,
  label,
  description,
  icon,
  category,
  aliases,
  parameters,
  template: (values) => template(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()]))),
});
const or = (value: string | undefined, fallback: string) => (value ? value : fallback);
export const promptCommands: SlashCommand[] = [
  ask("explain", "Explain", "From the intuition to a worked example", <Lightbulb />, "ai", [option("topic", "What to explain: a theorem, an idea, a method")], (v) => `Explain ${v.topic} step by step, from the intuition to the precise statement and a worked example.`, ["teach", "why"]),
  ask("define", "Define", "A precise definition, an example, and a non-example", <BookOpen />, "math", [option("term", "The term to define")], (v) => `Define ${v.term} precisely, with an example and a non-example.`),
  ask("prove", "Prove", "A complete, rigorous proof", <Sigma />, "math", [option("statement", "The statement to prove")], (v) => `Write a complete, rigorous proof of: ${v.statement}. State the assumptions and justify every step.`, ["proof"]),
  ask("check", "Check my work", "Find the gaps and errors in a proof or solution", <ListChecks />, "math", [option("work", "The proof or solution, or leave it for the message")], (v) => `Check this proof or solution. Point out every gap or error and how to fix it${v.work ? `:\n\n${v.work}` : "."}`, ["verify", "grade"]),
  ask("solve", "Solve", "Worked solution, checked at the end", <FunctionSquare />, "math", [option("problem", "The problem to solve")], (v) => `Solve ${v.problem}, showing the working, and check the answer at the end.`),
  ask("hint", "Hint", "A nudge, not the solution", <CircleHelp />, "ai", [option("problem", "The problem you are stuck on")], (v) => `Give me a hint, not the solution, for: ${v.problem}`),
  ask("compare", "Compare", "Where two ideas agree and differ", <GitCompare />, "ai", [option("first", "The first idea"), option("second", "The second idea")], (v) => `Compare ${v.first} and ${v.second}: what each is, where they agree, and where they differ.`, ["versus", "vs"]),
  ask("summarize", "Summarize", "The result, the method, and what it rests on", <FileText />, "research", [option("paper", "A paper's title, arXiv id, or DOI; empty for this chat's", false)], (v) => `Summarize ${or(v.paper, "this paper")}: the main result, the method, and what it depends on.`, ["tldr"]),
  ask("related", "Related work", "The key papers and how they connect", <Telescope />, "research", [option("topic", "The topic or the paper to start from")], (v) => `Find the related work on ${v.topic}: the key papers, what each contributed, and how they connect.`, ["literature"]),
  ask("referee", "Referee", "Read it as a reviewer would", <Microscope />, "research", [option("paper", "A paper's title, arXiv id, or DOI; empty for this chat's", false)], (v) => `Referee ${or(v.paper, "this paper")} as a reviewer would: the claims, whether they are supported, the weaknesses, and questions for the authors.`, ["review-paper"]),
  ask("outline", "Outline", "Sections for a paper or a talk", <ListTree />, "research", [option("topic", "What the paper or talk is about"), option("for", "A paper or a talk", false, [{ value: "paper", label: "A paper" }, { value: "talk", label: "A talk" }])], (v) => `Outline a ${or(v.for, "paper")} on ${v.topic}: the sections, what each argues, and the results it needs.`),
  ask("cite", "Cite", "BibTeX and a formatted reference", <Quote />, "research", [option("paper", "A paper's title, arXiv id, or DOI"), option("style", "The reference style; BibTeX when empty", false, [{ value: "BibTeX", label: "BibTeX" }, { value: "APA", label: "APA" }, { value: "MLA", label: "MLA" }, { value: "Chicago", label: "Chicago" }, { value: "IEEE", label: "IEEE" }])], (v) => `Give the citation for ${v.paper} in ${or(v.style, "BibTeX")}.`, ["bibtex"]),
  ask("quiz", "Quiz me", "Questions one at a time, with feedback", <ScrollText />, "ai", [option("subject", "What to be quizzed on"), option("questions", "How many questions; 5 when empty", false, [{ value: "3", label: "3 questions" }, { value: "5", label: "5 questions" }, { value: "10", label: "10 questions" }])], (v) => `Quiz me on ${v.subject} with ${or(v.questions, "5")} questions, one at a time, and tell me after each answer what I got right or wrong.`, ["test"]),
  ask("flashcards", "Flashcards", "Cards to save and review later", <Flashcards />, "ai", [option("subject", "What the cards cover; empty for this chat", false)], (v) => `Make flashcards on ${or(v.subject, "this chat")}, one idea per card, a question on the front and the answer on the back.`, ["cards"]),
  ask("lean", "Formalize in Lean", "A Lean 4 statement and proof with Mathlib", <BrandMark brand="lean" />, "code", [option("statement", "The statement to formalize")], (v) => `Formalize in Lean 4 with Mathlib: ${v.statement}. Give the statement and then a proof.`, ["formalize"]),
  ask("latex", "LaTeX", "Typeset it in LaTeX", <BrandMark brand="latex" />, "code", [option("content", "What to typeset")], (v) => `Write in LaTeX: ${v.content}`, ["tex"]),
  ask("tikz", "TikZ figure", "A figure drawn in TikZ", <Shapes />, "code", [option("figure", "What the figure shows")], (v) => `Draw as a TikZ figure: ${v.figure}`, ["figure"]),
  ask("plot", "Plot", "A graph of a function or data", <ChartLine />, "math", [option("what", "A function or data to plot")], (v) => `Plot ${v.what}.`),
  ask("write", "Improve writing", "Clearer, more precise prose", <PenLine />, "ai", [option("text", "The text to improve, or leave it for the message", false)], (v) => (v.text ? `Improve the writing, clearer and more precise, keeping the meaning:\n\n${v.text}` : "Improve the writing below, clearer and more precise, keeping the meaning."), ["edit"]),
];

/* What a sent command says to the model: a prompt command's instruction from its options, or another command as typed ("/arxiv 2402.01173"). */
export function commandText(definition: SlashCommand | undefined, values: Record<string, string>, command: string): string {
  if (definition?.template) return definition.template(values);
  return `/${command} ${Object.values(values).filter((value) => value?.trim()).join(" ")}`.trim();
}

export const paperCommand: SlashCommand = {
  id: "paper",
  label: "Add a paper",
  description: "Fetch a paper by its arXiv id or DOI into the reader",
  icon: <BookOpen />,
  aliases: ["arxiv", "doi", "pdf"],
  category: "research",
  parameters: [],
  immediate: true,
};

/* In a chat: be taught a subject, in learning mode: the tutor measures what you hold, then teaches toward the goal (ChatRoute.tsx runs it). Also the way back from practice. */
export const learnCommand: SlashCommand = {
  id: "learn",
  label: "Learn",
  description: "Be taught a subject step by step, in learning mode",
  icon: <GraduationCap />,
  aliases: ["teach", "tutor", "study"],
  category: "ai",
  parameters: [],
  immediate: true,
};

/* Plans a learning path to a goal too large for one session: a project whose chats are the steps (ai/learn/paths.service.ts on the backend; ChatRoute.tsx runs it). */
export const pathCommand: SlashCommand = {
  id: "path",
  label: "Plan a learning path",
  description: "A goal too large for one session, as steps, each a learning chat",
  icon: <Route />,
  aliases: ["course", "curriculum", "syllabus", "roadmap"],
  category: "ai",
  parameters: [],
  immediate: true,
};

/* Practice on what your own answers showed you are shaky on or missing, from your knowledge graph (lib/axya/learn/Review.ts; ChatRoute.tsx runs it). */
export const reviewCommand: SlashCommand = {
  id: "review",
  label: "Review what is shaky",
  description: "Practice what your answers showed you are unsure of or missing",
  icon: <RotateCcw />,
  aliases: ["shaky", "weak", "revise"],
  category: "ai",
  parameters: [],
  immediate: true,
};

/* In a chat: practice problems on a subject, in learning mode (the tutor poses problems with committed solutions and hints; ChatRoute.tsx runs it). */
export const practiceCommand: SlashCommand = {
  id: "practice",
  label: "Practice",
  description: "Practice problems on a subject, in learning mode",
  icon: <PencilRuler />,
  aliases: ["problems", "exercises", "drill"],
  category: "ai",
  parameters: [],
  immediate: true,
};

export type SlashMatch = {
  commands: SlashCommand[];
  query: string;
  position: number;
};

/* Axya's detectCommand: the last "/" before the cursor, only when it starts a word, filtered by label or alias. */
export function detectSlash(
  text: string,
  cursor: number,
  commands: SlashCommand[],
): SlashMatch | null {
  const before = text.slice(0, cursor);
  const slash = before.lastIndexOf("/");
  if (slash === -1) return null;
  const previous = slash > 0 ? text[slash - 1] : " ";
  if (previous !== " " && previous !== "\n") return null;
  const query = before.slice(slash + 1);
  if (/\s/.test(query)) return null;
  const lower = query.toLowerCase();
  /* Grouped in the menu's category order, so the keyboard index and the rendered order agree. */
  const order = Object.keys(categoryLabels);
  const matches = commands
    .filter(
      (command) =>
        command.label.toLowerCase().includes(lower) ||
        command.aliases?.some((alias) => alias.toLowerCase().includes(lower)),
    )
    .sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  return matches.length ? { commands: matches, query, position: slash } : null;
}

/* Every parameter a command marks required must be filled before the message goes. */
export function validateCommand(command: ActiveCommand): {
  isValid: boolean;
  error?: string;
  metadata?: { title: string };
} {
  const missing = command.parameters.find((parameter) => parameter.required && !command.values[parameter.name]?.trim());
  return missing ? { isValid: false, error: `Fill in ${missing.name}` } : { isValid: true };
}

/* The id of a command's option in an open menu, for the field's aria-activedescendant. */
export const slashOptionId = (menuId: string, commandId: string) =>
  `${menuId}-${commandId}`;

/* The menu that opens above the composer, on the shared popover surface (a p-1 plate of item-radius rows). Selection is driven by the textarea's keyboard handler, which names the highlighted option as its active descendant; mouse down is swallowed so the field keeps focus. */
export function SlashMenu({
  id: suppliedId,
  commands,
  selectedIndex,
  onSelect,
  className,
}: {
  /* The listbox's id; option ids derive from it through slashOptionId. */
  id?: string;
  commands: SlashCommand[];
  selectedIndex: number;
  onSelect: (command: SlashCommand) => void;
  className?: string;
}) {
  const generated = useId();
  const id = suppliedId ?? generated;
  const selectedRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);
  const grouped = commands.reduce<Record<string, SlashCommand[]>>(
    (groups, command) => {
      (groups[command.category] ??= []).push(command);
      return groups;
    },
    {},
  );
  let index = 0;
  return (
    <div
      id={id}
      className={cn(
        "slash-menu absolute bottom-full left-0 right-0 z-20 mb-2 flex flex-col overflow-hidden border border-line rounded-(--radius-popover) bg-(--popover) glass shadow-(--popover-shadow) [animation:dropdown-rise_var(--motion-fade-duration)_var(--motion-ease)]",
        className,
      )}
      role="listbox"
      aria-label="Slash commands"
    >
      <div className="max-h-80 overflow-y-auto p-1">
        {Object.entries(grouped).map(([category, entries]) => (
          <div
            key={category}
            role="group"
            aria-labelledby={`${id}-${category}`}
            className="mb-1 flex flex-col gap-0.5 last:mb-0"
          >
            <div id={`${id}-${category}`} className="px-2.5 pt-2 pb-1 text-muted-foreground type-tiny font-semibold">
              {categoryLabels[category as keyof typeof categoryLabels] ??
                category}
            </div>
            {entries.map((command) => {
              const current = index++;
              const selected = current === selectedIndex;
              return (
                <button
                  key={command.id}
                  id={slashOptionId(id, command.id)}
                  ref={selected ? selectedRef : null}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={selected}
                  className="flex min-h-8 w-full items-center gap-3 px-2.5 py-1.5 align-left border-0 rounded-(--radius-item) bg-transparent text-foreground type-base transition-[background-color] duration-(--motion-control-duration) ease-[ease] hover:bg-[color-mix(in_oklch,var(--surface-hover)_50%,transparent)] aria-selected:bg-surface-hover"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onSelect(command)}
                >
                  <span
                    aria-hidden="true"
                    className="muted flex size-5 shrink-0 items-center justify-center [&>svg]:size-4"
                  >
                    {command.icon}
                  </span>
                  {/* One line: the name in a column as wide as the longest name, what it does left-aligned just after it, muted, and the command's options as small chips at the row's end; the row is half the height a stacked description made it. */}
                  <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3">
                    <span className="min-w-0 truncate font-medium">{command.label}</span>
                    <Clamp className="muted min-w-0 type-small">{command.description}</Clamp>
                    <span className="flex items-center justify-end gap-1">
                      {command.parameters.map((parameter) => (
                        <span
                          key={parameter.name}
                          className="slash-param inline-flex items-center gap-0.5 px-1 py-0.5 border border-line rounded-(--radius-inset) bg-[color-mix(in_oklch,var(--surface)_50%,transparent)] text-muted-foreground [font-family:ui-monospace,monospace] text-[10px] data-required:text-foreground"
                          data-required={parameter.required || undefined}
                        >
                          {parameter.name}
                          {parameter.type !== "text" && <span className="opacity-60">:{parameter.type}</span>}
                        </span>
                      ))}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between px-3 py-2 type-tiny border-t border-t-line bg-[color-mix(in_oklch,var(--surface)_30%,transparent)] text-muted-foreground" aria-hidden="true">
        <span>Select command</span>
        <span className="flex items-center gap-1">
          <Shortcut keys="Up" />
          <Shortcut keys="Down" />
          <Shortcut keys="Enter" />
        </span>
      </div>
    </div>
  );
}

/* Collapsed: "/arxiv: 2402.01173 +1 more" tinted by validation state, X on hover. Expanded: one inline field per parameter; Tab and the arrow keys move between them, Enter or Escape collapses, leaving the chip collapses. */
export function CommandChip({
  command,
  expanded,
  onExpand,
  onCollapse,
  onUpdate,
  onRemove,
  onFocusOption,
  onChoiceKey,
}: {
  command: ActiveCommand;
  expanded: boolean;
  onExpand: () => void;
  onCollapse: () => void;
  onUpdate: (values: Record<string, string>) => void;
  onRemove: () => void;
  /* Which option is being filled (null when none), for the option bar above the composer. */
  onFocusOption?: (name: string | null) => void;
  /* Arrow keys and Enter in an option with choices move and pick in the option bar; true when the bar took the key. */
  onChoiceKey?: (key: "up" | "down" | "enter") => boolean;
}) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const container = useRef<HTMLSpanElement>(null);
  const pressedInside = useRef(false);
  const state = command.validationState ?? "idle";
  /* Opening, the focus goes to the first option, or after a refused send to the first required one left empty, so the option bar names what is missing. */
  useEffect(() => {
    if (!expanded) return;
    const missing = command.validationState === "invalid" ? command.parameters.findIndex((parameter) => parameter.required && !command.values[parameter.name]?.trim()) : -1;
    inputs.current[Math.max(0, missing)]?.focus();
    // Only on opening: later edits move the focus themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded]);
  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) onCollapse();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [expanded, onCollapse]);
  const focusField = (index: number) => {
    const field = inputs.current[index];
    field?.focus();
    field?.select();
  };
  const required = command.parameters.filter((parameter) => parameter.required);
  const firstValue = command.values[required[0]?.name] ?? "";
  const more = command.parameters.length - 1;

  if (!expanded) {
    /* The marks are decorative; the button's name carries the state and the reason a chip fails, so it is heard where it is seen. */
    const stateWords =
      state === "validating"
        ? ", checking"
        : state === "valid"
          ? `, valid${command.metadata?.title ? `: ${command.metadata.title}` : ""}`
          : state === "invalid"
            ? `, ${command.validationError ?? "invalid"}`
            : "";
    return (
      <span
        className={cn(
          "command-chip inline-flex items-center gap-1 px-2 py-0.5 [--chip:var(--accent)] border border-[color-mix(in_oklch,var(--chip)_20%,transparent)] rounded-(--radius-inset) bg-[color-mix(in_oklch,var(--chip)_10%,transparent)] text-(--chip) type-base transition-[background-color,border-color,color] duration-(--motion-control-duration) ease-[ease] data-[state=validating]:[--chip:var(--warning)] data-[state=valid]:[--chip:var(--success)] data-[state=invalid]:[--chip:var(--danger)] data-[state=editing]:border-[color-mix(in_oklch,var(--chip)_30%,transparent)] light:text-[color-mix(in_oklch,var(--chip)_80%,var(--foreground))]",
          state === "validating" && "cursor-wait",
        )}
        data-state={state}
        title={command.validationError ?? command.metadata?.title}
      >
        {state === "validating" && (
          <Loader kind="spinner" size={12} decorative />
        )}
        {state === "valid" && (
          <CheckCircle className="size-3" aria-hidden="true" />
        )}
        {state === "invalid" && (
          <AlertCircle className="size-3" aria-hidden="true" />
        )}
        <button
          type="button"
          className="inline-flex min-w-0 items-center gap-1 border-0 text-inherit cursor-pointer hover:not-disabled:opacity-80 disabled:cursor-wait"
          aria-label={`Edit /${command.command}${firstValue ? ` ${firstValue}` : ""}${stateWords}`}
          disabled={state === "validating"}
          onClick={onExpand}
        >
          <span className="font-medium">/{command.command}</span>
          {firstValue && (
            <>
              <span className="muted">:</span>
              <Clamp className="max-w-[100px]">{firstValue}</Clamp>
            </>
          )}
          {more > 0 && <span className="muted type-tiny">+{more} more</span>}
        </button>
        {state !== "validating" && (
          <button
            type="button"
            className="ms-1 inline-flex border-0 text-inherit cursor-pointer opacity-0 transition-[opacity] duration-(--motion-control-duration) ease-[ease] [.command-chip:hover_&]:opacity-70 [.command-chip:focus-within_&]:opacity-70 [.command-chip-expanded_&]:opacity-70 [&&]:hover:opacity-100"
            aria-label={`Remove /${command.command}`}
            onClick={onRemove}
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        )}
      </span>
    );
  }
  /* Expanded, as Discord's commands are: a slash mark, the command, and each option as a small box with its name at its start, the field growing with what is typed; the box takes the focus color while it is being filled and the failure color when a required option was left empty on sending. */
  return (
    <span
      ref={container}
      className="command-chip command-chip-expanded inline-flex flex-wrap items-center gap-1.5"
      data-state="editing"
      onMouseDown={() => (pressedInside.current = true)}
    >
      <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-(--radius-inset) bg-surface-hover text-foreground">
        <Slash className="size-3.5" />
      </span>
      <span className="font-semibold">/{command.command}</span>
      {command.parameters.map((parameter, index) => {
        const value = command.values[parameter.name] ?? "";
        const failed = parameter.required && !value.trim() && state === "invalid";
        return (
          <label
            key={parameter.name}
            className={cn(
              "inline-flex h-7 items-stretch overflow-hidden rounded-(--radius-inset) border border-line bg-(--field-top) transition-[border-color] duration-(--motion-control-duration) ease-(--motion-ease) focus-within:border-(--focus-field)",
              failed && "border-(--failure) focus-within:border-(--failure)",
            )}
          >
            <span className="flex items-center bg-surface px-1.5 type-tiny text-muted-foreground">{parameter.name}</span>
            <input
              ref={(node) => {
                inputs.current[index] = node;
              }}
              type="text"
              aria-label={`${command.command} ${parameter.name}${parameter.required ? "" : ", optional"}`}
              aria-invalid={failed || undefined}
              className="min-w-16 max-w-72 border-0 bg-transparent px-1.5 text-foreground type-small outline-none"
              style={{ width: `${Math.max(8, value.length + 2)}ch` }}
              value={value}
              onFocus={() => onFocusOption?.(parameter.name)}
              onChange={(event) => onUpdate({ ...command.values, [parameter.name]: event.target.value })}
              onKeyDown={(event) => {
                const field = event.currentTarget;
                if (parameter.choices && (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter")) {
                  if (onChoiceKey?.(event.key === "ArrowDown" ? "down" : event.key === "ArrowUp" ? "up" : "enter")) {
                    event.preventDefault();
                    if (event.key === "Enter" && index < command.parameters.length - 1) requestAnimationFrame(() => focusField(index + 1));
                    return;
                  }
                }
                if (event.key === "Tab") {
                  if (event.shiftKey && index > 0) {
                    event.preventDefault();
                    focusField(index - 1);
                  } else if (!event.shiftKey) {
                    event.preventDefault();
                    if (index >= command.parameters.length - 1) onCollapse();
                    else focusField(index + 1);
                  }
                } else if (event.key === "ArrowRight" && field.selectionStart === field.value.length && index < command.parameters.length - 1) {
                  event.preventDefault();
                  focusField(index + 1);
                } else if (event.key === "ArrowLeft" && field.selectionStart === 0 && index > 0) {
                  event.preventDefault();
                  focusField(index - 1);
                } else if (event.key === "Escape" || event.key === "Enter") {
                  event.preventDefault();
                  onCollapse();
                }
              }}
              onBlur={(event) => {
                if (pressedInside.current) {
                  pressedInside.current = false;
                  return;
                }
                if (!container.current?.contains(event.relatedTarget as Node)) onCollapse();
              }}
            />
          </label>
        );
      })}
      <button
        type="button"
        className="inline-flex border-0 bg-transparent text-muted-foreground cursor-pointer hover:text-foreground"
        aria-label={`Remove /${command.command}`}
        onClick={onRemove}
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </span>
  );
}

/* Above the composer while an option is being filled, as Discord's is: the option's name and what it wants, or, when sending found it empty, that it is required; and an option with choices lists them, the highlighted one picked with Enter or a click. The popover surface, as the slash menu's. */
export function OptionBar({
  parameter,
  missing,
  highlight,
  onChoose,
}: {
  parameter: CommandParameter;
  missing: boolean;
  highlight: number;
  onChoose: (value: string) => void;
}) {
  return (
    <div className="absolute bottom-full left-0 right-0 z-20 mb-2 flex flex-col overflow-hidden border border-line rounded-(--radius-popover) bg-(--popover) glass shadow-(--popover-shadow)" role="status" aria-live="polite">
      {parameter.choices && parameter.choices.length > 0 && (
        <div className="flex max-h-60 flex-col gap-0.5 overflow-y-auto p-1" role="listbox" aria-label={`${parameter.name} choices`}>
          <div className="px-2.5 pt-1.5 pb-1 type-tiny font-semibold text-muted-foreground">Choices</div>
          {parameter.choices.map((choice, index) => (
            <button
              key={choice.value}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={index === highlight}
              className="flex min-h-8 w-full items-center gap-3 rounded-(--radius-item) border-0 bg-transparent px-2.5 py-1.5 text-start text-foreground type-base transition-[background-color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover aria-selected:bg-surface-hover"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onChoose(choice.value)}
            >
              <span className="font-medium">{choice.label}</span>
              {choice.description && <Clamp className="muted min-w-0 type-small">{choice.description}</Clamp>}
            </button>
          ))}
        </div>
      )}
      <div className={cn("flex min-w-0 items-baseline gap-2 px-3 py-2 type-small", parameter.choices?.length && "border-t border-t-line")}>
        <span className="shrink-0 font-semibold">{parameter.name}</span>
        {missing ? (
          <span className="min-w-0 text-(--failure)">This option is required. Specify a value.</span>
        ) : (
          <Clamp className="muted min-w-0">{parameter.description ?? (parameter.required ? "Required" : "Optional")}</Clamp>
        )}
      </div>
    </div>
  );
}

/* Debounced validation like Axya's handleCommandUpdate: mark validating, then settle. */
export function useCommandValidation(
  commands: ActiveCommand[],
  setCommands: (update: (current: ActiveCommand[]) => ActiveCommand[]) => void,
) {
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(
    () => () => timers.current.forEach((timer) => clearTimeout(timer)),
    [],
  );
  useEffect(() => {
    /* Cancel the timers of chips that were removed while validating. */
    for (const [id, timer] of timers.current)
      if (!commands.some((command) => command.id === id)) {
        clearTimeout(timer);
        timers.current.delete(id);
      }
  }, [commands]);
  return (id: string, values: Record<string, string>) => {
    setCommands((current) =>
      current.map((command) =>
        command.id === id
          ? { ...command, values, validationState: "validating" }
          : command,
      ),
    );
    const pending = timers.current.get(id);
    if (pending) clearTimeout(pending);
    timers.current.set(
      id,
      setTimeout(() => {
        timers.current.delete(id);
        setCommands((current) =>
          current.map((command) => {
            if (command.id !== id) return command;
            const result = validateCommand({ ...command, values });
            return {
              ...command,
              validationState: result.isValid ? "valid" : "invalid",
              validationError: result.error,
              metadata: result.metadata,
            };
          }),
        );
      }, 500),
    );
  };
}
