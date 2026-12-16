"use client";

import type { ComponentType, KeyboardEvent, ReactNode, Ref, SVGProps } from "react";
import { ColorField, colorPickerPreview } from "@razzui/ui/pickers/ColorPicker";
import { ColorRow, ColorSelect, swatchProps, type ColorOption, colorSwatchSolid, colorSwatch } from "@razzui/ui/pickers/ColorSelect";
import { Select } from "@razzui/ui/pickers/Select";
import { Slider } from "@razzui/ui/inputs/Slider";
import { Switch } from "@razzui/ui/inputs/Switch";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { quickColorOptions, TRANSPARENT_FILL } from "@/lib/eigennote/ToolSettings";
import { cn } from "@razzui/ui/lib/utils";

/* Port of Eigennote's toolbar/SettingControls.tsx on the kit's controls: the rows every tool's settings popover is built from, the compact pieces of the quick-settings row, and the toolbar's divider. */

export type ToolIcon = ComponentType<SVGProps<SVGSVGElement>>;

/* Store colors are hex strings; the pickers speak in option ids, so a palette hex becomes its option and anything else passes through as a custom hex. */
export function colorIdFor(hex: string, colors: readonly ColorOption[]) {
  return colors.find((color) => color.value === hex)?.id ?? hex;
}
export function colorValueFor(id: string, colors: readonly ColorOption[]) {
  return colors.find((color) => color.id === id)?.value ?? id;
}

/* The quick row's dots show the first five quick colors; the swatch pickers show all ten, and fills add None. */
export const quickFive: readonly ColorOption[] = quickColorOptions.slice(0, 5);
export const fillOptions: readonly ColorOption[] = [{ id: TRANSPARENT_FILL, name: "None", value: TRANSPARENT_FILL }, ...quickColorOptions];

export const lineTypeOptions = [
  { value: "full" as const, label: "Solid" },
  { value: "dashed" as const, label: "Dashed" },
  { value: "dotted" as const, label: "Dotted" },
];

/* The popover body: a 288px card padded 16px with 12px between rows under an xs medium heading. */
export function SettingsPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 p-4">
      <h3 className="type-tiny font-medium text-foreground">{title}</h3>
      {children}
    </div>
  );
}

/* A row is the label at the left in small muted type and the control at the right. */
export function SettingRow({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 items-center justify-between gap-3", className)}>
      <span className="shrink-0 type-tiny text-muted-foreground font-normal">{label}</span>
      <div className="flex min-w-0 items-center gap-2">{children}</div>
    </div>
  );
}

/* A label over its control, for the shape grid and the formatting toggles. */
export function SettingBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="type-tiny text-muted-foreground font-normal">{label}</span>
      {children}
    </div>
  );
}

export function SliderSetting({
  label,
  value,
  min,
  max,
  step = 1,
  readout = (current) => String(current),
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  readout?: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <SettingRow label={label}>
      <Slider aria-label={label} value={value} min={min} max={max} step={step} onChange={onChange} variant="flat" className="min-w-[100px] flex-1" />
      <output className="min-w-6 type-tiny tabular-nums text-muted-foreground align-right">{readout(value)}</output>
    </SettingRow>
  );
}

export function SelectSetting<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <SettingRow label={label}>
      <Select aria-label={label} value={value} onValueChange={(next) => onChange(next as T)} options={options} className="tool-panel-select h-8 w-[100px] [.tool-popover_&]:[&.control]:h-8 [.tool-popover_&]:[&.control]:min-h-8 [.tool-popover_&]:[&.control]:rounded-(--radius) [.tool-popover_&]:[&.control]:text-[12px]! [.tool-popover_&_*]:text-[12px]" />
    </SettingRow>
  );
}

export function SwitchSetting({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <SettingRow label={label}>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </SettingRow>
  );
}

