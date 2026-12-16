"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { ArtifactFailure, ArtifactFrame, Provenance } from "@/components/products/axya/artifacts/Frame";
import { evaluateNetlist, gateLimits, layoutNetlist, parseNetlist, truthTableOf, type GateKind, type LaidGate } from "@/lib/axya/artifacts/Gates";
import { cn } from "@razzui/ui/lib/utils";

/* A logic circuit from its netlist: the gates in their ANSI shapes on wires laid out left to right, a dot wherever a wire branches, and a toggle for each input; turning one on lights every wire that carries a 1, so the signal can be followed through the gates to the outputs. Under it the truth table computed from the netlist, with the row the toggles select marked. */

const bubble = (kind: GateKind) => kind === "NOT" || kind === "NAND" || kind === "NOR" || kind === "XNOR";

/* How far into the gate the back edge sits at height `y`, so input wires meet a curved back (OR, XOR) instead of stopping short of it. */
function backInset(kind: GateKind, y: number, height: number) {
  if (kind === "OR" || kind === "NOR") return 0.5 * 0.25 * 46 * 4 * (y / height) * (1 - y / height);
  if (kind === "XOR" || kind === "XNOR") return 6 + 0.5 * 0.25 * 40 * 4 * (y / height) * (1 - y / height);
  return 0;
}

function GateShape({ laid, on }: { laid: LaidGate; on: boolean }) {
  const { gate, x, y, width: w, height: h } = laid;
  const body = bubble(gate.kind) ? w - 8 : w;
  const shape =
    gate.kind === "AND" || gate.kind === "NAND"
      ? `M0 0H${body / 2}A${body / 2} ${h / 2} 0 0 1 ${body / 2} ${h}H0Z`
      : gate.kind === "OR" || gate.kind === "NOR"
        ? `M0 0Q${body * 0.55} 0 ${body} ${h / 2}Q${body * 0.55} ${h} 0 ${h}Q${body * 0.25} ${h / 2} 0 0Z`
        : gate.kind === "XOR" || gate.kind === "XNOR"
          ? `M6 0Q${6 + (body - 6) * 0.55} 0 ${body} ${h / 2}Q${6 + (body - 6) * 0.55} ${h} 6 ${h}Q${6 + (body - 6) * 0.25} ${h / 2} 6 0Z`
          : `M0 ${h / 2 - 15}L${body} ${h / 2}L0 ${h / 2 + 15}Z`;
  return (
    <g transform={`translate(${x} ${y})`} data-on={on || undefined} className="group/gate">
      <title>{`${gate.name} = ${gate.kind}(${gate.inputs.join(", ")})`}</title>
      {laid.pins.map((pin, index) => {
        const local = pin.y - y;
        const inset = backInset(gate.kind, local, h);
        return inset > 0.5 ? <path key={index} d={`M0 ${local}H${inset}`} className="fill-none stroke-(--wire) [stroke-width:1.5]" /> : null;
      })}
      <path d={shape} className="fill-surface stroke-foreground [stroke-width:1.6] [stroke-linejoin:round]" />
      {(gate.kind === "XOR" || gate.kind === "XNOR") && <path d={`M0 0Q${(body - 6) * 0.25} ${h / 2} 0 ${h}`} className="fill-none stroke-foreground [stroke-width:1.6]" />}
      {bubble(gate.kind) && <circle cx={w - 4} cy={h / 2} r={3.6} className="fill-surface stroke-foreground [stroke-width:1.5]" />}
      {gate.kind !== "NOT" && gate.kind !== "BUF" && (
        <text x={gate.kind.startsWith("X") ? body / 2 + 3 : body / 2 - 2} y={h / 2} textAnchor="middle" dominantBaseline="central" className="fill-muted-foreground text-[8.5px] font-semibold tracking-[0.02em] [font-family:var(--font-sans)]">
          {gate.kind}
        </text>
      )}
    </g>
  );
}

