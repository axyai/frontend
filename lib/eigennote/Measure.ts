"use client";

import { useSyncExternalStore } from "react";

/* The unit system the reader measures in, an account preference rather than a tool setting: the ruler's graduations and the length it reads out follow it, and anything else that measures can read the same choice. A page is drawn at 96 pixels to the inch (794 by 1123 units for A4), so every system is a spacing in page units. Module memory like the other local preferences: it survives navigation and resets on reload. */

export const PAGE_UNITS_PER_INCH = 96;

export type MeasurementSystem = "metric" | "metric-mm" | "imperial" | "points" | "pixels";

export type MeasurementScale = {
  id: MeasurementSystem;
  label: string;
  description: string;
  /* What a graduation reads in. */
  unit: string;
  /* Page units between minor graduations; a mid-length one every `mid` of them and a labeled major one every `major`. */
  minor: number;
  mid: number;
  major: number;
  /* Page units in one labeled unit, so a major graduation's label is its distance divided by this. */
  perUnit: number;
  /* Decimal places in a length read out. */
  precision: number;
};

const MM = PAGE_UNITS_PER_INCH / 25.4;
const POINT = PAGE_UNITS_PER_INCH / 72;

export const measurementScales: readonly MeasurementScale[] = [
  { id: "metric", label: "Metric, centimeters", description: "Millimeters between centimeters", unit: "cm", minor: MM, mid: 5, major: 10, perUnit: MM * 10, precision: 1 },
  { id: "metric-mm", label: "Metric, millimeters", description: "Labeled every ten millimeters", unit: "mm", minor: MM, mid: 5, major: 10, perUnit: MM, precision: 0 },
  { id: "imperial", label: "Imperial, inches", description: "Sixteenths between inches", unit: "in", minor: PAGE_UNITS_PER_INCH / 16, mid: 4, major: 16, perUnit: PAGE_UNITS_PER_INCH, precision: 2 },
  { id: "points", label: "Typographic, points", description: "Six point steps, picas at twelve", unit: "pt", minor: POINT * 6, mid: 2, major: 12, perUnit: POINT, precision: 0 },
  { id: "pixels", label: "Pixels", description: "Page units, as the canvas counts them", unit: "px", minor: 10, mid: 5, major: 10, perUnit: 1, precision: 0 },
];

export const measurementScale = (id: MeasurementSystem): MeasurementScale => measurementScales.find((scale) => scale.id === id) ?? measurementScales[0];

/* A length in page units as the system writes it: "15.0 cm", "6.00 in". */
export function formatLength(units: number, id: MeasurementSystem) {
  const scale = measurementScale(id);
  return `${(units / scale.perUnit).toFixed(scale.precision)} ${scale.unit}`;
}

let system: MeasurementSystem = "metric";
const listeners = new Set<() => void>();

export function useMeasurementSystem(): MeasurementSystem {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => system,
    () => "metric",
  );
}

export const getMeasurementSystem = () => system;

export function setMeasurementSystem(next: MeasurementSystem) {
  if (next === system) return;
  system = next;
  listeners.forEach((listener) => listener());
}
