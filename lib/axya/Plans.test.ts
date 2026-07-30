import { describe, expect, it } from "vitest";
import { axyaPricing } from "./Plans";
/* The server's own table, read from the backend's source beside this repository, so the pricing page cannot promise a number the server does not keep. */
import { PLAN_TABLE, type Entitlement, type LimitName } from "../../../backend/src/common/plan-limits";

const PLANS = ["free", "pro", "max", "ultra"] as const;
const MB = 1024 * 1024;

/* The comparison's cell for a row, by the row's label. */
function cell(label: string, plan: string): string | boolean {
  for (const group of axyaPricing.groups)
    for (const feature of group.features) if (feature.label === label) return (feature.values as Record<string, string | boolean>)[plan];
  throw new Error(`The pricing table has no row named ${label}.`);
}

/* "2,000" as 2000, "Unlimited" as null. */
const count = (words: string) => (words === "Unlimited" ? null : Number(words.replace(/,/g, "")));
/* "1 minute" or "10 hours" as seconds. */
function seconds(words: string) {
  if (words === "Unlimited") return null;
  const match = /^([\d,]+) (minute|minutes|hour|hours)$/.exec(words);
  if (!match) throw new Error(`Cannot read "${words}" as a length of time.`);
  return Number(match[1].replace(/,/g, "")) * (match[2].startsWith("hour") ? 3600 : 60);
}
/* "1,000 pages or 50 MB" as pages and bytes. */
function size(words: string) {
  if (words === "Unlimited") return { pages: null, bytes: null };
  const match = /^([\d,]+) pages or ([\d,]+) MB$/.exec(words);
  if (!match) throw new Error(`Cannot read "${words}" as a size.`);
  return { pages: Number(match[1].replace(/,/g, "")), bytes: Number(match[2].replace(/,/g, "")) * MB };
}

const SWITCHES: Record<string, Entitlement> = {
  "Desmos, boards, and Manim": "tools",
  "TeXeR access": "texer",
  "GitHub, cloud drives, and Zotero": "connections",
  "Premium AI models": "premium_models",
  "Fusion models": "fusion_models",
  "Add team members": "team_members",
  "Collaborative editing and chat": "collaboration",
};

describe("the pricing table and the server's limits", () => {
  it.each(PLANS)("agree on every number for %s", (plan) => {
    const server = PLAN_TABLE[plan].limits;
    const page: Record<LimitName, number | null> = {
      messages: count(cell("Messages a month", plan) as string),
      files_per_upload: count(cell("Files per upload", plan) as string),
      upload_bytes: size(cell("Size of an upload", plan) as string).bytes,
      upload_pages: size(cell("Size of an upload", plan) as string).pages,
      audio_recordings: count(cell("Audio recordings", plan) as string),
      video_seconds: seconds(cell("Video analysis", plan) as string),
    };
    expect(page).toEqual(server);
  });

  it.each(PLANS)("agree on every feature for %s", (plan) => {
    for (const [label, entitlement] of Object.entries(SWITCHES)) expect({ label, on: cell(label, plan) }).toEqual({ label, on: PLAN_TABLE[plan].entitlements[entitlement] });
  });

  it("names the same plans in the same order", () => {
    expect(axyaPricing.plans.map((plan) => plan.id)).toEqual([...PLANS]);
    expect(axyaPricing.plans.map((plan) => plan.name)).toEqual(PLANS.map((plan) => PLAN_TABLE[plan].name));
  });
});
