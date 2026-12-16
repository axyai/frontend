"use client";

import { useState } from "react";
import { ArrowLeftRight } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { ChipGroup } from "@razzui/ui/inputs/ChipGroup";
import { Field } from "@razzui/ui/inputs/Field";
import { Input } from "@razzui/ui/inputs/Input";
import { Select } from "@razzui/ui/pickers/Select";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import {
  convertUnits,
  formatUnitResult,
  unitCategories,
  type UnitCategoryId,
} from "@razzui/ui/lib/units";

/* Port of Eigennote's panels/UnitConverter.tsx, the body of the Unit Converter drawer: the categories as a ChipGroup, a value with its source unit, a swap button, and the converted value with its target unit, each labeled through the kit's Field. A value that is not a number says so under the field rather than showing a dash. Conversion is the local table in @razzui/ui/lib/units; nothing is sent anywhere. */
export function UnitConverter() {
  const [categoryId, setCategoryId] = useState<UnitCategoryId>("length");
  const category =
    unitCategories.find((entry) => entry.id === categoryId) ?? unitCategories[0];
  const [from, setFrom] = useState(category.units[0].key);
  const [to, setTo] = useState(category.units[1].key);
  const [input, setInput] = useState("1");

  const value = input.trim() ? Number(input) : Number.NaN;
  const unreadable = input.trim() !== "" && !Number.isFinite(value);
  const converted = convertUnits(value, category.id, from, to);
  const hasResult = Number.isFinite(converted);
  const result = hasResult ? formatUnitResult(converted) : "-";
  const unitName = (key: string) =>
    category.units.find((unit) => unit.key === key)?.name ?? key;
  const options = category.units.map((unit) => ({
    value: unit.key,
    label: `${unit.key} (${unit.name})`,
  }));

  const chooseCategory = (next: UnitCategoryId | null) => {
    const entry = unitCategories.find((candidate) => candidate.id === next);
    if (!entry) return;
    setCategoryId(entry.id);
    setFrom(entry.units[0].key);
    setTo(entry.units[1].key);
  };
  const swap = () => {
    setFrom(to);
    setTo(from);
    if (hasResult) setInput(result);
  };

  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <ChipGroup
        label="Category"
        size="sm"
        options={unitCategories.map((entry) => ({ value: entry.id, label: entry.label }))}
        value={categoryId}
        onChange={chooseCategory}
      />
      <Field label="From" error={unreadable ? "Enter a number, such as 2.5 or 6.02e23." : undefined}>
        {(control) => (
          <div className="flex items-center gap-2">
            <Input
              {...control}
              inputMode="decimal"
              autoComplete="off"
              placeholder="Enter value"
              className="tabular-nums"
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
            <Select aria-label="From unit" className="w-32 shrink-0" value={from} onValueChange={setFrom} options={options} />
          </div>
        )}
      </Field>
      <div className="flex justify-center">
        <Tooltip content="Swap units" labels>
          <Button icon variant="quiet" onClick={swap}>
            <ArrowLeftRight className="[transform:rotate(90deg)]" />
          </Button>
        </Tooltip>
      </div>
      <Field label="To">
        {(control) => (
          <div className="flex items-center gap-2">
            <output id={control.id} data-part="unit-result" className="flex h-(--control-height) min-w-0 flex-1 select-all items-center px-3 tabular-nums border border-line rounded-(--radius) bg-panel text-foreground type-base shadow-(--lit-recessed)">
              {result}
            </output>
            <Select aria-label="To unit" className="w-32 shrink-0" value={to} onValueChange={setTo} options={options} />
          </div>
        )}
      </Field>
      {hasResult && (
        <p className="muted type-tiny tabular-nums" aria-live="polite">
          {input.trim()} {unitName(from)} = {result} {unitName(to)}
        </p>
      )}
    </div>
  );
}
