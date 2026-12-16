"use client";

import { Segmented } from "@razzui/ui/inputs/Segmented";
import {
  ColorSetting,
  ColorSettings,
  QuickColorDots,
  QuickSlider,
  SelectSetting,
  SettingsPanel,
  SliderSetting,
} from "@/components/products/eigennote/toolbar/SettingControls";
import { setStrokeColor, setToolField, useToolSettings } from "@/lib/eigennote/ToolSettings";

/* The marker's popover and quick row; like the pen it paints in the shared stroke color, at its own width and opacity. */

const tips = [
  { value: "round" as const, label: "Round" },
  { value: "square" as const, label: "Square" },
];

export function MarkerSettings() {
  const { marker, strokeColor } = useToolSettings();
  return (
    <SettingsPanel title="Marker Settings">
      <SliderSetting label="Thickness" value={marker.thickness} min={10} max={100} onChange={(value) => setToolField("marker", "thickness", value)} />
      <SliderSetting label="Opacity" value={marker.opacity} min={0} max={100} onChange={(value) => setToolField("marker", "opacity", value)} />
      <SelectSetting label="Tip shape" value={marker.tip} options={tips} onChange={(value) => setToolField("marker", "tip", value)} />
      <SelectSetting
        label="Straight line"
        value={marker.straightLine}
        options={[
          { value: "hold", label: "Hold" },
          { value: "always", label: "Always" },
          { value: "never", label: "Never" },
        ]}
        onChange={(value) => setToolField("marker", "straightLine", value)}
      />
      <ColorSettings>
        <ColorSetting label="Color" value={strokeColor} onChange={setStrokeColor} />
      </ColorSettings>
    </SettingsPanel>
  );
}

export function MarkerQuickSettings() {
  const { marker, strokeColor } = useToolSettings();
  return (
    <>
      <QuickSlider label="Size" value={marker.thickness} min={10} max={100} className="min-w-[110px]" onChange={(value) => setToolField("marker", "thickness", value)} />
      <QuickSlider label="Opacity" value={marker.opacity} min={0} max={100} className="min-w-[110px]" readout={(value) => `${value}%`} onChange={(value) => setToolField("marker", "opacity", value)} />
      <Segmented variant="flat" size="sm" label="Tip shape" value={marker.tip} options={tips} onChange={(value) => setToolField("marker", "tip", value)} />
      <QuickColorDots label="Color" value={strokeColor} onChange={setStrokeColor} />
    </>
  );
}
