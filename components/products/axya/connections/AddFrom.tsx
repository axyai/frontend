"use client";

import { useRef, useState } from "react";
import { FolderPlus, Paperclip, Plus } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { AttachButton, type AttachmentsState } from "@razzui/ui/chat/Attachments";
import { Menu, type MenuSection } from "@razzui/ui/overlays/Menu";
import { toast } from "@razzui/ui/feedback/Toast";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { AddSourceDialog } from "@/components/products/axya/connections/AddSourceDialog";
import { ProviderMark } from "@/components/products/axya/connections/ProviderMark";
import type { LinkedSource, Owner, ProviderId, ProviderView } from "@/lib/api/connections";
import { connectProvider, useConnections } from "@/lib/axya/connections/Connections";
import { noteSource } from "@/lib/axya/connections/LinkedSources";
import { planLimitOf } from "@/lib/api/usage";
import { openPlans } from "@/lib/axya/PlanUsage";
import { failureSentence } from "@razzui/ui/lib/failure";

/* Add from GitHub, Google Drive, Dropbox, or OneDrive: a menu of the providers this server offers that link files (Zotero is synced into the papers library instead, from Settings), in the composer of a chat (beside the paperclip) and of a project. Choosing one that is not connected connects it first, in a small window; then its picker opens here, or for Google Drive its own picker opens in that window and the picked files arrive already linked. A plan without connections is led to the plans. A provider the server is not set up for is not listed, and with none set up the control is not drawn. A chat hands it the composer's files (`attachments`): it then draws the paperclip too, and where the composer is narrow the two fold into one Add menu (Attach files, then the providers), so the toolbar stays one row. */

/* The names the control's label lists the providers by, kept short so it reads as one line. */
const SHORT: Partial<Record<ProviderId, string>> = { drive: "Drive", test: "the test source" };
const orList = (names: string[]) => (names.length < 3 ? names.join(" or ") : `${names.slice(0, -1).join(", ")}, or ${names[names.length - 1]}`);

/* Shown only where the chat is wide, and only where it is narrow: the two halves of one container query, so exactly one of a pair is drawn. */
const wideOnly = "@max-[480px]/chat:hidden!";
const narrowOnly = "@min-[480px]/chat:hidden!";

export function AddFrom({ owner, onAdded, attachments }: { owner: Owner; onAdded?: (source: LinkedSource) => void; attachments?: AttachmentsState | null }) {
  const connections = useConnections();
  const [picking, setPicking] = useState<ProviderView | null>(null);
  const [open, setOpen] = useState(false);
  const files = useRef<HTMLInputElement>(null);
  const overview = connections.status === "ready" ? connections.overview : null;
  const providers = overview?.providers.filter((provider) => provider.configured && provider.kinds.length > 0) ?? [];
  /* With no provider set up there is nothing to fold: the paperclip stands alone at every width. */
  if (overview && providers.length === 0) return attachments ? <AttachButton attachments={attachments} /> : null;

  const added = (source: LinkedSource) => {
    noteSource(owner, source);
    onAdded?.(source);
  };
  const choose = async (provider: ProviderView) => {
    if (!overview?.entitled) return openPlans();
    const usable = provider.connected?.status === "active";
    if (usable && !provider.picks_at_provider) {
      setPicking(provider);
      setOpen(true);
      return;
    }
    try {
      const result = await connectProvider(provider.id, provider.picks_at_provider ? ("chatId" in owner ? { chatId: owner.chatId } : { projectId: owner.projectId }) : undefined);
      if (result.status !== "connected") return;
      if (result.source) added(result.source);
      else if (!provider.picks_at_provider) {
        setPicking(provider);
        setOpen(true);
      }
    } catch (reason) {
      if (planLimitOf(reason)) openPlans();
      else toast({ title: `Nothing was added from ${provider.name}`, description: failureSentence(reason), tone: "failure" });
    }
  };
  const sections: MenuSection[] = [
    {
      id: "providers",
      items: overview
        ? providers.map((provider) => ({
            id: provider.id,
            label: provider.name,
            icon: <ProviderMark provider={provider.id} />,
            description: !overview.entitled ? "Comes with Max. See plans" : provider.connected?.status === "active" ? provider.connected.account : undefined,
            onSelect: () => void choose(provider),
          }))
        : [{ id: "loading", label: "Loading", disabled: true }],
    },
  ];
  const label = providers.length ? `Add from ${orList(providers.map((provider) => SHORT[provider.id] ?? provider.name))}` : "Add from a connected account";
  const attachOff = !attachments || attachments.disabled || attachments.full;
  return (
    <>
      {attachments && <AttachButton attachments={attachments} className={wideOnly} />}
      <Tooltip content={label} labels>
        <Menu
          label={label}
          align="start"
          side="top"
          className="menu-content flex flex-col gap-0.5 z-100 w-64 p-(--pad-popover)"
          sections={sections}
          trigger={
            <Button icon variant="quiet" aria-label={label} className={attachments ? wideOnly : undefined}>
              <FolderPlus />
            </Button>
          }
        />
      </Tooltip>
      {attachments && (
        <>
          <Tooltip content="Add" labels>
            <Menu
              label="Add"
              align="start"
              side="top"
              className="menu-content flex flex-col gap-0.5 z-100 w-64 p-(--pad-popover)"
              sections={[{ id: "files", items: [{ id: "attach", label: "Attach files", icon: <Paperclip />, disabled: attachOff, description: attachments.full && !attachments.disabled ? attachments.dragReason : undefined, onSelect: () => files.current?.click() }] }, ...sections]}
              trigger={
                <Button icon variant="quiet" aria-label="Add" className={narrowOnly}>
                  <Plus />
                </Button>
              }
            />
          </Tooltip>
          <input
            ref={files}
            type="file"
            multiple
            tabIndex={-1}
            aria-hidden="true"
            className="sr-only"
            accept={attachments.accept}
            disabled={attachments.disabled}
            onChange={(event) => {
              if (event.target.files) attachments.add(event.target.files, "pick");
              event.target.value = "";
            }}
          />
        </>
      )}
      <AddSourceDialog open={open} onClose={() => setOpen(false)} provider={picking} owner={owner} onAdded={added} />
    </>
  );
}
