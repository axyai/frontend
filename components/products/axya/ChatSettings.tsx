"use client";

import { useId, useState } from "react";
import { Button } from "@razzui/ui/buttons/Button";
import { Input } from "@razzui/ui/inputs/Input";
import { Modal } from "@razzui/ui/overlays/Modal";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import {
  SelectSetting,
  SettingGroup,
  SettingRow,
  SwitchSetting,
} from "@razzui/ui/account/Settings";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { Badge } from "@razzui/ui/feedback/Badge";
import { PaneFooter } from "@razzui/ui/workspace/Pane";
import {
  axyaChatSettings,
  saveAxyaChatSettings,
  type AxyaChatSettings,
} from "@/lib/axya/ChatSettings";
import {
  modelById,
  modelProviders,
  useEnabledModels,
  useModelInUse,
  type ModelEntry,
} from "@/lib/axya/Models";
import { updateAxyaChat, type AxyaChat } from "@/lib/axya/SidebarState";

/* Port of Axya's chat/ChatSettingsModal.tsx, opened from the chat's options menu. Three tabs as in the product: General (the title, auto-generated titles, notifications), AI model (the model and its version, and the note that a change applies to later messages only), and Collaboration (typing indicators, and the online status as a read-only line). Cancel drops the draft; Save changes writes the title and the model to the chat's row (through the sidebar store) and the rest to lib/axya/ChatSettings.ts. The product's card frames become Settings groups, its tab icons are dropped as on the kit's other dialog tabs, its helper lines that restate their labels are left out, and its bulleted "Collaboration features" list is explanatory filler and is not carried over. The model list is the models the account has turned on in Settings, Models, plus the chat's own model, rather than the product's hard-coded five; while the dialog is open that model counts as in use, so Settings cannot turn it off. */

type ChatSettingsTab = "general" | "model" | "collaboration";

const modelOptionsOf = (models: ModelEntry[]) =>
  (Object.keys(modelProviders) as (keyof typeof modelProviders)[])
    .map((provider) => ({
      label: modelProviders[provider].name,
      options: models
        .filter((entry) => entry.provider === provider)
        .map((entry) => ({ value: entry.id, label: entry.name })),
    }))
    .filter((group) => group.options.length > 0);

export function ChatSettingsDialog({
  open,
  onClose,
  chat,
  model,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  chat: AxyaChat | undefined;
  /* The model the open conversation is running on, when the host tracks it; otherwise the saved one. */
  model?: string;
  onSave?: (settings: AxyaChatSettings) => void;
}) {
  const [tab, setTab] = useState<ChatSettingsTab>("general");
  const [title, setTitle] = useState("");
  const [draft, setDraft] = useState<AxyaChatSettings>(() =>
    axyaChatSettings(""),
  );
  const titleId = useId();
  const versionId = useId();
  /* Each opening starts from the chat as it is, on General, as the product resets on close. */
  const [seen, setSeen] = useState<string | null>(null);
  const key = open && chat ? chat.id : null;
  if (seen !== key) {
    setSeen(key);
    if (key && chat) {
      const stored = axyaChatSettings(chat.id);
      setTab("general");
      setTitle(chat.label);
      const running = model ?? chat.model;
      setDraft(running ? { ...stored, model: running } : stored);
    }
  }
  /* The chat's own model stays in the list even when it is turned off for new chats. */
  const chatModel = model ?? chat?.model ?? draft.model;
  useModelInUse(open && chat ? chatModel : null);
  const enabled = useEnabledModels();
  const modelOptions = modelOptionsOf(
    enabled.some((entry) => entry.id === chatModel)
      ? enabled
      : [...enabled, modelById(chatModel)],
  );
  const set = (patch: Partial<AxyaChatSettings>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const save = () => {
    if (!chat) return;
    const label = title.trim() || chat.label;
    const patch: Partial<AxyaChat> = {};
    if (label !== chat.label) patch.label = label;
    if (draft.model !== (chat.model ?? chatModel)) patch.model = draft.model;
    if (patch.label !== undefined) updateAxyaChat(chat.id, { label: patch.label });
    if (patch.model !== undefined) updateAxyaChat(chat.id, { model: patch.model });
    saveAxyaChatSettings(chat.id, draft);
    onSave?.(draft);
    onClose();
  };

  return (
    <Modal
      open={open && chat !== undefined}
      onClose={onClose}
      title="Chat settings"
      size="md"
      /* A fixed height so switching tabs never resizes the dialog. */
      className="h-[min(30rem,85svh)]"
    >
      <div className="px-5 pt-3">
        <TabStrip
          label="Chat settings sections"
          size="sm"
          fill
          value={tab}
          onChange={setTab}
          items={[
            { id: "general", label: "General" },
            { id: "model", label: "AI model" },
            { id: "collaboration", label: "Collaboration" },
          ]}
        />
      </div>
      <ScrollFade className="min-h-0 flex-1" surface="panel">
        <div className="flex flex-col gap-5 px-5 pb-4 pt-4">
          {tab === "general" && (
            <>
              <SettingGroup title="Chat information">
                <SettingRow label="Chat title" htmlFor={titleId} stacked>
                  <Input
                    id={titleId}
                    value={title}
                    placeholder="Enter chat title"
                    onChange={(event) => setTitle(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") save();
                    }}
                  />
                </SettingRow>
                <SwitchSetting
                  label="Auto-generate titles"
                  description="From the first message"
                  checked={draft.autoTitles}
                  onChange={(autoTitles) => set({ autoTitles })}
                />
              </SettingGroup>
              <SettingGroup title="Notifications">
                <SwitchSetting
                  label="Notifications"
                  description="When others respond"
                  checked={draft.notifications}
                  onChange={(notifications) => set({ notifications })}
                />
              </SettingGroup>
            </>
          )}
          {tab === "model" && (
            <>
              <SettingGroup title="Model configuration" plain>
                <SelectSetting
                  label="AI model"
                  value={draft.model}
                  onChange={(next) => set({ model: next })}
                  options={modelOptions}
                  className="w-48"
                />
                <SettingRow label="Model version" htmlFor={versionId}>
                  <Input
                    id={versionId}
                    className="w-24"
                    value={draft.modelVersion}
                    placeholder="1.0"
                    onChange={(event) =>
                      set({ modelVersion: event.target.value })
                    }
                  />
                </SettingRow>
              </SettingGroup>
              <p className="muted type-small">
                Changing the model affects future messages in this chat. Earlier replies stay as they are.
              </p>
            </>
          )}
          {tab === "collaboration" && (
            <>
              <SettingGroup title="Real-time collaboration">
                <SwitchSetting
                  label="Typing indicators"
                  description="See when others are typing"
                  checked={draft.typingIndicators}
                  onChange={(typingIndicators) => set({ typingIndicators })}
                />
              </SettingGroup>
              <SettingGroup title="Privacy">
                <SettingRow label="Your online status" description="Others can see when you are active">
                  <Badge tone="success">Visible</Badge>
                </SettingRow>
              </SettingGroup>
            </>
          )}
        </div>
      </ScrollFade>
      <PaneFooter className="justify-end gap-2">
        <Button variant="quiet" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={save}>Save changes</Button>
      </PaneFooter>
    </Modal>
  );
}
