"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "@razzui/ui/icons";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { ChipGroup } from "@razzui/ui/inputs/ChipGroup";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Input } from "@razzui/ui/inputs/Input";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import {
  constantCategories,
  filterConstants,
  formatConstantValue,
  type ConstantCategory,
} from "@/lib/eigennote/Constants";

/* Port of Eigennote's panels/ConstantsPanel.tsx, the body of the Scientific Constants drawer: a search field, the categories as a ChipGroup, and one row per constant that copies its value on click, its copy glyph turning into a check for a moment once the clipboard has it. */
export function ConstantsPanel() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ConstantCategory | "all">("all");
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const constants = filterConstants(query, category);
  /* The row's glyph turns into a check only once the clipboard has taken the value; a refusal leaves it as it was. */
  const copy = (id: string, value: number) => {
    void navigator.clipboard
      ?.writeText(String(value))
      .then(() => {
        setCopied(id);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(null), 1500);
      })
      .catch(() => {});
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-3 px-4 pb-3">
        <label className="relative block">
          <Search
            aria-hidden="true"
            className="muted pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2"
          />
          <Input
            type="search"
            aria-label="Search constants"
            placeholder="Search constants..."
            className="pl-9"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <ChipGroup
          label="Category"
          size="sm"
          options={constantCategories.map((entry) => ({ value: entry.id, label: entry.label }))}
          value={category}
          onChange={(next) => setCategory(next ?? "all")}
        />
      </div>
      <ScrollFade className="min-h-0 flex-1" surface="panel">
        {constants.length === 0 ? (
          <p className="muted px-4 py-8 type-small align-center">
            No constants match your search.
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5 px-2 pb-2">
            {constants.map((constant) => {
              const value = formatConstantValue(constant.value);
              const done = copied === constant.id;
              return (
                <li key={constant.id}>
                  {/* The row shows the constant; its Tooltip says a press copies the value. */}
                  <Tooltip content={`Copy ${value}`}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-2 py-1.5 align-left group/constant-row border-0 rounded-(--radius) bg-transparent text-foreground transition-[background-color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover"
                    data-copied={done || undefined}
                    onClick={() => copy(constant.id, constant.value)}
                  >
                    <span
                      className="flex size-8 shrink-0 items-center justify-center type-small rounded-(--radius-inset) bg-surface text-foreground [font-family:'Cambria_Math','STIX_Two_Math',Georgia,serif]"
                      aria-hidden="true"
                    >
                      {constant.symbol}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <Clamp className="type-small">{constant.name}</Clamp>
                      <Clamp className="muted font-mono type-tiny tabular-nums">
                        {value}
                        {constant.unit && ` ${constant.unit}`}
                      </Clamp>
                    </span>
                    <span
                      className="flex size-6 shrink-0 items-center justify-center text-muted-foreground opacity-0 transition-[opacity,color] duration-(--motion-control-duration) ease-[ease] group-hover/constant-row:opacity-100 group-focus-visible/constant-row:opacity-100 group-data-copied/constant-row:opacity-100 group-data-copied/constant-row:text-success [@media(hover:_none)]:opacity-100"
                      aria-hidden="true"
                    >
                      <AnimatedIcon name="copy" active={done} className="size-3.5" />
                    </span>
                    <span className="sr-only">
                      {done ? "Copied" : "Copy value"}
                    </span>
                  </button>
                  </Tooltip>
                </li>
              );
            })}
          </ul>
        )}
      </ScrollFade>
      <p className="muted shrink-0 px-4 py-2 type-micro align-center border-t border-t-line">
        Click a constant to copy its value
      </p>
    </div>
  );
}
