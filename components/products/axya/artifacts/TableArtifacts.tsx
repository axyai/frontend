"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "@razzui/ui/icons";
import { Math as Tex } from "@razzui/ui/content/Math";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { ArtifactFailure, ArtifactFrame, Provenance } from "@/components/products/axya/artifacts/Frame";
import { matrixTex, parseMatrices, parseTable, type TableCell, type TableColumn } from "@/lib/axya/artifacts/DataTable";
import { cn } from "@razzui/ui/lib/utils";

/* A data table from structured rows: units in the headings, numbers right-aligned on their decimal point, and a column sorted by pressing its heading; and matrices typeset through KaTeX, with what can be computed from a numeric square one (determinant, trace, rank, and a 2 by 2's eigenvalues) under it. */

function NumberCell({ cell, column }: { cell: TableCell; column: TableColumn }) {
  if (cell.whole === undefined) return <>{cell.text}</>;
  const missing = column.fractionDigits - (cell.fraction?.length ?? 0);
  return (
    <>
      {cell.whole}
      {cell.fraction ? `.${cell.fraction}` : null}
      {missing > 0 && (
        <span className="invisible" aria-hidden="true">
          {cell.fraction ? "" : "."}
          {"0".repeat(missing)}
        </span>
      )}
    </>
  );
}

export function TableArtifact({ content }: { content: string }) {
  const parsed = useMemo(() => parseTable(content), [content]);
  const [sort, setSort] = useState<{ column: number; descending: boolean } | null>(null);
  if (!parsed.ok) return <ArtifactFailure title="Table" message={parsed.message} source={content} hint='A table is {"columns": ["Name", {"label": "Mass", "unit": "kg"}], "rows": [["Earth", 5.972e24]]}.' />;
  const table = parsed.value;
  const order = table.rows.map((_, index) => index);
  if (sort) {
    const column = table.columns[sort.column];
    order.sort((a, b) => {
      const x = table.rows[a][sort.column];
      const y = table.rows[b][sort.column];
      const compared = column.numeric ? (x.number ?? -Infinity) - (y.number ?? -Infinity) : x.text.localeCompare(y.text);
      return sort.descending ? -compared : compared;
    });
  }
  return (
    <ArtifactFrame title={table.caption ?? "Table"} detail={`${table.rows.length} ${table.rows.length === 1 ? "row" : "rows"}`} source={content} copyLabel="Copy table source">
      <ScrollFade axis="horizontal" surface="background" className="bg-background">
        <table className="w-full border-collapse type-small">
          {table.caption && <caption className="sr-only">{table.caption}</caption>}
          <thead>
            <tr>
              {table.columns.map((column, index) => {
                const active = sort?.column === index;
                return (
                  <th key={index} scope="col" aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined} className={cn("sticky top-0 z-[1] border-b border-b-line bg-background px-3 py-2 font-medium text-muted-foreground", column.numeric ? "text-end" : "text-start")}>
                    <button type="button" className={cn("inline-flex items-baseline gap-1 rounded-(--radius-inset) border-0 bg-transparent p-0 [font:inherit] text-inherit cursor-pointer hover:text-foreground", column.numeric && "flex-row-reverse")} onClick={() => setSort(active && !sort.descending ? { column: index, descending: true } : active ? null : { column: index, descending: false })}>
                      <span>
                        {column.label}
                        {column.unit && <span className="ms-1 font-normal">({column.unit})</span>}
                      </span>
                      <span className={cn("inline-flex size-3 self-center [&>svg]:size-3", !active && "invisible")} aria-hidden="true">
                        {sort?.descending ? <ArrowDown /> : <ArrowUp />}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {order.map((rowIndex) => (
              <tr key={rowIndex} className="border-b border-b-[color-mix(in_oklch,var(--line)_55%,transparent)] last:border-b-0 hover:bg-surface">
                {table.rows[rowIndex].map((cell, index) => {
                  const column = table.columns[index];
                  return (
                    <td key={index} className={cn("px-3 py-1.5", column.numeric ? "text-end tabular-nums whitespace-nowrap" : "text-start")}>
                      {column.numeric ? <NumberCell cell={cell} column={column} /> : cell.text}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollFade>
      {table.note && <p className="m-0 border-t border-t-line px-3 py-2 type-tiny text-muted-foreground">{table.note}</p>}
    </ArtifactFrame>
  );
}

export function MatrixArtifact({ content }: { content: string }) {
  const parsed = useMemo(() => parseMatrices(content), [content]);
  if (!parsed.ok) return <ArtifactFailure title="Matrix" message={parsed.message} source={content} hint='A matrix is {"name": "A", "rows": [[2, 1], [1, 2]]}; entries are numbers or TeX.' />;
  const matrices = parsed.value;
  const computed = matrices.some((matrix) => matrix.facts);
  return (
    <ArtifactFrame title={matrices.length === 1 ? "Matrix" : "Matrices"} detail={matrices.length === 1 ? `${matrices[0].rows.length} by ${matrices[0].rows[0].length}` : `${matrices.length} matrices`} source={content} copyLabel="Copy matrix source">
      <div className="flex flex-col gap-4 bg-background px-3 py-4">
        {matrices.map((matrix, index) => {
          const name = matrix.name ?? (matrices.length > 1 ? String.fromCharCode(65 + index) : "A");
          const facts = matrix.facts;
          const lines = facts
            ? [facts.determinant !== undefined ? `\\det ${name} = ${facts.determinant}` : null, facts.trace !== undefined ? `\\operatorname{tr} ${name} = ${facts.trace}` : null, `\\operatorname{rank} ${name} = ${facts.rank}`, facts.eigenvalues ? `\\lambda = ${facts.eigenvalues.join(",\\ ")}` : null].filter(Boolean)
            : [];
          return (
            <div key={index} className="flex min-w-0 flex-col items-center gap-2">
              <div className="max-w-full overflow-x-auto text-[15px] [scrollbar-width:thin]">
                <Tex tex={`${name} = ${matrixTex(matrix)}`} display />
              </div>
              {lines.length > 0 && (
                <p className="m-0 flex flex-wrap justify-center gap-x-5 gap-y-1 text-[14px]">
                  {lines.map((line) => (
                    <Tex key={line} tex={line!} />
                  ))}
                </p>
              )}
            </div>
          );
        })}
      </div>
      {computed && <Provenance>The determinant, trace, rank, and eigenvalues are computed in your browser from the entries; an integer determinant is exact.</Provenance>}
    </ArtifactFrame>
  );
}
