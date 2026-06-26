"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, ChevronDown, LayoutGrid, Search, Settings2 } from "@thry/ui/icons";
import { GitMerge } from "@/components/AxyaIcons";
import { Button } from "@thry/ui/buttons/Button";
import { ChipGroup } from "@thry/ui/inputs/ChipGroup";
import { Clamp } from "@thry/ui/foundations/Clamp";
import { Input } from "@thry/ui/inputs/Input";
import { Menu, type MenuSection } from "@thry/ui/overlays/Menu";
import { Modal } from "@thry/ui/overlays/Modal";
import { ScrollFade } from "@thry/ui/foundations/ScrollFade";
import { useAppearance } from "@thry/ui/theme/ThemeProvider";
import { PaneFooter } from "@thry/ui/workspace/Pane";
import { Badge } from "@thry/ui/feedback/Badge";
import { BrandMark } from "@/components/products/Shared";
import { ProductMark } from "@thry/ui/brand/ProductLogo";
import { SectionLabel } from "@thry/ui/foundations/SectionLabel";
import {
  formatContext,
  modelById,
  modelProviders,
  useEnabledModels,
  useModelInUse,
  type ModelEntry,
  type ModelStrength,
} from "@/lib/axya/Models";
import { openAxyaSettings, useAxyaSettingsAvailable } from "@/lib/axya/SettingsRequest";
import { chooseChatModel, retryChatModels, useChatModels } from "@/lib/axya/ChatModels";
import { cn } from "@thry/ui/lib/utils";
import { glyphTile } from "@thry/ui/pickers/EmojiPicker";
import { FusionModelsDialog, useFusionMenu } from "@/components/products/axya/fusion/FusionPicker";
import { chooseFusion } from "@/lib/axya/fusion/FusionChoice";

/* The model picker in a composer. The trigger names the current model with its provider's mark. The dropdown is a Menu: the current model summarised at the top, Axya's own models, then the featured models from other providers, then All models, which opens the panel: every enabled model, searchable, filterable by what it is good at, each card carrying context, speed, tier, and strengths. Both list only the models the account has turned on in Settings, Models (lib/axya/Models.ts's enabled store, or the host's `models`), and a mounted picker marks its current model as in use, so Settings cannot turn it off. With no model enabled the trigger reads No model and the menu says so, with Open Settings; Manage models opens Axya Settings at Models through lib/axya/SettingsRequest.ts, and both hide where no AxyaShell listens (Thry's embedded assistant). The product opens its Settings at Models by default; here only these entry points do, and the profile menu's Settings opens at Account as in every product. */

