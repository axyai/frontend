"use client";

import { Segmented } from "@razzui/ui/inputs/Segmented";
import { QuickSwitch, SelectSetting, SettingsPanel, SwitchSetting } from "@/components/products/eigennote/toolbar/SettingControls";
import { setToolField, useToolSettings } from "@/lib/eigennote/ToolSettings";

/* The Select tool's popover and quick row; Eigennote calls its settings the lasso's. Snap to objects and Snap to ruling are the kit's (beyond the port): moving or resizing snaps to the other objects on the page, and a move's top left to the page's own ruling; holding Mod during a drag suspends both. */

const lassoTypes = [
  { value: "freeform" as const, label: "Freeform" },
  { value: "rectangle" as const, label: "Rectangle" },
];

export function LassoSettings() {
  const { lasso } = useToolSettings();
  return (
    <SettingsPanel title="Lasso Settings">
      <SelectSetting label="Type" value={lasso.type} options={lassoTypes} onChange={(value) => setToolField("lasso", "type", value)} />
      <SwitchSetting label="Select locked objects" checked={lasso.selectLocked} onChange={(value) => setToolField("lasso", "selectLocked", value)} />
      <SwitchSetting label="Full selection only" checked={lasso.fullSelectionOnly} onChange={(value) => setToolField("lasso", "fullSelectionOnly", value)} />
      <SwitchSetting label="Snap to objects" checked={lasso.snapObjects} onChange={(value) => setToolField("lasso", "snapObjects", value)} />
      <SwitchSetting label="Snap to ruling" checked={lasso.snapRuling} onChange={(value) => setToolField("lasso", "snapRuling", value)} />
    </SettingsPanel>
  );
}

export function LassoQuickSettings() {
  const { lasso } = useToolSettings();
  return (
    <>
      <Segmented variant="flat" size="sm" label="Type" value={lasso.type} options={lassoTypes} onChange={(value) => setToolField("lasso", "type", value)} />
      <QuickSwitch label="Full selection" checked={lasso.fullSelectionOnly} onChange={(value) => setToolField("lasso", "fullSelectionOnly", value)} />
      <QuickSwitch label="Snap to objects" checked={lasso.snapObjects} onChange={(value) => setToolField("lasso", "snapObjects", value)} />
      <QuickSwitch label="Snap to ruling" checked={lasso.snapRuling} onChange={(value) => setToolField("lasso", "snapRuling", value)} />
    </>
  );
}
