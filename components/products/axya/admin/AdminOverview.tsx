"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useState } from "react";
import { BarChart } from "@razzui/ui/charts/BarChart";
import { BarList } from "@razzui/ui/charts/BarList";
import { CategoryBar } from "@razzui/ui/charts/CategoryBar";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { adminApi, type AdminOverview as Overview } from "@/lib/api/admin";
import { cn } from "@razzui/ui/lib/utils";
import { ServiceHealth } from "@/components/products/axya/admin/AdminHealth";
import { AdminLink, AdminPage, AdminSection, FigureGrid, formatBytes, formatCompact, formatCount, planHue, planName, useAdminRead } from "@/components/products/axya/admin/AdminParts";

type ActivityView = "messages" | "chats";
type UsageView = "provider" | "plan" | "source";

const SOURCE_NAMES: Record<string, string> = { platform: "Axya's keys", own: "People's own keys", local: "Local test model", unknown: "Not recorded" };
const PROVIDER_NAMES: Record<string, string> = { anthropic: "Anthropic", openai: "OpenAI", openrouter: "OpenRouter", gemini: "Gemini", mistral: "Mistral", groq: "Groq", xai: "xAI", deepseek: "DeepSeek", voyage: "Voyage", compatible: "OpenAI-compatible", local: "Local test model", unknown: "Not recorded" };
export const providerName = (id: string) => PROVIDER_NAMES[id] ?? id;
export const sourceName = (id: string) => SOURCE_NAMES[id] ?? id;

const plural = (n: number, one: string, other = `${one}s`) => `${formatCount(n)} ${n === 1 ? one : other}`;

