"use client";

/* /review (components/products/axya/SlashCommands.tsx): practice on what the person's own answers showed they are shaky on or missing, from their knowledge graph (lib/api/learn.ts). The newest such claims, at most eight, become the learner's message, in practice; with nothing shaky or missing, a toast says so and nothing is sent. Words typed beside the command narrow it to claims that mention them. */
import { toast } from "@razzui/ui/feedback/Toast";
import { getKnowledge, type Knowledge } from "@/lib/api/learn";
import { failureSentence } from "@razzui/ui/lib/failure";

const MOST = 8;

/* The claims to practice, newest first: shaky before missing, then by when they were last touched; narrowed to those that mention every word typed. */
export function reviewClaims(knowledge: Knowledge, narrow = ""): string[] {
  const words = narrow.toLowerCase().split(/\s+/).filter((word) => word.length > 1);
  const rank = { shaky: 0, missing: 1 } as const;
  return knowledge.propositions
    .filter((entry): entry is typeof entry & { state: "shaky" | "missing" } => entry.state === "shaky" || entry.state === "missing")
    .filter((entry) => words.every((word) => entry.text.toLowerCase().includes(word)))
    .sort((a, b) => rank[a.state] - rank[b.state] || b.updated_at.localeCompare(a.updated_at))
    .slice(0, MOST)
    .map((entry) => entry.text);
}

/* The learner's message for a review: what to practice, one claim per line. */
export const reviewMessage = (claims: string[]) => `I'd like to practice what I'm shaky on or missing:\n\n${claims.map((claim) => `- ${claim}`).join("\n")}`;

/* Reads the graph and, when there is something to practice, hands the message to `send` (in practice). */
export async function startReview(narrow: string, send: (text: string) => void) {
  try {
    const claims = reviewClaims(await getKnowledge(), narrow);
    if (claims.length === 0) {
      toast({ title: "Nothing to review", description: narrow.trim() ? "None of what you are shaky on mentions those words." : "Your answers in learning mode have not shown anything shaky or missing yet.", tone: "neutral" });
      return;
    }
    send(reviewMessage(claims));
  } catch (error) {
    toast({ title: "Could not read what you have learned", description: failureSentence(error), tone: "failure" });
  }
}
