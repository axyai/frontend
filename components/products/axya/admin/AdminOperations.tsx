"use client";

import type { ReactNode } from "react";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Badge } from "@razzui/ui/feedback/Badge";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { adminInsightsApi, type AdminOperations as Operations, type PersonRef, type Timing } from "@/lib/api/admin-insights";
import { cn } from "@razzui/ui/lib/utils";
import { capital, count, formatDay, formatSeconds, PersonLink, Row, RowList, settled } from "@/components/products/axya/admin/AdminInsightParts";
import { AdminLink, AdminPage, AdminSection, FigureGrid, formatCount, useAdminRead } from "@/components/products/axya/admin/AdminParts";

const PROVIDERS: Record<string, string> = {
  github: "GitHub",
  google: "Google Drive",
  dropbox: "Dropbox",
  test: "Test source",
};
const provider = (id: string) => PROVIDERS[id] ?? capital(id);
const TRASH_KINDS: Record<string, string> = {
  project: "Projects",
  chat: "Chats",
  panel: "Panels",
  paper: "Papers",
  recording: "Recordings",
  message: "Messages",
};
const REASONS: Record<string, string> = {
  paper: "A paper deleted for good",
  panel: "A panel deleted for good",
  chat: "A chat deleted for good",
  project: "A project deleted for good",
  account: "A deleted account",
  purge: "The trash purge",
  "upload never added": "An upload never added",
};

const sum = (rows: { count: number }[]) => rows.reduce((total, row) => total + row.count, 0);

/* "A, B, and C", or nothing. */
function list(parts: (string | null | undefined | false)[]) {
  const kept = parts.filter(Boolean) as string[];
  if (kept.length < 2) return kept[0] ?? "";
  return `${kept.slice(0, -1).join(", ")}${kept.length > 2 ? "," : ""} and ${kept.at(-1)}`;
}

/* The middle time and the time nine in ten stay within; nothing when nothing finished in the window. */
function typical(timing: Timing | undefined) {
  if (!timing) return { value: "None yet", note: "Nothing finished in 30 days" };
  const p90 = timing.p90_seconds;
  return {
    value: formatSeconds(timing.median_seconds),
    note: p90 !== null && p90 < 1 ? "9 in 10 under a second" : `9 in 10 within ${formatSeconds(p90)}`,
  };
}

/* A small heading inside a section, for one of its lists. */
function ListHeading({ children }: { children: ReactNode }) {
  return <h3 className="muted m-0 -mb-2 type-small font-semibold">{children}</h3>;
}

/* A failed thing: its title and the sentence it failed with (in the danger hue, or the warning hue for one that will be taken up again), by its person, with how many tries and when. */
function FailureRow({ person, title, error, end, waiting = false }: { person: PersonRef; title: string; error: string | null; end: ReactNode; waiting?: boolean }) {
  return (
    <Row lead={<PersonLink person={person} />} end={end}>
      <Clamp className="type-small font-medium">{title}</Clamp>
      <span className={cn("type-small", waiting ? "text-warning" : "text-danger")}>{error ?? "No reason was recorded."}</span>
    </Row>
  );
}

/* What the server is doing in the background and what it is waiting on: papers being read and scans read page by page, recordings being transcribed and indexed, linked sources, stored objects left to delete, and the trash. A failure shows the sentence its person saw; a stored object shows its folder, never its file or an address. */
export function AdminOperations() {
  const read = useAdminRead((signal) => adminInsightsApi.operations(signal));
  const data = read.data;
  const loading = read.state === "loading";

  if (read.state === "error" && !data)
    return (
      <AdminPage title="Operations">
        <LoadFailure what="operations" reason={read.error} onRetry={read.reload} />
      </AdminPage>
    );

  return (
    <AdminPage
      title="Operations"
      description={data ? <Summary data={data} /> : "The server's background work, and what storage and the trash are waiting on."}
      actions={
        <AdminLink to="/system" className="type-small">
          Service health
        </AdminLink>
      }
    >
      <Papers data={data} loading={loading} />
      <Recordings data={data} loading={loading} />
      <div className="grid gap-10 @min-[960px]/content:grid-cols-2 @min-[960px]/content:gap-12">
        <Sources data={data} loading={loading} />
        <Trash data={data} loading={loading} />
      </div>
      <Storage data={data} loading={loading} />
    </AdminPage>
  );
}

