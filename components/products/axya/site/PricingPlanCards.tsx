"use client";

import type { ReactNode } from "react";
import { Check } from "@razzui/ui/icons";
import { annualSaving, formatMoney, type BillingPeriod, type PricingPlan } from "@razzui/ui/account/PricingPlans";
import { Badge } from "@razzui/ui/feedback/Badge";
import { Segmented } from "@razzui/ui/inputs/Segmented";
import { SlotText } from "@razzui/ui/motion/SlotText";
import { axyaPlanPrice, axyaPricing, axyaYearlyCharge } from "@/lib/axya/Plans";
import { cn } from "@razzui/ui/lib/utils";

/* Axya's plan cards for the site, the pricing page's and the students page's, drawn in the account plans' own language at the site's size: quiet tinted wells, the recommended plan the one raised and lit card with the primary action and the Recommended badge, the Monthly or Annual switch naming the saving in its Annual pill, and a yearly price shown after the struck regular charge. Each card is a bordered card, the recommended one raised and lit; its rows (name with the badge, line, price, billing, a full-width action, then one list: the messages and the upload the server counts, then what the plan adds over the one below, and on Free what every plan does) sit level across the row through a subgrid, whatever the copy. Audio and video stay in the comparison, as rows. `student` shows half of each price after the regular one, struck. */

/* The Monthly or Annual switch, its Annual pill naming the saving the yearly prices give (the same share for a student, since both halve). */
export function PricingPeriodSwitch({ plans, value, onChange, className }: { plans: readonly PricingPlan[]; value: BillingPeriod; onChange: (period: BillingPeriod) => void; className?: string }) {
  const savings = plans.map(annualSaving).filter((saving) => saving > 0);
  const best = savings.length ? Math.max(...savings) : 0;
  const save = best ? (savings.every((saving) => saving === best) ? `Save ${best}%` : `Save up to ${best}%`) : null;
  return (
    <Segmented
      label="Billing period"
      value={value}
      onChange={onChange}
      className={className}
      options={[
        { value: "monthly", label: "Monthly" },
        {
          value: "annual",
          label: save ? (
            <>
              {"Annual "}
              <span className="font-semibold text-success">{save}</span>
            </>
          ) : (
            "Annual"
          ),
        },
      ]}
    />
  );
}

/* The line under a price: how it is charged. On yearly billing the regular yearly charge is struck before the one paid; a student's card shows its struck regular price in the price row instead, so this line stays plain. */
function BillingLine({ plan, period, student }: { plan: PricingPlan; period: BillingPeriod; student: boolean }) {
  if (plan.monthly <= 0) return <>No card needed</>;
  if (period === "monthly") return <>Billed monthly</>;
  const yearly = axyaYearlyCharge(plan, student);
  const regular = plan.monthly * 12 * (student ? 0.5 : 1);
  return (
    <>
      {!student && yearly < regular && (
        <>
          <s className="decoration-[color-mix(in_oklch,var(--muted-foreground)_70%,transparent)]">
            <span className="sr-only">Regular price </span>
            {formatMoney(regular)}
          </s>{" "}
        </>
      )}
      {formatMoney(yearly)} billed yearly
    </>
  );
}

/* What the Free card lists where a paid card lists what it adds: what every plan does. */
const everyPlan = ["Answers that cite your papers", "PDF reading with highlights", "Paper search and a library"];

const lit =
  "[--lit-key:var(--control-highlight)] [--plan-raised:color-mix(in_oklch,var(--surface)_85%,var(--panel))] [--lit-rim-surface:color-mix(in_oklch,var(--plan-raised),white_calc(var(--light-rim)*6%))] bg-(--plan-raised) bg-[linear-gradient(var(--lit-direction),color-mix(in_oklch,var(--foreground)_4%,var(--plan-raised)),var(--plan-raised)_50%,var(--lit-rim-surface))] shadow-[var(--lit-raised),var(--lit-drop-hover),calc(var(--light-x)*18)_calc(var(--light-y)*18)_40px_-20px_var(--control-shadow)]";

export function PricingPlanCards({
  plans,
  period,
  student = false,
  action,
  label = "Plans",
  className,
}: {
  plans: readonly PricingPlan[];
  period: BillingPeriod;
  /* Show a verified student's price, half of each, after the regular one struck. */
  student?: boolean;
  /* The card's action, in the row every card keeps level. */
  action: (plan: PricingPlan, featured: boolean) => ReactNode;
  label?: string;
  className?: string;
}) {
  const count = plans.length;
  return (
    <div className={cn("@container/plans w-full min-w-0", className)}>
      <ul aria-label={label} className={cn("m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-3 p-0", count === 4 && "@min-[600px]/plans:grid-cols-2 @min-[1000px]/plans:grid-cols-4", count === 3 && "@min-[720px]/plans:grid-cols-3", count === 2 && "@min-[600px]/plans:grid-cols-2")}>
        {plans.map((plan) => {
          const featured = !!plan.recommended;
          const price = axyaPlanPrice(plan, period, student);
          const regular = axyaPlanPrice(plan, period);
          const paid = plan.monthly > 0;
          const parent = plan.inherits ? axyaPricing.plans.find((entry) => entry.id === plan.inherits)?.name : undefined;
          const nameId = `plan-${label.replace(/\W+/g, "-").toLowerCase()}-${plan.id}`;
          return (
            <li key={plan.id} aria-labelledby={nameId} className={cn("grid min-w-0 [grid-row:span_6] grid-cols-[minmax(0,1fr)] grid-rows-subgrid gap-y-0 rounded-(--radius-surface) border border-line bg-card p-6 [&>*]:min-w-0", featured && lit)} data-featured={featured || undefined}>
              <div className="row-1 flex min-h-6 items-center justify-between gap-3">
                <h3 id={nameId} className="m-0 text-[19px] font-semibold leading-tight tracking-[-0.01em]">
                  {plan.name}
                </h3>
                {featured && <Badge>Recommended</Badge>}
              </div>
              <p className="row-2 m-0 mt-1.5 text-muted-foreground">{plan.tagline}</p>
              <p className="row-3 m-0 mt-8 flex flex-wrap items-baseline gap-x-2">
                {student && paid && (
                  <s className="text-[20px] leading-none font-medium tracking-[-0.02em] text-muted-foreground tabular-nums decoration-[color-mix(in_oklch,var(--muted-foreground)_70%,transparent)]">
                    <span className="sr-only">Regular price </span>
                    {formatMoney(regular)}
                  </s>
                )}
                {student && paid && <span className="sr-only">, student price </span>}
                <SlotText text={formatMoney(price)} anchor="end" skipUnchanged direction={period === "annual" ? "down" : "up"} className="text-[40px] font-semibold leading-none tracking-[-0.035em] tabular-nums" />
                <span className="text-muted-foreground">{paid ? "a month" : "forever"}</span>
              </p>
              <p className="row-4 m-0 mt-2 min-h-5 type-small text-muted-foreground tabular-nums">
                <BillingLine plan={plan} period={period} student={student} />
              </p>
              <div className="row-5 mt-6">{action(plan, featured)}</div>
              <div className="row-6 mt-6 border-t border-line pt-6">
                <p className="m-0 mb-3.5 font-medium">{parent ? `Everything in ${parent}, plus` : "Included"}</p>
                <ul className="m-0 flex list-none flex-col gap-3 p-0">
                  {[...(plan.highlights ?? []), ...(parent ? [] : everyPlan)].map((line) => (
                    <li key={line} className="flex items-start gap-2.5 leading-[1.45]">
                      <Check className="mt-[3px] size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0">{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
