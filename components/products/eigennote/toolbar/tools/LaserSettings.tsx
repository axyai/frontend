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
import { setToolField, useToolSettings } from "@/lib/eigennote/ToolSettings";

/* The laser pointer's popover and quick row, after Notewise's pointer tool: Dot, Line, or Delay; the dot's size; and for Line and Delay how long before the mark fades, which is the trail's length for Line and the hold after the pointer lifts for Delay. Eigennote's five laser colors sit in the quick row. */

const laserTypes = [
  { value: "dot" as const, label: "Dot" },
  { value: "line" as const, label: "Line" },
  { value: "delay" as const, label: "Delay" },
];
const laserColors = [
  { id: "red", name: "Red", value: "#ef4444" },
  { id: "blue", name: "Blue", value: "#3b82f6" },
  { id: "green", name: "Green", value: "#22c55e" },
  { id: "amber", name: "Amber", value: "#f59e0b" },
  { id: "purple", name: "Purple", value: "#8b5cf6" },
];

/* The fade-out delay is kept in milliseconds and slid in tenths of a second. */
const fadeRange = { line: { min: 2, max: 30 }, delay: { min: 5, max: 100 } } as const;
const seconds = (tenths: number) => `${(tenths / 10).toFixed(1)}s`;

export function LaserSettings() {
  const { laser } = useToolSettings();
  const range = laser.type === "line" ? fadeRange.line : fadeRange.delay;
  const field = laser.type === "line" ? "lineFade" : "delayFade";
  return (
    <SettingsPanel title="Laser Settings">
      <SelectSetting label="Type" value={laser.type} options={laserTypes} onChange={(value) => setToolField("laser", "type", value)} />
      <SliderSetting label="Size" value={laser.size} min={4} max={40} onChange={(value) => setToolField("laser", "size", value)} />
      {laser.type !== "dot" && (
        <SliderSetting
          label="Fade-out delay"
          value={Math.round(laser[field] / 100)}
          min={range.min}
          max={range.max}
          readout={seconds}
          onChange={(tenths) => setToolField("laser", field, tenths * 100)}
        />
      )}
      <ColorSettings>
        <ColorSetting label="Color" value={laser.color} onChange={(hex) => setToolField("laser", "color", hex)} />
      </ColorSettings>
    </SettingsPanel>
  );
}

export function LaserQuickSettings() {
  const { laser } = useToolSettings();
  const range = laser.type === "line" ? fadeRange.line : fadeRange.delay;
  const field = laser.type === "line" ? "lineFade" : "delayFade";
  return (
    <>
      <Segmented variant="flat" size="sm" label="Type" value={laser.type} options={laserTypes} onChange={(value) => setToolField("laser", "type", value)} />
      <QuickSlider label="Size" value={laser.size} min={4} max={40} className="min-w-[100px]" onChange={(value) => setToolField("laser", "size", value)} />
      {laser.type !== "dot" && (
        <QuickSlider
          label="Fade-out"
          value={Math.round(laser[field] / 100)}
          min={range.min}
          max={range.max}
          readout={seconds}
          className="min-w-[120px]"
          onChange={(tenths) => setToolField("laser", field, tenths * 100)}
        />
      )}
      <QuickColorDots label="Color" value={laser.color} colors={laserColors} onChange={(hex) => setToolField("laser", "color", hex)} />
    </>
  );
}
