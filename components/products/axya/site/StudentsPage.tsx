"use client";

import { useState } from "react";
import { CalendarClock, CreditCard, ShieldCheck, UserPlus } from "@razzui/ui/icons";
import type { BillingPeriod } from "@razzui/ui/account/PricingPlans";
import { formatMoney } from "@razzui/ui/account/PricingPlans";
import { PageFeature } from "@/components/products/axya/site/PageFeature";
import { PageHeader } from "@/components/products/axya/site/PageHeader";
import { PricingPeriodSwitch, PricingPlanCards } from "@/components/products/axya/site/PricingPlanCards";
import { StudentsCitedDemo, StudentsProofDemo, StudentsReadingDemo, StudentsThesisDemo } from "@/components/products/axya/site/StudentsDemos";
import { SiteAction, SiteCta, SiteFaq, SitePath, SiteSection, type SitePathStep, type SiteQuestion } from "@/components/site/Site";
import { axyaPlanPrice, axyaPricing } from "@/lib/axya/Plans";
import { entryHref } from "@/lib/navigation";
import { signInHref } from "@/lib/account/redirect";

/* Axya's /students: the same Pro, Max, and Ultra plans at half price for verified students, how verification goes, and four kinds of student work shown with working pieces of the product. Reached from the footer only; it is not advertised in the header or on the pricing page. */

const paid = axyaPricing.plans.filter((plan) => plan.monthly > 0);
/* Signing up from here lands on Settings, Billing, where Verify is. */
const verifyHref = signInHref(entryHref("axya-settings", "billing"), "/signup");
const pro = paid.find((plan) => plan.id === "pro") ?? paid[0];

const steps: SitePathStep[] = [
  { id: "account", icon: <UserPlus />, title: "Make an account", body: "Sign up with your email address. The Free plan is yours from the start." },
  { id: "verify", icon: <ShieldCheck />, title: "Verify that you study", body: "An independent verification service confirms that you are a student. Axya does not see your documents." },
  { id: "checkout", icon: <CreditCard />, title: "Pay half at checkout", body: "Choose Pro, Max, or Ultra, monthly or yearly. The student price applies when you pay." },
  { id: "yearly", icon: <CalendarClock />, title: "Confirm it each year", body: "Your student status is checked again once a year." },
];

const questions: SiteQuestion[] = [
  { id: "who", question: "Who counts as a student?", answer: "Anyone enrolled at a college or university, at any level and in any field." },
  { id: "service", question: "Who checks that I am a student?", answer: "An independent student-verification service confirms your enrolment, so Axya never sees your documents." },
  { id: "time", question: "How long does verification take?", answer: "Usually a minute or two. If your school is not recognised automatically, you upload proof of enrolment to the verification service." },
  { id: "periods", question: "Is it half price on yearly billing too?", answer: "Yes. A verified student pays half of the plan's price, billed monthly or yearly." },
  { id: "graduate", question: "What happens when I graduate?", answer: "Your status is confirmed once a year. After you graduate, your plan continues at the regular price from its next renewal, and you can change or cancel it at any time." },
  { id: "free", question: "Can I start before I verify?", answer: "Yes. The Free plan is yours from the moment you sign up. Verify whenever you are ready to subscribe." },
];

export function AxyaStudentsPage() {
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  return (
    <>
      <PageHeader
        title="Half price for students"
        stack
        lede="Pro, Max, and Ultra at half price while you study."
        actions={
          <>
            <SiteAction size="lg" href={verifyHref}>Start free</SiteAction>
            <SiteAction size="lg" variant="raised" href={entryHref("axya-pricing")}>
              Compare all plans
            </SiteAction>
          </>
        }
      />

      <SiteSection id="prices" className="pt-[clamp(32px,5cqi,64px)]" title="The same plans at half the price" lede="Every limit and feature is the plan's own. A verified student pays half, and Free stays free for everyone." aside={<PricingPeriodSwitch plans={paid} value={period} onChange={setPeriod} />}>
        <PricingPlanCards plans={paid} period={period} student label="Student plans" action={() => (
            <SiteAction variant="raised" href={verifyHref} className="w-full">
              Verify and subscribe
            </SiteAction>
          )} />
      </SiteSection>

      <SiteSection id="verification" title="Verified in minutes">
        <SitePath steps={steps} label="How verification works" />
      </SiteSection>

      <SiteSection id="for-your-work" title="Where Axya helps">
        <div className="flex flex-col gap-[clamp(72px,9cqi,128px)]">
          <PageFeature
            id="seminar"
            title="Read a paper for a seminar"
            layout="start"
            body={<p>Open the paper beside the chat, mark what matters in color, and leave yourself a comment to settle before you present. Add the passage to your next question, and the answer cites its page.</p>}
          >
            <StudentsReadingDemo />
          </PageFeature>
          <PageFeature
            id="proof"
            title="Check a proof step by step"
            layout="end"
            body={<p>Write a proof as a natural deduction tree or a Fitch proof and every step is checked against its rule in your browser, so the step that does not follow is marked before your tutor marks it.</p>}
          >
            <StudentsProofDemo />
          </PageFeature>
          <PageFeature
            id="quote"
            title="Check a source before you quote it"
            layout="wide"
            body={<p>Every claim that rests on a paper names it. Hover the name to read the passage, or open the page it comes from, before the sentence goes into your essay or your thesis.</p>}
          >
            <StudentsCitedDemo />
          </PageFeature>
          <PageFeature
            id="thesis"
            title="Keep your thesis in one project"
            layout="start"
            body={<p>Put the papers, your outline, and your instructions in a project, and every chat inside it starts from them, so you never explain your thesis twice.</p>}
          >
            <StudentsThesisDemo />
          </PageFeature>
        </div>
      </SiteSection>

      <SiteFaq title="Frequently asked questions" questions={questions} />

      <SiteCta title="Start free today">
        <SiteAction size="lg" href={verifyHref}>Start free</SiteAction>
        <SiteAction size="lg" variant="raised" href={entryHref("axya-pricing")}>
          Compare all plans
        </SiteAction>
      </SiteCta>
    </>
  );
}
