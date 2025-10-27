/* A small diagram engine for the Mermaid-style artifact. Two kinds are drawn, with no Mermaid library: flowcharts (`flowchart` or `graph`, directions TD TB BT LR RL; nodes `A[text]` `A(text)` `A([text])` `A((text))` `A{text}` `A[[text]]`; links `-->` `---` `-.->` `==>` with `|label|` or `-- label -->`; chains and `A & B`) and sequence diagrams (`participant`, `actor`, `->>`, `-->>`, `->`, `-->`, and notes read as plain messages are skipped). Other Mermaid kinds, subgraphs, styles, and click handlers are not drawn; the result says what was skipped. Layout is layered (longest-path ranks, barycenter ordering), deterministic. */

export type FlowShape = "box" | "round" | "stadium" | "circle" | "diamond" | "subroutine";
export type FlowNode = { id: string; text: string; shape: FlowShape; x: number; y: number; width: number; height: number };
export type FlowEdge = { from: string; to: string; label?: string; style: "solid" | "dotted" | "thick" | "open"; path: string; labelAt: { x: number; y: number } };
export type FlowDiagram = {
  kind: "flowchart";
  direction: "TD" | "LR" | "BT" | "RL";
  nodes: FlowNode[];
  edges: FlowEdge[];
  width: number;
  height: number;
  skipped: number;
};
export type SequenceDiagram = {
  kind: "sequence";
  participants: { id: string; label: string; x: number }[];
  messages: { from: number; to: number; text: string; dashed: boolean; open: boolean; y: number }[];
  width: number;
  height: number;
  skipped: number;
};
export type ParsedDiagram = FlowDiagram | SequenceDiagram | { kind: "unsupported"; reason: string };

const PAD = 24;

function nodeSize(text: string, shape: FlowShape) {
  const lines = text.split(/<br\s*\/?>|\n/);
  const longest = Math.max(...lines.map((line) => line.length), 1);
  const width = Math.max(shape === "circle" ? 56 : 72, longest * 7.4 + (shape === "diamond" ? 56 : 32));
  const height = Math.max(38, lines.length * 18 + (shape === "diamond" ? 28 : 18));
  return shape === "circle" ? { width: Math.max(width, height), height: Math.max(width, height) } : { width, height };
}