/* The trigger every model picker shares: a quiet select that wears Axya's charged border for Axya's own models. */
const triggerClass = "select-quiet relative inline-flex h-(--control-height) min-w-0 items-center gap-2 px-2.5 @max-[480px]/chat:px-1.5 [--charge:var(--accent)] isolate data-axya:border-transparent! data-axya:[background:linear-gradient(var(--panel),var(--panel))_padding-box,linear-gradient(_120deg,color-mix(in_oklch,var(--charge)_85%,white),var(--charge)_45%,color-mix(in_oklch,var(--charge)_55%,var(--panel))_)_border-box]! data-axya:shadow-[0_0_0_1px_color-mix(in_oklch,var(--charge)_25%,transparent),0_0_14px_color-mix(in_oklch,var(--charge)_28%,transparent)]! data-axya:[transition:box-shadow_var(--motion-fade-duration)_var(--motion-ease),background-color_var(--motion-control-duration)]! data-axya:hover:not-disabled:[background:linear-gradient(var(--surface-hover),var(--surface-hover))_padding-box,linear-gradient(_120deg,color-mix(in_oklch,var(--charge)_85%,white),var(--charge)_45%,color-mix(in_oklch,var(--charge)_55%,var(--panel))_)_border-box]! data-axya:hover:not-disabled:shadow-[0_0_0_1px_color-mix(in_oklch,var(--charge)_40%,transparent),0_0_20px_color-mix(in_oklch,var(--charge)_40%,transparent)]! data-axya:data-[state=open]:[background:linear-gradient(var(--surface-hover),var(--surface-hover))_padding-box,linear-gradient(_120deg,color-mix(in_oklch,var(--charge)_85%,white),var(--charge)_45%,color-mix(in_oklch,var(--charge)_55%,var(--panel))_)_border-box]! data-axya:data-[state=open]:shadow-[0_0_0_1px_color-mix(in_oklch,var(--charge)_40%,transparent),0_0_20px_color-mix(in_oklch,var(--charge)_40%,transparent)]! data-axya:[&_.header-mark]:bg-(--charge)! data-axya:[&>.type-small]:bg-[linear-gradient(90deg,var(--foreground),color-mix(in_oklch,var(--charge)_80%,var(--foreground)))]! data-axya:[&>.type-small]:bg-clip-text! data-axya:[&>.type-small]:text-transparent! data-charging:overflow-hidden data-charging:[animation:model-charge-glow_1.5s_var(--motion-ease)_both] data-charging:[&>*]:relative! data-charging:[&>*]:z-[2]! data-charging:[&>.type-small]:[animation:model-charge-label_1.2s_var(--motion-ease)_both]! data-charging:before:content-['']! data-charging:before:absolute! data-charging:before:inset-[-40%]! data-charging:before:pointer-events-none! data-charging:before:z-[1]! data-charging:before:[background:radial-gradient(_ellipse_45%_120%_at_50%_50%,color-mix(in_oklch,white_70%,var(--charge))_0%,color-mix(in_oklch,var(--charge)_80%,white)_30%,color-mix(in_oklch,var(--charge)_50%,transparent)_55%,transparent_75%_)_no-repeat,linear-gradient(_100deg,transparent_30%,color-mix(in_oklch,var(--charge)_45%,transparent)_45%,color-mix(in_oklch,var(--charge)_25%,white)_50%,color-mix(in_oklch,var(--charge)_45%,transparent)_55%,transparent_70%_)_no-repeat]! data-charging:before:[background-size:70%_100%,90%_100%]! data-charging:before:[filter:blur(8px)]! data-charging:before:[mix-blend-mode:screen]! data-charging:before:[animation:model-charge-warp_1.25s_cubic-bezier(0.35,0,0.25,1)_both]! data-axya:data-charging:[background:linear-gradient(var(--panel),var(--panel))_padding-box,linear-gradient(_120deg,color-mix(in_oklch,var(--charge)_55%,var(--panel))_0%,var(--charge)_35%,white_50%,var(--charge)_65%,color-mix(in_oklch,var(--charge)_55%,var(--panel))_100%_)_border-box]! data-axya:data-charging:[background-size:100%_100%,300%_100%]! data-axya:data-charging:[animation:model-charge-glow_1.5s_var(--motion-ease)_both,model-charge-sweep_1.2s_var(--motion-ease)_0.2s_both]!";

export function ProviderMark({
  model,
  className,
}: {
  model: ModelEntry;
  className?: string;
}) {
  const provider = modelProviders[model.provider];
  if (model.provider === "axya")
    return (
      <span aria-hidden="true" className="contents">
        <ProductMark product="axya" className={cn("size-4", className)} />
      </span>
    );
  if (provider.brand)
    return <BrandMark brand={provider.brand} paint className={className} />;
  return null;
}

/* The dropdown's header: the current model and its facts, no prose. */
function ModelSummary({ model }: { model: ModelEntry }) {
  return (
    <div className="-mx-(--pad-popover) mb-1 flex items-center gap-3 border-b border-b-line px-[calc(var(--pad-popover)+0.625rem)] py-2.5">
      <span className={cn("flex size-8 shrink-0 items-center justify-center", glyphTile)}>
        <ProviderMark model={model} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2 type-small font-medium">
          <Clamp className="min-w-0">{model.name}</Clamp>
          {model.tier === "Pro" && (
            <Badge tone="accent" className="h-4 px-1 type-micro">
              Pro
            </Badge>
          )}
        </span>
        <span className="muted flex flex-wrap gap-x-3 type-micro">
          <span>{formatContext(model.context)} context</span>
          <span>{model.speed}</span>
          {model.reasoning && (
            <>
              <span>Reasons first</span>
            </>
          )}
        </span>
      </span>
    </div>
  );
}

