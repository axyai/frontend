"use client";

import { useId, useSyncExternalStore } from "react";
import { GitMerge } from "@/components/AxyaIcons";
import { SlidersHorizontal } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { SectionLabel } from "@razzui/ui/foundations/SectionLabel";
import { Checkbox } from "@razzui/ui/inputs/Checkbox";
import type { MenuSection } from "@razzui/ui/overlays/Menu";
import { Modal } from "@razzui/ui/overlays/Modal";
import { Select } from "@razzui/ui/pickers/Select";
import { PaneFooter } from "@razzui/ui/workspace/Pane";
import { LaneDot } from "@/components/products/axya/fusion/FusionParts";
import { candidateOf, chooseFusion, setFusionLineup, useFusionChoice } from "@/lib/axya/fusion/FusionChoice";
import { DRAFT_LABELS } from "@/lib/axya/fusion/FusionFormat";
import { openPlans } from "@/lib/axya/PlanUsage";
import { openAxyaSettings } from "@/lib/axya/SettingsRequest";
import type { FusionCandidate, FusionOptions, FusionRef } from "@/lib/api/fusion";
import { cn } from "@razzui/ui/lib/utils";

/* Choosing Fusion: its place in the composer's model menu (beside the single models, with what it does in one sentence; without the plan it stays visible, says which plan it comes with, and leads to the plans), the dialog where the person sees and changes which models draft and which one writes the answer, and the quiet line over the composer that says how many model calls a question makes. */

/* What Fusion does, in one plain sentence. */
export const FUSION_SENTENCE = "Asks several models at once, then writes one answer that shows where they agreed and where they did not.";

/* The dialog's open state, shared by the menu and the composer's line. */
let dialogOpen = false;
const dialogListeners = new Set<() => void>();
const setDialog = (open: boolean) => {
  dialogOpen = open;
  dialogListeners.forEach((listener) => listener());
};
export const openFusionModels = () => setDialog(true);

const key = (ref: FusionRef) => `${ref.provider}:${ref.model}`;

/* Fusion as a menu item: chosen like a model when it can run; without the plan it says which plan has it and opens the plans; without two working providers it says so and opens AI settings. */
function fusionItem(options: FusionOptions, on: boolean) {
  if (!options.entitled) return { id: "fusion", label: "Fusion", description: `Comes with the ${options.plans} plan. See plans`, icon: <GitMerge />, onSelect: openPlans };
  if (!options.available) return { id: "fusion", label: "Fusion", description: options.reason === "keys" ? "Needs keys for two providers" : (options.message ?? "Fewer than two models can answer"), icon: <GitMerge />, onSelect: () => openAxyaSettings("models") };
  return { id: "fusion", label: "Fusion", description: "Several models, one fused answer", icon: <GitMerge />, checked: on, onSelect: () => chooseFusion(true) };
}

/* The composer menu's Fusion section and whether Fusion is on (the trigger then reads Fusion). */
export function useFusionMenu(): { section: MenuSection | null; on: boolean } {
  const fusion = useFusionChoice();
  const options = fusion.options;
  if (fusion.status === "loading" || !options)
    return { section: fusion.status === "error" ? { id: "fusion", items: [{ id: "fusion", label: "Fusion", description: fusion.error ?? "Could not read the Fusion models", icon: <GitMerge />, disabled: true }] } : null, on: false };
  /* Its row keeps the same short description on and off: the lineup and the model calls are on the line over the composer while Fusion is on, so the menu does not repeat them (and a long writer's name never truncates the row). The trigger already reads Fusion, so the menu has no header to say it again. */
  const item = fusionItem(options, fusion.on);
  const items = [item, ...(fusion.on ? [{ id: "fusion-models", label: "Choose Fusion models", icon: <SlidersHorizontal />, onSelect: openFusionModels }] : [])];
  return { section: { id: "fusion", items }, on: fusion.on };
}

/* One drafting model to tick, with its lane once it is in. */
function DrafterRow({ candidate, index, disabled, onChange }: { candidate: FusionCandidate; index: number; disabled: boolean; onChange: (on: boolean) => void }) {
  const label = index >= 0 ? DRAFT_LABELS[index] : null;
  return (
    <li className="flex min-w-0 items-center gap-2">
      <Checkbox
        checked={index >= 0}
        disabled={disabled}
        onCheckedChange={onChange}
        label={candidate.name}
        description={[candidate.provider_name, candidate.suggested === "flagship" ? "flagship" : candidate.suggested === "fast" ? "fast" : null, candidate.context_tokens ? `${Math.round(candidate.context_tokens / 1000)}K context` : null].filter(Boolean).join(", ")}
        className="min-w-0 flex-1"
      />
      {label && (
        <span className="inline-flex shrink-0 items-center gap-1.5 type-tiny tabular-nums text-muted-foreground">
          <LaneDot label={label} provider={candidate.maker || candidate.provider} />
          {label}
        </span>
      )}
    </li>
  );
}

