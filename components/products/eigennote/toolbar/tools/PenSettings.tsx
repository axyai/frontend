"use client";

import {
  ColorSetting,
  ColorSettings,
  lineTypeOptions,
  PanelNote,
  QuickColorDots,
  QuickSlider,
  SelectSetting,
  SettingsPanel,
  SliderSetting,
} from "@/components/products/eigennote/toolbar/SettingControls";
import { Segmented } from "@razzui/ui/inputs/Segmented";
import { setStrokeColor, setToolField, useToolSettings } from "@/lib/eigennote/ToolSettings";

/* The pen's popover and quick row, ported from Eigennote's ToolSettingsPanel and QuickSettingsRow. The pen draws in the shared stroke color. */

const penTypes = [
  { value: "ballpoint" as const, label: "Ballpoint" },
  { value: "fountain" as const, label: "Fountain" },
  { value: "brush" as const, label: "Brush" },
];

export function PenSettings() {
  const { pen, strokeColor } = useToolSettings();
  return (
    <SettingsPanel title="Pen Settings">
      <SelectSetting label="Pen type" value={pen.type} options={penTypes} onChange={(value) => setToolField("pen", "type", value)} />
      <SelectSetting label="Line type" value={pen.lineType} options={lineTypeOptions} onChange={(value) => setToolField("pen", "lineType", value)} />
      <SliderSetting label="Thickness" value={pen.thickness} min={1} max={30} onChange={(value) => setToolField("pen", "thickness", value)} />
      <SliderSetting label="Pressure" value={pen.pressureSensitivity} min={1} max={10} onChange={(value) => setToolField("pen", "pressureSensitivity", value)} />
      <SliderSetting label="Stabilization" value={pen.stabilization} min={1} max={10} onChange={(value) => setToolField("pen", "stabilization", value)} />
      <SelectSetting
        label="Latency"
        value={pen.latencyMode}
        options={[
          { value: "standard", label: "Standard" },
          { value: "fast", label: "Fast (experimental)" },
        ]}
        onChange={(value) => setToolField("pen", "latencyMode", value)}
      />
      <PanelNote>Fast draws slightly ahead of the pen to hide lag. It can overshoot on sharp turns.</PanelNote>
      <ColorSettings>
        <ColorSetting label="Stroke color" value={strokeColor} onChange={setStrokeColor} />
      </ColorSettings>
    </SettingsPanel>
  );
}

export function PenQuickSettings() {
  const { pen, strokeColor } = useToolSettings();
  return (
    <>
      <Segmented variant="flat" size="sm" label="Pen type" value={pen.type} options={penTypes} onChange={(value) => setToolField("pen", "type", value)} />
      <QuickSlider label="Thickness" value={pen.thickness} min={1} max={30} onChange={(value) => setToolField("pen", "thickness", value)} />
      <Segmented variant="flat"
        size="sm"
        label="Line type"
        value={pen.lineType}
        mono
        options={[
          { value: "full", label: "\u2501", name: "Solid" },
          { value: "dashed", label: "\u254c", name: "Dashed" },
          { value: "dotted", label: "\u2508", name: "Dotted" },
        ]}
        onChange={(value) => setToolField("pen", "lineType", value)}
      />
      <QuickColorDots label="Stroke color" value={strokeColor} onChange={setStrokeColor} />
    </>
  );
}
