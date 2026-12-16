"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Bell, BrainCircuit, ChartColumn, Cpu, HelpCircle, Plug, Trash2 } from "@razzui/ui/icons";
import { LinearGauge } from "@razzui/ui/charts/LinearGauge";
import { readLimitsTable, type Entitlement, type LimitsTable, type MeasureUse } from "@/lib/api/usage";
import { refreshPlanUsage, resetDay, sizeLabel, usePlanUsage } from "@/lib/axya/PlanUsage";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Badge } from "@razzui/ui/feedback/Badge";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { ConfirmDialog } from "@razzui/ui/overlays/Confirm";
import { CopyButton } from "@razzui/ui/content/CopyButton";
import { Skeleton } from "@/components/feedback/EmptyState";
import { Field } from "@razzui/ui/inputs/Field";
import { Input } from "@razzui/ui/inputs/Input";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { SettingGroup, SettingRow, settingRow, settingRowLabel, type SettingsSection } from "@razzui/ui/account/Settings";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { AxyaShell } from "@/components/products/axya/Shell";
import { TrashButton } from "@razzui/ui/buttons/ActionButtons";
import { BrandMark } from "@/components/products/Shared";
import { LogoMark } from "@razzui/ui/brand/Logo";
import { SectionSkeleton, accountSections } from "@/components/products/ProductSettings";
import { toast } from "@razzui/ui/feedback/Toast";
import { siteConfig } from "@/config/site";
import { modelName } from "@/lib/ai/model-name";
import {
  listKeys,
  listModels,
  listProviders,
  readAiStatus,
  readUsage,
  removeKey,
  saveKey,
  savePreferences,
  type AiKey,
  type AiModel,
  type AiPreferences,
  type AiProvider,
  type AiStatus,
  type UsageSummary,
} from "@/lib/api/ai";
import { retryChatModels } from "@/lib/axya/ChatModels";
import { ApiError, errorMessage } from "@/lib/api/http";
import { useAccount } from "@/lib/account/useAccount";
import { signInHref } from "@/lib/account/redirect";
import { formatTokens, providerBrands } from "@/lib/axya/Models";
import { entryHref, openEntry } from "@/lib/navigation";
import { retryTrash, useTrash } from "@/lib/axya/Trash";
import { cn } from "@razzui/ui/lib/utils";
import { NotificationSettingsSection } from "@/components/products/axya/NotificationSettings";
import { ConnectionsSection } from "@/components/products/axya/connections/ConnectionsSection";

/* Axya's own sections of its settings, beside the account's (components/products/ProductSettings.tsx). Usage is the plan and this month's use of it (GET /usage/me), with the assistant's answers of the last 30 days by model. Models and keys is the backend's assistant layer (/ai/*): one group per provider with its mark, a person's own key for it (never shown back: only the last four characters and its dates), the models that key reaches with their context sizes, and which one chats use by default. Trash links to the trash page; Help gives the support address and the site's pages. */

/* A model's name for the page: the local test model by its own name, any other made from its id. */
const nameOf = (provider: string | null, id: string) => (provider === "local" ? "Local test model" : modelName(id));

const failed = (title: string, reason: unknown) => toast({ title, description: errorMessage(reason), tone: "failure" });

function Mark({ provider, className }: { provider: string; className?: string }) {
  if (provider === "platform") return <LogoMark className={cn("size-3.5 bg-current", className)} />;
  const brand = providerBrands[provider];
  if (brand) return <BrandMark brand={brand} paint className={cn("size-3.5", className)} />;
  return <Cpu className={cn("size-3.5", className)} aria-hidden="true" />;
}

/* One model as a setting row: its name (never the raw id), its context size, and whether chats use it by default, with the way to make it so. */
function ModelRow({ model, provider, isDefault, saving, onDefault }: { model: AiModel; provider: string; isDefault: boolean; saving: boolean; onDefault: () => void }) {
  const id = useId();
  /* The server's own name when it gives one (already in sentence case), else one made from the id. */
  const name = model.name || modelName(model.id);
  const facts = provider === "local" ? "Answers from a script" : [model.context_tokens ? `${formatTokens(model.context_tokens)} context` : null, model.max_output_tokens ? `answers up to ${formatTokens(model.max_output_tokens)} tokens` : null].filter(Boolean).join(", ");
  return (
    <div className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-3 py-2.5 @min-[520px]/axya-models:grid-cols-[minmax(0,1fr)_14rem_auto]", settingRow)} aria-busy={saving || undefined} data-provider={provider}>
      <span className="flex min-w-0 items-center gap-2">
        <span id={id} className={cn("min-w-0 type-small", settingRowLabel)}>
          <Clamp>{name}</Clamp>
        </span>
        {model.suggested === "flagship" && provider !== "local" && <Badge className="h-4 shrink-0 px-1 type-micro">Flagship</Badge>}
      </span>
      <span className="muted col-start-1 row-start-2 type-tiny tabular-nums @min-[520px]/axya-models:col-start-2 @min-[520px]/axya-models:row-start-1">{facts}</span>
      <span className="col-start-2 row-span-2 row-start-1 flex justify-end @min-[520px]/axya-models:col-start-3 @min-[520px]/axya-models:row-span-1">
        {isDefault ? (
          <Badge tone="success">Default</Badge>
        ) : (
          <BusyButton variant="quiet" state={saving ? "busy" : "idle"} busyLabel="Saving" aria-describedby={id} onClick={onDefault}>
            Use by default
          </BusyButton>
        )}
      </span>
    </div>
  );
}

function ModelRowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={cn("flex items-center gap-3 px-3 py-3", settingRow)} aria-hidden="true">
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-2.5 w-48" />
          </span>
          <Skeleton className="h-7 w-24 shrink-0" />
        </div>
      ))}
    </>
  );
}

type ModelsState = { state: "loading" } | { state: "ready"; models: AiModel[] } | { state: "error"; reason: unknown };

/* The models a provider offers this person, read once the group shows. */
function useProviderModels(provider: string, enabled: boolean, version: number) {
  const [models, setModels] = useState<ModelsState>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    listModels(provider).then(
      (answer) => live && setModels({ state: "ready", models: answer.models }),
      (reason: unknown) => live && setModels({ state: "error", reason }),
    );
    return () => {
      live = false;
    };
  }, [provider, enabled, version, attempt]);
  const retry = () => {
    setModels({ state: "loading" });
    setAttempt((count) => count + 1);
  };
  return { models, retry };
}

/* The key form: the key (a password field, so it is never shown back), the base address for an OpenAI-compatible server, and Save, which the server checks with one call to the provider before storing. */
function KeyForm({ provider, onSaved, onCancel }: { provider: AiProvider; onSaved: (key: AiKey & { models: number }) => void; onCancel?: () => void }) {
  const [key, setKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy) return;
    if (!key.trim()) {
      setError(`Paste your ${provider.name} key.`);
      return;
    }
    if (provider.needs_base_url && !/^https?:\/\//i.test(baseUrl.trim())) {
      setError("Enter the server's address, starting with https://.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await saveKey(provider.id, key.trim(), provider.needs_base_url ? baseUrl.trim() : undefined);
      setKey("");
      onSaved(saved);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className={cn("flex flex-col gap-3 px-3 py-3", settingRow)}
      aria-busy={busy || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {provider.needs_base_url && (
        <Field label="Server address">
          {(control) => <Input {...control} type="url" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://models.example.org/v1" value={baseUrl} readOnly={busy} onChange={(event) => setBaseUrl(event.target.value)} />}
        </Field>
      )}
      <Field label={`${provider.name} API key`} error={error || undefined} description={`Checked with ${provider.name} once, then stored sealed.`}>
        {(control) => (
          <Input
            {...control}
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={provider.key_prefix ? `${provider.key_prefix}...` : "Paste the key"}
            value={key}
            readOnly={busy}
            onChange={(event) => {
              setKey(event.target.value);
              setError("");
            }}
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <BusyButton type="submit" variant="primary" state={busy ? "busy" : "idle"} busyLabel="Checking key">
          Save key
        </BusyButton>
        {onCancel && (
          <Button variant="quiet" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        )}
        {provider.key_url && (
          <a className="link ms-auto type-small" href={provider.key_url} target="_blank" rel="noreferrer">
            Get a key from {provider.name}
          </a>
        )}
      </div>
    </form>
  );
}

/* A provider's mark on a small tile, so marks of different shapes sit on one grid; a provider without a published mark shows its initial. */
function MarkTile({ provider, name }: { provider: string; name: string }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-(--radius) border border-line bg-surface" aria-hidden="true">
      {provider === "platform" || providerBrands[provider] ? <Mark provider={provider} className="size-4" /> : <span className="type-small font-semibold text-muted-foreground">{name.charAt(0).toUpperCase()}</span>}
    </span>
  );
}

/* One provider as a row of the keys group: its mark and name, the person's key (never shown back: the last four characters and its dates) or a way to add one, and under it the models that key reaches. */
function ProviderRow({
  provider,
  stored,
  preferences,
  savingModel,
  onDefault,
  onKeySaved,
  onKeyRemoved,
}: {
  provider: AiProvider;
  stored: AiKey | undefined;
  preferences: AiPreferences;
  savingModel: string | null;
  onDefault: (provider: string, model: AiModel) => void;
  onKeySaved: (key: AiKey) => void;
  onKeyRemoved: (provider: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [version, setVersion] = useState(0);
  const { models, retry } = useProviderModels(provider.id, Boolean(stored), version);
  const nameId = useId();
  return (
    <div className={cn("flex min-w-0 flex-col", settingRow)} role="group" aria-labelledby={nameId} data-provider={provider.id}>
      <div className="flex min-w-0 items-center gap-3 px-3 py-3">
        <MarkTile provider={provider.id} name={provider.name} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span id={nameId} className={cn("type-small font-medium", settingRowLabel)}>
            {provider.name}
          </span>
          {(stored || provider.needs_base_url) && (
            <span className="muted type-tiny">
              {stored ? (
                <>
                  Key <span className="font-mono">{`••••${stored.last4}`}</span>, added <RelativeTime value={stored.created_at} />, {stored.last_used_at ? <>last used <RelativeTime value={stored.last_used_at} /></> : "never used"}
                  {stored.base_url ? `, at ${stored.base_url}` : ""}
                </>
              ) : (
                "Any server that speaks OpenAI's API, such as your own."
              )}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {stored ? (
            <>
              <Button variant="quiet" onClick={() => setAdding((open) => !open)} aria-expanded={adding} aria-describedby={nameId}>
                Replace
              </Button>
              <TrashButton label={`Remove your ${provider.name} key`} onClick={() => setConfirming(true)} />
            </>
          ) : (
            !adding && (
              <Button onClick={() => setAdding(true)} aria-describedby={nameId}>
                Add key
              </Button>
            )
          )}
        </div>
      </div>
      {adding && (
        <div className="border-t border-[color-mix(in_oklch,var(--line)_60%,transparent)] bg-[color-mix(in_oklch,var(--surface)_40%,transparent)]">
          <KeyForm
            provider={provider}
            onCancel={() => setAdding(false)}
            onSaved={(saved) => {
              setAdding(false);
              onKeySaved(saved);
              setVersion((count) => count + 1);
              toast({ title: `${provider.name} key saved`, description: saved.models === 1 ? "1 model is available with it." : `${saved.models} models are available with it.`, tone: "success" });
            }}
          />
        </div>
      )}
      {stored && (
        <div className="flex min-w-0 flex-col border-t border-[color-mix(in_oklch,var(--line)_60%,transparent)] ps-11">
          {models.state === "loading" && <ModelRowsSkeleton />}
          {models.state === "error" && (
            <div className="px-3 py-2">
              <LoadFailure size="row" what={`${provider.name}'s models`} reason={models.reason} onRetry={retry} />
            </div>
          )}
          {models.state === "ready" && models.models.length === 0 && <p className="muted px-3 py-2.5 type-small">{provider.name} lists no models for this key.</p>}
          {models.state === "ready" &&
            models.models.map((model) => (
              <ModelRow
                key={model.id}
                model={model}
                provider={provider.id}
                isDefault={preferences.provider === provider.id && preferences.model === model.id}
                saving={savingModel === `${provider.id}:${model.id}`}
                onDefault={() => onDefault(provider.id, model)}
              />
            ))}
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => onKeyRemoved(provider.id)}
        title={`Remove your ${provider.name} key?`}
        description={`Chats can no longer use ${provider.name}'s models with your key. You can add it again at any time.`}
        confirmLabel="Remove key"
        destructive
      />
    </div>
  );
}

/* A provider the person does not bring a key for: Axya's own (when the plan includes it) or the local test model while developing. A provider with one model is one row with the way to make it the default; with more, its models follow under it. */
function BuiltInRows({ provider, title, note, preferences, savingModel, onDefault }: { provider: "platform" | "local"; title: string; note: string; preferences: AiPreferences; savingModel: string | null; onDefault: (provider: string, model: AiModel) => void }) {
  const { models, retry } = useProviderModels(provider, true, 0);
  const nameId = useId();
  const only = models.state === "ready" && models.models.length === 1 ? models.models[0] : null;
  const isDefault = (model: AiModel) => preferences.provider === provider && preferences.model === model.id;
  return (
    <div className={cn("flex min-w-0 flex-col", settingRow)} role="group" aria-labelledby={nameId}>
      <div className="flex min-w-0 items-center gap-3 px-3 py-3">
        {provider === "platform" && <MarkTile provider={provider} name={title} />}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span id={nameId} className={cn("type-small font-medium", settingRowLabel)}>
            {only ? only.name || modelName(only.id) : title}
          </span>
          <span className="muted type-tiny text-pretty">{note}</span>
        </div>
        {only && (
          <span className="flex shrink-0 items-center">
            {isDefault(only) ? (
              <Badge tone="success">Default</Badge>
            ) : (
              <BusyButton variant="quiet" state={savingModel === `${provider}:${only.id}` ? "busy" : "idle"} busyLabel="Saving" aria-describedby={nameId} onClick={() => onDefault(provider, only)}>
                Use by default
              </BusyButton>
            )}
          </span>
        )}
      </div>
      {!only && (
        <div className={cn("flex min-w-0 flex-col border-t border-[color-mix(in_oklch,var(--line)_60%,transparent)]", provider === "platform" && "ps-11")}>
          {models.state === "loading" && <ModelRowsSkeleton rows={1} />}
          {models.state === "error" && (
            <div className="px-3 py-2">
              <LoadFailure size="row" what="these models" reason={models.reason} onRetry={retry} />
            </div>
          )}
          {models.state === "ready" && models.models.map((model) => <ModelRow key={model.id} model={model} provider={provider} isDefault={isDefault(model)} saving={savingModel === `${provider}:${model.id}`} onDefault={() => onDefault(provider, model)} />)}
        </div>
      )}
    </div>
  );
}

const SOURCE: Record<string, string> = { own: "Your key", platform: "Axya", local: "Test model" };
const count = (value: number) => value.toLocaleString("en-US");

function UsageGroup() {
  const [usage, setUsage] = useState<{ state: "loading" } | { state: "ready"; data: UsageSummary } | { state: "error"; reason: unknown }>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    readUsage().then(
      (data) => live && setUsage({ state: "ready", data }),
      (reason: unknown) => live && setUsage({ state: "error", reason }),
    );
    return () => {
      live = false;
    };
  }, [attempt]);
  return (
    <SettingGroup title="Answers in the last 30 days">
      {usage.state === "loading" && <ModelRowsSkeleton rows={2} />}
      {usage.state === "error" && (
        <div className={cn("px-3 py-2", settingRow)}>
          <LoadFailure
            size="row"
            what="your usage"
            reason={usage.reason}
            onRetry={() => {
              setUsage({ state: "loading" });
              setAttempt((value) => value + 1);
            }}
          />
        </div>
      )}
      {usage.state === "ready" && usage.data.by_model.length === 0 && <p className={cn("muted px-3 py-3 type-small", settingRow)}>No answers in the last 30 days.</p>}
      {usage.state === "ready" && usage.data.by_model.length > 0 && (
        <>
          <dl className={cn("m-0 grid grid-cols-3 divide-x divide-[color-mix(in_oklch,var(--line)_60%,transparent)] tabular-nums", settingRow)}>
            {[
              { label: "Answers", value: usage.data.totals.calls },
              { label: "Tokens in", value: usage.data.totals.input_tokens },
              { label: "Tokens out", value: usage.data.totals.output_tokens },
            ].map((total) => (
              <div key={total.label} className="flex min-w-0 flex-col gap-0.5 px-3 py-3">
                <dt className="muted type-tiny">{total.label}</dt>
                <dd className="m-0 text-[18px] font-semibold leading-tight tracking-[-0.01em]">{count(total.value)}</dd>
              </div>
            ))}
          </dl>
          {usage.data.by_model.map((row) => (
            <SettingRow
              key={`${row.provider}:${row.model}:${row.key_source}`}
              label={
                <span className="inline-flex min-w-0 items-center gap-2">
                  <Mark provider={row.provider} />
                  <Clamp>{nameOf(row.provider, row.model)}</Clamp>
                </span>
              }
              description={
                <span className="tabular-nums">
                  {count(row.calls)} {row.calls === 1 ? "answer" : "answers"}, {count(row.input_tokens)} tokens in, {count(row.output_tokens)} out{row.last_used_at ? <>, last <RelativeTime value={row.last_used_at} /></> : null}
                </span>
              }
            >
              <Badge tone={row.key_source === "own" ? "neutral" : "accent"}>{SOURCE[row.key_source ?? ""] ?? "Unknown"}</Badge>
            </SettingRow>
          ))}
        </>
      )}
    </SettingGroup>
  );
}

type Loaded = { status: AiStatus; providers: AiProvider[]; keys: AiKey[]; keysError: string };

function ModelsSkeleton() {
  return (
    <div className="flex flex-col gap-8" role="status" aria-label="Loading models" aria-busy="true">
      <SectionSkeleton rows={1} label="Loading your default model" />
      <SectionSkeleton rows={4} label="Loading providers" />
    </div>
  );
}

/* Models and keys: what the assistant can answer with for this person, on the backend's /ai routes. The default for new chats first (or why nothing can answer yet), then the models that need no key, then each provider with the person's own key, then what was used. */
function ModelsSection() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [savingModel, setSavingModel] = useState<string | null>(null);
  const read = useCallback(async (): Promise<Loaded> => {
    const [status, providers] = await Promise.all([readAiStatus(), listProviders()]);
    let keys: AiKey[] = status.keys;
    let keysError = status.can_store_keys ? "" : (status.keys_message ?? "This server cannot store API keys.");
    if (status.can_store_keys) {
      try {
        keys = (await listKeys()).keys;
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 503) keysError = reason.message;
        else throw reason;
      }
    }
    return { status, providers, keys, keysError };
  }, []);
  useEffect(() => {
    let live = true;
    read().then(
      (value) => live && setLoaded(value),
      (reason: unknown) => live && setError(reason),
    );
    return () => {
      live = false;
    };
  }, [read]);
  const reload = () => {
    setError(null);
    setLoaded(null);
    read().then(setLoaded, setError);
  };
  /* The composer's model control reads the same answer again, so a default or a key changed here shows there without a reload. */
  const refreshStatus = () => {
    retryChatModels();
    return readAiStatus().then((status) => setLoaded((current) => (current ? { ...current, status } : current)), () => {});
  };

  if (error && !loaded) return <LoadFailure size="panel" what="your models" reason={error} onRetry={reload} />;
  if (!loaded) return <ModelsSkeleton />;
  const { status, providers, keys, keysError } = loaded;
  const preferences = status.preferences;

  const setDefault = async (provider: string, model: AiModel) => {
    const before = preferences;
    setSavingModel(`${provider}:${model.id}`);
    setLoaded((current) => (current ? { ...current, status: { ...current.status, preferences: { ...current.status.preferences, provider, model: model.id } } } : current));
    try {
      const saved = await savePreferences({ provider, model: model.id });
      setLoaded((current) => (current ? { ...current, status: { ...current.status, preferences: saved } } : current));
      void refreshStatus();
    } catch (reason) {
      setLoaded((current) => (current ? { ...current, status: { ...current.status, preferences: before } } : current));
      failed(`${modelName(model.id) || model.name} was not made the default`, reason);
    } finally {
      setSavingModel(null);
    }
  };
  const keySaved = (key: AiKey) => {
    setLoaded((current) => (current ? { ...current, keys: [...current.keys.filter((entry) => entry.provider !== key.provider), key] } : current));
    void refreshStatus();
  };
  const keyRemoved = async (provider: string) => {
    const before = keys;
    setLoaded((current) => (current ? { ...current, keys: current.keys.filter((entry) => entry.provider !== provider) } : current));
    try {
      await removeKey(provider);
      toast({ title: "Key removed", tone: "success" });
      void refreshStatus();
    } catch (reason) {
      setLoaded((current) => (current ? { ...current, keys: before } : current));
      failed("The key was not removed", reason);
    }
  };
  const defaultName = preferences.model ? nameOf(preferences.provider, preferences.model) : null;
  const providerName = (id: string | null) => (id === "platform" ? "Axya" : id === "local" ? "the local test model" : (providers.find((entry) => entry.id === id)?.name ?? id ?? ""));
  const builtIn = status.platform.available || status.local_model;
  const ready = status.available || Boolean(preferences.model);

  return (
    <div className="@container/axya-models flex w-full min-w-0 flex-col gap-8">
      {ready ? (
        /* A default the person picked is marked Default on its own row below, so it is not named a second time here; this row is for the one the server chose for them. */
        !defaultName && (
          <SettingGroup title="Default for new chats">
            <SettingRow label="Chosen for you" description={`Chats answer through ${providerName(status.provider)} until you pick a model below`}>
              <Badge tone="success">Ready</Badge>
            </SettingRow>
          </SettingGroup>
        )
      ) : (
        <Alert tone="warning" title={status.local_model ? "Pick a default model below to start chatting" : status.can_store_keys ? (status.upgrade ? "Add a key below to start chatting, or move to a paid plan for Axya's own model" : "Add a key below to start chatting") : status.upgrade ? "A paid plan includes Axya's own model" : "No model is included with your plan"} />
      )}
      {builtIn && (
        <SettingGroup title="Included">
          {status.platform.available && <BuiltInRows provider="platform" title="Axya" note="Included with your plan." preferences={preferences} savingModel={savingModel} onDefault={setDefault} />}
          {status.local_model && <BuiltInRows provider="local" title="Local test model" note="Answers from a script. Nothing is sent to a provider." preferences={preferences} savingModel={savingModel} onDefault={setDefault} />}
        </SettingGroup>
      )}
      <SettingGroup title="Your own keys" description="Calls with your key are billed by its provider.">
        {keysError ? (
          <>
            <div className={cn("flex min-w-0 items-start gap-3 px-3 py-3", settingRow)}>
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className={cn("type-small font-medium", settingRowLabel)}>Keys cannot be added on this server</span>
                <span className="muted type-tiny text-pretty">{keysError}</span>
              </div>
            </div>
            <div className={cn("flex min-w-0 flex-col gap-2.5 px-3 py-3", settingRow)}>
              <span className="muted type-tiny">Providers Axya takes keys for</span>
              <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Providers">
                {providers.map((provider) => (
                  <li key={provider.id} className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 type-tiny">
                    <Mark provider={provider.id} className="size-3.5" />
                    {provider.name}
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : (
          providers.map((provider) => (
            <ProviderRow
              key={provider.id}
              provider={provider}
              stored={keys.find((key) => key.provider === provider.id)}
              preferences={preferences}
              savingModel={savingModel}
              onDefault={setDefault}
              onKeySaved={keySaved}
              onKeyRemoved={(id) => void keyRemoved(id)}
            />
          ))
        )}
      </SettingGroup>
    </div>
  );
}

const ENTITLEMENT_ROWS: { id: Entitlement; label: string }[] = [
  { id: "tools", label: "Desmos, boards, and Manim" },
  { id: "texer", label: "TeXeR access" },
  { id: "connections", label: "GitHub, cloud drives, and Zotero" },
  { id: "premium_models", label: "Premium AI models" },
  { id: "fusion_models", label: "Fusion models" },
  { id: "team_members", label: "Add team members" },
  { id: "collaboration", label: "Collaborative editing and chat" },
];
const PLAN_ORDER: readonly string[] = ["free", "pro", "max", "ultra"];
/* The first plan that includes a feature, for "From Max". */
const fromPlan = (table: LimitsTable | null, id: Entitlement) => table?.plans.find((entry) => PLAN_ORDER.includes(entry.plan) && entry.entitlements[id])?.name ?? null;
const gaugeTone = (used: number, limit: number) => (used >= limit * 0.9 ? "danger" : used >= limit * 0.7 ? "warning" : "accent");
/* Video in hours when the allowance is counted in hours (Pro's 10, Max's 50), else in minutes. */
const videoUnit = (limit: number | null) => (limit !== null && limit >= 7200 ? { unit: "h", scale: (seconds: number) => Math.round((seconds / 3600) * 10) / 10 } : { unit: "min", scale: (seconds: number) => Math.round((seconds / 60) * 10) / 10 });

/* One monthly measure: a meter against the plan's limit, or the count alone when the plan does not limit it. `scale` turns the stored unit into the shown one (seconds into minutes). */
function MonthMeter({ label, use, unit, scale = (value) => value, plan, compact = false }: { label: string; use: MeasureUse; unit?: string; scale?: (value: number) => number; plan: string; compact?: boolean }) {
  const unitText = unit ? ` ${unit}` : "";
  if (use.limit === null)
    return (
      <SettingRow label={label} description={`No monthly limit on ${plan}.`}>
        <span className="type-small font-medium tabular-nums">
          {count(scale(use.used))}
          {unitText} this month
        </span>
      </SettingRow>
    );
  return (
    <div className={cn("px-3 py-3.5", settingRow)}>
      <LinearGauge
        label={label}
        value={scale(use.used)}
        max={Math.max(scale(use.limit), 1)}
        unit={unit}
        showPercent={false}
        layout={compact ? "inline" : "stacked"}
        tone={gaugeTone(use.used, use.limit)}
      />
    </div>
  );
}

function UsageSkeleton() {
  return (
    <div className="flex flex-col gap-8" role="status" aria-label="Loading your usage" aria-busy="true">
      <SectionSkeleton rows={1} label="Loading your plan" />
      <SectionSkeleton rows={3} label="Loading this month" />
      <SectionSkeleton rows={3} label="Loading your upload limits" />
    </div>
  );
}

/* Usage: the plan, this month's messages, recordings, and video against it with the day they reset, what one upload may hold, the features the plan includes, and every answer of the last 30 days. Read from GET /usage/me and GET /billing/limits; the server keeps each limit, this only shows it. */
function UsageSection() {
  const usage = usePlanUsage();
  const [table, setTable] = useState<LimitsTable | null>(null);
  useEffect(() => {
    void refreshPlanUsage();
    let live = true;
    readLimitsTable().then(
      (value) => live && setTable(value),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  if (usage.status === "error") return <LoadFailure size="panel" what="your usage" reason={new Error(usage.message)} onRetry={() => void refreshPlanUsage()} />;
  if (usage.status === "loading") return <UsageSkeleton />;
  const me = usage.usage;
  const plan = me.plan_name;
  const top = me.plan === "ultra" || me.plan === "enterprise";
  const capped = (value: number | null, ceiling: number, words: (n: number) => string) => (value === null ? `${words(ceiling)}, the most Axya takes` : words(Math.min(value, ceiling)));
  return (
    <div className="flex w-full min-w-0 flex-col gap-8" aria-busy={usage.refreshing || undefined}>
      <SettingGroup title="Your plan">
        <div className={cn("flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 px-3 py-4", settingRow)}>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="flex items-center gap-2">
              <span className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">{plan}</span>
              {me.overridden && <Badge>Arranged for you</Badge>}
            </p>
            <p className="muted type-small">{top ? "No monthly limits." : `Counts reset on ${resetDay(me.period.resets_at)}.`}</p>
          </div>
          <Button variant={top ? "raised" : "primary"} onClick={() => openEntry("axya-settings", "billing")}>
            {top ? "Billing" : "See plans"}
          </Button>
        </div>
      </SettingGroup>

      <SettingGroup title="This month">
        <MonthMeter label="Messages" use={me.measures.messages} plan={plan} />
        <MonthMeter label="Audio recordings" use={me.measures.audio_recordings} plan={plan} compact />
        <MonthMeter label="Video analysis" use={me.measures.video_seconds} {...videoUnit(me.measures.video_seconds.limit)} plan={plan} compact />
        <SettingRow label="Answered with your own keys" description="Not counted against your plan.">
          <span className="type-small font-medium tabular-nums">{count(me.measures.messages_own_key.used)}</span>
        </SettingRow>
        <SettingRow label="Files uploaded">
          <span className="type-small font-medium tabular-nums">{count(me.measures.files_uploaded.used)}</span>
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="Each upload" description="A longer PDF is kept, and its first pages are read.">
        <SettingRow label="Files at a time">
          <span className="type-small font-medium tabular-nums">{capped(me.limits.files_per_upload, me.hard_limits.files_per_upload, (n) => `${count(n)} ${n === 1 ? "file" : "files"}`)}</span>
        </SettingRow>
        <SettingRow label="Size of a file">
          <span className="type-small font-medium tabular-nums">{capped(me.limits.upload_bytes, me.hard_limits.upload_bytes, sizeLabel)}</span>
        </SettingRow>
        <SettingRow label="Pages read from a PDF">
          <span className="type-small font-medium tabular-nums">{capped(me.limits.upload_pages, me.hard_limits.upload_pages, (n) => `${count(n)} pages`)}</span>
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="Included features">
        {ENTITLEMENT_ROWS.map((row) => {
          const from = fromPlan(table, row.id);
          return (
            <SettingRow key={row.id} label={row.label} description={me.entitlements[row.id] || !from ? undefined : `From ${from}`}>
              {me.entitlements[row.id] ? (
                <Badge tone="success">Included</Badge>
              ) : (
                <Badge>Not on {plan}</Badge>
              )}
            </SettingRow>
          );
        })}
      </SettingGroup>

      <UsageGroup />
    </div>
  );
}

/* The trash, told truly: what goes there, for how long, and what is in it now (GET /trash), with the way to it. */
function TrashSection() {
  const trash = useTrash();
  const leaving = trash.items.filter((item) => item.days_left <= 7).length;
  const kinds = (["chat", "project", "panel", "paper"] as const)
    .map((kind) => ({ kind, count: trash.items.filter((item) => item.kind === kind).length }))
    .filter((entry) => entry.count > 0)
    .map(({ kind, count }) => `${count} ${count === 1 ? kind : `${kind}s`}`);
  return (
    <SettingGroup>
      <SettingRow
        label="In the trash"
        description={
          trash.status === "loading" ? (
            <Skeleton className="mt-1 h-3 w-48" />
          ) : trash.status === "error" ? (
            trash.error
          ) : trash.items.length === 0 ? (
            "Nothing is in the trash."
          ) : (
            `${new Intl.ListFormat("en-US", { type: "conjunction" }).format(kinds)}${leaving > 0 ? `; ${leaving} ${leaving === 1 ? "is" : "are"} deleted for good within a week` : ""}.`
          )
        }
      >
        {trash.status === "error" && <Button onClick={() => void retryTrash()}>Retry</Button>}
        <Button onClick={() => openEntry("axya-trash")}>Open trash</Button>
      </SettingRow>
    </SettingGroup>
  );
}

function HelpSection() {
  const support = siteConfig.contact.email;
  const pages = [
    { id: "features", label: "What Axya does", href: entryHref("axya-features") },
    { id: "pricing", label: "Plans and prices", href: entryHref("axya-pricing") },
    { id: "changelog", label: "What changed", href: entryHref("axya-changelog") },
  ];
  return (
    <SettingGroup>
      <SettingRow label="Email support">
        <a className="link type-small" href={`mailto:${support}`}>
          {support}
        </a>
        <CopyButton text={support} label="Copy the support address" copiedMessage="Support address copied" size="md" />
      </SettingRow>
      {pages.map((page) => (
        <Link key={page.id} href={page.href} className={cn("px-3 py-3 type-small text-foreground transition-[background-color] duration-(--motion-control-duration) hover:bg-surface-hover last:rounded-b-(--radius-card)", settingRow)}>
          {page.label}
        </Link>
      ))}
    </SettingGroup>
  );
}

/* Axya's own sections, placed after Appearance. Made when asked for, not when the module loads. */
export const axyaSectionsList = (): SettingsSection[] => [
  { id: "usage", label: "Usage", icon: <ChartColumn />, description: "Your plan's limits, and what you have used.", content: <UsageSection /> },
  { id: "notifications", label: "Notifications", icon: <Bell />, description: "Choose what reaches you, and what can wait.", content: <NotificationSettingsSection /> },
  { id: "models", label: "Models and keys", icon: <BrainCircuit />, description: "The models chats use, and your own keys.", content: <ModelsSection /> },
  { id: "connections", label: "Connections", icon: <Plug />, description: "Where Axya reads your files from.", content: <ConnectionsSection /> },
];

/* Last, after Security. */
export const axyaTrailingList = (): SettingsSection[] => [
  { id: "trash", label: "Trash", icon: <Trash2 />, description: "Deleted things are kept here for 30 days.", content: <TrashSection /> },
  { id: "help", label: "Help", icon: <HelpCircle />, description: "Write to us, or read how Axya works.", content: <HelpSection /> },
];


/* The rail's order: the account, then the plan, then the assistant, then what is left. Ten sections need no group headings. */
const NAV_ORDER = ["profile", "appearance", "notifications", "security", "billing", "usage", "models", "connections", "trash", "help"];

/* The account settings rail's item, as the settings dialog's rail draws it (@razzui/ui/account/Settings, SettingsLayout), as a link. */
const navItem =
  "sidebar-nav-item flex min-h-8 shrink-0 items-center gap-2 px-2 py-1.5 align-start [&>svg]:size-4 [&>svg]:shrink-0 @min-[880px]/content:w-full bg-transparent text-foreground border-0 rounded-(--radius) type-small whitespace-nowrap transition-[background-color,color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover focus-visible:bg-surface-hover data-[selected=true]:bg-surface-hover data-[selected=true]:font-semibold";

/* The settings page inside the app's shell, built as the account pages are: each section is a page of its own (/settings/security, so a reload or a shared link opens the same one) with its name as the page heading, one line under it, and its groups below, in an 880px column. The sections are reached as the settings dialog reaches them, from a rail beside the page (from 880px of the content's width) that becomes one scrolling row above it on a phone, with the open one brought into view. */
function SettingsView({ section, sections }: { section: string; sections: SettingsSection[] }) {
  const current = sections.find((entry) => entry.id === section) ?? sections[0];
  const headingId = useId();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [section]);
  const byId = new Map(sections.map((entry) => [entry.id, entry]));
  return (
    <ScrollFade className="h-full" surface="background">
      <div className="mx-auto grid w-full max-w-292 grid-cols-1 gap-y-6 px-4 py-8 @min-[720px]/content:px-8 @min-[880px]/content:grid-cols-[11rem_minmax(0,1fr)] @min-[880px]/content:gap-x-12">
        <nav ref={nav} aria-label="Settings sections" className="-mx-4 -mt-2 min-w-0 overflow-x-auto border-b border-line px-4 pb-2 [scrollbar-width:none] @min-[720px]/content:-mx-8 @min-[720px]/content:px-8 @min-[880px]/content:sticky @min-[880px]/content:top-8 @min-[880px]/content:mx-0 @min-[880px]/content:mt-0 @min-[880px]/content:self-start @min-[880px]/content:overflow-visible @min-[880px]/content:border-0 @min-[880px]/content:px-0 @min-[880px]/content:pb-0">
          <div className="flex w-max gap-0.5 @min-[880px]/content:w-full @min-[880px]/content:flex-col">
            {NAV_ORDER.map((id) => {
              const entry = byId.get(id);
              if (!entry) return null;
              const selected = entry.id === current?.id;
              return (
                <Link key={id} href={entryHref("axya-settings", id === "profile" ? null : id)} scroll={false} className={navItem} data-selected={selected || undefined} aria-current={selected ? "page" : undefined}>
                  {entry.icon}
                  {entry.label}
                </Link>
              );
            })}
          </div>
        </nav>
        {current && (
          <article aria-labelledby={headingId} className="@container/section flex w-full min-w-0 max-w-220 flex-col gap-8">
            <header className="flex flex-col gap-1">
              <h1 id={headingId} className="page-title">
                {current.label}
              </h1>
              {current.description && <p className="muted type-small">{current.description}</p>}
            </header>
            {current.content}
          </article>
        )}
      </div>
    </ScrollFade>
  );
}

/* The settings page, in the app's shell like every signed-in page. A session the server no longer accepts goes to sign-in, which returns here. */
export function AxyaSettingsPage({ section }: { section: string }) {
  const { error } = useAccount();
  useEffect(() => {
    if (error?.status === 401) window.location.assign(signInHref(window.location.pathname));
  }, [error]);
  const sections = accountSections(axyaSectionsList(), axyaTrailingList());
  return (
    <AxyaShell active="settings">
      <SettingsView section={section} sections={sections} />
    </AxyaShell>
  );
}

/* The same lists as arrays, for a host that passes them as props (the shell's settings dialog). They are made on first read rather than when the module loads, because elements made at module load came out with an undefined type in the server render. */
function lazyList(make: () => SettingsSection[]): SettingsSection[] {
  let made: SettingsSection[] | null = null;
  const list = () => (made ??= make());
  return new Proxy([] as SettingsSection[], {
    get: (_, key) => Reflect.get(list(), key),
    has: (_, key) => Reflect.has(list(), key),
  });
}
export const axyaSettingsSections: SettingsSection[] = lazyList(axyaSectionsList);
export const axyaTrailingSections: SettingsSection[] = lazyList(axyaTrailingList);
