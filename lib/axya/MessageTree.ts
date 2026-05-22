import type { ChatMessage } from "@/components/products/axya/ChatPanel";

/* A chat as a tree of turns rather than a list, so a reply can have versions (Regenerate) and a prompt can be edited and sent again (a fork) without losing what came before. Pure functions over immutable values: each returns a new tree and leaves its input alone. Every node has a parent (ROOT for the first turns), its children in order, and the child its active path follows; `activePath` is the list of turns the thread shows. `restore` makes a node the end of that path without deleting anything, so the next turn forks from it and the old path stays one version away. Versions and forks live only in the session: Axya's messages table has no parent column, so a stored history loads as one path. Ids are the host's, from a counter, never Date.now(). */

export const ROOT = "";

export type TreeNode<M> = {
  id: string;
  message: M | null;
  parent: string | null;
  children: string[];
  /* Index into children of the branch the active path follows. */
  active: number;
};

export type MessageTree<M = ChatMessage> = {
  nodes: Readonly<Record<string, TreeNode<M>>>;
  /* A restored end of the active path; null follows the active branches to a leaf. */
  end: string | null;
};

type Identified = { id: string };

const rootNode = <M>(): TreeNode<M> => ({ id: ROOT, message: null, parent: null, children: [], active: 0 });

export function emptyTree<M extends Identified = ChatMessage>(): MessageTree<M> {
  return { nodes: { [ROOT]: rootNode<M>() }, end: null };
}

/* A list of turns as one path. */
export function fromLinear<M extends Identified = ChatMessage>(messages: readonly M[]): MessageTree<M> {
  let tree = emptyTree<M>();
  for (const message of messages) tree = append(tree, message);
  return tree;
}

/* The ids along the active path, without the root. */
export function activeIds<M>(tree: MessageTree<M>): string[] {
  const ids: string[] = [];
  let node = tree.nodes[ROOT];
  while (node && node.children.length > 0) {
    if (node.id === tree.end) break;
    const next = tree.nodes[node.children[Math.min(node.active, node.children.length - 1)]];
    if (!next) break;
    ids.push(next.id);
    node = next;
  }
  return ids;
}

/* The turns the thread shows. */
export function activePath<M>(tree: MessageTree<M>): M[] {
  return activeIds(tree).flatMap((id) => {
    const message = tree.nodes[id]?.message;
    return message ? [message] : [];
  });
}

/* The last turn of the active path, or ROOT for an empty thread. */
export function lastActiveId<M>(tree: MessageTree<M>): string {
  const ids = activeIds(tree);
  return ids[ids.length - 1] ?? ROOT;
}

function withNode<M>(tree: MessageTree<M>, node: TreeNode<M>): MessageTree<M> {
  return { ...tree, nodes: { ...tree.nodes, [node.id]: node } };
}

/* Adds a child under `parentId` and makes it the active branch there. */
function addChild<M extends Identified>(tree: MessageTree<M>, parentId: string, message: M): MessageTree<M> {
  const parent = tree.nodes[parentId];
  if (!parent || tree.nodes[message.id]) return tree;
  const children = [...parent.children, message.id];
  const next = withNode(tree, { ...parent, children, active: children.length - 1 });
  return { ...withNode(next, { id: message.id, message, parent: parentId, children: [], active: 0 }), end: null };
}

/* A turn after the end of the active path (a restored end, when there is one). */
export function append<M extends Identified>(tree: MessageTree<M>, message: M): MessageTree<M> {
  return addChild(tree, tree.end ?? lastActiveId(tree), message);
}

/* Another version of a turn beside it, made current: Regenerate's new reply. Whatever followed the old version stays under it. */
export function addSibling<M extends Identified>(tree: MessageTree<M>, id: string, message: M): MessageTree<M> {
  const node = tree.nodes[id];
  if (!node || node.parent === null) return tree;
  return addChild(tree, node.parent, message);
}

/* An edited prompt: a new version beside the original, made current, with nothing after it yet. */
export function fork<M extends Identified>(tree: MessageTree<M>, id: string, message: M): MessageTree<M> {
  return addSibling(tree, id, message);
}

/* Shows version `index` of the turn `id` belongs to, and the branch under it to its leaf. */
export function select<M>(tree: MessageTree<M>, id: string, index: number): MessageTree<M> {
  const node = tree.nodes[id];
  const parent = node?.parent !== null && node ? tree.nodes[node.parent] : undefined;
  if (!parent) return tree;
  const active = Math.max(0, Math.min(parent.children.length - 1, index));
  return { ...withNode(tree, { ...parent, active }), end: null };
}