/* One sentence: what needs a look, or that nothing does. Whether each service answers is on System, linked from the page's header rather than repeated. */
function Summary({ data }: { data: Operations }) {
  const problems = list([
    data.papers.failed.length > 0 && count(data.papers.failed.length, "paper that could not be read", "papers that could not be read"),
    data.papers.stuck > 0 && count(data.papers.stuck, "read that stopped", "reads that stopped"),
    data.recordings.failed.length > 0 && count(data.recordings.failed.length, "failed recording"),
    data.connections.failed.length + data.connections.stopped.length > 0 && count(data.connections.failed.length + data.connections.stopped.length, "linked source that did not read", "linked sources that did not read"),
    data.storage.deletions.gave_up > 0 && count(data.storage.deletions.gave_up, "stored object left undeleted", "stored objects left undeleted"),
  ]);
  return <>{problems ? <>Needs a look: {problems}.</> : "Nothing has failed or stopped."}</>;
}

function Papers({ data, loading }: { data: Operations | null; loading: boolean }) {
  const states = data?.papers.by_state ?? [];
  const of = (status: string, source?: string) => sum(states.filter((row) => row.status === status && (!source || row.source === source)));
  const layer = data?.papers.timing.find((row) => row.kind === "layer");
  const optical = data?.papers.timing.find((row) => row.kind === "optical");
  const failed = data?.papers.failed ?? [];
  const queue = data?.papers.optical_queue ?? [];
  return (
    <AdminSection id="papers" title="Reading papers" source="From the pdfs table, papers in the trash left out. Times run from the start of the last read to its end, over the last 30 days.">
      <FigureGrid
        label="Reading papers"
        loading={loading}
        size="medium"
        min={170}
        items={settled(
          [
            {
              label: "Read",
              value: formatCount(of("ready")),
              note: list([of("ready", "layer") > 0 && `${formatCount(of("ready", "layer"))} from the text layer`, of("ready", "optical") > 0 && count(of("ready", "optical"), "scan")]) || undefined,
            },
            {
              label: "Being read",
              value: formatCount(of("pending")),
              note: data?.papers.stuck ? `${formatCount(data.papers.stuck)} stopped, to start again` : queue.length ? `${count(queue.length, "scan")} among them` : undefined,
            },
            { label: "Typical read", ...typical(layer) },
            ...(optical ? [{ label: "Typical scan", ...typical(optical) }] : []),
          ],
          !!data,
        )}
      />
      <ListHeading>Could not be read</ListHeading>
      <RowList label="Papers that could not be read" loading={loading} skeletons={1} empty="Every paper was read.">
        {failed.map((row) => (
          <FailureRow
            key={row.id}
            person={row.person}
            title={row.title}
            error={row.error}
            end={
              <>
                <span className="muted whitespace-nowrap">{count(row.attempts, "try", "tries")}</span>
                <RelativeTime value={row.at} className="muted whitespace-nowrap" />
              </>
            }
          />
        ))}
      </RowList>
      <ListHeading>Scans waiting to be read</ListHeading>
      <RowList label="Scans waiting to be read" loading={loading} skeletons={1} empty="No scan is waiting to be read.">
        {queue.map((row) => (
          <Row
            key={row.id}
            lead={<PersonLink person={row.person} />}
            end={
              <>
                {row.waiting ? <Badge tone="warning">Waiting for a reader</Badge> : <Badge tone="neutral">Being read</Badge>}
                <RelativeTime value={row.uploaded_at} className="muted whitespace-nowrap" />
              </>
            }
          >
            <Clamp className="type-small font-medium">{row.title}</Clamp>
            <span className="muted type-small tabular-nums">{row.total ? `${formatCount(row.done)} of ${count(row.total, "page")} read` : "Not started"}</span>
          </Row>
        ))}
      </RowList>
    </AdminSection>
  );
}

