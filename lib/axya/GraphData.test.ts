import { describe, expect, it } from "vitest";
import type { AxyaChat, AxyaProject } from "@/lib/axya/SidebarState";
import { GRAPH_LABEL, buildAxyaGraph, type AxyaGraph, type GraphNode } from "./GraphData";

/* The map's promise, checked as geometry: with every label as wide as it can be drawn, no label meets another label, a dot that is not its own, or a line that does not end at its own node, and everything lies inside the map. */

type Box = { left: number; top: number; right: number; bottom: number };
const labelBox = (node: GraphNode): Box => {
  const near = node.r + GRAPH_LABEL.gap;
  const left = node.side === "right" ? node.x + near : node.x - near - GRAPH_LABEL.width;
  return { left, right: left + GRAPH_LABEL.width, top: node.y - GRAPH_LABEL.height / 2, bottom: node.y + GRAPH_LABEL.height / 2 };
};
const dotBox = (node: GraphNode): Box => ({ left: node.x - node.r, right: node.x + node.r, top: node.y - node.r, bottom: node.y + node.r });
const meet = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
/* Whether the segment from p to q passes through the box (Liang-Barsky). */
function crosses(box: Box, p: { x: number; y: number }, q: { x: number; y: number }) {
  let enter = 0;
  let leave = 1;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  for (const [delta, low, high] of [
    [dx, box.left - p.x, box.right - p.x],
    [dy, box.top - p.y, box.bottom - p.y],
  ]) {
    if (delta === 0) {
      if (low >= 0 || high <= 0) return false;
      continue;
    }
    const a = low / delta;
    const b = high / delta;
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  return enter < leave;
}

function collisions(graph: AxyaGraph): string[] {
  const found: string[] = [];
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  graph.nodes.forEach((node, index) => {
    const label = labelBox(node);
    if (label.left < 0 || label.right > graph.width || label.top < 0 || label.bottom > graph.height) found.push(`${node.id} leaves the map`);
    graph.nodes.forEach((other, at) => {
      if (at > index && meet(label, labelBox(other))) found.push(`${node.id} over the label of ${other.id}`);
      if (other !== node && meet(label, dotBox(other))) found.push(`${node.id} over the dot of ${other.id}`);
      if (at > index && meet(dotBox(node), dotBox(other))) found.push(`${node.id} on the dot of ${other.id}`);
    });
    for (const edge of graph.edges) {
      if (edge.kind !== "member" || edge.from === node.id || edge.to === node.id) continue;
      if (crosses(label, byId.get(edge.from)!, byId.get(edge.to)!)) found.push(`${node.id} under the line ${edge.id}`);
    }
  });
  return found;
}

const project = (id: string, title = `Project ${id}`): AxyaProject => ({ id, title, chats: 0, papers: 0 }) as unknown as AxyaProject;
const chat = (id: string, projectId?: string): AxyaChat => ({ id, label: `Chat ${id}`, projectId }) as unknown as AxyaChat;
const many = (count: number, prefix: string, projectId?: string) => Array.from({ length: count }, (_, index) => chat(`${prefix}${index}`, projectId));

describe("the graph's layout", () => {
  it("keeps every label clear of every other label, dot, and other project's line, whatever the shape of the data", () => {
    const shapes: [AxyaChat[], AxyaProject[]][] = [
      [[], []],
      [many(1, "a"), []],
      [many(17, "loose"), []],
      [[], [project("p"), project("q")]],
      [many(5, "a", "p"), [project("p")]],
      /* The seeded account that showed the collisions: four projects, one of them busy, and a dozen chats in none. */
      [[...many(5, "a", "p"), ...many(1, "b", "g"), ...many(1, "c", "m"), ...many(12, "l")], [project("p"), project("z"), project("g"), project("m")]],
      /* A full account: fifteen projects of uneven size and many loose chats. */
      [[...Array.from({ length: 15 }, (_, index) => many((index * 7) % 9, `c${index}-`, `p${index}`)).flat(), ...many(27, "l")], Array.from({ length: 15 }, (_, index) => project(`p${index}`))],
      [many(60, "big", "p"), [project("p")]],
    ];
    for (const [chats, projects] of shapes) {
      const graph = buildAxyaGraph(chats, projects, { samples: false });
      expect(graph.nodes).toHaveLength(chats.length + projects.length);
      expect(collisions(graph)).toEqual([]);
    }
  });

  it("puts a project's label on the side its chats are not, and a chat's label away from its project", () => {
    const graph = buildAxyaGraph(many(3, "a", "p"), [project("p"), project("empty")], { samples: false });
    const node = (id: string) => graph.nodes.find((entry) => entry.id === id)!;
    expect(node("project:p").side).toBe("left");
    expect(node("project:empty").side).toBe("right");
    for (const id of ["chat:a0", "chat:a1", "chat:a2"]) {
      expect(node(id).side).toBe("right");
      expect(node(id).x).toBeGreaterThan(node("project:p").x);
    }
    /* Each chat on its own row, the project level with the middle one. */
    expect(node("chat:a1").y).toBe(node("project:p").y);
    expect(node("chat:a2").y - node("chat:a1").y).toBe(node("chat:a1").y - node("chat:a0").y);
  });

  it("lands the same data in the same place every time", () => {
    const build = () => buildAxyaGraph([...many(4, "a", "p"), ...many(3, "l")], [project("p"), project("q")], { samples: false });
    expect(build()).toEqual(build());
  });

  it("draws the sample graph's papers and a line to each chat that cited one", () => {
    const graph = buildAxyaGraph([chat("c1"), chat("c2")], [project("spectral"), project("clustering")]);
    expect(graph.nodes.filter((node) => node.kind === "paper")).toHaveLength(3);
    expect(graph.edges.filter((edge) => edge.kind === "cites").map((edge) => edge.id)).toEqual(["cites:c1:2402.01173", "cites:c1:2501.00419", "cites:c2:0711.0189"]);
  });
});
