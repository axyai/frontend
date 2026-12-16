"use client";

/* What learning mode's tutor recorded, drawn in its tool row in the reply: the plan (the harness's plan tool) as the trail from what the learner holds to the goal, and the assessment that ended measuring (the assessment tool) as the goal, each strand it depends on, and where teaching begins. A node of the plan counts as learned when the learner held it from the start, or answered a question tagged with it correctly. The plan is replaced when the tutor calls the tool again, so each row shows the plan as it was then. */
import { Markdown } from "@razzui/ui/content/Markdown";
import { PrerequisiteTrail, type PrerequisiteNode } from "@razzui/ui/content/PrerequisiteTrail";
import type { QuestionState } from "@/lib/api/learn";

type PlanNode = { id: string; label: string; kind: "held" | "foundation" | "derived" | "goal" };
type Edge = { from: string; to: string };

const text = (value: unknown) => (typeof value === "string" ? value : "");

export function LearnPlan({ plan, questions }: { plan: Record<string, unknown>; questions: readonly QuestionState[] }) {
  const nodes = (Array.isArray(plan.nodes) ? plan.nodes : []) as PlanNode[];
  const edges = (Array.isArray(plan.edges) ? plan.edges : []) as Edge[];
  const goal = nodes.find((node) => node.kind === "goal");
  if (!goal) return null;
  const trail: PrerequisiteNode[] = nodes.map((node) => ({
    id: node.id,
    title: node.label,
    kind: node.kind === "held" ? "Held" : node.kind === "foundation" ? "Given" : node.kind === "goal" ? "Goal" : undefined,
    requires: edges.filter((edge) => edge.to === node.id).map((edge) => edge.from),
  }));
  const learned = new Set(nodes.filter((node) => node.kind === "held").map((node) => node.id));
  for (const question of questions) if (question.grade === "correct" && typeof question.question.node === "string") learned.add(question.question.node);
  return (
    <div className="flex min-w-0 flex-col gap-2 pt-2">
      <PrerequisiteTrail nodes={trail} target={goal.id} learned={[...learned]} heading={<Markdown source={text(plan.goal) || goal.label} size="base" anchors={false} />} countNoun="reached" />
    </div>
  );
}

type Strand = { topic: string; holds: string; stops: string; unknown?: string };

export function LearnAssessment({ assessment }: { assessment: Record<string, unknown> }) {
  const strands = (Array.isArray(assessment.strands) ? assessment.strands : []) as Strand[];
  return (
    <div className="flex min-w-0 flex-col gap-3 pt-2">
      {text(assessment.goal) && <Markdown source={`**Goal.** ${text(assessment.goal)}`} size="base" anchors={false} />}
      {strands.length > 0 && (
        <dl className="m-0 flex min-w-0 flex-col gap-3">
          {strands.map((strand, index) => (
            <div key={index} className="flex min-w-0 flex-col gap-1">
              <dt className="type-small font-semibold">
                <Markdown source={strand.topic} size="base" anchors={false} />
              </dt>
              <dd className="m-0 flex min-w-0 flex-col gap-1">
                {strand.holds && <Markdown source={`**You hold:** ${strand.holds}`} size="base" anchors={false} />}
                {strand.stops && <Markdown source={`**Where it stopped:** ${strand.stops}`} size="base" anchors={false} />}
                {strand.unknown && <Markdown source={`**Not measured yet:** ${strand.unknown}`} size="base" anchors={false} />}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {text(assessment.start) && <Markdown source={`**Teaching starts with:** ${text(assessment.start)}`} size="base" anchors={false} />}
    </div>
  );
}
