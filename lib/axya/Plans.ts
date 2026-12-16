import type { BillingPeriod, PricingPlan } from "@razzui/ui/account/PricingPlans";
/* A relative path, so the test that checks this table against the server's (Plans.test.ts) loads it without the app's path alias. */
import { keyedPricing, row } from "@razzui/ui/lib/pricing";

/* Axya's plans and feature rows, the only place a price or a limit comes from. The prices, limits, and features are the owner's own pricing table (Free, then the plans once named Student, Plus, and Professor, now Pro, Max, and Ultra), set out as a ladder: each paid card opens with "Everything in <the plan below>, plus" and lists only what it adds, and the comparison groups every row by what it measures. Enterprise has no list price and is arranged by hand. Verified students pay half of Pro, Max, or Ultra. Local data; nothing here charges. */

/* The owner's limits, one list per measure in plan order (Free, Pro, Max, Ultra): the comparison's rows, the cards' limits, and the highlights the account's plan tiles show are all written from these, so a number lives in one place. */
const limits = {
  messages: ["10", "500", "2,000", "Unlimited"],
  audio: ["3", "100", "400", "Unlimited"],
  video: ["1 minute", "10 hours", "50 hours", "Unlimited"],
  files: ["2", "10", "30", "Unlimited"],
  size: ["50 pages or 10 MB", "1,000 pages or 50 MB", "10,000 pages or 150 MB", "Unlimited"],
} as const;

/* What each paid plan adds over the one below it, beyond the limits. Free adds nothing over nothing. */
const added: string[][] = [[], ["Desmos, boards, and Manim", "TeXeR access"], ["Add team members", "GitHub, cloud drives, and Zotero", "Premium AI models"], ["Collaborative editing and chat", "Fusion models"]];

const unlimited = (value: string) => value === "Unlimited";

/* A plan's limits as the cards set them: a short label and the value in words. */
function limitsOf(at: number) {
  return [
    { id: "messages", label: "Messages", value: unlimited(limits.messages[at]) ? "Unlimited" : `${limits.messages[at]} a month` },
    { id: "files", label: "Files", value: unlimited(limits.files[at]) ? "Unlimited" : `${limits.files[at]} per upload` },
    { id: "size", label: "Upload", value: unlimited(limits.size[at]) ? "No size limit" : limits.size[at] },
    { id: "audio", label: "Audio", value: unlimited(limits.audio[at]) ? "Unlimited" : `${limits.audio[at]} recordings` },
    { id: "video", label: "Video", value: unlimited(limits.video[at]) ? "Unlimited" : `${limits.video[at]} of analysis` },
  ];
}

/* The few lines an account's plan tile shows: the messages, the upload, then what the plan adds. */
function highlightsOf(at: number) {
  const messages = unlimited(limits.messages[at]) ? "Unlimited messages" : `${limits.messages[at]} messages a month`;
  const files = unlimited(limits.files[at]) ? "Unlimited files and upload size" : `${limits.files[at]} files per upload, up to ${limits.size[at]}`;
  return [messages, files, ...added[at]];
}

export const axyaPricing = keyedPricing(
  [
    { id: "free", name: "Free", tagline: "Try Axya on your own papers.", monthly: 0, annual: 0, cta: "Start free", highlights: highlightsOf(0) },
    { id: "pro", name: "Pro", tagline: "For one person's daily research.", monthly: 24, annual: 19, cta: "Get Pro", recommended: true, inherits: "free", highlights: highlightsOf(1) },
    { id: "max", name: "Max", tagline: "For a group working together.", monthly: 49, annual: 39, cta: "Get Max", inherits: "pro", highlights: highlightsOf(2) },
    { id: "ultra", name: "Ultra", tagline: "For work without limits.", monthly: 199, annual: 159, cta: "Get Ultra", inherits: "max", highlights: highlightsOf(3) },
  ],
  [
    { title: "Usage", features: [row("Messages a month", ...limits.messages), row("Audio recordings", ...limits.audio), row("Video analysis", ...limits.video)] },
    { title: "Files", features: [row("Files per upload", ...limits.files), row("Size of an upload", ...limits.size)] },
    {
      title: "Tools and connections",
      features: [row("Desmos, boards, and Manim", false, true, true, true), row("TeXeR access", false, true, true, true), row("GitHub, cloud drives, and Zotero", false, false, true, true)],
    },
    { title: "Models", features: [row("Premium AI models", false, false, true, true), row("Fusion models", false, false, false, true)] },
    { title: "Working together", features: [row("Add team members", false, false, true, true), row("Collaborative editing and chat", false, false, false, true)] },
  ],
  { name: "Enterprise", description: "For a department, a lab, or an institution: limits, terms, and billing arranged with you.", cta: "Contact us" },
);

const planOrder = ["free", "pro", "max", "ultra"];

/* A plan's limits for its card, and what it adds over the plan below it. */
export function axyaPlanLimits(planId: string) {
  const at = planOrder.indexOf(planId);
  return at < 0 ? [] : limitsOf(at);
}
export function axyaPlanAdds(planId: string) {
  const at = planOrder.indexOf(planId);
  return at < 0 ? [] : added[at];
}

/* What a verified student pays: half of the plan's price, monthly or yearly. */
export const axyaStudentShare = 0.5;

/* The price a month a plan shows for the period, for everyone or for a verified student, rounded to the cent. */
export function axyaPlanPrice(plan: PricingPlan, period: BillingPeriod, student = false) {
  const base = period === "annual" && plan.annual !== undefined ? plan.annual : plan.monthly;
  return student ? Math.round(base * axyaStudentShare * 100) / 100 : base;
}

/* What a year costs on yearly billing, for everyone or for a verified student. */
export function axyaYearlyCharge(plan: PricingPlan, student = false) {
  const yearly = plan.annualTotal ?? (plan.annual ?? plan.monthly) * 12;
  return student ? Math.round(yearly * axyaStudentShare * 100) / 100 : yearly;
}
