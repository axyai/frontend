"use client";

import { useRef, type KeyboardEvent } from "react";
import { ArrowRight, AudioWaveform, Axis3d, Braces, ChartSpline, Circle, Cone, Cuboid, Cylinder, Diamond, Globe, Hexagon, MessageSquare, Minus, RectangleHorizontal, Spline, Square, Star, Tent, TrendingUp, Triangle, Waves } from "@razzui/ui/icons";
import { Segmented } from "@razzui/ui/inputs/Segmented";
import {
  ColorSetting,
  ColorSettings,
  fillOptions,
  lineTypeOptions,
  QuickColorSwatch,
  QuickSlider,
  QuickSwitch,
  SelectSetting,
  SettingBlock,
  SettingRow,
  SettingsPanel,
  SliderSetting,
  ToolTile,
  type ToolIcon,
} from "@/components/products/eigennote/toolbar/SettingControls";
import { setToolField, shapeOptions, solidShapes, useToolSettings, type LineCap, type ShapeId } from "@/lib/eigennote/ToolSettings";
import { cn } from "@razzui/ui/lib/utils";

/* The Shapes tool's popover and quick row: Eigennote's 22 shapes as glyph tiles, in a seven-column grid in the popover and wrapping in the quick row, where N-gon adds its side count and the solids their back lines. Line and Arrow add Route, Straight or Elbow, which is the kit's (their ends bind to what they are drawn to, lib/eigennote/canvas/connectors.ts; beyond the port). */

export const shapeIcons: Record<ShapeId, ToolIcon> = {
  rectangle: Square,
  circle: Circle,
  triangle: Triangle,
  line: Minus,
  diamond: Diamond,
  star: Star,
  arrow: ArrowRight,
  parallelogram: RectangleHorizontal,
  trapezoid: Tent,
  ngon: Hexagon,
  bezier: Spline,
  sine: AudioWaveform,
  cosine: Waves,
  parabola: ChartSpline,
  cubic: TrendingUp,
  axes: Axis3d,
  braces: Braces,
  bubble: MessageSquare,
  cube: Cuboid,
  sphere: Globe,
  cone: Cone,
  cylinder: Cylinder,
};

/* Glyph adjustments so a generic icon reads as its shape; Eigennote turns its line glyph 45 degrees too. */
const shapeGlyphClass: Partial<Record<ShapeId, string>> = {
  line: "-rotate-45",
  parallelogram: "-skew-x-12",
};

/* How a line or an arrow runs between its ends (the kit's connectors, beyond the port). */
const routeOptions = [
  { value: "straight" as const, label: "Straight" },
  { value: "elbow" as const, label: "Elbow" },
];
const isConnectorId = (shape: ShapeId) => shape === "line" || shape === "arrow";

const capOptions: { value: LineCap; label: string }[] = [
  { value: "nothing", label: "None" },
  { value: "arrow", label: "Arrow" },
  { value: "filled-triangle", label: "Triangle" },
  { value: "circle", label: "Circle" },
  { value: "square", label: "Square" },
];

/* Twenty-two pressed-state tiles are one Tab stop, the chosen shape: the arrows walk the tiles in reading order and Home and End jump to the ends, and Space or Enter presses the one focused, as in a toolbar. */
export function ShapeGrid({ value, size = "md", className }: { value: ShapeId; size?: "sm" | "md"; className?: string }) {
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const count = shapeOptions.length;
    const forward = event.key === "ArrowDown" || event.key === (rtl ? "ArrowLeft" : "ArrowRight");
    const back = event.key === "ArrowUp" || event.key === (rtl ? "ArrowRight" : "ArrowLeft");
    const next = event.key === "Home" ? 0 : event.key === "End" ? count - 1 : forward ? (index + 1) % count : back ? (index - 1 + count) % count : null;
    if (next === null) return;
    event.preventDefault();
    tiles.current[next]?.focus();
  };
  return (
    <div role="group" aria-label="Shape" className={className}>
      {shapeOptions.map((shape, index) => {
        const Glyph = shapeIcons[shape.id];
        return (
          <ToolTile
            key={shape.id}
            ref={(node) => {
              tiles.current[index] = node;
            }}
            label={shape.name}
            size={size}
            pressed={value === shape.id}
            tabIndex={value === shape.id ? 0 : -1}
            onClick={() => setToolField("shapes", "activeShape", shape.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            <Glyph className={shapeGlyphClass[shape.id]} aria-hidden="true" />
          </ToolTile>
        );
      })}
    </div>
  );
}

export function ShapeSettings() {
  const { shapes } = useToolSettings();
  return (
    <SettingsPanel title="Shape Settings">
      <SettingBlock label="Shape">
        <ShapeGrid value={shapes.activeShape} className="grid grid-cols-7 gap-1" />
      </SettingBlock>
      {isConnectorId(shapes.activeShape) && (
        <SettingRow label="Route">
          <Segmented size="sm" label="Route" value={shapes.connector} options={routeOptions} onChange={(value) => setToolField("shapes", "connector", value)} />
        </SettingRow>
      )}
      <SelectSetting label="Line type" value={shapes.lineType} options={lineTypeOptions} onChange={(value) => setToolField("shapes", "lineType", value)} />
      <SliderSetting label="Stroke width" value={shapes.strokeWidth} min={1} max={20} onChange={(value) => setToolField("shapes", "strokeWidth", value)} />
      <SelectSetting label="Start cap" value={shapes.startCap} options={capOptions} onChange={(value) => setToolField("shapes", "startCap", value)} />
      <SelectSetting label="End cap" value={shapes.endCap} options={capOptions} onChange={(value) => setToolField("shapes", "endCap", value)} />
      <ColorSettings>
        <ColorSetting label="Stroke color" value={shapes.strokeColor} onChange={(hex) => setToolField("shapes", "strokeColor", hex)} />
        <ColorSetting label="Fill color" value={shapes.fillColor} onChange={(hex) => setToolField("shapes", "fillColor", hex)} allowTransparent />
      </ColorSettings>
    </SettingsPanel>
  );
}

export function ShapeQuickSettings() {
  const { shapes } = useToolSettings();
  return (
    <>
      <ShapeGrid size="sm" value={shapes.activeShape} className={cn("flex shrink-0 flex-wrap items-center gap-1 max-w-90 [.tool-quick-column_&]:w-full")} />
      {isConnectorId(shapes.activeShape) && <Segmented variant="flat" size="sm" label="Route" value={shapes.connector} options={routeOptions} onChange={(value) => setToolField("shapes", "connector", value)} className="shrink-0" />}
      {shapes.activeShape === "ngon" && (
        <QuickSlider label="Sides" value={shapes.vertexCount} min={3} max={12} className="min-w-[100px]" onChange={(value) => setToolField("shapes", "vertexCount", value)} />
      )}
      {solidShapes.includes(shapes.activeShape) && (
        <QuickSwitch captionFirst label="Back lines" checked={shapes.show3dLines} onChange={(value) => setToolField("shapes", "show3dLines", value)} />
      )}
      <QuickSlider label="Stroke" value={shapes.strokeWidth} min={1} max={20} className="min-w-[100px]" onChange={(value) => setToolField("shapes", "strokeWidth", value)} />
      <span className="flex shrink-0 items-center gap-1">
        <QuickColorSwatch label="Stroke color" value={shapes.strokeColor} onChange={(hex) => setToolField("shapes", "strokeColor", hex)} />
        <QuickColorSwatch label="Fill color" value={shapes.fillColor} colors={fillOptions} onChange={(hex) => setToolField("shapes", "fillColor", hex)} />
      </span>
    </>
  );
}