/* Eigennote's PopoverAdvancedColorPicker trigger: a full-width field with a round swatch and the label, set 4px below the rows above it. */
export function ColorSetting({ label, value, onChange, allowTransparent = false }: { label: string; value: string; onChange: (hex: string) => void; allowTransparent?: boolean }) {
  return <ColorField label={label} value={value} onChange={onChange} allowTransparent={allowTransparent} compact className="h-9 w-full" />;
}
export function ColorSettings({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 pt-1">{children}</div>;
}

export function PanelNote({ children }: { children: ReactNode }) {
  return <p className="type-micro text-muted-foreground leading-[1.4]">{children}</p>;
}

/* A square glyph toggle: 32px in a popover, 28px in the quick row; the pressed one is the filled plate the active tool uses. A group of many (the shapes) roves one Tab stop through `tabIndex` and `onKeyDown`. */
export function ToolTile({
  label,
  pressed,
  onClick,
  size = "md",
  tabIndex,
  onKeyDown,
  ref,
  children,
}: {
  label: string;
  pressed: boolean;
  onClick: () => void;
  size?: "sm" | "md";
  tabIndex?: number;
  onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}) {
  return (
    <Tooltip content={label} labels>
      <button
        ref={ref}
        type="button"
        className={cn("inline-flex shrink-0 items-center justify-center border border-transparent rounded-(--radius-item) bg-transparent text-[color-mix(in_oklch,var(--foreground)_70%,transparent)] transition-[background-color,color,border-color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover hover:border-line hover:text-foreground aria-pressed:bg-foreground aria-pressed:border-foreground aria-pressed:text-background aria-pressed:shadow-(--lit-drop)", size === "sm" ? "size-7 [&>svg]:size-[15px]" : "size-8 [&>svg]:size-4")}
        aria-pressed={pressed}
        tabIndex={tabIndex}
        onClick={onClick}
        onKeyDown={onKeyDown}
      >
        {children}
      </button>
    </Tooltip>
  );
}

/* A quick-row slider: an 11px caption, the track filling the group's minimum width, and the value in tabular figures. */
export function QuickSlider({
  label,
  value,
  min,
  max,
  onChange,
  readout = (current) => String(current),
  className = "min-w-[120px]",
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  readout?: (value: number) => string;
  className?: string;
}) {
  return (
    <span className={cn("flex shrink-0 items-center gap-2 [.tool-quick-column_&]:w-full", className)}>
      <span className="type-micro text-muted-foreground whitespace-nowrap">{label}</span>
      <Slider aria-label={label} value={value} min={min} max={max} onChange={onChange} variant="flat" className="min-w-12 flex-1" />
      <output className="min-w-6 type-micro tabular-nums text-muted-foreground align-right">{readout(value)}</output>
    </span>
  );
}

/* A quick-row switch; the eraser and lasso put the switch first, LaTeX and shapes put the caption first. */
export function QuickSwitch({ label, checked, onChange, captionFirst = false }: { label: string; checked: boolean; onChange: (checked: boolean) => void; captionFirst?: boolean }) {
  const toggle = <Switch size="sm" checked={checked} onCheckedChange={onChange} aria-label={label} />;
  return (
    <label className="flex shrink-0 items-center gap-1.5 type-micro text-muted-foreground whitespace-nowrap">
      {!captionFirst && toggle}
      {label}
      {captionFirst && toggle}
    </label>
  );
}

/* Eigennote's QuickColorDots: five solid 20px dots, the chosen one ringed. */
export function QuickColorDots({ label, value, onChange, colors = quickFive }: { label: string; value: string; onChange: (hex: string) => void; colors?: readonly ColorOption[] }) {
  return <ColorRow solid label={label} colors={colors} value={colorIdFor(value, colors)} onChange={(id) => onChange(colorValueFor(id, colors))} />;
}

/* One 20px swatch that opens the full picker, for shape stroke and fill and the text color; a transparent fill shows a checkerboard. */
export function QuickColorSwatch({ label, value, onChange, colors = quickColorOptions }: { label: string; value: string; onChange: (hex: string) => void; colors?: readonly ColorOption[] }) {
  const id = colorIdFor(value, colors);
  return (
    <ColorSelect
      size="sm"
      label={label}
      colors={colors}
      allowCustom
      value={id}
      onChange={(next) => onChange(colorValueFor(next, colors))}
      trigger={
        <button type="button" className="color-select-trigger inline-flex size-7 shrink-0 items-center justify-center border-0 rounded-(--radius) bg-transparent transition-[background-color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover data-[state=open]:bg-surface-hover">
          {id === TRANSPARENT_FILL ? (
            <span className={cn("color-picker-preview-round size-5", colorPickerPreview)} data-transparent="" aria-hidden="true" />
          ) : (
            <span className={cn("block size-5", colorSwatch, colorSwatchSolid)} {...swatchProps(id, colors)} aria-hidden="true" />
          )}
        </button>
      }
    />
  );
}

export function QuickHint({ children }: { children: ReactNode }) {
  return <span className="type-micro text-muted-foreground italic whitespace-nowrap">{children}</span>;
}

/* The thin separator between the toolbar's groups, turned to match the bar. */
export function ToolbarDivider({ orientation = "horizontal" }: { orientation?: "horizontal" | "vertical" }) {
  return <span className={cn("shrink-0 bg-line", orientation === "vertical" ? "my-0.5 h-px w-5" : "mx-0.5 h-5 w-px")} aria-hidden="true" />;
}
