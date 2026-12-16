"use client";

import { useState } from "react";
import { Badge, type BadgeTone } from "@razzui/ui/feedback/Badge";
import { ChipGroup } from "@razzui/ui/inputs/ChipGroup";
import { PageHeader } from "@/components/products/axya/site/PageHeader";
import { useReveal } from "@/components/site/Site";
import { axyaHistory, changeTags, type ChangeEntry, type ChangeTag, type ChangelogPeriod } from "@/data/changelog";

/* Axya's /changelog: the page header, with the tag chips (Added, Improved, Fixed, each in its own hue) across from the title, which narrow the list to one kind of change; then the entries, newest first, each a date in the hanging column, a title, and its changes as plain rows. Each entry has its own anchor. */

const tone: Record<ChangeTag, BadgeTone> = { added: "green", improved: "blue", fixed: "amber" };
const label: Record<ChangeTag, string> = { added: "Added", improved: "Improved", fixed: "Fixed" };

function Period({ period, entries }: { period: ChangelogPeriod; entries: readonly ChangeEntry[] }) {
  const ref = useReveal<HTMLLIElement>();
  return (
    <li ref={ref} id={period.id} className="grid scroll-mt-28 gap-x-12 gap-y-4 border-t border-line py-[clamp(32px,4.5cqi,56px)] @min-[760px]/log:grid-cols-[13rem_minmax(0,1fr)]">
      <a href={`#${period.id}`} className="self-start rounded-(--radius-inset) pt-1 type-small font-medium text-muted-foreground no-underline underline-offset-4 hover:text-foreground hover:underline">
        <time>{period.when}</time>
      </a>
      <div className="flex min-w-0 flex-col gap-6">
        <h2 className="m-0 text-[clamp(20px,2.2cqi,24px)] font-semibold leading-snug tracking-[-0.01em]">{period.title}</h2>
        <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
          {entries.map((entry) => (
            <li key={entry.text} className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-baseline gap-3">
              <Badge tone={tone[entry.tag]} className="justify-self-start">
                {label[entry.tag]}
              </Badge>
              <span className="type-base leading-[1.55]">{entry.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

export function AxyaChangelogPage() {
  const [chosen, setChosen] = useState<ChangeTag[]>([]);
  const keep = (entries: readonly ChangeEntry[]) => (chosen.length ? entries.filter((entry) => chosen.includes(entry.tag)) : entries);
  const periods = axyaHistory.map((period) => ({ period, entries: keep(period.entries) })).filter((entry) => entry.entries.length > 0);
  return (
    <>
      <PageHeader title="Changelog" stack lede="What is new in Axya, newest first." aside={<ChipGroup mode="multiple" label="Kinds of change" size="sm" value={chosen} onChange={setChosen} options={changeTags.map((entry) => ({ value: entry.tag, label: entry.label }))} />} />
      <div className="site-container @container/log pb-(--site-section)">
        <ol aria-label="Changes" className="m-0 flex list-none flex-col border-b border-line p-0">
          {periods.map(({ period, entries }) => (
            <Period key={period.id} period={period} entries={entries} />
          ))}
        </ol>
      </div>
    </>
  );
}
