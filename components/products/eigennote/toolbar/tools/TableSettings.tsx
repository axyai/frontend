"use client";

import {
  ColorSetting,
  ColorSettings,
  QuickSlider,
  SettingsPanel,
  SliderSetting,
  SwitchSetting,
} from "@/components/products/eigennote/toolbar/SettingControls";
import { setToolField, useToolSettings } from "@/lib/eigennote/ToolSettings";

/* The Table tool's popover and quick row: the grid a new table starts with, its headers, and its lines. */

export function TableSettings() {
  const { table } = useToolSettings();
  return (
    <SettingsPanel title="Table Settings">
      <SliderSetting label="Columns" value={table.columnCount} min={1} max={10} onChange={(value) => setToolField("table", "columnCount", value)} />
      <SliderSetting label="Rows" value={table.rowCount} min={1} max={10} onChange={(value) => setToolField("table", "rowCount", value)} />
      <SwitchSetting label="Column header" checked={table.columnHeader} onChange={(value) => setToolField("table", "columnHeader", value)} />
      <SwitchSetting label="Row header" checked={table.rowHeader} onChange={(value) => setToolField("table", "rowHeader", value)} />
      <SliderSetting label="Stroke width" value={table.strokeWidth} min={1} max={10} onChange={(value) => setToolField("table", "strokeWidth", value)} />
      <ColorSettings>
        <ColorSetting label="Stroke color" value={table.strokeColor} onChange={(hex) => setToolField("table", "strokeColor", hex)} />
        <ColorSetting label="Fill color" value={table.fillColor} onChange={(hex) => setToolField("table", "fillColor", hex)} allowTransparent />
      </ColorSettings>
    </SettingsPanel>
  );
}

export function TableQuickSettings() {
  const { table } = useToolSettings();
  return (
    <>
      <QuickSlider label="Cols" value={table.columnCount} min={1} max={10} className="min-w-[100px]" onChange={(value) => setToolField("table", "columnCount", value)} />
      <QuickSlider label="Rows" value={table.rowCount} min={1} max={10} className="min-w-[100px]" onChange={(value) => setToolField("table", "rowCount", value)} />
    </>
  );
}
