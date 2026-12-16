"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useMemo, useState } from "react";
import { Sparkles } from "@razzui/ui/icons";
import { BarChart } from "@razzui/ui/charts/BarChart";
import { DataTable, type DataTableColumn } from "@razzui/ui/data-display/DataTable";
import { DescriptionList } from "@razzui/ui/data-display/DescriptionList";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Badge } from "@razzui/ui/feedback/Badge";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { StatusDot } from "@razzui/ui/feedback/StatusDot";
import { toast } from "@razzui/ui/feedback/Toast";
import { Switch } from "@razzui/ui/inputs/Switch";
import { adminApi, type AdminAssistant as Assistant } from "@/lib/api/admin";
import { useAdmin } from "@/components/products/axya/admin/AdminContext";
import { AdminPage, AdminSection, FigureGrid, formatCompact, formatCount, reasonOf, useAdminRead } from "@/components/products/axya/admin/AdminParts";
import { providerName, sourceName } from "@/components/products/axya/admin/AdminOverview";

type ModelRow = Assistant["by_model"][number];
const dayLabel = (day: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/* The platform's own model settings, brought into the panel from the old /admin/platform-ai switch (its address is unchanged): whether people whose plan includes the assistant may use Axya's keys, which provider and model answer, and whether a key is set (by its last four characters only). Below, what the assistant used per day and per model. Turning Platform AI on or off needs the administrator's authenticator code. */
export function AdminAssistant() {
  const admin = useAdmin();
  const [days, setDays] = useState<"30" | "90">("30");
  const read = useAdminRead((signal) => adminApi.assistant(Number(days), signal), days);
  const [pending, setPending] = useState<boolean | null>(null);
  const data = read.data;
  const platform = data?.platform;
  const embeddings = data?.embeddings ?? null;
  const enabled = pending ?? platform?.enabled ?? false;
  const chartState = read.state === "loading" ? "loading" : read.state === "refreshing" ? "refreshing" : "ready";

  const toggle = async (next: boolean) => {
    setPending(next);
    try {
      const answer = await admin.sensitive(next ? "Turning Platform AI on" : "Turning Platform AI off", () => adminApi.setPlatformAi(next));
      if (answer) {
        toast({ title: answer.enabled ? "Platform AI is on" : "Platform AI is off", description: answer.enabled ? "People whose plan includes the assistant now use Axya's key." : "The assistant now answers only with people's own keys.", tone: "success" });
        read.reload();
      }
    } catch (reason) {
      toast({ title: "Could not change Platform AI", description: reasonOf(reason), tone: "failure" });
    } finally {
      setPending(null);
    }
  };

  const columns: DataTableColumn<ModelRow>[] = useMemo(
    () => [
      { id: "model", header: "Model", value: (row) => row.model, grow: true, minWidth: 220, cell: (row) => <span className="[font-family:ui-monospace,monospace] type-tiny">{row.model}</span> },
      { id: "provider", header: "Provider", value: (row) => providerName(row.provider), width: 130, facet: true },
      { id: "source", header: "Key", value: (row) => sourceName(row.source), width: 160, facet: true, cell: (row) => <Badge tone={row.source === "platform" ? "blue" : row.source === "own" ? "purple" : "neutral"}>{sourceName(row.source)}</Badge> },
      { id: "calls", header: "Calls", value: (row) => row.calls, width: 96, align: "end" },
      { id: "failed", header: "Failed", value: (row) => row.failed, width: 84, align: "end", cell: (row) => <span className={row.failed ? "text-danger tabular-nums" : "muted tabular-nums"}>{formatCount(row.failed)}</span> },
      { id: "tokens", header: "Tokens", value: (row) => row.input_tokens + row.output_tokens, width: 110, align: "end", format: (value) => formatCompact(Number(value)) },
      { id: "people", header: "People", value: (row) => row.people, width: 84, align: "end" },
    ],
    [],
  );

  if (read.state === "error" && !data)
    return (
      <AdminPage title="Assistant">
        <LoadFailure what="the assistant's settings" reason={read.error} onRetry={read.reload} />
      </AdminPage>
    );

  const total = (data?.by_day ?? []).reduce((sum, day) => sum + day.input_tokens + day.output_tokens, 0);
  const calls = (data?.by_day ?? []).reduce((sum, day) => sum + day.calls, 0);

  return (
    <AdminPage title="Assistant" description="Axya's own model key, and what the assistant used. People's own keys are theirs: this page counts their use and never shows a key.">
      <AdminSection
        id="platform"
        title="Platform AI"
        description={enabled ? "On. People whose plan includes the assistant are answered with Axya's key." : "Off. The assistant answers only people who saved their own key."}
        aside={
          <label className="flex items-center gap-3 type-small font-medium">
            {enabled ? "On" : "Off"}
            <Switch checked={enabled} onCheckedChange={(next) => void toggle(next)} disabled={!platform || pending !== null || !platform.configured} tone="success" aria-label="Platform AI" />
          </label>
        }
        source={platform?.updated_at ? <>Last changed <RelativeTime value={platform.updated_at} />. Stored as the platform_ai platform setting; the key, provider, and model come from the server’s environment.</> : "Stored as the platform_ai platform setting; the key, provider, and model come from the server's environment."}
      >
        <DescriptionList
          columns={2}
          loading={!platform}
          items={[
            { term: "Key", description: platform ? platform.key.set ? <span className="flex items-center gap-2"><StatusDot tone="success" label="Set" /><span className="muted [font-family:ui-monospace,monospace] type-tiny">ending {platform.key.last4}</span></span> : <StatusDot tone="warning" label="Not set" /> : null },
            { term: "Provider", description: platform?.provider ? providerName(platform.provider) : null },
            { term: "Model", description: platform?.model, mono: true },
            { term: "Premium model", description: platform?.premium_model, mono: true },
          ]}
          emptyText="Not set"
        />
        {platform && !platform.configured && <p className="muted m-0 type-small">Set ANTHROPIC_API_KEY, OPENROUTER_API_KEY, GEMINI_API_KEY, or OPENAI_API_KEY on the server to turn Platform AI on.</p>}
      </AdminSection>

      <AdminSection
        id="embeddings"
        title="Embeddings"
        description={!data ? "Passages ranked by meaning as well as by their words." : !embeddings ? "Off. Passages are found by their words alone." : embeddings.live ? "On. People's passages are embedded on Axya's key and ranked by meaning as well as by their words." : "Set, but nothing is embedded outside production unless AI_CHAT_LIVE_IN_DEV=true."}
        source="Set with EMBEDDING_PROVIDER, EMBEDDING_MODEL, and EMBEDDING_API_KEY on the server; counted from the passages of papers, recordings, and linked files."
      >
        {embeddings && (
          <DescriptionList
            columns={2}
            items={[
              { term: "Provider", description: providerName(embeddings.provider) },
              { term: "Model", description: embeddings.model, mono: true },
              { term: "Embedded", description: `${formatCount(embeddings.embedded)} of ${formatCount(embeddings.passages)} passages` },
            ]}
          />
        )}
      </AdminSection>

      <AdminSection
        id="by-day"
        title="Tokens per day"
        description={data ? `${formatCompact(total)} tokens in ${formatCount(calls)} calls over the last ${data.days} days, in UTC.` : "Input and output tokens together, by whose key paid."}
        aside={<TabStrip label="Period" size="sm" value={days} onChange={setDays} items={tabItems([{ value: "30", label: "30 days" }, { value: "90", label: "90 days" }] as const)} />}
        source="From the ai_usage table: one row per answer, counts and sizes only."
      >
        <BarChart
          title="Tokens per day"
          hideTitle
          data={(data?.by_day ?? []).map((day) => ({ ...day, label: dayLabel(day.day) }))}
          index="label"
          indexLabel="Day"
          layout="stacked"
          labels={false}
          height={240}
          format={formatCompact}
          series={[
            { key: "platform_tokens", label: "Axya's key", hue: "blue" },
            { key: "own_tokens", label: "Their own keys", hue: "purple" },
            { key: "local_tokens", label: "Local test model", hue: "gray" },
          ]}
          state={chartState === "ready" && total === 0 ? "empty" : chartState}
          emptyLabel="The assistant answered nothing in this period."
        />
      </AdminSection>

      <AdminSection
        id="fusion"
        title="Fusion"
        description="A fused answer asks several models for drafts and one to write the answer, so it costs several calls."
        source="From the ai_usage table: the calls tied to a fused answer (fusion_message_id), counted since that column was added."
      >
        <FigureGrid
          label="Fusion in this period"
          size="medium"
          min={170}
          items={[
            { label: "Fused answers", value: data?.fusion ? formatCount(data.fusion.answers) : "Reading" },
            { label: "Calls for them", value: data?.fusion ? formatCount(data.fusion.calls) : "Reading" },
            { label: "Calls per fused answer", value: data?.fusion?.calls_per_answer != null ? data.fusion.calls_per_answer.toLocaleString("en-US") : "None yet" },
          ]}
        />
      </AdminSection>

      <AdminSection id="models" title="By model" description="Every model called in the period, answering or embedding, with whose key paid.">
        <DataTable
          label="Usage by model"
          noun={{ one: "model", other: "models" }}
          rows={data?.by_model ?? []}
          rowId={(row) => `${row.provider}:${row.model}:${row.source}`}
          rowLabel={(row) => row.model}
          columns={columns}
          state={read.state === "loading" ? "loading" : "ready"}
          defaultSort={{ column: "tokens", direction: "desc" }}
          pageSize={0}
          searchable={false}
          emptyIcon={<Sparkles />}
          emptyTitle="No answers in this period"
          emptyDescription="Models appear here once the assistant answers someone."
        />
      </AdminSection>
    </AdminPage>
  );
}
