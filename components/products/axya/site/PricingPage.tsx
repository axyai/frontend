"use client";

import { useState } from "react";
import type { BillingPeriod, PricingPlan } from "@razzui/ui/account/PricingPlans";
import { ClosingCall } from "@/components/products/axya/site/ClosingCall";
import { usePageSignedIn } from "@/components/products/axya/site/PageHeader";
import { PricingCompare } from "@/components/products/axya/site/PricingCompare";
import { PricingPeriodSwitch, PricingPlanCards } from "@/components/products/axya/site/PricingPlanCards";
import { Button } from "@razzui/ui/buttons/Button";
import { SiteAction, SiteFaq, SitePageHeader, SiteSection, type SiteQuestion } from "@/components/site/Site";
import { axyaPricing } from "@/lib/axya/Plans";
import { axyaPages } from "@/lib/axya/Site";
import { useBillingActive } from "@/lib/api/billing";
import { entryHref } from "@/lib/navigation";

/* Axya's /pricing. The header, centered, says the offer in a line; under it the billing switch, centered, which every price on the page follows, and the four plans as cards, Pro recommended; then Enterprise as one row (Custom, Contact us) and one sentence on answering with your own key. Then every row of every plan in one table whose plan names stay pinned while it scrolls, the questions with short answers, and the closing call. A plan's button opens sign-up, or Billing in Settings for a visitor who is signed in; nothing on this page charges. */

const questions: SiteQuestion[] = [
  { id: "card", question: "Do I need a card to start?", answer: "No. Free needs only an email address." },
  { id: "limit", question: "What happens when I reach a limit?", answer: "Your question stays where you typed it, and Axya tells you when the limit resets and which plan raises it." },
  { id: "reset", question: "When do the monthly counts reset?", answer: "On the first of each month, at midnight UTC." },
  { id: "own-key", question: "What does answering on my own key mean?", answer: "You add an API key from a model provider in Settings. Answers on it are billed by that provider and never count against your plan." },
  { id: "yearly", question: "How does yearly billing work?", answer: "You pay for the year at once, at a lower price per month than monthly billing." },
  { id: "stripe", question: "Who handles payments?", answer: "Stripe. Your card details go to Stripe and never reach Axya's servers." },
  { id: "failed", question: "What happens if a payment fails?", answer: "Your account uses Free's limits until a payment goes through. Nothing you made is deleted." },
  { id: "cancel", question: "How do I change or cancel my plan?", answer: "In Settings, under Billing. If you cancel, your plan runs to the end of the period you paid for." },
  { id: "groups", question: "Can a department or a lab pay together?", answer: "Yes, on Enterprise. Tell us what your group needs from the contact page." },
];

/* Where a plan's button leads: sign-up for a visitor, Billing in Settings for someone signed in, where the plan is chosen and paid. */
function usePlanHref() {
  const signedIn = usePageSignedIn();
  return { signedIn, href: signedIn ? entryHref("axya-settings", "billing") : entryHref("sign-up") };
}

export function AxyaPricingPage() {
  const [period, setPeriod] = useState<BillingPeriod>("annual");
  const { signedIn, href } = usePlanHref();
  const { plans, groups, contact } = axyaPricing;
  /* While paid plans are paused (BILLING_PLANS_ACTIVE), a paid plan says so instead of leading to sign-up or Billing; Free still starts. */
  const paused = useBillingActive() === false;
  const planAction = (plan: PricingPlan, featured: boolean) =>
    paused && plan.monthly > 0 ? (
      <Button disabled className="h-11 min-h-11 w-full px-5 type-large">
        Coming soon
      </Button>
    ) : (
      <SiteAction size="lg" href={href} variant={featured ? "primary" : "raised"} className="w-full">
        {signedIn ? `Choose ${plan.name}` : plan.cta}
      </SiteAction>
    );

  return (
    <>
      <SitePageHeader title="Plans and pricing" lede="Start free and upgrade when your research needs more." />

      <section aria-label="Plans" className="site-container flex flex-col gap-3">
        <PricingPeriodSwitch plans={plans} value={period} onChange={setPeriod} className="mb-5 self-center" />
        <PricingPlanCards plans={plans} period={period} action={planAction} />
        {contact && (
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-(--radius-surface) border border-line px-6 py-5">
            <div className="flex min-w-0 flex-1 basis-[420px] flex-col gap-1">
              <h3 className="m-0 flex flex-wrap items-baseline gap-x-2.5 text-[19px] font-semibold leading-tight tracking-[-0.01em]">
                {contact.name}
                <span className="type-small font-medium text-muted-foreground">Custom</span>
              </h3>
              <p className="site-small m-0">{contact.description}</p>
            </div>
            <SiteAction size="lg" variant="raised" href={axyaPages.contact.path}>
              {contact.cta}
            </SiteAction>
          </div>
        )}
        <p className="site-small mt-3! self-center text-center">On every plan, answers on your own provider key never count against your messages.</p>
      </section>

      <SiteSection id="compare" title="Compare plans" className="scroll-mt-28">
        <PricingCompare plans={plans} groups={groups} period={period} />
      </SiteSection>

      <SiteFaq title="Frequently asked questions" questions={questions} />
      <ClosingCall secondary={{ label: "See every feature", href: axyaPages.features.path }} />
    </>
  );
}
