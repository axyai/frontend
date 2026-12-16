"use client";

import { Segmented } from "@razzui/ui/inputs/Segmented";
import { QuickSwitch, SelectSetting, SettingsPanel, SwitchSetting } from "@/components/products/eigennote/toolbar/SettingControls";
import { setToolField, useToolSettings } from "@/lib/eigennote/ToolSettings";

/* The ruler's popover and quick row, after Notewise's: which instrument lies on the page (a straight edge, a set square with its angles, or a protractor with its span), whether its size is fixed, and whether a pen snaps to its edge. The unit system it is graduated in is the account's, chosen in Settings under Units. */

const rulerTypes = [
  { value: "straight" as const, label: "Straight" },
  { value: "triangle" as const, label: "Triangle" },
  { value: "protractor" as const, label: "Protractor" },
];
const triangles = [
  { value: "45" as const, label: "45°, 45°" },
  { value: "30-60" as const, label: "30°, 60°" },
  { value: "60-30" as const, label: "60°, 30°" },
];
const spans = [
  { value: "180" as const, label: "180°" },
  { value: "360" as const, label: "360°" },
];

export function RulerSettings() {
  const { ruler } = useToolSettings();
  return (
    <SettingsPanel title="Ruler Settings">
      <SelectSetting label="Type" value={ruler.type} options={rulerTypes} onChange={(value) => setToolField("ruler", "type", value)} />
      {ruler.type === "triangle" && <SelectSetting label="Angles" value={ruler.triangle} options={triangles} onChange={(value) => setToolField("ruler", "triangle", value)} />}
      {ruler.type === "protractor" && <SelectSetting label="Span" value={ruler.protractor} options={spans} onChange={(value) => setToolField("ruler", "protractor", value)} />}
      <SwitchSetting label="Fix size" checked={ruler.fixSize} onChange={(value) => setToolField("ruler", "fixSize", value)} />
      <SwitchSetting label="Snap pen to edge" checked={ruler.snap} onChange={(value) => setToolField("ruler", "snap", value)} />
    </SettingsPanel>
  );
}

export function RulerQuickSettings() {
  const { ruler } = useToolSettings();
  return (
    <>
      <Segmented variant="flat" size="sm" label="Type" value={ruler.type} options={rulerTypes} onChange={(value) => setToolField("ruler", "type", value)} />
      {ruler.type === "triangle" && <Segmented variant="flat" size="sm" label="Angles" value={ruler.triangle} options={triangles} onChange={(value) => setToolField("ruler", "triangle", value)} />}
      {ruler.type === "protractor" && <Segmented variant="flat" size="sm" label="Span" value={ruler.protractor} options={spans} onChange={(value) => setToolField("ruler", "protractor", value)} />}
      <QuickSwitch label="Fix size" checked={ruler.fixSize} onChange={(value) => setToolField("ruler", "fixSize", value)} />
      <QuickSwitch label="Snap" checked={ruler.snap} onChange={(value) => setToolField("ruler", "snap", value)} />
    </>
  );
}
