"use client";

import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, Underline } from "@razzui/ui/icons";
import { Segmented } from "@razzui/ui/inputs/Segmented";
import {
  ColorSetting,
  ColorSettings,
  QuickColorSwatch,
  QuickSlider,
  SelectSetting,
  SettingBlock,
  SettingsPanel,
  SliderSetting,
  ToolTile,
} from "@/components/products/eigennote/toolbar/SettingControls";
import { setToolField, useToolSettings } from "@/lib/eigennote/ToolSettings";

/* The Text tool's popover and quick row: size, the bold, italic, and underline toggles, alignment, and color. */

function FormatToggles({ size = "md" }: { size?: "sm" | "md" }) {
  const { text } = useToolSettings();
  const toggles = [
    { key: "bold" as const, label: "Bold", Glyph: Bold },
    { key: "italic" as const, label: "Italic", Glyph: Italic },
    { key: "underline" as const, label: "Underline", Glyph: Underline },
  ];
  return (
    <div role="group" aria-label="Formatting" className="flex shrink-0 items-center gap-1">
      {toggles.map(({ key, label, Glyph }) => (
        <ToolTile key={key} label={label} size={size} pressed={text[key]} onClick={() => setToolField("text", key, !text[key])}>
          <Glyph aria-hidden="true" />
        </ToolTile>
      ))}
    </div>
  );
}

export function TextSettings() {
  const { text } = useToolSettings();
  return (
    <SettingsPanel title="Text Settings">
      <SliderSetting label="Font size" value={text.fontSize} min={8} max={72} onChange={(value) => setToolField("text", "fontSize", value)} />
      <SettingBlock label="Formatting">
        <FormatToggles />
      </SettingBlock>
      <SelectSetting
        label="Alignment"
        value={text.alignment}
        options={[
          { value: "left", label: "Left" },
          { value: "center", label: "Center" },
          { value: "right", label: "Right" },
        ]}
        onChange={(value) => setToolField("text", "alignment", value)}
      />
      <ColorSettings>
        <ColorSetting label="Text color" value={text.color} onChange={(hex) => setToolField("text", "color", hex)} />
      </ColorSettings>
    </SettingsPanel>
  );
}

export function TextQuickSettings() {
  const { text } = useToolSettings();
  return (
    <>
      <QuickSlider label="Size" value={text.fontSize} min={8} max={72} className="min-w-[110px]" onChange={(value) => setToolField("text", "fontSize", value)} />
      <FormatToggles size="sm" />
      <Segmented variant="flat"
        size="sm"
        label="Alignment"
        value={text.alignment}
        options={[
          { value: "left", label: <AlignLeft aria-hidden="true" />, name: "Left" },
          { value: "center", label: <AlignCenter aria-hidden="true" />, name: "Center" },
          { value: "right", label: <AlignRight aria-hidden="true" />, name: "Right" },
        ]}
        onChange={(value) => setToolField("text", "alignment", value)}
      />
      <QuickColorSwatch label="Text color" value={text.color} onChange={(hex) => setToolField("text", "color", hex)} />
    </>
  );
}
