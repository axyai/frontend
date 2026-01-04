"use client";

import {
  ColorSetting,
  ColorSettings,
  QuickColorDots,
  QuickSlider,
  QuickSwitch,
  SettingsPanel,
  SliderSetting,
  SwitchSetting,
} from "@/components/products/eigennote/toolbar/SettingControls";
import { setToolField, useToolSettings } from "@/lib/eigennote/ToolSettings";

/* The LaTeX tool's quick row is Eigennote's; Eigennote has no LaTeX popover, so the popover repeats the quick row's three settings rather than opening empty. */

const latexColors = [
  { id: "black", name: "Black", value: "#000000" },
  { id: "red", name: "Red", value: "#ef4444" },
  { id: "blue", name: "Blue", value: "#3b82f6" },
  { id: "green", name: "Green", value: "#22c55e" },
  { id: "purple", name: "Purple", value: "#8b5cf6" },
];

export function LatexSettings() {
  const { latex } = useToolSettings();
  return (
    <SettingsPanel title="LaTeX Settings">
      <SliderSetting label="Size" value={latex.fontSize} min={12} max={48} onChange={(value) => setToolField("latex", "fontSize", value)} />
      <SwitchSetting label="Block" checked={latex.displayMode} onChange={(value) => setToolField("latex", "displayMode", value)} />
      <ColorSettings>
        <ColorSetting label="Color" value={latex.color} onChange={(hex) => setToolField("latex", "color", hex)} />
      </ColorSettings>
    </SettingsPanel>
  );
}

export function LatexQuickSettings() {
  const { latex } = useToolSettings();
  return (
    <>
      <QuickSlider label="Size" value={latex.fontSize} min={12} max={48} className="min-w-[110px]" onChange={(value) => setToolField("latex", "fontSize", value)} />
      <QuickSwitch captionFirst label="Block" checked={latex.displayMode} onChange={(value) => setToolField("latex", "displayMode", value)} />
      <QuickColorDots label="Color" value={latex.color} colors={latexColors} onChange={(hex) => setToolField("latex", "color", hex)} />
    </>
  );
}