const dayLabel = (day: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/* The numbers an operator checks first, every one real and each with where it comes from: people, what they did in the last 30 days, what the assistant spent, what is stored, who is on which plan, and whether every service answers. */
export function AdminOverview() {
  const read = useAdminRead((signal) => adminApi.overview(signal));
  const [activity, setActivity] = useState<ActivityView>("messages");
  const [usage, setUsage] = useState<UsageView>("provider");
  const data: Overview | null = read.data;
  const loading = read.state === "loading";
  const chartState = loading ? "loading" : read.state === "refreshing" ? "refreshing" : "ready";

  if (read.state === "error" && !data)
    return (
      <AdminPage title="Overview">
        <LoadFailure what="the overview" reason={read.error} onRetry={read.reload} />
      </AdminPage>
    );

  const days = data?.activity ?? [];
  const totals = days.reduce((sum, day) => ({ questions: sum.questions + day.questions, replies: sum.replies + day.replies, chats: sum.chats + day.chats }), { questions: 0, replies: 0, chats: 0 });
  const tokenItems = !data
    ? []
    : usage === "provider"
      ? data.usage.by_provider.map((row) => ({ key: row.provider, label: providerName(row.provider), value: row.input_tokens + row.output_tokens }))
      : usage === "plan"
        ? data.usage.by_plan.map((row) => ({ key: row.plan, label: planName(row.plan), value: row.input_tokens + row.output_tokens }))
        : data.usage.by_source.map((row) => ({ key: row.source, label: sourceName(row.source), value: row.input_tokens + row.output_tokens }));
  const usageTotal = data ? data.usage.totals.input_tokens + data.usage.totals.output_tokens : 0;

  return (
    <AdminPage
      title="Overview"
      description={data ? <>Every number here is counted from the database when the page opens. Read <RelativeTime value={data.generated_at} />.</> : "Every number here is counted from the database when the page opens."}
    >
      <section aria-labelledby="people-title" className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-4">
          <h2 id="people-title" className="m-0 type-large font-semibold">
            People
          </h2>
          <AdminLink to="/people" className="type-small">
            Everyone
          </AdminLink>
        </div>
        <div className={cn("transition-opacity duration-(--motion-fade-duration)", read.state === "refreshing" && "opacity-60")}>
          <FigureGrid
            label="People"
            loading={loading}
            min={160}
            items={[
              { label: "Accounts", value: formatCount(data?.people.total ?? 0), note: "Every account, from the users table" },
              { label: "New this week", value: formatCount(data?.people.new_7d ?? 0), note: "Accounts made in the last 7 days" },
              { label: "Active in 7 days", value: formatCount(data?.people.active_7d ?? 0), note: "A session used or a message sent" },
              { label: "Active in 30 days", value: formatCount(data?.people.active_30d ?? 0), note: "A session used or a message sent" },
            ]}
          />
        </div>
      </section>

      <AdminSection
        id="activity"
        title={activity === "messages" ? "Questions and replies per day" : "New chats per day"}
        description={
          loading ? "The last 30 days, in UTC." : activity === "messages" ? `${formatCount(totals.questions)} questions and ${formatCount(totals.replies)} replies in the last 30 days, in UTC.` : `${formatCount(totals.chats)} chats started in the last 30 days, in UTC.`
        }
        aside={<TabStrip label="What to count" size="sm" value={activity} onChange={setActivity} items={tabItems([{ value: "messages", label: "Messages" }, { value: "chats", label: "Chats" }] as const)} />}
        source="Counted from the messages and chats tables, by the day each row was made."
      >
        <BarChart
          title={activity === "messages" ? "Questions and replies per day" : "New chats per day"}
          hideTitle
          data={days.map((day) => ({ ...day, label: dayLabel(day.day) }))}
          index="label"
          indexLabel="Day"
          layout="stacked"
          labels={false}
          height={240}
          series={activity === "messages" ? [{ key: "questions", label: "Questions", hue: "blue" }, { key: "replies", label: "Replies", hue: "teal" }] : [{ key: "chats", label: "Chats", hue: "indigo" }]}
          state={chartState === "ready" && (activity === "messages" ? totals.questions + totals.replies : totals.chats) === 0 ? "empty" : chartState}
          emptyLabel={activity === "messages" ? "No questions or replies in the last 30 days." : "No chats started in the last 30 days."}
        />
      </AdminSection>

      <div className="grid gap-10 @min-[900px]/content:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] @min-[900px]/content:gap-12">
        <div className="flex min-w-0 flex-col gap-10">
        <AdminSection
          id="usage"
          title="Assistant usage"
          description={data ? `${formatCompact(usageTotal)} tokens in ${formatCount(data.usage.totals.calls)} answers over the last 30 days.` : "Tokens over the last 30 days."}
          aside={<TabStrip label="Group usage by" size="sm" value={usage} onChange={setUsage} items={tabItems([{ value: "provider", label: "Provider" }, { value: "plan", label: "Plan" }, { value: "source", label: "Key" }] as const)} />}
          source={
            <>
              From the ai_usage table, input and output tokens together. <AdminLink to="/assistant">Usage by day and model</AdminLink>
            </>
          }
        >
          <BarList
            title="Tokens"
            hideTitle
            items={tokenItems}
            labelHeading={usage === "provider" ? "Provider" : usage === "plan" ? "Plan" : "Whose key"}
            valueHeading="Tokens"
            format={formatCompact}
            showShare
            hue="blue"
            state={chartState}
            emptyLabel="The assistant answered nothing in the last 30 days."
          />
        </AdminSection>
          <AdminSection id="storage" title="Storage" description={data ? `${formatBytes(data.storage.total_bytes)} in ${formatCount(data.storage.pdfs.count + data.storage.files.count)} files.` : "What people have uploaded."} source="From the sizes recorded on PDF and file rows when they were uploaded, not from the bucket.">
            <CategoryBar
              label="Storage in use"
              parts={data ? [{ key: "pdfs", label: `PDFs (${formatCount(data.storage.pdfs.count)})`, value: data.storage.pdfs.bytes, hue: "orange" }, { key: "files", label: `Other files (${formatCount(data.storage.files.count)})`, value: data.storage.files.bytes, hue: "teal" }] : []}
              format={formatBytes}
              state={loading ? "loading" : "ready"}
            />
          </AdminSection>
        </div>

        <div className="flex min-w-0 flex-col gap-10">
          <AdminSection id="plans" title="Plans" description={data ? `${formatCount(data.people.total)} accounts.` : "Accounts on each plan."} source={<>From each account’s plan, which only Stripe’s webhook changes. <AdminLink to="/people">Filter people by plan</AdminLink></>}>
            <CategoryBar
              label="Accounts by plan"
              parts={(data?.plans ?? []).map((row) => ({ key: row.plan, label: planName(row.plan), value: row.people, hue: planHue(row.plan) }))}
              state={loading ? "loading" : "ready"}
            />
          </AdminSection>
          <AdminSection id="stored" title="In the database" description="Totals since the first account." source="Row counts of the chats, messages, projects, and workspace_invites tables.">
            <FigureGrid
              label="In the database"
              loading={loading}
              size="medium"
              min={180}
              items={[
                { label: "Chats", value: formatCount(data?.content.chats ?? 0) },
                { label: "Messages", value: formatCount(data?.content.messages ?? 0) },
                { label: "Projects", value: formatCount(data?.content.projects ?? 0) },
                { label: <AdminLink to="/invitations">Pending invitations</AdminLink>, value: formatCount(data?.content.pending_invites ?? 0) },
              ]}
            />
          </AdminSection>
          <AdminSection id="features" title="Recordings, connections, and dictation" description="Dictation over the last 30 days; the rest as it stands." source="From the recordings, connections, linked_sources, student_verifications, and plan_usage tables.">
            <FigureGrid
              label="Recordings, connections, and dictation"
              loading={loading}
              size="medium"
              min={180}
              items={[
                { label: "Recordings", value: formatCount(data?.recordings.count ?? 0), note: data ? `${plural(data.recordings.hours, "hour")}, ${formatCount(data.recordings.new_30d)} in 30 days` : undefined },
                { label: "Connected accounts", value: formatCount(data?.connections.accounts ?? 0), note: data ? plural(data.connections.linked_sources, "linked source") : undefined },
                { label: "Dictation", value: formatCount(data?.dictation.clips ?? 0), note: data ? `${plural(data.dictation.minutes, "minute")} by ${plural(data.dictation.people, "person", "people")}` : undefined },
                { label: "Verified students", value: formatCount(data?.students.verified ?? 0), note: data && data.students.ending_14d > 0 ? `${formatCount(data.students.ending_14d)} ending within 14 days` : undefined },
              ]}
            />
          </AdminSection>
        </div>
      </div>

      <ServiceHealth />
      <p className="muted m-0 -mt-6 type-tiny">
        <AdminLink to="/system">Configuration and build</AdminLink>
      </p>
    </AdminPage>
  );
}
