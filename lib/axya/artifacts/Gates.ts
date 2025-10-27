import { failed, type Read } from "./Json";

/* The logic circuit artifact: a gate netlist (inputs, outputs, and one `name = GATE(a, b)` per line), checked to be combinational, evaluated for any setting of its inputs, tabulated, and laid out left to right in the layered way (each gate a column after everything it reads, a wire that skips columns passing through a slot of its own in each, gates ordered by where their inputs come from so wires cross as little as they can, and each wire's vertical run in a lane of its own between columns). No React. */

export type GateKind = "AND" | "OR" | "NOT" | "NAND" | "NOR" | "XOR" | "XNOR" | "BUF";
export type Gate = { name: string; kind: GateKind; inputs: string[]; line: number };
export type Netlist = { inputs: string[]; outputs: string[]; gates: Gate[]; order: Gate[] };

export const gateLimits = { inputs: 10, tableInputs: 6, gates: 48, fanIn: 4 };

const kinds: GateKind[] = ["AND", "OR", "NOT", "NAND", "NOR", "XOR", "XNOR", "BUF"];
const nameShape = /^[A-Za-z_][A-Za-z0-9_']*$/;

export function parseNetlist(content: string): Read<Netlist> {
  let inputs: string[] | null = null;
  let outputs: string[] | null = null;
  const gates: Gate[] = [];
  const lines = content.split("\n");
  for (const [index, raw] of lines.entries()) {
    const line = raw.replace(/(?:\/\/|#|--).*$/, "").trim();
    if (!line) continue;
    const declaration = /^(inputs?|outputs?)\s*:?\s*(.*)$/i.exec(line);
    if (declaration && !/=/.test(line)) {
      const names = declaration[2].split(/[\s,]+/).filter(Boolean);
      const bad = names.find((name) => !nameShape.test(name));
      if (bad) return failed(`Line ${index + 1}: "${bad}" is not a signal name.`);
      if (declaration[1].toLowerCase().startsWith("input")) inputs = [...(inputs ?? []), ...names];
      else outputs = [...(outputs ?? []), ...names];
      continue;
    }
    const assignment = /^([A-Za-z_][A-Za-z0-9_']*)\s*=\s*([A-Za-z]+)\s*\(([^)]*)\)$/.exec(line);
    if (!assignment) return failed(`Line ${index + 1} is not "name = GATE(a, b)": ${line}`);
    const kind = assignment[2].toUpperCase() as GateKind;
    if (!kinds.includes(kind)) return failed(`Line ${index + 1}: ${assignment[2]} is not a gate; use AND, OR, NOT, NAND, NOR, XOR, XNOR, or BUF.`);
    const args = assignment[3].split(",").map((entry) => entry.trim()).filter(Boolean);
    const bad = args.find((name) => !nameShape.test(name));
    if (bad) return failed(`Line ${index + 1}: "${bad}" is not a signal name.`);
    if ((kind === "NOT" || kind === "BUF") && args.length !== 1) return failed(`Line ${index + 1}: ${kind} takes one input.`);
    if (kind !== "NOT" && kind !== "BUF" && (args.length < 2 || args.length > gateLimits.fanIn)) return failed(`Line ${index + 1}: ${kind} takes two to ${gateLimits.fanIn} inputs.`);
    if (gates.some((gate) => gate.name === assignment[1])) return failed(`Line ${index + 1}: ${assignment[1]} is defined twice.`);
    gates.push({ name: assignment[1], kind, inputs: args, line: index + 1 });
  }
  if (gates.length === 0) return failed("The circuit has no gates; write one per line, such as S = XOR(A, B).");
  if (gates.length > gateLimits.gates) return failed(`The circuit has ${gates.length} gates; up to ${gateLimits.gates} are drawn here.`);
  const defined = new Set(gates.map((gate) => gate.name));
  const used = new Set(gates.flatMap((gate) => gate.inputs));
  const declaredInputs = inputs ?? [...used].filter((name) => !defined.has(name));
  const clash = declaredInputs.find((name) => defined.has(name));
  if (clash) return failed(`${clash} is an input and also the output of a gate.`);
  const undefinedName = [...used].find((name) => !defined.has(name) && !declaredInputs.includes(name));
  if (undefinedName) return failed(`${undefinedName} is read by a gate but is neither an input nor a gate's output.`);
  if (declaredInputs.length === 0) return failed("The circuit has no inputs.");
  if (declaredInputs.length > gateLimits.inputs) return failed(`The circuit has ${declaredInputs.length} inputs; up to ${gateLimits.inputs} are drawn here.`);
  const declaredOutputs = outputs ?? gates.filter((gate) => !used.has(gate.name)).map((gate) => gate.name);
  const unknownOutput = declaredOutputs.find((name) => !defined.has(name) && !declaredInputs.includes(name));
  if (unknownOutput) return failed(`The output ${unknownOutput} is not a signal of the circuit.`);
  /* Gates in an order where each comes after what it reads; a gate left over sits on a loop. */
  const order: Gate[] = [];
  const ready = new Set(declaredInputs);
  const left = [...gates];
  while (left.length) {
    const at = left.findIndex((gate) => gate.inputs.every((name) => ready.has(name)));
    if (at < 0) return failed(`${left[0].name} feeds back into itself; only combinational circuits, without loops, are drawn here.`);
    const [gate] = left.splice(at, 1);
    order.push(gate);
    ready.add(gate.name);
  }
  return { ok: true, value: { inputs: declaredInputs, outputs: declaredOutputs, gates, order } };
}

export function gateValue(kind: GateKind, values: boolean[]): boolean {
  const ones = values.filter(Boolean).length;
  switch (kind) {
    case "AND":
      return ones === values.length;
    case "OR":
      return ones > 0;
    case "NAND":
      return ones !== values.length;
    case "NOR":
      return ones === 0;
    case "XOR":
      return ones % 2 === 1;
    case "XNOR":
      return ones % 2 === 0;
    case "NOT":
      return !values[0];
    case "BUF":
      return values[0];
  }
}

/* Every signal's value for one setting of the inputs. */
export function evaluateNetlist(netlist: Netlist, inputs: Record<string, boolean>): Record<string, boolean> {
  const values: Record<string, boolean> = {};
  for (const name of netlist.inputs) values[name] = inputs[name] ?? false;
  for (const gate of netlist.order) values[gate.name] = gateValue(gate.kind, gate.inputs.map((name) => values[name]));
  return values;
}

/* The outputs for every setting of the inputs, the first input the slowest to change, false first. */
export function truthTableOf(netlist: Netlist): { inputs: boolean[]; outputs: boolean[] }[] {
  const count = netlist.inputs.length;
  return Array.from({ length: 2 ** count }, (_, row) => {
    const setting = Object.fromEntries(netlist.inputs.map((name, position) => [name, Boolean((row >> (count - 1 - position)) & 1)]));
    const values = evaluateNetlist(netlist, setting);
    return { inputs: netlist.inputs.map((name) => setting[name]), outputs: netlist.outputs.map((name) => values[name]) };
  });
}

/* ---------- Layout ---------- */

export type LaidGate = { gate: Gate; column: number; x: number; y: number; width: number; height: number; pins: { x: number; y: number }[]; out: { x: number; y: number } };
export type Wire = { net: string; points: [number, number][] };
export type CircuitLayout = {
  width: number;
  height: number;
  inputs: { name: string; x: number; y: number }[];
  outputs: { name: string; x: number; y: number }[];
  gates: LaidGate[];
  wires: Wire[];
  /* Where a wire branches: drawn as a dot, so a crossing without one reads as no connection. */
  junctions: { net: string; x: number; y: number }[];
};

const GATE_WIDTH = 46;
const PIN_GAP = 14;
const ROW_GAP = 26;
const LEFT = 64;
const RIGHT = 56;
const TOP = 20;

type Item = { id: string; column: number; kind: "input" | "gate" | "through" | "output"; net: string; gate?: Gate; height: number; y: number; sources: string[] };

/* Lays the circuit out: columns by longest path from the inputs, a through slot for every wire that skips a column, a few barycenter sweeps to order each column, then each item placed as near the average height of what feeds it as the spacing allows. Deterministic. */
export function layoutNetlist(netlist: Netlist): CircuitLayout {
  const level = new Map<string, number>(netlist.inputs.map((name) => [name, 0]));
  for (const gate of netlist.order) level.set(gate.name, 1 + Math.max(...gate.inputs.map((name) => level.get(name) ?? 0)));
  const last = Math.max(1, ...netlist.order.map((gate) => level.get(gate.name)!));
  const outputColumn = last + 1;
  const items = new Map<string, Item>();
  const columns: Item[][] = Array.from({ length: outputColumn + 1 }, () => []);
  const add = (item: Item) => {
    items.set(item.id, item);
    columns[item.column].push(item);
    return item;
  };
  netlist.inputs.forEach((name) => add({ id: `in:${name}`, column: 0, kind: "input", net: name, height: 24, y: 0, sources: [] }));
  for (const gate of netlist.order) add({ id: `gate:${gate.name}`, column: level.get(gate.name)!, kind: "gate", net: gate.name, gate, height: Math.max(36, gate.inputs.length * PIN_GAP + 8), y: 0, sources: [] });
  netlist.outputs.forEach((name) => add({ id: `out:${name}`, column: outputColumn, kind: "output", net: name, height: 24, y: 0, sources: [] }));
  const producer = (net: string) => (level.get(net) === 0 ? `in:${net}` : `gate:${net}`);
  /* The item in column `column` that carries `net` there: its producer, or a through slot made on first use and shared after. */
  const carrier = (net: string, column: number): string => {
    const from = level.get(net)!;
    if (column === from) return producer(net);
    const id = `thru:${net}:${column}`;
    if (!items.has(id)) add({ id, column, kind: "through", net, height: 10, y: 0, sources: [carrier(net, column - 1)] });
    return id;
  };
  for (const gate of netlist.order) items.get(`gate:${gate.name}`)!.sources = gate.inputs.map((net) => carrier(net, level.get(gate.name)! - 1));
  for (const name of netlist.outputs) items.get(`out:${name}`)!.sources = [carrier(name, outputColumn - 1)];
  /* Order: the inputs as declared; each later column by the mean position of its sources, three sweeps. */
  const position = new Map<string, number>();
  const index = () => columns.forEach((column) => column.forEach((item, at) => position.set(item.id, at)));
  index();
  for (let sweep = 0; sweep < 3; sweep += 1) {
    for (let c = 1; c < columns.length; c += 1) {
      const score = (item: Item) => (item.sources.length ? item.sources.reduce((sum, id) => sum + position.get(id)!, 0) / item.sources.length : position.get(item.id)!);
      columns[c].sort((a, b) => score(a) - score(b) || position.get(a.id)! - position.get(b.id)!);
      columns[c].forEach((item, at) => position.set(item.id, at));
    }
  }
  /* Heights: inputs stacked; every other item as near the mean of its sources' heights as spacing allows, pushed down and then centred on what it wanted. */
  let y = TOP;
  for (const item of columns[0]) {
    item.y = y + item.height / 2;
    y += item.height + ROW_GAP;
  }
  for (let c = 1; c < columns.length; c += 1) {
    const column = columns[c];
    const wanted = column.map((item) => item.sources.reduce((sum, id) => sum + items.get(id)!.y, 0) / Math.max(1, item.sources.length));
    const placed = column.map((item, at) => ({ item, want: wanted[at], y: wanted[at] }));
    for (let at = 1; at < placed.length; at += 1) {
      const above = placed[at - 1];
      const min = above.y + above.item.height / 2 + ROW_GAP + placed[at].item.height / 2;
      if (placed[at].y < min) placed[at].y = min;
    }
    const shift = placed.reduce((sum, entry) => sum + (entry.want - entry.y), 0) / Math.max(1, placed.length);
    const top = placed.length ? placed[0].y - placed[0].item.height / 2 : TOP;
    const lift = Math.max(shift, TOP - top);
    for (const entry of placed) entry.item.y = entry.y + lift;
  }
  /* Columns' x: a lane for each net that turns between two columns, at least 40px of gap. */
  const lanesBefore: Map<string, number>[] = columns.map(() => new Map());
  for (let c = 1; c < columns.length; c += 1) {
    const turning = new Set<string>();
    for (const item of columns[c])
      item.sources.forEach((id, pin) => {
        const source = items.get(id)!;
        if (Math.abs(pinY(item, pin) - source.y) > 0.5) turning.add(source.net);
      });
    const nets = [...turning].sort((a, b) => items.get(carrierOf(a, c - 1))!.y - items.get(carrierOf(b, c - 1))!.y);
    nets.forEach((net, lane) => lanesBefore[c].set(net, lane));
  }
  function carrierOf(net: string, column: number) {
    return column === level.get(net) ? producer(net) : `thru:${net}:${column}`;
  }
  const columnX: number[] = [];
  const bodyWidth = columns.map((column) => (column.some((item) => item.kind === "gate") ? GATE_WIDTH : 0));
  const gapOf = (c: number) => Math.max(44, 28 + lanesBefore[c].size * 13);
  let x = LEFT;
  for (let c = 0; c < columns.length; c += 1) {
    if (c > 0) x += gapOf(c);
    columnX.push(x);
    x += bodyWidth[c];
  }
  const width = columnX[outputColumn] + RIGHT;
  const height = Math.max(...[...items.values()].map((item) => item.y + item.height / 2)) + TOP;
  function pinY(item: Item, pin: number) {
    if (item.kind !== "gate") return item.y;
    const count = item.sources.length;
    return item.y + (pin - (count - 1) / 2) * PIN_GAP;
  }
  const outX = (item: Item) => columnX[item.column] + bodyWidth[item.column];
  const inX = (item: Item) => columnX[item.column];
  const wires: Wire[] = [];
  const junctions: { net: string; x: number; y: number }[] = [];
  for (let c = 1; c < columns.length; c += 1) {
    const gapStart = columnX[c - 1] + bodyWidth[c - 1];
    const gapEnd = columnX[c];
    const lanes = lanesBefore[c];
    const byNet = new Map<string, { source: Item; ends: { x: number; y: number }[] }>();
    for (const item of columns[c])
      item.sources.forEach((id, pin) => {
        const source = items.get(id)!;
        const entry = byNet.get(source.net) ?? { source, ends: [] };
        entry.ends.push({ x: inX(item), y: pinY(item, pin) });
        byNet.set(source.net, entry);
      });
    for (const [net, { source, ends }] of byNet) {
      const start: [number, number] = [outX(source), source.y];
      const lane = lanes.get(net);
      if (lane === undefined) {
        for (const end of ends) wires.push({ net, points: [start, [end.x, end.y]] });
        continue;
      }
      const laneX = gapStart + ((gapEnd - gapStart) * (lane + 1)) / (lanes.size + 1);
      const ys = [source.y, ...ends.map((end) => end.y)];
      const low = Math.min(...ys);
      const high = Math.max(...ys);
      wires.push({ net, points: [start, [laneX, source.y]] });
      wires.push({ net, points: [[laneX, low], [laneX, high]] });
      for (const end of ends) wires.push({ net, points: [[laneX, end.y], [end.x, end.y]] });
      for (const at of ys) if (at > low + 0.5 && at < high - 0.5) junctions.push({ net, x: laneX, y: at });
      if (ends.length > 1 && (source.y <= low + 0.5 || source.y >= high - 0.5) && ends.some((end) => Math.abs(end.y - source.y) < 0.5)) junctions.push({ net, x: laneX, y: source.y });
    }
  }
  /* A through slot is a straight piece of wire across its column. */
  for (const item of items.values()) if (item.kind === "through") wires.push({ net: item.net, points: [[inX(item), item.y], [outX(item), item.y]] });
  const gates: LaidGate[] = [...items.values()]
    .filter((item) => item.kind === "gate")
    .map((item) => ({
      gate: item.gate!,
      column: item.column,
      x: columnX[item.column],
      y: item.y - item.height / 2,
      width: GATE_WIDTH,
      height: item.height,
      pins: item.sources.map((_, pin) => ({ x: columnX[item.column], y: pinY(item, pin) })),
      out: { x: columnX[item.column] + GATE_WIDTH, y: item.y },
    }));
  return {
    width,
    height,
    inputs: columns[0].map((item) => ({ name: item.net, x: columnX[0], y: item.y })),
    outputs: columns[outputColumn].map((item) => ({ name: item.net, x: columnX[outputColumn], y: item.y })),
    gates,
    wires,
    junctions,
  };
}
