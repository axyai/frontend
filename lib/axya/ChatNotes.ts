import type { JSONContent } from "@tiptap/react";

/* The Note panel's documents (products/axya/NotePanel.tsx), one per chat, in module memory for the session: the panel unmounts when another tab is chosen, and its note is here when it comes back. Nothing is written to the database; the product's own Note tab is still a "Coming soon" placeholder, so the panel is a proposal. The spectral theorem chat (c1) starts with Maryam Mirzakhani's note, as the block editor's HTML. */

export const spectralNoteHtml = String.raw`<h1>Spectral theorem</h1>
<p>For a real symmetric matrix <span data-type="inline-math" data-latex="A = A^{\top}"></span>, every eigenvalue is real and eigenvectors of distinct eigenvalues are orthogonal, so <strong>one orthonormal basis</strong> diagonalizes it.</p>
<div data-type="block-math" data-latex="A = Q \Lambda Q^{\top}, \qquad Q^{\top} Q = I"></div>
<h2>Proof sketch</h2>
<ol><li><p>Take an eigenvalue <span data-type="inline-math" data-latex="\lambda"></span> with a unit eigenvector <span data-type="inline-math" data-latex="v"></span>; then <span data-type="inline-math" data-latex="\lambda = v^{\top} A v"></span> is real.</p></li><li><p>Show that <span data-type="inline-math" data-latex="v^{\perp}"></span> is invariant under <span data-type="inline-math" data-latex="A"></span>.</p></li><li><p>Induct on the dimension.</p></li></ol>
<blockquote><p>Emmy Noether: does the induction step need the complex case first? See <a href="https://arxiv.org/abs/2402.01173">the paper's appendix</a>.</p></blockquote>
<h3>Next</h3>
<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>Read Axler, chapter 7</p></li><li data-type="taskItem" data-checked="false"><p>Work problem set 6, questions 2 to 5</p></li><li data-type="taskItem" data-checked="false"><p>Check the example below numerically</p></li></ul>
<pre><code class="language-python">import numpy as np

A = np.array([[2.0, 1.0], [1.0, 3.0]])
values, vectors = np.linalg.eigh(A)
print(values)  # real, ascending</code></pre>`;

const notes = new Map<string, JSONContent | string>([["c1", spectralNoteHtml]]);

/* The chat's note as last saved this session, or nothing for a chat without one. */
export function chatNote(chatId: string): JSONContent | string | undefined {
  return notes.get(chatId);
}

export function saveChatNote(chatId: string, doc: JSONContent) {
  notes.set(chatId, doc);
}