/* Which version of its turn a node is, and how many there are. */
export function versionsOf<M>(tree: MessageTree<M>, id: string): { index: number; count: number } {
  const node = tree.nodes[id];
  const parent = node?.parent !== null && node ? tree.nodes[node.parent] : undefined;
  if (!parent) return { index: 0, count: 1 };
  return { index: Math.max(0, parent.children.indexOf(id)), count: parent.children.length };
}

/* The versions of the turn a node belongs to, in order. */
export function siblingsOf<M>(tree: MessageTree<M>, id: string): M[] {
  const node = tree.nodes[id];
  const parent = node?.parent !== null && node ? tree.nodes[node.parent] : undefined;
  if (!parent) return node?.message ? [node.message] : [];
  return parent.children.flatMap((child) => {
    const message = tree.nodes[child]?.message;
    return message ? [message] : [];
  });
}

/* A stable key for the turn's place in the thread, whichever version shows: the first of the versions its node shares a parent with. It names the first version rather than the parent, because an older page prepended above the thread gives the first turns a new parent but never reorders their versions, so the row on screen keeps its key and the scroller can hold it in place. */
export const slotOf = <M>(tree: MessageTree<M>, id: string) => {
  const parent = tree.nodes[id]?.parent;
  const first = parent !== undefined && parent !== null ? tree.nodes[parent]?.children[0] : undefined;
  return `slot:${first ?? id}`;
};

/* Makes `nodeId` the end of the active path: the path from the root to it becomes the active one, the turns after it stay in the tree, and the next append forks from it. */
export function restore<M>(tree: MessageTree<M>, nodeId: string): MessageTree<M> {
  if (!tree.nodes[nodeId]) return tree;
  let next: MessageTree<M> = { ...tree, end: nodeId };
  let child = tree.nodes[nodeId];
  while (child.parent !== null) {
    const parent = next.nodes[child.parent];
    if (!parent) break;
    next = withNode(next, { ...parent, active: parent.children.indexOf(child.id) });
    child = parent;
  }
  return next;
}

/* Rewrites one turn in place (a reply as it streams, a sent turn's state). */
export function updateMessage<M>(tree: MessageTree<M>, id: string, update: (message: M) => M): MessageTree<M> {
  const node = tree.nodes[id];
  if (!node?.message) return tree;
  return withNode(tree, { ...node, message: update(node.message) });
}

/* Takes away a leaf that never belonged in the thread (a send that failed and was removed); anything with turns after it stays. */
export function removeLeaf<M>(tree: MessageTree<M>, id: string): MessageTree<M> {
  const node = tree.nodes[id];
  if (!node || node.parent === null || node.children.length > 0) return tree;
  const parent = tree.nodes[node.parent];
  if (!parent) return tree;
  const children = parent.children.filter((child) => child !== id);
  /* The branch that was active stays active: a version removed before it shifts it down by one. */
  const removed = parent.children.indexOf(id);
  const active = removed < parent.active ? parent.active - 1 : parent.active;
  const nodes = { ...tree.nodes, [parent.id]: { ...parent, children, active: Math.max(0, Math.min(active, children.length - 1)) } };
  delete nodes[id];
  return { nodes, end: tree.end === id ? null : tree.end };
}

/* A turn under `parentId` (a reply that arrived for a question), made the active branch there. */
export function appendUnder<M extends Identified>(tree: MessageTree<M>, parentId: string, message: M): MessageTree<M> {
  return addChild(tree, parentId, message);
}

/* Takes a turn out of the thread wherever it is (someone deleted it); the turns after it move up to its place, so nothing else is lost. A reply that has other versions hands what followed it to the newest version left, which becomes current: the next question stays after an answer and never turns into a "version" beside one. */
export function removeNode<M>(tree: MessageTree<M>, id: string): MessageTree<M> {
  const node = tree.nodes[id];
  if (!node || node.parent === null) return tree;
  if (node.children.length === 0) return removeLeaf(tree, id);
  const parent = tree.nodes[node.parent];
  if (!parent) return tree;
  const role = (entry: TreeNode<M> | undefined) => (entry?.message as { role?: string } | null | undefined)?.role;
  const versions = role(node) === "assistant" ? parent.children.filter((child) => child !== id && role(tree.nodes[child]) === "assistant") : [];
  const heir = versions[versions.length - 1];
  if (heir) {
    const inherits = tree.nodes[heir];
    const kept = parent.children.filter((child) => child !== id);
    const nodes: Record<string, TreeNode<M>> = {
      ...tree.nodes,
      [parent.id]: { ...parent, children: kept, active: kept.indexOf(heir) },
      [heir]: { ...inherits, children: [...inherits.children, ...node.children], active: inherits.children.length + Math.min(node.active, node.children.length - 1) },
    };
    for (const child of node.children) nodes[child] = { ...nodes[child], parent: heir };
    delete nodes[id];
    return { nodes, end: tree.end === id ? null : tree.end };
  }
  const at = parent.children.indexOf(id);
  const children = [...parent.children.slice(0, at), ...node.children, ...parent.children.slice(at + 1)];
  const active = parent.active === at ? at + Math.min(node.active, node.children.length - 1) : parent.active > at ? parent.active + node.children.length - 1 : parent.active;
  const nodes: Record<string, TreeNode<M>> = { ...tree.nodes, [parent.id]: { ...parent, children, active } };
  for (const child of node.children) nodes[child] = { ...nodes[child], parent: parent.id };
  delete nodes[id];
  return { nodes, end: tree.end === id ? null : tree.end };
}

