"use client";

import { useEffect, useId, useState } from "react";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { ConfirmDialog } from "@razzui/ui/overlays/Confirm";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { SettingGroup, SettingRow, settingRow, settingRowLabel } from "@razzui/ui/account/Settings";
import { SectionSkeleton } from "@/components/products/ProductSettings";
import { toast } from "@razzui/ui/feedback/Toast";
import { ProviderTile } from "@/components/products/axya/connections/ProviderMark";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { disconnectProvider, syncZotero, type ProviderView, type ZoteroSync } from "@/lib/api/connections";
import { connectProvider, refreshConnections, useConnections } from "@/lib/axya/connections/Connections";
import { planLimitOf } from "@/lib/api/usage";
import { openPlans } from "@/lib/axya/PlanUsage";
import { failureSentence } from "@razzui/ui/lib/failure";
import { cn } from "@razzui/ui/lib/utils";

/* Settings, Connections: one row for each place files can be linked from, with its mark, the account connected to it, what Axya can see there, and Connect or Disconnect. Zotero, which is synced into the papers library rather than linked, says how its last sync went instead and offers Sync now; while a sync runs the page reads the connections again every few seconds. A plan without connections sees the same rows under one line that leads to the plans; a provider this server is not set up for says so and offers nothing. Disconnecting ends Axya's access at the provider; what it already read stays as copies, and papers Zotero brought in stay in the library. */

const count = new Intl.NumberFormat("en-US");

/* How a sync stands, in a few words: running (with how far it has got), failed with the server's sentence, or done and when. */
function SyncLine({ sync }: { sync: ZoteroSync }) {
  if (sync.status === "syncing") {
    const progress = sync.summary && "done" in sync.summary ? sync.summary : null;
    return <>{progress ? `Syncing ${count.format(progress.done)} of ${count.format(progress.total)} papers` : "Syncing your library"}</>;
  }
  if (sync.status === "failed") return <>{sync.error ?? "The last sync failed. Sync again."}</>;
  if (!sync.synced_at) return <>Synced</>;
  return (
    <>
      Synced <RelativeTime value={sync.synced_at} details={false} />
    </>
  );
}

function ProviderRow({ provider, entitled, unsetSaidOnce = false }: { provider: ProviderView; entitled: boolean; unsetSaidOnce?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const nameId = useId();
  const account = provider.connected;
  const stale = account?.status === "reconnect";
  const sync = provider.library && account && !stale ? account.sync : null;
  const syncing = sync?.status === "syncing";
  const syncNow = async () => {
    setBusy(true);
    try {
      await syncZotero();
      await refreshConnections();
    } catch (reason) {
      if (planLimitOf(reason)) openPlans();
      else toast({ title: `${provider.name} was not synced`, description: failureSentence(reason), tone: "failure" });
    } finally {
      setBusy(false);
    }
  };
  const connect = async () => {
    setBusy(true);
    try {
      const result = await connectProvider(provider.id);
      if (result.status === "connected") toast({ title: `${provider.name} connected`, description: result.account, tone: "success" });
    } catch (reason) {
      if (planLimitOf(reason)) openPlans();
      else toast({ title: `${provider.name} was not connected`, description: failureSentence(reason), tone: "failure" });
    } finally {
      setBusy(false);
    }
  };
  const disconnect = async () => {
    setBusy(true);
    try {
      const { revoked, kept } = await disconnectProvider(provider.id);
      await refreshConnections();
      const copies = kept === 0 ? undefined : kept === 1 ? "1 source stays as a copy." : `${kept} sources stay as copies.`;
      toast(revoked ? { title: `${provider.name} disconnected`, description: copies, tone: "success" } : { title: `${provider.name} disconnected here`, description: `${provider.name} could not be told. Remove Axya in your ${provider.name} settings too.`, tone: "neutral" });
    } catch (reason) {
      toast({ title: `${provider.name} was not disconnected`, description: failureSentence(reason), tone: "failure" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={cn("flex min-w-0 items-center gap-3 px-3 py-3", settingRow)} role="group" aria-labelledby={nameId} data-provider={provider.id}>
      <ProviderTile provider={provider.id} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-baseline gap-2">
          <span id={nameId} className={cn("shrink-0 type-small font-medium", settingRowLabel)}>
            {provider.name}
          </span>
          {account && <Clamp className="min-w-0 type-small text-muted-foreground">{account.account}</Clamp>}
        </span>
        <Clamp className={cn("type-tiny", stale ? "text-warning" : sync?.status === "failed" ? "text-danger" : "text-muted-foreground")}>{!provider.configured && !unsetSaidOnce ? "Not set up on this server" : stale ? `${provider.name} stopped accepting Axya` : sync ? <SyncLine sync={sync} /> : provider.sees}</Clamp>
      </div>
      {entitled && provider.configured && (
        <div className="flex shrink-0 items-center gap-1.5">
          {(!account || stale) && (
            <BusyButton variant={stale ? "primary" : "raised"} state={busy ? "busy" : "idle"} busyLabel="Connecting" aria-describedby={nameId} onClick={() => void connect()}>
              {stale ? "Reconnect" : "Connect"}
            </BusyButton>
          )}
          {provider.library && account && !stale && (
            <BusyButton variant="raised" state={syncing ? "busy" : "idle"} busyLabel="Syncing" disabled={busy} aria-describedby={nameId} onClick={() => void syncNow()}>
              Sync now
            </BusyButton>
          )}
          {account && (
            <Button variant="quiet" disabled={busy} aria-describedby={nameId} onClick={() => setConfirming(true)}>
              Disconnect
            </Button>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => void disconnect()}
        title={`Disconnect ${provider.name}?`}
        description={provider.library ? "Papers it brought in stay in your library." : "What Axya already read stays as copies."}
        confirmLabel="Disconnect"
        destructive
      />
    </div>
  );
}

function listNames(names: string[]) {
  return names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

export function ConnectionsSection() {
  const connections = useConnections();
  useEffect(() => {
    void refreshConnections();
  }, []);
  /* A sync runs on the server: its progress is read again every few seconds until it ends. */
  const syncing = connections.status === "ready" && connections.overview.providers.some((provider) => provider.connected?.sync?.status === "syncing");
  useEffect(() => {
    if (!syncing) return;
    const timer = window.setInterval(() => void refreshConnections(), 2500);
    return () => window.clearInterval(timer);
  }, [syncing]);
  if (connections.status === "error") return <LoadFailure size="panel" what="your connections" reason={new Error(connections.message)} onRetry={() => void refreshConnections()} />;
  if (connections.status === "loading") return <SectionSkeleton rows={3} label="Loading your connections" />;
  const { entitled, providers } = connections.overview;
  /* Said once for the group when more than one provider is missing its server setup, rather than on every row. */
  const unset = providers.filter((provider) => !provider.configured);
  const unsetOnce = unset.length > 1;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <SettingGroup>
        {!entitled && (
          <SettingRow label="Connections come with Max">
            <Button variant="primary" onClick={openPlans}>
              See plans
            </Button>
          </SettingRow>
        )}
        {providers.map((provider) => (
          <ProviderRow key={provider.id} provider={provider} entitled={entitled} unsetSaidOnce={unsetOnce} />
        ))}
      </SettingGroup>
      {unsetOnce && <p className="muted m-0 px-1 type-tiny">{unset.length === providers.length ? "None of these is set up on this server." : `${listNames(unset.map((provider) => provider.name))} are not set up on this server.`}</p>}
    </div>
  );
}
