"use client";

import { Fragment, useMemo, type CSSProperties } from "react";
import { Math as Tex } from "@razzui/ui/content/Math";
import { Alert } from "@razzui/ui/feedback/Alert";
import { ArtifactFailure, ArtifactFrame, Provenance } from "@/components/products/axya/artifacts/Frame";
import { amplitudes, complexTex, layoutQuantum, parseQuantum, quantumLimits, simulate, stateTex, type PlacedOperation } from "@/lib/axya/artifacts/Quantum";

/* A quantum circuit as a circuit diagram (qubit wires from |0⟩, boxed single-qubit gates with their angles, control dots joined to ⊕ targets, × pairs for SWAP, meters for measurement and doubled classical wires after them), and under it what an exact simulation of it gives: the final state's nonzero amplitudes in closed form where they have one, and a bar for the probability of each measurement outcome. */

const ROW = 46;
const TOP = 26;
const LEFT = 64;
const PITCH = 52;

/* A gate's label as SVG text: the name, with a subscript axis and the angle in the box. */
function gateLabel(operation: PlacedOperation) {
  const angle = operation.paramText[0]?.replace(/\bpi\b/g, "π").replace(/\*/g, "") ?? "";
  switch (operation.gate) {
    case "sdg":
      return { main: "S†", sub: "" };
    case "tdg":
      return { main: "T†", sub: "" };
    case "sx":
      return { main: "√X", sub: "" };
    case "rx":
    case "ry":
    case "rz":
      return { main: "R", sub: operation.gate[1], angle };
    case "p":
      return { main: "P", sub: "", angle };
    case "id":
      return { main: "I", sub: "" };
    default:
      return { main: operation.gate.toUpperCase(), sub: "" };
  }
}

const boxWidth = (operation: PlacedOperation) => {
  const label = gateLabel(operation);
  return Math.max(32, 16 + ("angle" in label && label.angle ? label.angle.length * 6.4 + 10 : 0) + label.main.length * 8);
};

function Operation({ operation, x, y }: { operation: PlacedOperation; x: number; y: (wire: number) => number }) {
  const wires = [...operation.targets, ...operation.controls];
  const top = Math.min(...wires);
  const bottom = Math.max(...wires);
  const connector = wires.length > 1 ? <path d={`M${x} ${y(top)}V${y(bottom)}`} className="stroke-foreground [stroke-width:1.5]" /> : null;
  const dots = operation.controls.map((wire) => <circle key={`c${wire}`} cx={x} cy={y(wire)} r={4.5} className="fill-foreground" />);
  if (operation.gate === "measure") {
    const cy = y(operation.targets[0]);
    return (
      <g>
        <rect x={x - 17} y={cy - 15} width={34} height={30} rx={5} className="fill-surface stroke-foreground [stroke-width:1.5]" />
        <path d={`M${x - 10} ${cy + 7}A10 10 0 0 1 ${x + 10} ${cy + 7}`} className="fill-none stroke-foreground [stroke-width:1.4]" />
        <path d={`M${x} ${cy + 7}L${x + 8} ${cy - 8}`} className="fill-none stroke-foreground [stroke-width:1.4] [stroke-linecap:round]" />
      </g>
    );
  }
  if (operation.gate === "swap") {
    return (
      <g>
        {connector}
        {dots}
        {operation.targets.map((wire) => (
          <path key={wire} d={`M${x - 6} ${y(wire) - 6}L${x + 6} ${y(wire) + 6}M${x + 6} ${y(wire) - 6}L${x - 6} ${y(wire) + 6}`} className="stroke-foreground [stroke-width:1.8] [stroke-linecap:round]" />
        ))}
      </g>
    );
  }
  const target = operation.targets[0];
  if (operation.controls.length > 0 && operation.gate === "x") {
    return (
      <g>
        {connector}
        {dots}
        <circle cx={x} cy={y(target)} r={11} className="fill-surface stroke-foreground [stroke-width:1.5]" />
        <path d={`M${x - 11} ${y(target)}H${x + 11}M${x} ${y(target) - 11}V${y(target) + 11}`} className="stroke-foreground [stroke-width:1.5]" />
      </g>
    );
  }
  if (operation.controls.length > 0 && operation.gate === "z") {
    return (
      <g>
        {connector}
        {dots}
        <circle cx={x} cy={y(target)} r={4.5} className="fill-foreground" />
      </g>
    );
  }
  const label = gateLabel(operation);
  const width = boxWidth(operation);
  const cy = y(target);
  return (
    <g>
      {connector}
      {dots}
      <rect x={x - width / 2} y={cy - 16} width={width} height={32} rx={5} className="fill-surface stroke-foreground [stroke-width:1.5]" />
      <text x={x} y={cy} textAnchor="middle" dominantBaseline="central" className="fill-foreground text-[14px] font-semibold [font-family:var(--font-sans)]">
        {label.main}
        {label.sub && (
          <tspan className="text-[10px]" dy={4}>
            {label.sub}
          </tspan>
        )}
        {"angle" in label && label.angle && (
          <tspan className="fill-muted-foreground text-[11px] font-normal" dy={label.sub ? -4 : 0} dx={2}>
            ({label.angle})
          </tspan>
        )}
      </text>
    </g>
  );
}