function Recordings({ data, loading }: { data: Operations | null; loading: boolean }) {
  const states = new Map((data?.recordings.by_status ?? []).map((row) => [row.status, row.count]));
  const seek = new Map((data?.recordings.seek ?? []).map((row) => [row.status, row.count]));
  const working = data?.recordings.working ?? [];
  const seekQueue = data?.recordings.seek_queue ?? [];
  const timing = data?.recordings.timing ?? [];
  const slowest = [...timing].sort((a, b) => (b.median_seconds ?? 0) - (a.median_seconds ?? 0))[0];
  return (
    <AdminSection id="recordings" title="Recordings" source="From the recordings table, those in the trash left out. A browser's recording is given a seek index after it is transcribed, so it can be played from any point.">
      <FigureGrid
        label="Recordings"
        loading={loading}
        size="medium"
        min={170}
        items={settled(
          [
            { label: "Ready", value: formatCount(states.get("ready") ?? 0) },
            {
              label: "Being transcribed",
              value: formatCount((states.get("queued") ?? 0) + (states.get("transcribing") ?? 0)),
              note: states.get("uploading") ? `${formatCount(states.get("uploading") ?? 0)} still uploading` : undefined,
            },
            {
              label: "Waiting for a seek index",
              value: formatCount(seek.get("pending") ?? 0),
              note: seek.get("unavailable") ? `${formatCount(seek.get("unavailable") ?? 0)} could not be given one` : undefined,
            },
            { label: "Typical time to ready", ...typical(slowest) },
          ],
          !!data,
        )}
      />
      <ListHeading>Failed</ListHeading>
      <RowList label="Failed recordings" loading={loading} skeletons={1} empty="No recording failed.">
        {(data?.recordings.failed ?? []).map((row) => (
          <FailureRow
            key={row.id}
            person={row.person}
            title={row.title}
            error={row.error}
            end={
              <>
                <span className="muted whitespace-nowrap">{capital(row.kind)}</span>
                <RelativeTime value={row.at} className="muted whitespace-nowrap" />
              </>
            }
          />
        ))}
      </RowList>
      <ListHeading>In progress</ListHeading>
      <RowList label="Recordings in progress" loading={loading} skeletons={1} empty="Nothing is being transcribed or indexed.">
        {[
          ...working.map((row) => (
            <Row
              key={`w-${row.id}`}
              lead={<PersonLink person={row.person} />}
              end={
                <>
                  <Badge tone={row.held ? "neutral" : "warning"}>{row.held ? "Being transcribed" : "Waiting for a worker"}</Badge>
                  <RelativeTime value={row.since} className="muted whitespace-nowrap" />
                </>
              }
            >
              <Clamp className="type-small font-medium">{row.title}</Clamp>
              <span className="muted type-small tabular-nums">{row.total ? `${formatCount(row.done)} of ${count(row.total, "piece")} transcribed` : "Queued"}</span>
            </Row>
          )),
          ...seekQueue.map((row) => (
            <Row
              key={`s-${row.id}`}
              lead={<PersonLink person={row.person} />}
              end={
                <>
                  <Badge tone={row.held ? "neutral" : "warning"}>{row.held ? "Being indexed" : "Waiting for a worker"}</Badge>
                  <RelativeTime value={row.since} className="muted whitespace-nowrap" />
                </>
              }
            >
              <Clamp className="type-small font-medium">{row.title}</Clamp>
              <span className="muted type-small">Seek index</span>
            </Row>
          )),
        ]}
      </RowList>
    </AdminSection>
  );
}

function Sources({ data, loading }: { data: Operations | null; loading: boolean }) {
  const sources = data?.connections.sources ?? [];
  const accounts = data?.connections.accounts ?? [];
  const byStatus = (status: string) => sources.filter((row) => row.status === status);
  const providers = (rows: { provider: string; count: number }[]) => list(rows.map((row) => `${formatCount(row.count)} ${provider(row.provider)}`));
  const reconnect = data?.connections.reconnect ?? [];
  const failed = data?.connections.failed ?? [];
  const stopped = data?.connections.stopped ?? [];
  return (
    <AdminSection id="sources" title="Linked sources" source="From linked_sources and connections.">
      <FigureGrid
        label="Linked sources"
        loading={loading}
        size="medium"
        min={120}
        items={settled(
          [
            {
              label: "Read",
              value: formatCount(sum(byStatus("ready"))),
              note: providers(byStatus("ready")) || undefined,
            },
            {
              label: "Reading",
              value: formatCount(data?.connections.reading ?? 0),
              note: stopped.length ? `${formatCount(stopped.length)} stopped` : undefined,
            },
            {
              label: "Accounts",
              value: formatCount(sum(accounts)),
              note: reconnect.length ? `${formatCount(reconnect.length)} to connect again` : "All working",
            },
          ],
          !!data,
        )}
      />
      <ListHeading>Failed or stopped</ListHeading>
      <RowList label="Linked sources and accounts that need a look" loading={loading} skeletons={1} empty="No linked source failed or stopped, and every connected account works.">
        {[
          ...failed.map((row) => (
            <FailureRow
              key={`f-${row.id}`}
              person={row.person}
              title={`${row.title}, ${provider(row.provider)}`}
              error={row.disconnected ? `${row.error ?? "It failed."} Its account has since been disconnected.` : row.error}
              end={<RelativeTime value={row.at} className="muted whitespace-nowrap" />}
            />
          )),
          ...stopped.map((row) => (
            <FailureRow
              key={`s-${row.id}`}
              waiting
              person={row.person}
              title={`${row.title}, ${provider(row.provider)}`}
              error={`Stopped after ${formatCount(row.done)} of ${count(row.total, "file")}; the next sweep takes it up again.`}
              end={<RelativeTime value={row.since} className="muted whitespace-nowrap" />}
            />
          )),
          ...reconnect.map((row) => (
            <FailureRow
              key={`r-${row.id}`}
              waiting
              person={row.person}
              title={`${provider(row.provider)} account`}
              error={row.error ?? "It needs to be connected again."}
              end={<RelativeTime value={row.at} className="muted whitespace-nowrap" />}
            />
          )),
        ]}
      </RowList>
    </AdminSection>
  );
}

