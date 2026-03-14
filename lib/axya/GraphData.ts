import type {
  AxyaChat,
  AxyaProject,
} from "@/lib/axya/SidebarState";

/* The graph for the Axya preview. Nodes are the sidebar store's chats and projects (the database's rows) plus the papers the search index already carries; edges say which project a chat belongs to and which papers a chat cited. The citations are sample data for the named chats, not read from their messages. */

export type AxyaPaper = { id: string; title: string; arxiv: string };
export const axyaPapers: AxyaPaper[] = [
  {
    id: "2402.01173",
    title: "Random matrix theory and the eigenvalue gap",
    arxiv: "2402.01173",
  },
  {
    id: "2501.00419",
    title: "Eigenvector overlaps in non-Hermitian ensembles",
    arxiv: "2501.00419",
  },
  {
    id: "0711.0189",
    title: "A tutorial on spectral clustering",
    arxiv: "0711.0189",
  },
];

/* chat id -> project id for a chat that does not name its project, and chat id -> cited paper ids. */
const membership: Record<string, string> = {
  c1: "spectral",
  c2: "clustering",
  c3: "lean",
  c4: "grant",
};
const citations: Record<string, string[]> = {
  c1: ["2402.01173", "2501.00419"],
  c2: ["0711.0189"],
  c4: ["2402.01173"],
};

export type GraphNodeKind = "project" | "chat" | "paper";
export type GraphNode = {
  id: string;
  kind: GraphNodeKind;
  label: string;
  detail: string;
  /* The centre of the node's dot, in pixels of the map at 100%. */
  x: number;
  y: number;
  /* The dot's radius, and the side of it the label is written on. */
  r: number;
  side: "left" | "right";
};
export type GraphEdge = {
  id: string;
  from: string;
  to: string;
  kind: "member" | "cites";
};
/* `width` and `height` are the map's size at 100%: every dot and every label lies inside it. */
export type AxyaGraph = { nodes: GraphNode[]; edges: GraphEdge[]; width: number; height: number };

/* The room a label may take, which the page clamps its text to (GraphPage's `max-w-52`, one line), the gap between a dot and its label, and the height of a row of the map. */
export const GRAPH_LABEL = { width: 208, gap: 10, height: 20 };
const ROW = 26;
/* A project's chats sit on an arc around it: at least this far out, and never more than this angle above or below the project's own row, so every spoke stays inside the arc and every chat's label outside it. */
const FAN = 104;
const FAN_ANGLE = (55 * Math.PI) / 180;
/* Chats in no project are listed in columns of at most this many. */
const LOOSE_ROWS = 10;
const BLOCK_GAP = 40;
const COLUMN_GAP = 56;
const PAD = 24;
/* The shape the whole map aims for, width over height, close to the room a wide window gives it. */
const ASPECT = 1.35;

type Leaf = { id: string; kind: GraphNodeKind; label: string; detail: string; dx: number; dy: number; r: number };
type Block = {
  hub?: { id: string; label: string; detail: string; r: number; side: "left" | "right" };
  leaves: Leaf[];
  /* How far the block reaches from its hub (or its column of dots): to the left, to the right, and above and below the hub's row. */
  left: number;
  right: number;
  half: number;
};

const labelRoom = GRAPH_LABEL.gap + GRAPH_LABEL.width;

/* A project with its chats fanned to its right: the project's label on its left, where no spoke runs; each chat on its own row, on an arc centred on the project, its label on its right, outside the arc. A project with no chats is a dot with its label on the right. */
function projectBlock(hub: { id: string; label: string; detail: string }, chats: Omit<Leaf, "dx" | "dy" | "r">[]): Block {
  const count = chats.length;
  const r = 9 + Math.min(count, 8);
  const reach = ((count - 1) / 2) * ROW;
  const radius = count ? Math.max(FAN, reach / Math.sin(FAN_ANGLE)) : 0;
  const leaves = chats.map((chat, index) => {
    const dy = (index - (count - 1) / 2) * ROW;
    return { ...chat, dx: Math.sqrt(radius * radius - dy * dy), dy, r: 7 };
  });
  return {
    hub: { ...hub, r, side: count ? "left" : "right" },
    leaves,
    left: count ? r + labelRoom : r,
    right: count ? radius + 7 + labelRoom : r + labelRoom,
    half: Math.max(reach + ROW / 2, r + 6),
  };
}

/* Things that hang from no project (chats outside every project, the papers of the sample graph): one above the other, labels on the right. */
function listBlock(items: Omit<Leaf, "dx" | "dy" | "r">[], r: (id: string) => number): Block {
  const reach = ((items.length - 1) / 2) * ROW;
  const leaves = items.map((item, index) => ({ ...item, dx: 0, dy: (index - (items.length - 1) / 2) * ROW, r: r(item.id) }));
  const widest = Math.max(0, ...leaves.map((leaf) => leaf.r));
  return { leaves, left: widest, right: widest + labelRoom, half: reach + ROW / 2 };
}

