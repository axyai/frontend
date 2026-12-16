"use client";

import type { ComponentType } from "react";
import { Eraser, Hand, Highlighter, Image as ImageIcon, MessageSquarePlus, MousePointer2, PenTool, Pentagon, Ruler, Sigma, Table, Type, Zap } from "@razzui/ui/icons";
import type { ToolIcon } from "@/components/products/eigennote/toolbar/SettingControls";
import { CommentQuickSettings, CommentSettings } from "@/components/products/eigennote/toolbar/tools/CommentSettings";
import { EraserQuickSettings, EraserSettings } from "@/components/products/eigennote/toolbar/tools/EraserSettings";
import { HandQuickSettings } from "@/components/products/eigennote/toolbar/tools/HandSettings";
import { ImageQuickSettings } from "@/components/products/eigennote/toolbar/tools/ImageSettings";
import { LaserQuickSettings, LaserSettings } from "@/components/products/eigennote/toolbar/tools/LaserSettings";
import { LassoQuickSettings, LassoSettings } from "@/components/products/eigennote/toolbar/tools/LassoSettings";
import { LatexQuickSettings, LatexSettings } from "@/components/products/eigennote/toolbar/tools/LatexSettings";
import { MarkerQuickSettings, MarkerSettings } from "@/components/products/eigennote/toolbar/tools/MarkerSettings";
import { PenQuickSettings, PenSettings } from "@/components/products/eigennote/toolbar/tools/PenSettings";
import { RulerQuickSettings, RulerSettings } from "@/components/products/eigennote/toolbar/tools/RulerSettings";
import { ShapeQuickSettings, ShapeSettings } from "@/components/products/eigennote/toolbar/tools/ShapeSettings";
import { TableQuickSettings, TableSettings } from "@/components/products/eigennote/toolbar/tools/TableSettings";
import { TextQuickSettings, TextSettings } from "@/components/products/eigennote/toolbar/tools/TextSettings";
import { tools, toolShortcuts, type ToolType } from "@/lib/eigennote/ToolSettings";

/* Port of Eigennote's toolbar/constants.ts tool list: each tool in the store's order with its icon, its shortcuts, the popover its second click opens, and its quick-settings row. Images and the Hand have a quick-row hint but no popover, as in Eigennote. Comment, last, is the kit's proposal, shown only where the host offers comments. */

export type ToolDefinition = {
  id: ToolType;
  label: string;
  icon: ToolIcon;
  shortcuts: readonly string[];
  Settings?: ComponentType;
  Quick?: ComponentType;
};

const parts: Record<ToolType, Omit<ToolDefinition, "id" | "label" | "shortcuts">> = {
  lasso: { icon: MousePointer2, Settings: LassoSettings, Quick: LassoQuickSettings },
  pen: { icon: PenTool, Settings: PenSettings, Quick: PenQuickSettings },
  marker: { icon: Highlighter, Settings: MarkerSettings, Quick: MarkerQuickSettings },
  eraser: { icon: Eraser, Settings: EraserSettings, Quick: EraserQuickSettings },
  shapes: { icon: Pentagon, Settings: ShapeSettings, Quick: ShapeQuickSettings },
  text: { icon: Type, Settings: TextSettings, Quick: TextQuickSettings },
  latex: { icon: Sigma, Settings: LatexSettings, Quick: LatexQuickSettings },
  table: { icon: Table, Settings: TableSettings, Quick: TableQuickSettings },
  images: { icon: ImageIcon, Quick: ImageQuickSettings },
  laser: { icon: Zap, Settings: LaserSettings, Quick: LaserQuickSettings },
  ruler: { icon: Ruler, Settings: RulerSettings, Quick: RulerQuickSettings },
  hand: { icon: Hand, Quick: HandQuickSettings },
  comment: { icon: MessageSquarePlus, Settings: CommentSettings, Quick: CommentQuickSettings },
};

export const toolDefinitions: readonly ToolDefinition[] = tools.map((entry) => ({ ...entry, ...parts[entry.id], shortcuts: toolShortcuts[entry.id] ?? [] }));

export const toolDefinition = (id: ToolType) => toolDefinitions.find((entry) => entry.id === id) ?? toolDefinitions[0];
