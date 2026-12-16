"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useState, type ReactNode } from "react";
import { Check, Minus } from "@razzui/ui/icons";
import { formatMoney, type BillingPeriod, type PricingFeatureGroup, type PricingFeatureValue, type PricingPlan } from "@razzui/ui/account/PricingPlans";
import { axyaPlanPrice } from "@/lib/axya/Plans";
import { cn } from "@razzui/ui/lib/utils";

/* Every row of every plan in one table. The plan names and their prices stay pinned at the top of the page's scroller while the rows pass under them, the groups (usage, files, tools, models, working together) each open with their own heading, the recommended plan's column is tinted from top to bottom, and a row lights under the pointer. The header's first cell holds the host's control (the billing switch) so it stays at hand while the rows pass; in a narrow container it holds the plan picker instead, and the table shows that one plan beside the labels. */

function Value({ value, featured }: { value: PricingFeatureValue | undefined; featured: boolean }): ReactNode {
  if (value === true)
    return (
      <>
        <Check aria-hidden="true" className={cn("mx-auto size-4", "text-foreground")} />
        <span className="sr-only">Included</span>
      </>
    );
  if (!value)
    return (
      <>
        <Minus aria-hidden="true" className="mx-auto size-3.5 text-[color-mix(in_oklch,var(--muted-foreground)_50%,transparent)]" />
        <span className="sr-only">Not included</span>
      </>
    );
  return <span className="tabular-nums">{value}</span>;
}

export function PricingCompare({ plans, groups, period, action, control }: { plans: readonly PricingPlan[]; groups: readonly PricingFeatureGroup[]; period: BillingPeriod; action?: (plan: PricingPlan) => ReactNode; control?: ReactNode }) {
  const featuredId = plans.find((plan) => plan.recommended)?.id;
  const [picked, setPicked] = useState(featuredId ?? plans[0]?.id ?? "");
  /* A plan column is hidden in a narrow container unless it is the one picked. */
  const column = (plan: PricingPlan) => cn(plan.id === featuredId && "bg-[color-mix(in_oklch,var(--foreground)_3.5%,transparent)]", plan.id !== picked && "@max-[640px]/compare:hidden");
  return (
    <div className="@container/compare w-full min-w-0">
      <table className="w-full table-fixed border-separate border-spacing-0 type-small">
        <caption className="sr-only">Every plan&apos;s features, {period === "annual" ? "billed yearly" : "billed monthly"}</caption>
        <colgroup>
          <col className="w-[34%] @max-[640px]/compare:w-[55%]" />
          {plans.map((plan) => (
            <col key={plan.id} className={cn(plan.id !== picked && "@max-[640px]/compare:hidden")} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="sticky top-0 z-10 border-b border-line bg-background px-0 pt-5 pb-4 text-start align-bottom font-normal">
              <span className="sr-only">Feature</span>
              {control && <span className="flex @max-[640px]/compare:hidden">{control}</span>}
              <span className="hidden @max-[640px]/compare:flex">
                <TabStrip label="Plan to compare" size="sm" value={picked} onChange={setPicked} items={tabItems(plans.map((plan) => ({ value: plan.id, label: plan.name })))} />
              </span>
            </th>
            {plans.map((plan) => {
              const price = axyaPlanPrice(plan, period);
              const featured = plan.id === featuredId;
              return (
                <th key={plan.id} scope="col" className={cn("sticky top-0 z-10 border-b border-line bg-background px-3 pt-5 pb-4 text-center align-bottom font-normal", plan.id !== picked && "@max-[640px]/compare:hidden")}>
                  <span className={cn("pointer-events-none absolute inset-0 -z-10", featured && "rounded-t-(--radius-card) bg-[color-mix(in_oklch,var(--foreground)_3.5%,transparent)]")} aria-hidden="true" />
                  <span className="flex flex-col items-center gap-1">
                    <span className="text-[15px] font-semibold leading-tight tracking-[-0.01em] text-foreground">{plan.name}</span>
                    <span className="type-tiny text-muted-foreground tabular-nums">{price > 0 ? `${formatMoney(price)} a month` : formatMoney(0)}</span>
                    {action && <span className="mt-2 flex w-full justify-center">{action(plan)}</span>}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        {groups.map((group) => (
          <tbody key={group.title}>
            <tr>
              <th scope="colgroup" className="px-0 pt-9 pb-3 text-start align-bottom text-[15px] font-semibold text-foreground">
                {group.title}
              </th>
              {plans.map((plan) => (
                <td key={plan.id} aria-hidden="true" className={column(plan)} />
              ))}
            </tr>
            {group.features.map((feature) => (
              <tr key={feature.label} className="[@media(hover:hover)]:[&:hover>*]:bg-[color-mix(in_oklch,var(--foreground)_3%,transparent)]">
                <th scope="row" className="border-t border-(--compare-rule) py-3 pe-4 text-start align-middle font-normal text-foreground [--compare-rule:color-mix(in_oklch,var(--line)_70%,transparent)]">
                  {feature.label}
                </th>
                {plans.map((plan) => (
                  <td key={plan.id} className={cn("border-t border-[color-mix(in_oklch,var(--line)_70%,transparent)] px-3 py-3 text-center align-middle text-muted-foreground", column(plan))}>
                    <Value value={feature.values[plan.id]} featured={plan.id === featuredId} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
        <tfoot>
          <tr>
            <td className="p-0" />
            {plans.map((plan) => (
              <td key={plan.id} aria-hidden="true" className={cn("h-4", column(plan), plan.id === featuredId && "rounded-b-(--radius-card)")} />
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