function Trash({ data, loading }: { data: Operations | null; loading: boolean }) {
  const kinds =
    data?.trash.kinds ??
    Object.keys(TRASH_KINDS).map((kind) => ({
      kind,
      count: 0,
      next_erase_at: null,
    }));
  return (
    <AdminSection id="trash" title="Trash" source="Each item is kept 30 days, then erased by the purge, which runs every hour.">
      <FigureGrid
        label="Trash"
        loading={loading}
        size="medium"
        min={150}
        items={settled(
          kinds.map((row) => ({
            label: TRASH_KINDS[row.kind] ?? capital(row.kind),
            value: formatCount(row.count),
            note: row.next_erase_at ? `First erased ${formatDay(row.next_erase_at)}` : "None waiting",
          })),
          !!data,
        )}
      />
    </AdminSection>
  );
}

function Storage({ data, loading }: { data: Operations | null; loading: boolean }) {
  const storage = data?.storage;
  const purge = storage?.last_purge;
  const deleted = purge ? Object.values(purge.deleted).reduce((total, n) => total + n, 0) : 0;
  return (
    <AdminSection id="storage" title="Storage cleanup" source="From storage_deletions and issued_uploads, shown by folder only. A deletion the bucket refuses is tried again with a growing wait, then kept on record once the tries run out.">
      <FigureGrid
        label="Storage cleanup"
        loading={loading}
        size="medium"
        min={170}
        items={settled(
          [
            {
              label: "Uploads never added",
              value: formatCount(storage?.uploads.waiting ?? 0),
              note: storage?.uploads.next_due_at ? (
                <>
                  {storage.uploads.due ? `${formatCount(storage.uploads.due)} due now, the next ` : "The first is looked at "}
                  <RelativeTime value={storage.uploads.next_due_at} />
                </>
              ) : (
                `Each is looked at ${storage?.uploads.grace_hours ?? 24} hours after its address was issued`
              ),
            },
            {
              label: "Last purge",
              value: purge ? <RelativeTime value={purge.at} /> : "Not recorded",
              note: purge
                ? deleted + purge.messages + purge.removed + purge.queued === 0
                  ? "Nothing was due"
                  : list([
                      deleted > 0 && `${count(deleted, "item")} erased`,
                      purge.messages > 0 && `${count(purge.messages, "message")} erased`,
                      purge.removed > 0 && `${count(purge.removed, "object")} removed`,
                      purge.queued > 0 && `${count(purge.queued, "object")} to try again`,
                    ])
                : "It runs every hour; its next run is recorded here",
            },
          ],
          !!data,
        )}
      />
      <ListHeading>
        {storage && storage.deletions.retrying + storage.deletions.gave_up > storage.deletions.rows.length
          ? `Left to delete, the first ${storage.deletions.rows.length} of ${formatCount(storage.deletions.retrying + storage.deletions.gave_up)}`
          : "Left to delete"}
      </ListHeading>
      <RowList label="Stored objects left to delete" loading={loading} skeletons={1} empty="Every stored object that was deleted is gone from the bucket.">
        {(storage?.deletions.rows ?? []).map((row) => (
          <Row
            key={row.id}
            lead={
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="type-small font-medium">{REASONS[row.reason] ?? capital(row.reason)}</span>
                <Clamp lines={2} title={row.error ?? undefined} className={cn("type-tiny", row.gave_up_at ? "text-danger" : "text-warning")}>
                  {row.error ?? "No error was recorded."}
                </Clamp>
              </span>
            }
            end={
              row.gave_up_at ? (
                <>
                  <Badge tone="failure">Given up</Badge>
                  <RelativeTime value={row.gave_up_at} className="muted whitespace-nowrap" />
                </>
              ) : (
                <>
                  <span className="muted whitespace-nowrap">{`${row.attempts} of ${storage?.deletions.max_attempts ?? 8} tries`}</span>
                  {row.next_attempt_at && (
                    <span className="muted whitespace-nowrap">
                      Next <RelativeTime value={row.next_attempt_at} />
                    </span>
                  )}
                </>
              )
            }
          >
            <span className="muted min-w-0 break-all [font-family:ui-monospace,monospace] text-[12px] leading-snug" title={row.folder}>
              {row.folder || "The bucket's root"}
            </span>
          </Row>
        ))}
      </RowList>
    </AdminSection>
  );
}
