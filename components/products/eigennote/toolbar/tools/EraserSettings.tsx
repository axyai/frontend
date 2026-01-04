"use client";

import {
  QuickSlider,
  QuickSwitch,
  SelectSetting,
  SettingsPanel,
  SliderSetting,
  SwitchSetting,
} from "@/components/products/eigennote/toolbar/SettingControls";
import { setToolField, useToolSettings } from "@/lib/eigennote/ToolSettings";

/* The eraser's popover and quick row. Switch tool after returns to the tool used before the eraser. */

export function EraserSettings() {
  const { eraser } = useToolSettings();
  return (
    <SettingsPanel title="Eraser Settings">
      <SliderSetting label="Size" value={eraser.size} min={1} max={10} onChange={(value) => setToolField("eraser", "size", value)} />
      <SelectSetting
        label="Erase type"
        value={eraser.eraseType}
        options={[
          { value: "pen", label: "Pen" },
          { value: "marker", label: "Marker" },
          { value: "shapes", label: "Shapes" },
          { value: "text", label: "Text" },
          { value: "images", label: "Images" },
          { value: "tables", label: "Tables" },
        ]}
        onChange={(value) => setToolField("eraser", "eraseType", value)}
      />
      <SwitchSetting label="Erase entire object" checked={eraser.entireObject} onChange={(value) => setToolField("eraser", "entireObject", value)} />
      <SwitchSetting label="Erase locked objects" checked={eraser.eraseLocked} onChange={(value) => setToolField("eraser", "eraseLocked", value)} />
      <SwitchSetting label="Switch tool after" checked={eraser.switchAfter} onChange={(value) => setToolField("eraser", "switchAfter", value)} />
    </SettingsPanel>
  );
}

export function EraserQuickSettings() {
  const { eraser } = useToolSettings();
  return (
    <>
      <QuickSlider label="Size" value={eraser.size} min={1} max={10} onChange={(value) => setToolField("eraser", "size", value)} />
      <QuickSwitch label="Entire object" checked={eraser.entireObject} onChange={(value) => setToolField("eraser", "entireObject", value)} />
    </>
  );
}
