/* Fixed ids for every row a page names today, so a page moving onto the database can map its own sample ids (Axya's "c1", TeXeR's "p1", QED's "q1") to rows without a lookup, and a session-only store (labels, highlights) can keep pointing at the same row after a reseed. Each table has its own first group, so no two tables share an id; generated rows draw theirs from the seed's PRNG instead. Plain data with no imports, so browser modules may import it too. */

const fixed = (table: string, n: number) => `${table}-0000-4000-8000-${String(n).padStart(12, "0")}`;

function idsFor<const K extends string>(table: string, keys: readonly K[]): Record<K, string> {
  return Object.fromEntries(keys.map((key, index) => [key, fixed(table, index + 1)])) as Record<K, string>;
}

export const fixedIds = {
  users: idsFor("a0000000", ["razz", "bour", "marc", "pats", "chris"]),
  thry: {
    /* QED's page threads by their ids in lib/thry/qed/Thread.ts. */
    discussions: idsFor("c1000001", ["t-u3-0", "q1", "q2", "q3", "q4", "q5", "q6", "b1", "b2", "b3", "r1", "r2", "r3", "r4", "u3-0-order", "u3-0-quiz", "u3-0-reflection", "u3-0-independence", "u3-0-example"]),
    /* The page threads' posts by their ids in the same file. */
    replies: idsFor("c1000002", ["c1", "c1-r1", "c2", "c2-r1", "c3", "q1-p1", "q1-p1-r1", "q1-p2", "q2-p1", "q2-p2", "q3-p1", "q4-p1", "q5-p1", "b2-p1", "b3-p1"]),
  },
  axya: {
    /* lib/axya/SidebarState.ts and lib/axya/ProjectData.ts. */
    projects: idsFor("a1000001", ["spectral", "clustering", "lean", "grant", "old-grant"]),
    chats: idsFor("a1000002", ["c1", "c2", "c3", "c4", "c5", "c9"]),
    /* lib/axya/PdfAnnotations.ts names its documents by arXiv id. */
    documents: idsFor("a1000003", ["2402.01173", "2501.00419"]),
    files: idsFor("a1000004", ["f1", "f2", "f3", "f4", "f5", "f6", "f7"]),
    annotations: idsFor("a1000005", ["h1", "h2"]),
    memories: idsFor("a1000006", ["m1", "m2", "m3"]),
    servers: idsFor("a1000007", ["s1", "s2", "s3"]),
  },
  texer: {
    /* lib/texer/AccountResources.ts. */
    projects: idsFor("b1000001", ["p1", "p2", "p3", "p4", "p5", "p6"]),
    snips: idsFor("b1000002", ["s1", "s2", "s3", "s4", "s5"]),
    /* texerLabelSeed's label ids. */
    labels: idsFor("b1000003", ["thesis", "teaching", "talk", "grant", "lecture", "scan"]),
  },
  eigennote: {
    /* The first four notes keep the ids lib/eigennote/EigennoteSettings.ts already names. */
    notes: idsFor("00000000", ["spectral-theorem-notes", "diagonalization-worked-examples", "seminar-wigner-matrices", "cayley-hamilton-two-proofs"]),
    /* Bour's note shared with Marc as a viewer, which the Note's viewer example opens. */
    sharedNotes: idsFor("e0000004", ["random-matrix-seminar"]),
    folders: idsFor("e0000001", ["linear-algebra", "seminar", "scratch"]),
    labels: idsFor("e0000002", ["eigenvalues", "proofs", "lecture"]),
    /* Those four notes' pages in order, which their seeded ink and the library's examples name. */
    pages: idsFor("e0000003", [
      "spectral-1",
      "spectral-2",
      "spectral-3",
      "diagonalization-1",
      "diagonalization-2",
      "diagonalization-3",
      "diagonalization-4",
      "diagonalization-5",
      "wigner-1",
      "wigner-2",
      "cayley-hamilton-1",
      "cayley-hamilton-2",
      "cayley-hamilton-3",
      "cayley-hamilton-4",
      "random-matrix-1",
    ]),
  },
  /* Each product's page notifications by their ids in lib/<product>/Notifications.ts. */
  notifications: idsFor("d1000001", [
    "thry-spectral-reply",
    "thry-rank-mention",
    "thry-bounty",
    "thry-chapter-edit",
    "thry-upvote",
    "axya-invite",
    "axya-highlight",
    "axya-shared-chat",
    "axya-knowledge",
    "axya-mention",
    "texer-comment",
    "texer-share",
    "texer-edit",
    "texer-mention",
    "eigennote-share",
    "eigennote-edit",
    "eigennote-comment",
    "eigennote-join",
  ]),
} as const;