/* An older page of a stored history, as one path above the current first turns. */
export function prepend<M extends Identified>(tree: MessageTree<M>, messages: readonly M[]): MessageTree<M> {
  const fresh = messages.filter((message) => !tree.nodes[message.id]);
  if (fresh.length === 0) return tree;
  const root = tree.nodes[ROOT];
  const nodes: Record<string, TreeNode<M>> = { ...tree.nodes };
  fresh.forEach((message, index) => {
    nodes[message.id] = { id: message.id, message, parent: index === 0 ? ROOT : fresh[index - 1].id, children: index < fresh.length - 1 ? [fresh[index + 1].id] : [], active: 0 };
  });
  const last = fresh[fresh.length - 1].id;
  nodes[last] = { ...nodes[last], children: root.children, active: root.active };
  for (const child of root.children) nodes[child] = { ...nodes[child], parent: last };
  nodes[ROOT] = { ...root, children: [fresh[0].id], active: 0 };
  return { ...tree, nodes };
}

/* ---------- Stored threads ---------- */

type Stored = Identified & { role: "user" | "assistant"; createdAt?: string; rowId?: string; parentRowId?: string };

/* A stored thread from the backend's rows (and any turns of this session among them), as a tree: each question with its replies as versions in the order they were written (a regenerated reply shares its question with the reply it replaced), the newest current, and the next question after it. A reply whose question is not among them (it is on an earlier page) joins the question before it, or opens the thread. */
export function threadFromRows<M extends Stored>(messages: readonly M[]): MessageTree<M> {
  const sorted = messages
    .map((message, index) => ({ message, index }))
    .sort((a, b) => (a.message.createdAt ?? "").localeCompare(b.message.createdAt ?? "") || (a.message.role === b.message.role ? a.index - b.index : a.message.role === "user" ? -1 : 1))
    .map((entry) => entry.message);
  const questionIds = new Map<string, string>();
  for (const message of sorted) if (message.role === "user") questionIds.set(message.rowId ?? message.id, message.id);
  const replies = new Map<string, M[]>();
  const leading: M[] = [];
  let lastQuestion: string | null = null;
  for (const message of sorted) {
    if (message.role === "user") {
      lastQuestion = message.id;
      replies.set(message.id, []);
      continue;
    }
    const question = (message.parentRowId && questionIds.get(message.parentRowId)) || lastQuestion;
    if (question) replies.get(question)?.push(message);
    else leading.push(message);
  }
  const nodes: Record<string, TreeNode<M>> = { [ROOT]: rootNode<M>() };
  let tail = ROOT;
  const attach = (parent: string, message: M) => {
    const node = nodes[parent];
    nodes[parent] = { ...node, children: [...node.children, message.id], active: node.children.length };
    nodes[message.id] = { id: message.id, message, parent, children: [], active: 0 };
  };
  for (const message of leading) {
    attach(tail, message);
    tail = message.id;
  }
  for (const message of sorted) {
    if (message.role !== "user") continue;
    attach(tail, message);
    const answers = replies.get(message.id) ?? [];
    answers.forEach((reply) => attach(message.id, reply));
    tail = answers.length ? answers[answers.length - 1].id : message.id;
  }
  return { nodes, end: null };
}

/* An older page of a stored thread joined to the one shown: rebuilt from every turn, with each version the reader had chosen still chosen. */
export function mergeRows<M extends Stored>(tree: MessageTree<M>, older: readonly M[]): MessageTree<M> {
  const known = new Set(Object.keys(tree.nodes));
  const all = [...older.filter((message) => !known.has(message.id)), ...Object.values(tree.nodes).flatMap((node) => (node.message ? [node.message] : []))];
  const next = threadFromRows(all);
  const nodes = { ...next.nodes };
  for (const [id, node] of Object.entries(tree.nodes)) {
    const rebuilt = nodes[id];
    const chosen = node.children[Math.min(node.active, node.children.length - 1)];
    if (!rebuilt || !chosen) continue;
    const index = rebuilt.children.indexOf(chosen);
    if (index >= 0) nodes[id] = { ...rebuilt, active: index };
  }
  return { nodes, end: null };
}

/* ---------- Samples ---------- */
