"use client";

import { createContext, useContext } from "react";
import { RotateCcw } from "@razzui/ui/icons";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Button } from "@razzui/ui/buttons/Button";
import { QuickHint, QuickSwitch, SettingsPanel, SwitchSetting } from "@/components/products/eigennote/toolbar/SettingControls";
import { setToolField, useToolSettings } from "@/lib/eigennote/ToolSettings";

/* The Comment tool's popover and quick row (a proposal: Eigennote has no comments). One setting, Show resolved, which the Board's comment layers read. When the board's comments could not be loaded, both say so with Try again, which the toolbar hands down from the host through CommentToolStatusContext. */

export type CommentToolStatus = { state: "ready" | "loading" | "error"; onRetry?: () => void };

export const CommentToolStatusContext = createContext<CommentToolStatus>({ state: "ready" });

export function CommentSettings() {
  const { comment } = useToolSettings();
  const status = useContext(CommentToolStatusContext);
  return (
    <SettingsPanel title="Comment Settings">
      {status.state === "error" && (
        <Alert
          tone="failure"
          title="Could not load the comments"
          actions={
            status.onRetry && (
              <Button variant="quiet" className="h-7 min-h-7 px-2 type-tiny" onClick={status.onRetry}>
                <RotateCcw aria-hidden="true" />
                Retry
              </Button>
            )
          }
        />
      )}
      <SwitchSetting label="Show resolved" checked={comment.showResolved} onChange={(value) => setToolField("comment", "showResolved", value)} />
    </SettingsPanel>
  );
}

export function CommentQuickSettings() {
  const { comment } = useToolSettings();
  const status = useContext(CommentToolStatusContext);
  if (status.state === "error")
    return (
      <>
        <QuickHint>Could not load the comments.</QuickHint>
        {status.onRetry && (
          <Button variant="quiet" className="h-7 min-h-7 shrink-0 px-2 type-tiny" onClick={status.onRetry}>
            <RotateCcw aria-hidden="true" />
            Retry
          </Button>
        )}
      </>
    );
  return <QuickSwitch label="Show resolved" checked={comment.showResolved} onChange={(value) => setToolField("comment", "showResolved", value)} />;
}
