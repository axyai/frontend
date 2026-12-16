"use client";

import { useId, useState, type ReactNode } from "react";
import { ArrowUpDown, ChevronDown, X } from "@razzui/ui/icons";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { Button } from "@razzui/ui/buttons/Button";
import { ChipGroup } from "@razzui/ui/inputs/ChipGroup";
import { Drawer } from "@razzui/ui/overlays/Drawer";
import { Menu, type MenuSection } from "@razzui/ui/overlays/Menu";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { SearchField } from "@razzui/ui/navigation/SearchResults";
import { Select, selectChevron } from "@razzui/ui/pickers/Select";
import { cn } from "@razzui/ui/lib/utils";

/* The one filter bar for every catalog and list (courses, problems, posts, books): a search, the filters, a sort, and the host's own trailing controls (a grid or list switch), laid out from its own width, never the window's.

   <FilterBar label="Filter courses" search={...} filters={[subject, level]} sort={sort} results={shown.length} onClear={reset} trailing={layoutSwitch} />

A filter is single (one choice, with an `any` choice that means no filter: All subjects) or `multiple` (any number of choices, none meaning no filter). Wide (720px of bar and up): the search, then each single filter as a fitted Select and each multiple one as a fitted trigger with its count opening a menu of checkable rows that stays open while choices are toggled (or the host's own `menu`, such as a flyout that searches a long list), the sort as a fitted Select like the filters with its word ("Sort") inside the trigger, then the host's `actions` (Select, Archived, Labels), and only the `trailing` layout controls (a grid or list switch) at the row's far end. Nothing stretches: a trigger is as wide as its longest choice, a menu as wide as its rows. An active filter is tinted in the accent. Narrow: the search takes the first line; under it one Filters button (with how many choices are set) and the sort. The button opens a bottom sheet of the same filters as chip groups with their counts (or the host's own `sheet` content), applied as pressed, with Clear and Show N results at its foot. Under either, every set choice is a removable chip, followed by Clear all, so what narrows the list is always in view and one press from undone. A choice may carry a `tone` (a difficulty's success, warning, or danger), shown as a dot in menus and on its chip. */

export type FilterTone = "accent" | "success" | "warning" | "danger";
export type FilterChoice = { value: string; label: string; count?: number; tone?: FilterTone };

type FilterCommon = { id: string; label: string; options: FilterChoice[] };
export type SingleFilter = FilterCommon & {
  multiple?: false;
  value: string;
  /* The choice that means no filter. */
  any: string;
  onChange: (value: string) => void;
};
export type MultipleFilter = FilterCommon & {
  multiple: true;
  values: string[];
  onToggle: (value: string) => void;
  /* The wide layout's menu, in place of one checkable row per option. */
  menu?: MenuSection[];
  /* The sheet's content for this filter, in place of a chip group. */
  sheet?: ReactNode;
};
export type FilterField = SingleFilter | MultipleFilter;
export type FilterSort = { label?: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void };

export type FilterBarProps = {
  /* Names the bar's region. */
  label: string;
  search?: { value: string; onChange: (value: string) => void; label: string; placeholder?: string };
  /* A control that belongs to the search, right beside its field at every width (a Search button for a search that runs on submit). */
  afterSearch?: ReactNode;
  filters?: FilterField[];
  sort?: FilterSort;
  /* The list's own controls that act on its rows (Select, Archived, Labels): right after the filters and the sort. */
  actions?: ReactNode;
  /* Controls at the row's far end: only how the list is laid out (a grid or list switch). */
  trailing?: ReactNode;
  /* How many results the filters leave, for the sheet's Show button. */
  results?: number;
  /* Clears the search and every filter; without it, each is reset one by one. */
  onClear?: () => void;
  /* The bar's own words, for a page in another language; each falls back to the English below. `{count}` is replaced by the number. */
  words?: Partial<FilterBarWords>;
  className?: string;
};

/* Every word the bar writes itself. */
export type FilterBarWords = { filters: string; filtersSet: string; sort: string; search: string; activeFilters: string; clearAll: string; clear: string; showResults: string; showOne: string; showMany: string };
const englishWords: FilterBarWords = { filters: "Filters", filtersSet: "Filters, {count} set", sort: "Sort", search: "Search", activeFilters: "Active filters", clearAll: "Clear all", clear: "Clear", showResults: "Show results", showOne: "Show 1 result", showMany: "Show {count} results" };
const counted = (text: string, count: number) => text.replace("{count}", String(count));

