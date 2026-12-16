"use client";

import { useEffect, useState } from "react";
import { BookOpen, Globe, SearchX, Telescope } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Menu, type MenuSection } from "@razzui/ui/overlays/Menu";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { researchOptions, type ResearchOptions } from "@/lib/axya/research/ResearchApi";
import { chooseSearch, useSearchChoice, type SearchChoice } from "@/lib/axya/research/SearchChoice";

/* The composer's Search control: a quiet icon while off, like the paperclip beside it, and the word for what it does when on (Papers, Web, Papers and web, Deep research), tinted like the composer's other modes, opening a small menu. Off answers from the chat alone; Papers searches the open scholarly indexes, Web searches the web, and both search both, before every answer, which then cites what it read. Deep research turns the next question into a research plan that waits for approval. Remembered per chat (lib/axya/research/SearchChoice.ts). */

/* The composer's mode plate (ChatPanel's composerMode), keyed on data-on because this button opens a menu rather than toggling. */
const modeClass =
  "inline-flex h-(--control-height) max-w-56 shrink-0 items-center px-2.5 type-small whitespace-nowrap @max-[480px]/chat:w-(--control-height) @max-[480px]/chat:justify-center @max-[480px]/chat:px-0 border border-transparent rounded-(--radius) bg-transparent text-muted-foreground transition-[background-color,border-color,color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover hover:text-foreground data-[state=open]:bg-surface-hover data-[state=open]:text-foreground data-on:border-[color-mix(in_oklch,var(--hue-blue)_40%,transparent)] data-on:bg-[color-mix(in_oklch,var(--hue-blue)_14%,transparent)] data-on:text-(--hue-blue) data-on:hover:bg-[color-mix(in_oklch,var(--hue-blue)_20%,transparent)] data-research:border-[color-mix(in_oklch,var(--hue-purple)_40%,transparent)] data-research:bg-[color-mix(in_oklch,var(--hue-purple)_14%,transparent)] data-research:text-(--hue-purple) data-research:hover:bg-[color-mix(in_oklch,var(--hue-purple)_20%,transparent)]";

/* Short enough that the composer's row never wraps at phone width; the menu names each in full. */
const LABELS: Record<SearchChoice, string> = { auto: "Auto", off: "Search off", papers: "Papers", web: "Web", both: "Papers, web", research: "Research" };


/* The person's research options, read once per page. */
let optionsRead: Promise<ResearchOptions | null> | null = null;
export function useResearchOptions(): ResearchOptions | null {
  const [options, setOptions] = useState<ResearchOptions | null>(null);
  useEffect(() => {
    optionsRead ??= researchOptions().catch(() => {
      optionsRead = null;
      return null;
    });
    let live = true;
    void optionsRead.then((value) => live && setOptions(value));
    return () => {
      live = false;
    };
  }, []);
  return options;
}

export function SearchControl({ chatId }: { chatId: string | null }) {
  const choice = useSearchChoice(chatId);
  const options = useResearchOptions();
  const web = options?.web;
  const webOff = web ? !web.available : false;
  const pick = (next: SearchChoice) => () => chooseSearch(chatId, next);
  const sections: MenuSection[] = [
    {
      id: "search",
      items: [
        { id: "auto", label: "Auto", description: "Searches papers or the web when a question needs them", checked: choice === "auto", onSelect: pick("auto") },
        { id: "papers", label: "Papers only", description: "arXiv, OpenAlex, Crossref, and more, every question", checked: choice === "papers", onSelect: pick("papers") },
        { id: "web", label: "Web only", description: webOff ? "Not set up on this server" : web?.development ? "Development source" : web?.name ?? undefined, checked: choice === "web", disabled: webOff, onSelect: pick("web") },
        { id: "both", label: "Papers and web", description: "Both, every question", checked: choice === "both", disabled: webOff, onSelect: pick("both") },
        { id: "off", label: "Off", description: "Answers from what the model knows", checked: choice === "off", onSelect: pick("off") },
      ],
    },
    { id: "research", items: [{ id: "research", label: "Deep research", description: "A plan to approve, then a cited report", checked: choice === "research", onSelect: pick("research") }] },
  ];
  const Icon = choice === "research" ? Telescope : choice === "papers" ? BookOpen : Globe;
  /* On Auto (the default) or Off it is a quiet icon like the paperclip beside it (Off struck through); narrowed by hand, it is the word for what it does, tinted, with no icon. */
  const trigger =
    choice === "auto" || choice === "off" ? (
      <Button icon variant="quiet" aria-label={choice === "auto" ? "Search: Auto, searches when a question needs it" : "Search: off"}>
        {choice === "auto" ? <Globe /> : <SearchX />}
      </Button>
    ) : (
      <button type="button" className={modeClass} data-on={choice !== "research" || undefined} data-research={choice === "research" || undefined} aria-label={`Search before answering: ${LABELS[choice]}`}>
        {/* A narrow chat keeps the composer on one row: the tinted icon stands for the word. */}
        <span className="@max-[480px]/chat:hidden">{LABELS[choice]}</span>
        <Icon className="hidden size-4 @max-[480px]/chat:block" aria-hidden="true" />
      </button>
    );
  return (
    <Tooltip content={choice === "auto" ? "Search: Auto, the model searches when a question needs it" : choice === "off" ? "Search: off" : "Search before answering"} labels>
      <Menu label="Search" align="start" side="top" className="menu-content flex flex-col gap-0.5 z-100 w-72 p-(--pad-popover)" sections={sections} trigger={trigger} />
    </Tooltip>
  );
}