/* The models that draft and the one that writes the answer: the server's default lineup until the person changes it, changes kept at once. */
export function FusionModelsDialog() {
  const open = useSyncExternalStore(
    (listener) => {
      dialogListeners.add(listener);
      return () => {
        dialogListeners.delete(listener);
      };
    },
    () => dialogOpen,
    () => false,
  );
  const id = useId();
  const fusion = useFusionChoice();
  const options = fusion.options;
  const lineup = fusion.lineup;
  const close = () => setDialog(false);
  if (!options || !lineup) return <Modal open={open} onClose={close} title="Fusion models" size="md">{open && <p className="muted m-0 px-5 py-6 type-small">{options?.message ?? "Fusion is not available on this account."}</p>}</Modal>;
  const chosen = lineup.drafters.map(key);
  const toggle = (candidate: FusionCandidate, on: boolean) => {
    const drafters = on ? [...lineup.drafters, { provider: candidate.provider, model: candidate.model }] : lineup.drafters.filter((ref) => key(ref) !== key(candidate));
    if (drafters.length < options.min_drafts || drafters.length > options.max_drafts) return;
    setFusionLineup({ drafters, writer: lineup.writer });
  };
  const drafting = options.candidates.filter((candidate) => !candidate.writes_only);
  const groups = [...new Set(drafting.map((candidate) => candidate.provider_name))];
  const writerOptions = groups.map((group) => ({ label: group, options: options.candidates.filter((candidate) => candidate.provider_name === group).map((candidate) => ({ value: key(candidate), label: candidate.name })) }));
  return (
    <Modal open={open} onClose={close} title="Fusion models" size="md">
      <div className="flex flex-col gap-5 px-5 py-4">
        <p className="m-0 type-small text-muted-foreground">{FUSION_SENTENCE}</p>
        <section aria-labelledby={`${id}-drafters`} className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <h3 id={`${id}-drafters`} className="m-0 type-small font-medium">
              Drafting models
            </h3>
            <span className="muted type-tiny tabular-nums">
              {lineup.drafters.length} chosen, {options.min_drafts} to {options.max_drafts}
            </span>
          </div>
          {groups.map((group) => (
            <div key={group} className="flex flex-col gap-1">
              {groups.length > 1 && <SectionLabel plain className="px-0 pt-1 text-muted-foreground">{group}</SectionLabel>}
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {drafting
                  .filter((candidate) => candidate.provider_name === group)
                  .map((candidate) => {
                    const index = chosen.indexOf(key(candidate));
                    const disabled = index >= 0 ? lineup.drafters.length <= options.min_drafts : lineup.drafters.length >= options.max_drafts;
                    return <DrafterRow key={key(candidate)} candidate={candidate} index={index} disabled={disabled} onChange={(on) => toggle(candidate, on)} />;
                  })}
              </ul>
            </div>
          ))}
        </section>
        <section className="flex flex-col gap-2">
          <h3 id={`${id}-writer`} className="m-0 type-small font-medium">
            Writes the answer
          </h3>
          <p className="muted m-0 type-tiny">It reads every draft, never told which to prefer</p>
          <Select aria-labelledby={`${id}-writer`} options={writerOptions} value={key(lineup.writer)} onValueChange={(value) => {
            const candidate = options.candidates.find((entry) => key(entry) === value);
            if (candidate) setFusionLineup({ drafters: lineup.drafters, writer: { provider: candidate.provider, model: candidate.model } });
          }} />
        </section>
        <p className={cn("m-0 rounded-(--radius-card) border border-line bg-surface px-3 py-2.5 type-small")} role="status">
          <span className="font-medium tabular-nums">{fusion.calls} model calls</span> a question, {options.source === "own" ? "each billed to your own key" : "counted as one message on your plan"}
        </p>
      </div>
      <PaneFooter>
        <Button variant="quiet" onClick={() => setFusionLineup(null)}>
          Use the default
        </Button>
        <Button variant="primary" onClick={close}>
          Done
        </Button>
      </PaneFooter>
    </Modal>
  );
}

/* The quiet line over the composer while Fusion is on, one phrase: how many models draft, who writes, and the model calls each question makes, with Change. The model control beside it already reads Fusion, so the line does not name it or mark it again. The phrase truncates before Change does, and in a narrow chat it drops its last words ("4 calls"), so Change stays on the line at phone width. */
export function FusionComposerLine() {
  const fusion = useFusionChoice();
  if (!fusion.on || !fusion.lineup || !fusion.options) return null;
  const { options, lineup } = fusion;
  const writer = candidateOf(options, lineup.writer)?.name ?? lineup.writer.model;
  return (
    <p className="muted m-0 flex min-w-0 items-baseline gap-1 px-1 pb-2 type-tiny" role="status">
      <span className="min-w-0 truncate">
        {lineup.drafters.length} models draft, {writer} writes, <span className="tabular-nums">{fusion.calls}</span>
        <span className="@max-[480px]/chat:hidden"> model calls a question{options.source === "own" ? ", each billed to your own key" : ""}</span>
        <span className="hidden @max-[480px]/chat:inline"> calls</span>
      </span>
      <button type="button" className="link shrink-0 type-tiny" onClick={openFusionModels}>
        Change
      </button>
    </p>
  );
}