export function QuantumArtifact({ content }: { content: string }) {
  const parsed = useMemo(() => parseQuantum(content), [content]);
  const layout = useMemo(() => (parsed.ok ? layoutQuantum(parsed.value) : null), [parsed]);
  const result = useMemo(() => (parsed.ok ? simulate(parsed.value) : null), [parsed]);
  if (!parsed.ok || !layout || !result) return <ArtifactFailure title="Quantum circuit" message={parsed.ok ? "The circuit could not be laid out." : parsed.message} source={content} hint="Write OpenQASM (qreg q[2]; h q[0]; cx q[0], q[1]; measure q -> c;) or one gate per line (h q0, cx q0 q1, measure)." />;
  const circuit = parsed.value;
  const columnWidth = Array.from({ length: layout.columns }, (_, column) => Math.max(PITCH, ...layout.placed.filter((entry) => entry.column === column).map((entry) => boxWidth(entry) + 16)));
  const columnX = columnWidth.reduce<number[]>((list, width, at) => [...list, (at === 0 ? LEFT + 18 : list[at - 1] + columnWidth[at - 1] / 2) + width / 2], []);
  const width = (columnX[columnX.length - 1] ?? LEFT) + (columnWidth[columnWidth.length - 1] ?? PITCH) / 2 + 18;
  const height = TOP * 2 + (circuit.qubits - 1) * ROW;
  const y = (wire: number) => TOP + wire * ROW;
  const measuredAt = new Map<number, number>();
  for (const entry of layout.placed) if (entry.gate === "measure") measuredAt.set(entry.targets[0], columnX[entry.column]);
  const gates = circuit.operations.filter((entry) => entry.gate !== "measure").length;
  const shown = result.ok ? (result.probabilities.length <= 16 ? result.probabilities : result.probabilities.filter((entry) => entry.p > 1e-12)) : [];
  const state = result.ok ? amplitudes(result.state) : [];
  return (
    <ArtifactFrame title="Quantum circuit" detail={`${circuit.qubits} ${circuit.qubits === 1 ? "qubit" : "qubits"}, ${gates} ${gates === 1 ? "gate" : "gates"}`} source={content} copyLabel="Copy circuit" expandable>
      <div className="overflow-x-auto bg-background [scrollbar-width:thin]">
        <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto block h-auto w-full min-w-[calc(var(--w)*0.72px)] max-w-[calc(var(--w)*1px)]" style={{ "--w": width } as CSSProperties} role="img" aria-label={`Quantum circuit on ${circuit.qubits} qubits: ${circuit.operations.map((entry) => `${entry.gate}${entry.controls.length ? ` controlled by ${entry.controls.map((wire) => circuit.labels[wire]).join(" and ")}` : ""} on ${entry.targets.map((wire) => circuit.labels[wire]).join(" and ")}`).join(", ")}`}>
          {circuit.labels.map((label, wire) => {
            const end = measuredAt.get(wire);
            return (
              <Fragment key={wire}>
                <text x={8} y={y(wire)} dominantBaseline="central" className="fill-foreground text-[12.5px] font-semibold [font-family:ui-monospace,monospace]">
                  {label}
                </text>
                <text x={LEFT - 6} y={y(wire)} textAnchor="end" dominantBaseline="central" className="fill-muted-foreground text-[12px] [font-family:var(--font-sans)]">
                  |0⟩
                </text>
                <path d={`M${LEFT} ${y(wire)}H${end ?? width - 10}`} className="stroke-foreground [stroke-width:1.3]" />
                {end !== undefined && <path d={`M${end} ${y(wire) - 2}H${width - 10}M${end} ${y(wire) + 2}H${width - 10}`} className="stroke-muted-foreground [stroke-width:1]" />}
              </Fragment>
            );
          })}
          {layout.placed.map((entry, index) => (
            <Operation key={index} operation={entry} x={columnX[entry.column]} y={y} />
          ))}
        </svg>
      </div>
      {result.ok ? (
        <div className="grid grid-cols-1 border-t border-t-line @min-[560px]/artifact:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section className="flex min-w-0 flex-col gap-2 px-3 py-3" aria-label="Final state">
            <h4 className="m-0 type-tiny font-medium text-muted-foreground">State before measurement</h4>
            <div className="overflow-x-auto text-[14px] [scrollbar-width:thin]">
              <Tex tex={`\\lvert\\psi\\rangle = ${stateTex(state)}`} />
            </div>
            <ol className="m-0 flex list-none flex-col p-0 type-small" aria-label="Amplitudes">
              {state.map((entry) => (
                <li key={entry.ket} className="flex items-baseline gap-3 border-t border-t-[color-mix(in_oklch,var(--line)_55%,transparent)] py-1 first:border-t-0">
                  <span className="w-16 shrink-0 [font-family:ui-monospace,monospace] text-[12.5px]">|{entry.ket}⟩</span>
                  <span className="min-w-0 flex-1 text-[13px]">
                    <Tex tex={complexTex(entry.re, entry.im)} />
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{(entry.p * 100).toFixed(entry.p * 100 < 10 ? 2 : 1)}%</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="flex min-w-0 flex-col gap-2 border-t border-t-line px-3 py-3 @min-[560px]/artifact:border-t-0 @min-[560px]/artifact:border-s @min-[560px]/artifact:border-s-line" aria-label="Measurement probabilities">
            <h4 className="m-0 type-tiny font-medium text-muted-foreground">
              {result.allMeasured ? `Measuring ${result.measuredQubits.map((wire) => circuit.labels[wire]).join(", ")}` : "If every qubit were measured"}
            </h4>
            <ol className="m-0 grid h-36 list-none grid-cols-[repeat(var(--n),minmax(0,1fr))] items-end gap-1 p-0" style={{ "--n": shown.length } as CSSProperties}>
              {shown.map((entry) => (
                <li key={entry.outcome} className="flex h-full min-w-0 flex-col items-center justify-end gap-1" tabIndex={0} aria-label={`Outcome ${entry.outcome}: probability ${(entry.p * 100).toFixed(1)} percent`}>
                  <span className="type-micro tabular-nums text-muted-foreground">{entry.p > 1e-12 ? `${Math.round(entry.p * 1000) / 10}%` : "0"}</span>
                  <span className="w-full max-w-10 rounded-t-[3px] bg-hue-blue [height:calc(var(--p)*100%)] min-h-px data-[zero]:bg-line" style={{ "--p": Math.max(entry.p, 0) * 0.78 } as CSSProperties} data-zero={entry.p < 1e-12 || undefined} />
                  <span className="max-w-full truncate [font-family:ui-monospace,monospace] text-[11px] text-muted-foreground">{entry.outcome}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      ) : (
        <div className="border-t border-t-line p-3">
          <Alert tone="neutral" live="off" title="Not simulated">
            {result.message}
          </Alert>
        </div>
      )}
      <Provenance>Computed in your browser by an exact simulation of the state vector, with complex amplitudes; qubit 0 is the leftmost bit of each ket. Circuits of up to {quantumLimits.qubits} qubits are simulated.</Provenance>
    </ArtifactFrame>
  );
}
