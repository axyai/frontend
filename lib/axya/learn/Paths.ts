"use client";

/* Planning a learning path from the /path command (components/products/axya/SlashCommands.tsx): the backend plans it on the person's model (up to a minute), makes it a project of learning chats, and the project opens. A toast says it is being planned, then what happened. */
import { toast, updateToast } from "@razzui/ui/feedback/Toast";
import { planPath } from "@/lib/api/learn";
import { failureSentence } from "@razzui/ui/lib/failure";
import { navigateAxya, refreshAxyaLists, selectAxyaProject } from "@/lib/axya/SidebarState";

export function planLearningPath(goal: string) {
  const text = goal.trim();
  if (!text) {
    toast({ title: "Say what you want to learn", description: "Write the goal after /path, such as “/path the material for my thermodynamics exam”.", tone: "warning" });
    return;
  }
  const id = toast({ title: "Planning a learning path", description: "This takes up to a minute.", tone: "loading" });
  planPath(text)
    .then((made) => {
      updateToast(id, { title: `Planned: ${made.path.title}`, description: `${made.path.steps.length} steps, each a learning chat.`, tone: "success", duration: 4_000 });
      refreshAxyaLists();
      selectAxyaProject(made.project_id);
      navigateAxya("project");
    })
    .catch((error: unknown) => {
      updateToast(id, { title: "Could not plan the path", description: failureSentence(error), tone: "failure", duration: 6_000 });
    });
}