export function ModelPicker({
  value,
  onChange,
  className,
  models,
}: {
  value: string;
  onChange: (id: string) => void;
  className?: string;
  /* The models to offer, in place of the account's enabled ones; an empty list shows the No model state. */
  models?: ModelEntry[];
}) {
  const [panel, setPanel] = useState(false);
  const enabled = useEnabledModels();
  const offered = models ?? enabled;
  const empty = offered.length === 0;
  const current = modelById(value);
  useModelInUse(empty ? null : value);
  const settings = useAxyaSettingsAvailable();
  const { motion } = useAppearance();
  /* Switching to one of Axya's own models charges the trigger: a soft field sweeps through it in the accent and the button settles into its lit state. Only on a change, not on load, and only under Full motion (the sweep is movement); the timer clears it, and a change of preference ends it at once. */
  const [seen, setSeen] = useState(value);
  const [charge, setCharge] = useState<string | null>(null);
  if (seen !== value) {
    setSeen(value);
    if (modelById(value).provider === "axya" && motion === "full")
      setCharge(value);
  }
  useEffect(() => {
    if (!charge) return;
    const timer = window.setTimeout(() => setCharge(null), 1500);
    return () => window.clearTimeout(timer);
  }, [charge]);
  const charging = charge !== null && motion === "full";
  const item = (model: ModelEntry) => ({
    id: model.id,
    label: model.name,
    icon: <ProviderMark model={model} />,
    checked: model.id === value,
    onSelect: () => onChange(model.id),
  });
  const manage = {
    id: "manage",
    label: "Manage models",
    icon: <Settings2 />,
    onSelect: () => openAxyaSettings("models"),
  };
  const sections: MenuSection[] = empty
    ? [
        {
          id: "none",
          items: [
            {
              id: "none",
              label: "No models available. Enable models in Settings.",
              disabled: true,
            },
            ...(settings
              ? [{ ...manage, id: "settings", label: "Open Settings" }]
              : []),
          ],
        },
      ]
    : [
        {
          id: "axya",
          label: "Axya",
          items: offered
            .filter((model) => model.provider === "axya")
            .map(item),
        },
        {
          id: "featured",
          label: "Other providers",
          items: offered
            .filter((model) => model.provider !== "axya" && model.featured)
            .map(item),
        },
        {
          id: "all",
          items: [
            {
              id: "all",
              label: "All models",
              icon: <LayoutGrid />,
              onSelect: () => setPanel(true),
            },
            ...(settings ? [manage] : []),
          ],
        },
      ].filter((section) => section.items.length > 0);
  return (
    <>
      <Menu
        label="Model"
        align="end"
        side="top"
        className="menu-content z-100 flex w-72 flex-col gap-0.5 p-(--pad-popover)"
        header={empty ? undefined : <ModelSummary model={current} />}
        sections={sections}
        trigger={
          <button
            type="button"
            className={cn(
              triggerClass,
              className,
            )}
            data-axya={(!empty && current.provider === "axya") || undefined}
            data-charging={(!empty && charging) || undefined}
            aria-label="Model"
          >
            {!empty && <ProviderMark model={current} />}
            <Clamp className="type-small font-medium">
              {empty ? "No model" : current.name}
            </Clamp>
            <ChevronDown
              className="muted size-3.5 shrink-0"
              aria-hidden="true"
            />
          </button>
        }
      />
      <ModelsDialog
        open={panel}
        onClose={() => setPanel(false)}
        value={value}
        onChange={onChange}
        models={offered}
      />
    </>
  );
}

const strengths: ModelStrength[] = [
  "Reasoning",
  "Proofs",
  "Code",
  "Vision",
  "Long context",
  "Fast",
  "Open weights",
];

