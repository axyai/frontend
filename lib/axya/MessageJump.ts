import { ROOT, type MessageTree, type TreeNode } from "./MessageTree";

/* Going to one message of a chat from a link (a notification's /chat/<id>?message=<id>): making it part of the thread shown, and reading the history back to it when it is older than what was loaded. Pure, so it is tested. */

/* The tree with `id` on the path the thread shows: at each turn above it, the version that leads to it is the one chosen. Unchanged when it already is. */
export function reveal<M>(tree: MessageTree<M>, id: string): MessageTree<M> {
  if (!tree.nodes[id]) return tree;
  /* A restored end above the message would cut the thread before it. */
  let next: MessageTree<M> = tree.end === null ? tree : { ...tree, end: null };
  let node: TreeNode<M> | undefined = next.nodes[id];
  while (node && node.parent !== null) {
    const parent: TreeNode<M> | undefined = next.nodes[node.parent];
    if (!parent) break;
    const index = parent.children.indexOf(node.id);
    if (index >= 0 && index !== Math.min(parent.active, parent.children.length - 1)) next = { ...next, nodes: { ...next.nodes, [parent.id]: { ...parent, active: index } } };
    node = parent.id === ROOT ? undefined : parent;
  }
  return next;
}

export type OlderPage<M> = { messages: M[]; hasEarlier: boolean };

/* How many messages one request reads while going back to a message (the server allows 200, and the reader asks for one more than it shows to learn whether more is earlier), and how many requests at most. */
export const SEEK_PAGE = 199;
export const SEEK_PAGES = 50;

/* Every page older than `before`, oldest first, back to the one that holds `target` (or to the beginning, or SEEK_PAGES requests): `list` reads the page before a message. `found` says whether the target is among them. */
export async function pagesBackTo<M extends { id: string }>(list: (before: string | undefined) => Promise<OlderPage<M>>, before: string | undefined, target: string): Promise<OlderPage<M> & { found: boolean }> {
  let messages: M[] = [];
  let cursor = before;
  let hasEarlier = true;
  let found = false;
  for (let page = 0; page < SEEK_PAGES && hasEarlier && !found; page += 1) {
    const older = await list(cursor);
    messages = [...older.messages, ...messages];
    hasEarlier = older.hasEarlier && older.messages.length > 0;
    cursor = older.messages[0]?.id ?? cursor;
    found = older.messages.some((message) => message.id === target);
  }
  return { messages, hasEarlier, found };
}