/* The blocks in columns: each goes to the shortest column so far, and the number of columns is the one whose map is closest to ASPECT. The same blocks always pack the same way. */
function pack(blocks: Block[]): { columns: Block[][]; width: number; height: number } {
  const attempt = (count: number) => {
    const columns: Block[][] = Array.from({ length: count }, () => []);
    const heights = Array.from({ length: count }, () => 0);
    for (const block of blocks) {
      const shortest = heights.indexOf(Math.min(...heights));
      heights[shortest] += (columns[shortest].length ? BLOCK_GAP : 0) + block.half * 2;
      columns[shortest].push(block);
    }
    const used = columns.filter((column) => column.length > 0);
    const width = used.reduce((sum, column) => sum + Math.max(...column.map((block) => block.left)) + Math.max(...column.map((block) => block.right)), 0) + Math.max(0, used.length - 1) * COLUMN_GAP;
    return { columns: used, width, height: Math.max(0, ...heights) };
  };
  let best = attempt(1);
  for (let count = 2; count <= Math.min(blocks.length, 8); count += 1) {
    const next = attempt(count);
    if (Math.abs(Math.log(next.width / next.height / ASPECT)) < Math.abs(Math.log(best.width / best.height / ASPECT))) best = next;
  }
  return best;
}

/* The map: a block for every project (the project with its chats fanned beside it), then the chats in no project in short columns, then the sample graph's papers, packed into columns. Labels never meet each other, a dot, or a spoke of the project they do not belong to: within a block the spokes stay inside the fan's arc and the labels outside it, and blocks never share any room, since each is given the widest its labels can be (GRAPH_LABEL, which the page clamps to). The same chats and projects always land in the same place. */
export function buildAxyaGraph(
  chats: AxyaChat[],
  projects: AxyaProject[],
  /* The website's demo draws the sample citations and papers; the signed-in app has none stored, so it draws chats and projects only. */
  { samples = true }: { samples?: boolean } = {},
): AxyaGraph {
  const sampleMembership: Record<string, string> = samples ? membership : {};
  const sampleCitations: Record<string, string[]> = samples ? citations : {};
  const edges: GraphEdge[] = [];
  const projectIds = new Set(projects.map((project) => project.id));
  const chatsByProject = new Map<string, AxyaChat[]>();
  const loose: AxyaChat[] = [];
  for (const chat of chats) {
    const projectId = chat.projectId ?? sampleMembership[chat.id];
    if (projectId && projectIds.has(projectId)) chatsByProject.set(projectId, [...(chatsByProject.get(projectId) ?? []), chat]);
    else loose.push(chat);
  }

  const blocks: Block[] = [];
  for (const project of projects) {
    const list = chatsByProject.get(project.id) ?? [];
    blocks.push(
      projectBlock(
        {
          id: `project:${project.id}`,
          label: project.title,
          detail: samples ? `${project.chats} ${project.chats === 1 ? "chat" : "chats"}, ${project.papers} ${project.papers === 1 ? "paper" : "papers"}` : `${list.length} ${list.length === 1 ? "chat" : "chats"} here`,
        },
        list.map((chat) => ({ id: `chat:${chat.id}`, kind: "chat" as const, label: chat.label, detail: `In ${project.title}` })),
      ),
    );
    for (const chat of list) edges.push({ id: `member:${chat.id}`, from: `chat:${chat.id}`, to: `project:${project.id}`, kind: "member" });
  }
  for (let start = 0; start < loose.length; start += LOOSE_ROWS) {
    blocks.push(
      listBlock(
        loose.slice(start, start + LOOSE_ROWS).map((chat) => ({ id: `chat:${chat.id}`, kind: "chat" as const, label: chat.label, detail: "No project" })),
        () => 6,
      ),
    );
  }

  /* The sample graph's papers, each with a line to every chat that cited it. Those lines cross the map, so only the signed-in app's graph (projects and chats) keeps every label clear of every line. */
  const citedBy = new Map<string, string[]>();
  for (const chat of chats) {
    for (const paper of sampleCitations[chat.id] ?? []) {
      citedBy.set(paper, [...(citedBy.get(paper) ?? []), chat.id]);
      edges.push({ id: `cites:${chat.id}:${paper}`, from: `chat:${chat.id}`, to: `paper:${paper}`, kind: "cites" });
    }
  }
  if (samples && axyaPapers.length) {
    blocks.push(
      listBlock(
        axyaPapers.map((paper) => {
          const citing = citedBy.get(paper.id)?.length ?? 0;
          return { id: `paper:${paper.id}`, kind: "paper" as const, label: paper.title, detail: `arXiv ${paper.arxiv}, cited by ${citing} ${citing === 1 ? "chat" : "chats"}` };
        }),
        (id) => 6 + Math.min(4, citedBy.get(id.slice("paper:".length))?.length ?? 0),
      ),
    );
  }

  const nodes: GraphNode[] = [];
  const { columns, width, height } = pack(blocks);
  let x = PAD;
  for (const column of columns) {
    const left = Math.max(...column.map((block) => block.left));
    const right = Math.max(...column.map((block) => block.right));
    const tall = column.reduce((sum, block) => sum + block.half * 2, 0) + (column.length - 1) * BLOCK_GAP;
    let y = PAD + (height - tall) / 2;
    for (const block of column) {
      const at = { x: x + left, y: y + block.half };
      if (block.hub) nodes.push({ id: block.hub.id, kind: "project", label: block.hub.label, detail: block.hub.detail, x: at.x, y: at.y, r: block.hub.r, side: block.hub.side });
      for (const leaf of block.leaves) nodes.push({ id: leaf.id, kind: leaf.kind, label: leaf.label, detail: leaf.detail, x: Math.round((at.x + leaf.dx) * 100) / 100, y: at.y + leaf.dy, r: leaf.r, side: "right" });
      y += block.half * 2 + BLOCK_GAP;
    }
    x += left + right + COLUMN_GAP;
  }
  return { nodes, edges, width: width + PAD * 2, height: height + PAD * 2 };
}