const setCount = (field: FilterField) => (field.multiple ? field.values.length : field.value !== field.any ? 1 : 0);
const labelOf = (field: FilterField, value: string) => field.options.find((option) => option.value === value)?.label ?? value;
const toneOf = (field: FilterField, value: string) => field.options.find((option) => option.value === value)?.tone;
const dot = (tone?: FilterTone) => (tone ? <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-muted-foreground data-[tone=accent]:bg-accent data-[tone=success]:bg-success data-[tone=warning]:bg-warning data-[tone=danger]:bg-danger" data-tone={tone} /> : undefined);

/* A multiple filter's wide trigger: the filter's name, the count once something is chosen, and the chevron. A plain element, so the menu's trigger slot can hand it its props and ref. */
function multipleTrigger(field: MultipleFilter) {
  const count = field.values.length;
  return (
    <button
      type="button"
      data-control="select"
      className={cn("control select-trigger hidden h-(--control-height) w-auto shrink-0 items-center gap-2 px-3 @min-[720px]/filter-bar:flex", count > 0 && "[--field-rest:color-mix(in_oklch,var(--accent)_55%,var(--line))] not-[:is([data-edge=gradient],[data-control-edge=gradient]_:not([data-edge]))]:bg-[color-mix(in_oklch,var(--accent)_9%,var(--surface))]!")}
      aria-label={count ? `${field.label}, ${count} chosen` : field.label}
    >
      <span>{field.label}</span>
      {count > 0 && <span className="tabular-nums min-w-4.5 px-[5px] rounded-full bg-accent text-background type-micro font-semibold leading-[18px] align-center">{count}</span>}
      <ChevronDown aria-hidden="true" className={selectChevron} />
    </button>
  );
}

export function FilterBar({ label, search, afterSearch, filters = [], sort, actions, trailing, results, onClear, words: ownWords, className }: FilterBarProps) {
  const words = { ...englishWords, ...ownWords };
  const id = useId();
  const [sheet, setSheet] = useState(false);
  const set = filters.reduce((sum, field) => sum + setCount(field), 0);
  const searching = Boolean(search?.value.trim());
  const resetFilters = () => {
    for (const field of filters) {
      if (field.multiple) field.values.forEach((value) => field.onToggle(value));
      else if (field.value !== field.any) field.onChange(field.any);
    }
  };
  const clear = () => {
    if (onClear) onClear();
    else {
      resetFilters();
      search?.onChange("");
    }
  };
  type Chip = { key: string; field: FilterField; value: string; remove: () => void };
  const chips = filters.flatMap((field): Chip[] =>
    field.multiple
      ? field.values.map((value) => ({ key: `${field.id}:${value}`, field, value, remove: () => field.onToggle(value) }))
      : field.value !== field.any
        ? [{ key: field.id, field, value: field.value, remove: () => field.onChange(field.any) }]
        : [],
  );

  return (
    <section aria-label={label} className={cn("@container/filter-bar flex w-full min-w-0 flex-col gap-2", className)}>
      <div className="flex flex-wrap items-center gap-2">
        {search && (
          <span className="flex w-full min-w-0 items-center gap-2 @min-[720px]/filter-bar:w-auto">
            <SearchField
              className="min-w-0 flex-1 @min-[720px]/filter-bar:w-56 @min-[720px]/filter-bar:flex-none @min-[960px]/filter-bar:w-64"
              label={search.label}
              placeholder={search.placeholder}
              value={search.value}
              onChange={search.onChange}
            />
            {afterSearch}
          </span>
        )}
        {filters.map((field) =>
          field.multiple ? (
            <Menu
              key={field.id}
              label={field.label}
              align="start"
              trigger={multipleTrigger(field)}
              sections={
                field.menu ?? [
                  {
                    id: field.id,
                    items: field.options.map((option) => ({
                      id: option.value,
                      label: option.label,
                      icon: dot(option.tone),
                      checked: field.values.includes(option.value),
                      keepOpen: true,
                      onSelect: () => field.onToggle(option.value),
                    })),
                  },
                ]
              }
            />
          ) : (
            <Select
              key={field.id}
              fit="value"
              aria-label={field.label}
              className={cn("hidden @min-[720px]/filter-bar:flex", field.value !== field.any && "[&.control]:[--field-rest:color-mix(in_oklch,var(--accent)_55%,var(--line))] [&.control]:not-[.control:is([data-edge=gradient],[data-control-edge=gradient]_:not([data-edge]))]:bg-[color-mix(in_oklch,var(--accent)_9%,var(--surface))]!")}
              value={field.value}
              onValueChange={field.onChange}
              options={field.options.map((option) => ({ value: option.value, label: option.label, icon: dot(option.tone) }))}
            />
          ),
        )}
        {filters.length > 0 && (
          <Button className="@min-[720px]/filter-bar:hidden" aria-haspopup="dialog" aria-expanded={sheet} aria-label={set ? counted(words.filtersSet, set) : words.filters} onClick={() => setSheet(true)}>
            <AnimatedIcon name="filter" />
            {words.filters}
            {set > 0 && <span className="tabular-nums min-w-4.5 px-[5px] rounded-full bg-accent text-background type-micro font-semibold leading-[18px] align-center">{set}</span>}
          </Button>
        )}
        {/* The sort is a dropdown like the filters, its word inside the trigger. */}
        {sort && <Select fit="value" prefix={<ArrowUpDown aria-hidden="true" className="size-4" />} aria-label={sort.label ?? words.sort} value={sort.value} onValueChange={sort.onChange} options={sort.options} />}
        {actions && <span className="flex items-center gap-2">{actions}</span>}
        {trailing && <span className="ms-auto flex items-center gap-2">{trailing}</span>}
      </div>

      {(chips.length > 0 || searching) && (
        <ul className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0" aria-label={words.activeFilters}>
          {searching && search && (
            <li>
              <button type="button" className="inline-flex items-center gap-1.5 h-6.5 ps-2.5 pe-[7px] border border-line rounded-full bg-surface text-foreground type-tiny cursor-pointer transition-[background-color,border-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:border-[color-mix(in_oklch,var(--line),var(--foreground)_30%)] hover:bg-surface-hover [&_svg]:text-muted-foreground" onClick={() => search.onChange("")} aria-label={`Clear search for ${search.value.trim()}`}>
                <span className="muted">{words.search}</span>
                <span className="font-medium">{search.value.trim()}</span>
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          )}
          {chips.map((chip) => (
            <li key={chip.key}>
              <button type="button" className="inline-flex items-center gap-1.5 h-6.5 ps-2.5 pe-[7px] border border-line rounded-full bg-surface text-foreground type-tiny cursor-pointer transition-[background-color,border-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:border-[color-mix(in_oklch,var(--line),var(--foreground)_30%)] hover:bg-surface-hover [&_svg]:text-muted-foreground" onClick={chip.remove} aria-label={`Remove ${chip.field.label}: ${labelOf(chip.field, chip.value)}`}>
                {dot(toneOf(chip.field, chip.value))}
                <span className="muted">{chip.field.label}</span>
                <span className="font-medium">{labelOf(chip.field, chip.value)}</span>
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          ))}
          <li>
            <Button variant="quiet" className="h-6.5" onClick={clear}>
              {words.clearAll}
            </Button>
          </li>
        </ul>
      )}

      {filters.length > 0 && (
        <Drawer
          open={sheet}
          onClose={() => setSheet(false)}
          title={words.filters}
          height="auto"
          footer={
            <div className="flex w-full items-center gap-2">
              <Button variant="quiet" disabled={set === 0} onClick={resetFilters}>
                {words.clear}
              </Button>
              <Button variant="primary" className="flex-1" onClick={() => setSheet(false)}>
                {results === undefined ? words.showResults : results === 1 ? words.showOne : counted(words.showMany, results)}
              </Button>
            </div>
          }
        >
          <ScrollFade className="min-h-0 flex-1" innerClassName="flex flex-col gap-5 px-5 pb-4 pt-1">
            {filters.map((field) => (
              <div key={field.id} className="flex flex-col gap-2">
                <span id={`${id}-${field.id}`} className="type-small font-medium">
                  {field.label}
                </span>
                {field.multiple ? (
                  (field.sheet ?? (
                    <ChipGroup
                      mode="multiple"
                      aria-labelledby={`${id}-${field.id}`}
                      value={field.values}
                      onChange={(next) => {
                        const changed = field.options.find((option) => next.includes(option.value) !== field.values.includes(option.value));
                        if (changed) field.onToggle(changed.value);
                      }}
                      options={field.options.map((option) => ({ value: option.value, label: option.label, count: option.count, icon: dot(option.tone) }))}
                    />
                  ))
                ) : (
                  <ChipGroup
                    aria-labelledby={`${id}-${field.id}`}
                    value={field.value}
                    onChange={(value) => field.onChange(value ?? field.any)}
                    options={field.options.map((option) => ({ value: option.value, label: option.label, count: option.count, icon: dot(option.tone) }))}
                  />
                )}
              </div>
            ))}
          </ScrollFade>
        </Drawer>
      )}
    </section>
  );
}