export function GatesArtifact({ content }: { content: string }) {
  const parsed = useMemo(() => parseNetlist(content), [content]);
  const [setting, setSetting] = useState<Record<string, boolean>>({});
  const layout = useMemo(() => (parsed.ok ? layoutNetlist(parsed.value) : null), [parsed]);
  const table = useMemo(() => (parsed.ok && parsed.value.inputs.length <= gateLimits.tableInputs ? truthTableOf(parsed.value) : null), [parsed]);
  if (!parsed.ok || !layout) return <ArtifactFailure title="Logic circuit" message={parsed.ok ? "The circuit could not be laid out." : parsed.message} source={content} hint="Write the inputs, the outputs, and one gate per line, such as: inputs: A B / outputs: S C / S = XOR(A, B) / C = AND(A, B)." />;
  const netlist = parsed.value;
  const values = evaluateNetlist(netlist, setting);
  const selected = netlist.inputs.reduce((row, name) => row * 2 + (values[name] ? 1 : 0), 0);
  const wire = (net: string) => (values[net] ? "on" : "off");
  return (
    <ArtifactFrame title="Logic circuit" detail={`${netlist.inputs.length} ${netlist.inputs.length === 1 ? "input" : "inputs"}, ${netlist.gates.length} ${netlist.gates.length === 1 ? "gate" : "gates"}`} source={content} copyLabel="Copy netlist" expandable>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-b-line px-3 py-2" role="group" aria-label="Inputs">
        <span className="me-1 type-tiny text-muted-foreground">Inputs</span>
        {netlist.inputs.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={values[name]}
            onClick={() => setSetting({ ...setting, [name]: !values[name] })}
            className="inline-flex h-7 items-center gap-1.5 rounded-(--radius-inset) border border-line bg-surface px-2 type-small font-medium [font-family:ui-monospace,monospace] transition-[background-color,border-color,color] duration-(--motion-control-duration) ease-(--motion-ease) hover:bg-surface-hover aria-pressed:border-[color-mix(in_oklch,var(--hue-blue)_55%,var(--line))] aria-pressed:bg-[color-mix(in_oklch,var(--hue-blue)_14%,var(--surface))]"
          >
            {name}
            <span className="inline-flex min-w-4 justify-center rounded-[3px] bg-[color-mix(in_oklch,var(--foreground)_8%,transparent)] px-1 tabular-nums text-muted-foreground [[aria-pressed=true]>&]:bg-hue-blue [[aria-pressed=true]>&]:text-background">{values[name] ? 1 : 0}</span>
          </button>
        ))}
        <span className="ms-auto type-tiny text-muted-foreground" aria-live="polite">
          {netlist.outputs.map((name) => `${name} = ${values[name] ? 1 : 0}`).join(", ")}
        </span>
      </div>
      <div className="overflow-x-auto bg-background [scrollbar-width:thin]">
        <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className="mx-auto block h-auto w-full min-w-[calc(var(--w)*0.72px)] max-w-[calc(var(--w)*1.15px)] [--wire:color-mix(in_oklch,var(--muted-foreground)_70%,transparent)] [&_[data-wire=on]]:[--wire:var(--hue-blue)]" style={{ "--w": layout.width } as CSSProperties} role="img" aria-label={`Logic circuit with inputs ${netlist.inputs.join(", ")} and outputs ${netlist.outputs.join(", ")}`}>
          {layout.wires.map((entry, index) => (
            <g key={index} data-wire={wire(entry.net)}>
              <path d={`M${entry.points.map(([x, y]) => `${x} ${y}`).join("L")}`} className="fill-none stroke-(--wire) [stroke-width:1.5] [stroke-linecap:round] transition-[stroke] duration-(--motion-control-duration) [g[data-wire=on]>&]:[stroke-width:2]" />
            </g>
          ))}
          {layout.junctions.map((dot, index) => (
            <g key={index} data-wire={wire(dot.net)}>
              <circle cx={dot.x} cy={dot.y} r={3} className="fill-(--wire)" />
            </g>
          ))}
          {layout.gates.map((laid) => (
            <g key={laid.gate.name} data-wire={wire(laid.gate.name)}>
              <GateShape laid={laid} on={values[laid.gate.name]} />
            </g>
          ))}
          {layout.inputs.map((input) => (
            <g key={input.name} data-wire={wire(input.name)}>
              <text x={input.x - 10} y={input.y} textAnchor="end" dominantBaseline="central" className="fill-foreground text-[13px] font-semibold [font-family:ui-monospace,monospace]">
                {input.name}
              </text>
              <circle cx={input.x} cy={input.y} r={3.2} className="fill-(--wire)" />
            </g>
          ))}
          {layout.outputs.map((output) => (
            <g key={output.name} data-wire={wire(output.name)}>
              <circle cx={output.x} cy={output.y} r={3.2} className="fill-(--wire)" />
              <text x={output.x + 9} y={output.y} dominantBaseline="central" className="fill-foreground text-[13px] font-semibold [font-family:ui-monospace,monospace]">
                {output.name}
                <tspan dx={6} className="fill-muted-foreground font-normal [g[data-wire=on]_&]:fill-hue-blue">
                  {values[output.name] ? 1 : 0}
                </tspan>
              </text>
            </g>
          ))}
        </svg>
      </div>
      {table ? (
        <div className="max-h-72 overflow-auto border-t border-t-line [scrollbar-width:thin]">
          <table className="mx-auto my-2 border-collapse text-center type-small tabular-nums [font-family:ui-monospace,monospace]">
            <caption className="sr-only">Truth table computed from the netlist</caption>
            <thead>
              <tr className="text-muted-foreground">
                {[...netlist.inputs, ...netlist.outputs].map((name, index) => (
                  <th key={name} scope="col" className={cn("px-3 pb-1 font-medium", index === netlist.inputs.length && "border-s border-s-line")}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.map((row, index) => (
                <tr key={index} aria-current={index === selected || undefined} className="border-t border-t-[color-mix(in_oklch,var(--line)_60%,transparent)] aria-current:bg-[color-mix(in_oklch,var(--hue-blue)_12%,transparent)]">
                  {[...row.inputs, ...row.outputs].map((bit, at) => (
                    <td key={at} className={cn("px-3 py-0.5", at === netlist.inputs.length && "border-s border-s-line", at >= netlist.inputs.length ? "font-semibold" : "text-muted-foreground")}>
                      {bit ? 1 : 0}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="m-0 border-t border-t-line px-3 py-2 type-small text-muted-foreground">The table is shown for up to {gateLimits.tableInputs} inputs; use the toggles to try any setting.</p>
      )}
      <Provenance>The layout, the signals, and the table are computed in your browser from the netlist.</Provenance>
    </ArtifactFrame>
  );
}