export function ModelsDialog({
  open,
  onClose,
  value,
  onChange,
  models,
}: {
  open: boolean;
  onClose: () => void;
  value: string;
  onChange: (id: string) => void;
  /* The models to list, in place of the account's enabled ones. */
  models?: ModelEntry[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ModelStrength | null>(null);
  const enabled = useEnabledModels();
  const offered = models ?? enabled;
  const settings = useAxyaSettingsAvailable();
  const term = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      offered.filter(
        (model) =>
          (!filter || model.strengths.includes(filter)) &&
          (!term ||
            model.name.toLowerCase().includes(term) ||
            model.description.toLowerCase().includes(term) ||
            modelProviders[model.provider].name.toLowerCase().includes(term)),
      ),
    [offered, filter, term],
  );
  const providers = Array.from(new Set(visible.map((model) => model.provider)));
  const close = () => {
    setQuery("");
    setFilter(null);
    onClose();
  };
  return (
    <Modal open={open} onClose={close} title="Models" size="lg">
      <div className="flex flex-col gap-3 px-5 pt-4">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="muted pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2"
          />
          <Input
            type="search"
            autoFocus
            aria-label="Search models"
            placeholder="Search models"
            className="ps-9"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {/* One strength at a time, or none: the kit's single ChipGroup, where pressing the chosen chip again clears it. */}
        <ChipGroup
          label="Filter by strength"
          size="sm"
          allowEmpty
          value={filter}
          onChange={setFilter}
          options={strengths.map((strength) => ({
            value: strength,
            label: strength,
          }))}
        />
      </div>
      <ScrollFade className="h-[440px] min-h-0" innerClassName="@container/models w-full min-w-0">
        {visible.length === 0 ? (
          <p className="muted px-5 py-12 align-center type-small">
            {offered.length === 0
              ? "No models available. Enable models in Settings."
              : "No models match."}
          </p>
        ) : (
          providers.map((provider) => (
            <section key={provider} aria-labelledby={`models-${provider}`}>
              <SectionLabel className="px-5">
                <span id={`models-${provider}`}>
                  {modelProviders[provider].name}
                </span>
              </SectionLabel>
              {/* Each card is an action (choose this model and close), so they are buttons, the chosen one marked current; a radio group spread over several providers would claim one checked radio per group. */}
              <div className="grid grid-cols-1 gap-2 px-5 pb-3 @min-[560px]/models:grid-cols-2">
                {visible
                  .filter((model) => model.provider === provider)
                  .map((model) => (
                    <ModelCard
                      key={model.id}
                      model={model}
                      selected={model.id === value}
                      onSelect={() => {
                        onChange(model.id);
                        close();
                      }}
                    />
                  ))}
              </div>
            </section>
          ))
        )}
      </ScrollFade>
      <PaneFooter>
        <span className="muted type-tiny">
          {offered.length === 0 ? "No model" : `Current: ${modelById(value).name}`}
        </span>
        <span className="flex items-center gap-2">
          {settings && (
            <Button
              variant="quiet"
              onClick={() => {
                close();
                openAxyaSettings("models");
              }}
            >
              <Settings2 />
              Manage models
            </Button>
          )}
          <Button variant="quiet" onClick={close}>
            Done
          </Button>
        </span>
      </PaneFooter>
    </Modal>
  );
}

function ModelCard({
  model,
  selected,
  onSelect,
}: {
  model: ModelEntry;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-current={selected || undefined}
      className="flex items-start gap-3 p-3 align-left border border-line rounded-(--radius-card) bg-transparent text-foreground cursor-pointer transition-[background-color,border-color] duration-(--motion-control-duration) ease-[ease] hover:bg-[color-mix(in_oklch,var(--surface-hover)_50%,transparent)] hover:border-[color-mix(in_oklch,var(--line),var(--foreground)_15%)] aria-[current=true]:border-focus aria-[current=true]:bg-[color-mix(in_oklch,var(--surface)_50%,transparent)] [&_.glyph-tile]:rounded-(--radius)!"
      onClick={onSelect}
    >
      <span className={cn("flex size-8 shrink-0 items-center justify-center", glyphTile)}>
        <ProviderMark model={model} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 items-center gap-2">
          <Clamp className="min-w-0 type-small font-medium">{model.name}</Clamp>
          {model.tier === "Pro" && (
            <Badge tone="accent" className="h-4 px-1 type-micro">
              Pro
            </Badge>
          )}
          {model.preview && (
            <Badge className="h-4 px-1 type-micro">Preview</Badge>
          )}
          <span className="flex-1" />
          {selected && (
            <Check
              className="size-4 shrink-0 text-success"
              aria-hidden="true"
            />
          )}
        </span>
        <span className="muted type-tiny">{model.description}</span>
        <Facts model={model} />
      </span>
    </button>
  );
}

function Facts({ model }: { model: ModelEntry }): ReactNode {
  return (
    <span className="flex flex-wrap items-center gap-1 pt-1">
      <span className="type-micro tabular-nums rounded-(--radius-inset) bg-surface text-muted-foreground py-px px-1.5 leading-[1.4]">
        {formatContext(model.context)} context
      </span>
      <span className="type-micro rounded-(--radius-inset) bg-surface text-muted-foreground py-px px-1.5 leading-[1.4]">{model.speed}</span>
      {model.strengths
        .filter((strength) => strength !== model.speed)
        .map((strength) => (
          <span
            key={strength}
 className="type-micro rounded-(--radius-inset) py-px px-1.5 leading-[1.4] bg-[color-mix(in_oklch,var(--accent)_10%,transparent)] text-[color-mix(in_oklch,var(--accent)_80%,var(--foreground))]"
          >
            {strength}
          </span>
        ))}
    </span>
  );
}

/* Each provider's mark, where public/brands has one; the platform's own model wears Axya's. */
const providerBrands: Record<string, string> = { anthropic: "anthropic", openai: "openai", gemini: "googlegemini", mistral: "mistralai", deepseek: "deepseek" };
function LiveProviderMark({ provider }: { provider: string }) {
  if (provider === "platform")
    return (
      <span aria-hidden="true" className="contents">
        <ProductMark product="axya" className="size-4" />
      </span>
    );
  const brand = providerBrands[provider];
  return brand ? <BrandMark brand={brand} paint /> : null;
}

/* The composer's model control in the signed-in app, on the backend's own list (lib/axya/ChatModels.ts): one section per provider the person can use (the platform's model when their plan includes it, each provider they hold a key for, and the local test model while developing), the current one checked, then Fusion (several models at once, fusion/FusionPicker.tsx: a choice for this chat, never saved as the default), then Manage models, which opens Settings at Models. Choosing a single model saves it as the person's default. With nothing that can answer, the trigger reads No model and the menu says how to add a key; while the list is read the trigger says so, and a failed read offers Try again. */
export function AxyaModelControl({ className }: { className?: string }) {
  const models = useChatModels();
  /* Fusion sits beside the single models: several models at once, then one fused answer (fusion/FusionPicker.tsx). */
  const fusion = useFusionMenu();
  const settings = useAxyaSettingsAvailable();
  const manage = { id: "manage", label: "Manage models", icon: <Settings2 />, onSelect: () => openAxyaSettings("models") };
  const empty = models.status === "ready" && models.options.length === 0;
  const sections: MenuSection[] =
    models.status === "error"
      ? [{ id: "error", items: [{ id: "error", label: models.error ?? "Could not read your models.", disabled: true }, { id: "retry", label: "Try again", onSelect: retryChatModels }] }]
      : models.status === "loading"
        ? [{ id: "loading", items: [{ id: "loading", label: "Reading your models", disabled: true }] }]
        : empty
          ? [{ id: "none", items: [{ id: "none", label: "Add an API key in Settings to start chatting.", disabled: true }, ...(settings ? [{ ...manage, id: "settings", label: "Open Settings" }] : [])] }]
          : [
              ...models.groups.map((group) => ({
                id: group.provider,
                label: group.name,
                items:
                  group.models.length > 0
                    ? group.models.map((model) => ({
                        id: `${model.provider}:${model.id}`,
                        label: model.name,
                        description: model.contextTokens ? `${formatContext(Math.round(model.contextTokens / 1000))} context` : undefined,
                        icon: <LiveProviderMark provider={model.provider} />,
                        checked: !fusion.on && models.current?.provider === model.provider && models.current.id === model.id,
                        onSelect: () => {
                          chooseFusion(false);
                          chooseChatModel({ provider: model.provider, model: model.id });
                        },
                      }))
                    : [{ id: `${group.provider}-none`, label: group.error ?? "No models listed", disabled: true }],
              })),
              /* Fusion after the single models: a choice for this chat, never the default (lib/axya/fusion/FusionChoice.ts). */
              ...(fusion.section ? [fusion.section] : []),
              ...(settings ? [{ id: "manage", items: [manage] }] : []),
            ];
  const current = models.current;
  return (
    <>
      <Menu
        label="Model"
        align="end"
        side="top"
        className="menu-content z-100 flex w-72 flex-col gap-0.5 p-(--pad-popover)"
        /* The trigger names the current model (or Fusion) and its row is checked below, so the menu has no header: it opens on the choices, and Fusion's own row says what it is made of. */
        sections={sections}
        trigger={
          <button type="button" className={cn(triggerClass, className)} data-axya={(!fusion.on && current?.provider === "platform") || undefined} aria-label="Model" aria-busy={models.status === "loading" || undefined}>
            {fusion.on ? <GitMerge className="size-4 shrink-0" aria-hidden="true" /> : current && <LiveProviderMark provider={current.provider} />}
            <Clamp className={cn("type-small font-medium", !current && !fusion.on && "text-muted-foreground")}>{fusion.on ? "Fusion" : current ? current.name : models.status === "loading" ? "Model" : models.status === "error" ? "Models unavailable" : empty ? "No model" : "Choose a model"}</Clamp>
            <ChevronDown className="muted size-3.5 shrink-0" aria-hidden="true" />
          </button>
        }
      />
      <FusionModelsDialog />
    </>
  );
}
