"use client";

import { Stepper } from "@razzui/ui/navigation/Stepper";
import type { AuthStep } from "@/components/auth/AuthFlow";

/* The three steps of signing up (the address, a name and a username, the emailed code), the current one marked, so the form never surprises. */
const STEPS = [
  { id: "email", label: "Email", description: "Where the code goes" },
  { id: "details", label: "Your name", description: "And the username collaborators find you by" },
  { id: "code", label: "The code", description: "Six digits from the email, good for 10 minutes" },
];
const STEP_INDEX: Record<AuthStep, number> = { start: 0, details: 1, verify: 2, "two-factor": 2, done: 3 };

export function SignUpSteps({ step, orientation = "vertical", className }: { step: AuthStep; orientation?: "vertical" | "horizontal"; className?: string }) {
  return <Stepper steps={orientation === "vertical" ? STEPS : STEPS.map(({ id, label }) => ({ id, label }))} current={STEP_INDEX[step]} orientation={orientation} label="Signing up" className={className} />;
}
