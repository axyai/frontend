"use client";

/* A learning path on its project's page (the backend's ai/learn/paths.service.ts): the steps as the trail from the first to the goal, each with what it rests on. The goal is already the project's title and description, so the trail does not repeat it; a step's reason stays in the stored path (`why`), as the box is too small for it. A step counts as started once its chat holds a message. Opening a step that has not started turns learning mode on for its chat and sends its first message, as the planner wrote it; a started one simply opens. A practice step's chat is already in practice. */
import {
  PrerequisiteTrail,
  type PrerequisiteNode,
} from "@razzui/ui/content/PrerequisiteTrail";
import type { LearningPath, LearningPathStep } from "@/lib/api/projects";
import { navigateAxya } from "@/lib/axya/SidebarState";
import { openChatWithMessage } from "@/lib/axya/ChatHandoff";
import { chooseLearn } from "@/lib/axya/learn/LearnChoice";

export function openStep(step: LearningPathStep, messages: number) {
  if (messages > 0) {
    navigateAxya("chat", step.chat_id);
    return;
  }
  chooseLearn(step.chat_id, true);
  openChatWithMessage(step.chat_id, step.prompt);
}

export function LearnPath({
  path,
  chatMessages,
}: {
  path: LearningPath;
  chatMessages: Record<string, number>;
}) {
  const goal = path.steps.at(-1);
  if (!goal) return null;
  const nodes: PrerequisiteNode[] = path.steps.map((step) => ({
    id: step.id,
    title: step.title,
    kind: step.kind === "practice" ? "Practice" : undefined,
    requires: step.after,
  }));
  const started = path.steps
    .filter((step) => (chatMessages[step.chat_id] ?? 0) > 0)
    .map((step) => step.id);
  return (
    <PrerequisiteTrail
      nodes={nodes}
      target={goal.id}
      learned={started}
      heading="Steps"
      countNoun="started"
      statusLabels={{
        learned: "Started",
        ready: "Ready to start",
        pending: "After its steps",
      }}
      onOpen={(node) => {
        const step = path.steps.find((entry) => entry.id === node.id);
        if (step) openStep(step, chatMessages[step.chat_id] ?? 0);
      }}
    />
  );
}