const nodePattern = /^([A-Za-z0-9_]+)\s*(?:(\(\()|(\(\[)|(\[\[)|(\[)|(\()|(\{)|(>))?/;

function parseNodeRef(source: string): { id: string; text?: string; shape?: FlowShape; rest: string } | null {
  const trimmed = source.trimStart();
  const m = trimmed.match(nodePattern);
  if (!m) return null;
  const id = m[1];
  let after = trimmed.slice(m[0].length);
  const close = m[2] ? "))" : m[3] ? "])" : m[4] ? "]]" : m[5] ? "]" : m[6] ? ")" : m[7] ? "}" : m[8] ? "]" : null;
  if (!close) return { id, rest: after };
  const end = after.indexOf(close);
  if (end < 0) return null;
  let text = after.slice(0, end).trim();
  if (/^".*"$/.test(text)) text = text.slice(1, -1);
  after = after.slice(end + close.length);
  const shape: FlowShape = m[2] ? "circle" : m[3] ? "stadium" : m[4] ? "subroutine" : m[5] ? "box" : m[6] ? "round" : m[7] ? "diamond" : "box";
  return { id, text, shape, rest: after };
}

const linkPattern = /^\s*(?:(<?-->|<?---|-\.->|-\.-|==>|===|--[xo])\s*(?:\|([^|]*)\|)?|(--|==|-\.)\s+([^-=.>|][^>]*?)\s+(-->|---|==>|===|\.->|-\.->))/;

function parseLink(source: string): { style: FlowEdge["style"]; label?: string; rest: string } | null {
  const m = source.match(linkPattern);
  if (!m) return null;
  const op = m[1] ?? m[5];
  const label = (m[2] ?? m[4])?.trim().replace(/^"|"$/g, "") || undefined;
  const style: FlowEdge["style"] = op.startsWith("==") ? "thick" : op.includes(".") ? "dotted" : op.endsWith(">") ? "solid" : "open";
  return { style, label, rest: source.slice(m[0].length) };
}

function parseFlowchart(lines: string[]): FlowDiagram | null {
  const header = lines[0].match(/^(?:flowchart|graph)\s*(TD|TB|BT|LR|RL)?/i);
  if (!header) return null;
  const direction = ((header[1] ?? "TD").toUpperCase() === "TB" ? "TD" : (header[1] ?? "TD").toUpperCase()) as FlowDiagram["direction"];
  const nodes = new Map<string, { id: string; text: string; shape: FlowShape }>();
  const links: { from: string; to: string; label?: string; style: FlowEdge["style"] }[] = [];
  let skipped = 0;
  const touch = (ref: { id: string; text?: string; shape?: FlowShape }) => {
    const existing = nodes.get(ref.id);
    if (!existing) nodes.set(ref.id, { id: ref.id, text: ref.text ?? ref.id, shape: ref.shape ?? "box" });
    else if (ref.text !== undefined) {
      existing.text = ref.text;
      existing.shape = ref.shape ?? existing.shape;
    }
  };
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (!line || line.startsWith("%%")) continue;
    if (/^(subgraph|end|style|classDef|class|linkStyle|click|direction)\b/.test(line)) {
      if (!/^end\b/.test(line)) skipped += 1;
      continue;
    }
    let source = line;
    let previous: string[] | null = null;
    let link: { style: FlowEdge["style"]; label?: string } | null = null;
    let guard = 0;
    while (source.trim() && guard++ < 40) {
      const members: string[] = [];
      let unreadable = false;
      for (;;) {
        const ref = parseNodeRef(source);
        if (!ref) {
          unreadable = true;
          break;
        }
        touch(ref);
        members.push(ref.id);
        source = ref.rest;
        const amp = source.match(/^\s*&\s*/);
        if (amp) source = source.slice(amp[0].length);
        else break;
      }
      if (unreadable) {
        skipped += 1;
        break;
      }
      if (previous)
        for (const a of previous) for (const b of members) links.push({ from: a, to: b, label: link?.label, style: link?.style ?? "solid" });
      const next = parseLink(source);
      if (!next) break;
      link = next;
      source = next.rest;
      previous = members;
    }
  }
  return layoutFlow(direction, [...nodes.values()], links, skipped);
}

function layoutFlow(direction: FlowDiagram["direction"], nodesIn: { id: string; text: string; shape: FlowShape }[], links: { from: string; to: string; label?: string; style: FlowEdge["style"] }[], skipped: number): FlowDiagram {
  let list = nodesIn;
  const index = new Map(list.map((entry, at) => [entry.id, at]));
  const rank = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  for (const link of links) outgoing.set(link.from, [...(outgoing.get(link.from) ?? []), link.to]);
  /* Longest path from the sources, ignoring edges that close a cycle. */
  const state = new Map<string, number>();
  const forward: { from: string; to: string }[] = [];
  const visit = (id: string) => {
    state.set(id, 1);
    for (const next of outgoing.get(id) ?? []) {
      if (state.get(next) === 1) continue;
      forward.push({ from: id, to: next });
      if (!state.has(next)) visit(next);
    }
    state.set(id, 2);
  };
  const incoming = new Set(links.map((link) => link.to));
  list.filter((entry) => !incoming.has(entry.id)).forEach((entry) => !state.has(entry.id) && visit(entry.id));
  list.forEach((entry) => !state.has(entry.id) && visit(entry.id));
  list.forEach((entry) => rank.set(entry.id, 0));
  for (let pass = 0; pass < list.length; pass += 1)
    for (const edge of forward) rank.set(edge.to, Math.max(rank.get(edge.to) ?? 0, (rank.get(edge.from) ?? 0) + 1));
  /* A link that skips ranks passes through a small slot in each rank it crosses, so it is ordered and spaced like a node and never runs through the nodes between. */
  const through = new Map<string, string[]>();
  const isForward = (link: { from: string; to: string }) => (rank.get(link.to) ?? 0) > (rank.get(link.from) ?? 0);
  links.forEach((link, at) => {
    const from = rank.get(link.from) ?? 0;
    const to = rank.get(link.to) ?? 0;
    if (!isForward(link) || to - from < 2) return;
    const chain: string[] = [];
    for (let r = from + 1; r < to; r += 1) {
      const id = `\u0000${at}:${r}`;
      chain.push(id);
      rank.set(id, r);
      list = [...list, { id, text: "", shape: "box" }];
      index.set(id, list.length - 1);
    }
    through.set(`${at}`, chain);
    const stops = [link.from, ...chain, link.to];
    const at0 = forward.findIndex((edge) => edge.from === link.from && edge.to === link.to);
    if (at0 >= 0) forward.splice(at0, 1);
    for (let k = 0; k + 1 < stops.length; k += 1) forward.push({ from: stops[k], to: stops[k + 1] });
  });
  const rankCount = Math.max(0, ...rank.values()) + 1;
  const layers: string[][] = Array.from({ length: rankCount }, () => []);
  list.forEach((entry) => layers[rank.get(entry.id)!].push(entry.id));
  const position = new Map<string, number>();
  layers.forEach((layer) => layer.forEach((id, at) => position.set(id, at)));
  for (let sweep = 0; sweep < 4; sweep += 1) {
    layers.forEach((layer, at) => {
      if (at === 0) return;
      const score = (id: string) => {
        const parents = forward.filter((edge) => edge.to === id).map((edge) => position.get(edge.from) ?? 0);
        return parents.length ? parents.reduce((a, b) => a + b, 0) / parents.length : position.get(id)!;
      };
      layer.sort((a, b) => score(a) - score(b) || (index.get(a) ?? 0) - (index.get(b) ?? 0));
      layer.forEach((id, order) => position.set(id, order));
    });
  }
  const horizontal = direction === "LR" || direction === "RL";
  const sized = new Map(list.map((entry) => [entry.id, { ...entry, ...(entry.id.startsWith("\u0000") ? { width: 14, height: 14 } : nodeSize(entry.text, entry.shape)) }]));
  const gapAcross = 28;
  const gapRank = 52;
  /* Along the rank axis: the thickest node of each layer; across: nodes packed and each layer centred. */
  const rankThickness = layers.map((layer) => Math.max(...layer.map((id) => (horizontal ? sized.get(id)!.width : sized.get(id)!.height)), 0));
  const layerExtent = layers.map((layer) => layer.reduce((sum, id) => sum + (horizontal ? sized.get(id)!.height : sized.get(id)!.width), 0) + Math.max(0, layer.length - 1) * gapAcross);
  const widest = Math.max(...layerExtent, 0);
  const placed = new Map<string, FlowNode>();
  let along = PAD;
  layers.forEach((layer, at) => {
    let across = PAD + (widest - layerExtent[at]) / 2;
    layer.forEach((id) => {
      const entry = sized.get(id)!;
      const size = horizontal ? entry.height : entry.width;
      const thick = horizontal ? entry.width : entry.height;
      const mid = along + (rankThickness[at] - thick) / 2;
      placed.set(id, { ...entry, x: horizontal ? mid : across, y: horizontal ? across : mid });
      across += size + gapAcross;
    });
    along += rankThickness[at] + gapRank;
  });
  const total = along - gapRank + PAD;
  let width = horizontal ? total : widest + PAD * 2;
  let height = horizontal ? widest + PAD * 2 : total;
  if (direction === "BT") placed.forEach((node) => (node.y = height - node.y - node.height));
  if (direction === "RL") placed.forEach((node) => (node.x = width - node.x - node.width));
  const edges: FlowEdge[] = links
    .map((link, at) => ({ link, chain: through.get(`${at}`) }))
    .filter(({ link }) => placed.has(link.from) && placed.has(link.to))
    .map(({ link, chain }) => {
      const a = placed.get(link.from)!;
      const b = placed.get(link.to)!;
      if (chain) {
        /* Out of the first node along the rank axis, through the centre of each slot, into the last, as one smooth curve. */
        const centre = (node: FlowNode) => ({ x: node.x + node.width / 2, y: node.y + node.height / 2 });
        const forwardSign = direction === "BT" || direction === "RL" ? -1 : 1;
        const exit = horizontal ? { x: forwardSign > 0 ? a.x + a.width : a.x, y: centre(a).y } : { x: centre(a).x, y: forwardSign > 0 ? a.y + a.height : a.y };
        const entry = horizontal ? { x: forwardSign > 0 ? b.x : b.x + b.width, y: centre(b).y } : { x: centre(b).x, y: forwardSign > 0 ? b.y : b.y + b.height };
        const points = [exit, ...chain.map((id) => centre(placed.get(id)!)), entry];
        let path = `M${points[0].x} ${points[0].y}`;
        for (let k = 0; k + 1 < points.length; k += 1) {
          const p = points[k];
          const q = points[k + 1];
          path += horizontal ? `C${(p.x + q.x) / 2} ${p.y} ${(p.x + q.x) / 2} ${q.y} ${q.x} ${q.y}` : `C${p.x} ${(p.y + q.y) / 2} ${q.x} ${(p.y + q.y) / 2} ${q.x} ${q.y}`;
        }
        return { ...link, path, labelAt: points[Math.floor(points.length / 2)] };
      }
      const ac = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
      const bc = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      /* Leave each box through the side facing the other, ending at its edge. */
      const vertical = horizontal ? Math.abs(bc.x - ac.x) < Math.abs(bc.y - ac.y) : Math.abs(bc.y - ac.y) >= Math.abs(bc.x - ac.x);
      let start: { x: number; y: number };
      let end: { x: number; y: number };
      let path: string;
      if (a === b) {
        start = { x: a.x + a.width, y: a.y + a.height / 2 - 6 };
        end = { x: a.x + a.width, y: a.y + a.height / 2 + 6 };
        path = `M${start.x} ${start.y}C${start.x + 36} ${start.y - 14} ${end.x + 36} ${end.y + 14} ${end.x} ${end.y}`;
        width = Math.max(width, start.x + 48);
      } else if (vertical) {
        const down = bc.y >= ac.y;
        start = { x: ac.x, y: down ? a.y + a.height : a.y };
        end = { x: bc.x, y: down ? b.y : b.y + b.height };
        const mid = (start.y + end.y) / 2;
        path = `M${start.x} ${start.y}C${start.x} ${mid} ${end.x} ${mid} ${end.x} ${end.y}`;
      } else {
        const right = bc.x >= ac.x;
        start = { x: right ? a.x + a.width : a.x, y: ac.y };
        end = { x: right ? b.x : b.x + b.width, y: bc.y };
        const mid = (start.x + end.x) / 2;
        path = `M${start.x} ${start.y}C${mid} ${start.y} ${mid} ${end.y} ${end.x} ${end.y}`;
      }
      return { ...link, path, labelAt: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 } };
    });
  height = Math.max(height, ...[...placed.values()].map((node) => node.y + node.height + PAD));
  return { kind: "flowchart", direction, nodes: [...placed.values()].filter((node) => !node.id.startsWith("\u0000")), edges, width, height, skipped };
}

function parseSequence(lines: string[]): SequenceDiagram | null {
  if (!/^sequenceDiagram/i.test(lines[0])) return null;
  const participants: { id: string; label: string }[] = [];
  const messages: { from: string; to: string; text: string; dashed: boolean; open: boolean }[] = [];
  let skipped = 0;
  const ensure = (id: string, label?: string) => {
    const found = participants.find((entry) => entry.id === id);
    if (!found) participants.push({ id, label: label ?? id });
    else if (label) found.label = label;
  };
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (!line || line.startsWith("%%")) continue;
    const declared = line.match(/^(?:participant|actor)\s+(\S+)(?:\s+as\s+(.+))?$/i);
    if (declared) {
      ensure(declared[1], declared[2]?.trim());
      continue;
    }
    const message = line.match(/^(\S+?)\s*(-->>|->>|-->|->|--x|-x|--\)|-\))\s*([^:\s]+)\s*:\s*(.*)$/);
    if (message) {
      ensure(message[1]);
      ensure(message[3]);
      messages.push({ from: message[1], to: message[3], text: message[4].trim(), dashed: message[2].startsWith("--"), open: !message[2].includes(">>") });
      continue;
    }
    skipped += 1;
  }
  if (participants.length === 0) return null;
  const column = Math.max(150, ...participants.map((entry) => entry.label.length * 8 + 56));
  const placed = participants.map((entry, at) => ({ ...entry, x: PAD + column / 2 + at * column }));
  const top = 64;
  const step = 44;
  return {
    kind: "sequence",
    participants: placed,
    messages: messages.map((entry, at) => ({
      from: participants.findIndex((p) => p.id === entry.from),
      to: participants.findIndex((p) => p.id === entry.to),
      text: entry.text,
      dashed: entry.dashed,
      open: entry.open,
      y: top + at * step + 14,
    })),
    width: PAD * 2 + column * participants.length,
    height: top + Math.max(messages.length, 1) * step + 24,
    skipped,
  };
}

export function parseDiagram(source: string): ParsedDiagram {
  const lines = source
    .split(/\r?\n/)
    .flatMap((line) => (/^\s*(flowchart|graph|sequenceDiagram)/i.test(line) ? [line] : line.split(";")))
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("%%"));
  if (lines.length === 0) return { kind: "unsupported", reason: "The diagram is empty." };
  const flow = /^(flowchart|graph)\b/i.test(lines[0]) ? parseFlowchart(lines) : null;
  if (flow) return flow;
  const sequence = parseSequence(lines);
  if (sequence) return sequence;
  const kind = lines[0].split(/\s+/)[0];
  return { kind: "unsupported", reason: /^(flowchart|graph|sequenceDiagram)/i.test(kind) ? "The diagram could not be read." : `${kind} diagrams are not drawn here.` };
}
