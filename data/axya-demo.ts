/* The fixtures the public site shows Axya with: one research conversation about the smallest gaps between eigenvalues of Wigner matrices, the papers it cites (real papers, cited with their real authors, venues, and years; each passage paraphrases the paper's abstract), the people in the chat (historical mathematicians), and the reader's projects and chats in the sidebar. Nothing here is fetched or sent anywhere. */

import type { ChatMessage } from "@/components/products/axya/ChatPanel";
import type { ReferenceSource } from "@razzui/ui/content/References";
import type { ContextItem } from "@/lib/axya/ContextItems";

export const demoReader = { name: "Maryam Mirzakhani", plan: "Pro plan" };

/* Who else is in the shared chat; the first is typing. */
export const demoPeople = [{ name: "Emmy Noether" }, { name: "Maryam Mirzakhani" }, { name: "Sofia Kovalevskaya" }];
export const demoTyping = ["Emmy Noether"];

export const demoChatTitle = "Smallest gaps in Wigner spectra";

export const demoProjects = [
  { id: "seminar", label: "Random matrix seminar" },
  { id: "thesis", label: "Extreme gaps, thesis notes" },
  { id: "zeta", label: "Zeta zeros and spacing" },
];

export const demoRecent = [
  { id: "gaps", label: demoChatTitle },
  { id: "rigidity", label: "Rigidity of eigenvalues, step by step" },
  { id: "dbm", label: "Dyson Brownian motion, short times" },
  { id: "edge", label: "Tracy–Widom at the edge" },
];

/* A cited paper as the chat's references dialog shows it. */
export type DemoPaper = { file: string; title: string; authors: string; venue: string };

export const demoPapers: Record<"benArousBourgade" | "bourgade" | "erdosSchleinYau" | "erdosYauYin", DemoPaper> = {
  benArousBourgade: { file: "ben-arous-bourgade-2013.pdf", title: "Extreme gaps between eigenvalues of random matrices", authors: "Gérard Ben Arous and Paul Bourgade", venue: "Annals of Probability, 2013" },
  bourgade: { file: "bourgade-2022.pdf", title: "Extreme gaps between eigenvalues of Wigner matrices", authors: "Paul Bourgade", venue: "Journal of the European Mathematical Society, 2022" },
  erdosSchleinYau: { file: "erdos-schlein-yau-2011.pdf", title: "Universality of random matrices and local relaxation flow", authors: "László Erdős, Benjamin Schlein, and Horng-Tzer Yau", venue: "Inventiones Mathematicae, 2011" },
  erdosYauYin: { file: "erdos-yau-yin-2012.pdf", title: "Rigidity of eigenvalues of generalized Wigner matrices", authors: "László Erdős, Horng-Tzer Yau, and Jun Yin", venue: "Advances in Mathematics, 2012" },
};

const source = (id: string, label: string, paper: DemoPaper, snippet: string, score: number): ReferenceSource => ({ kind: "source", id, label, fileName: paper.file, page: 1, snippet, score });

const firstSources: ReferenceSource[] = [
  source("s1", "Source 1", demoPapers.benArousBourgade, "For the Gaussian unitary ensemble, the k-th smallest gap, normalized by n to the power minus four thirds, has a limiting density proportional to x to the power 3k minus 1 times e to the minus x cubed.", 0.94),
  source("s2", "Source 2", demoPapers.bourgade, "The distribution of the smallest and the largest gaps of generalized Wigner matrices is universal, under a smoothness assumption on the density of the entries.", 0.91),
  source("s3", "Source 3", demoPapers.erdosSchleinYau, "Dyson Brownian motion relaxes the local statistics of the eigenvalues to equilibrium after a short time, which proves universality for matrices with a small Gaussian part.", 0.82),
];

export const demoConversation: ChatMessage[] = [
  {
    id: "d1",
    role: "user",
    text: "What is known about the smallest gaps between eigenvalues of a Wigner matrix?",
  },
  {
    id: "d2",
    role: "assistant",
    reasoning: "Looked for results on extreme gaps for the Gaussian unitary ensemble first, then for Wigner matrices, then checked which input the comparison needs.",
    reasoningSeconds: 6,
    sources: firstSources,
    text: "For the Gaussian unitary ensemble the answer is explicit. Ben Arous and Bourgade showed that the smallest gaps in the bulk live on the scale $n^{-4/3}$, and that the $k$-th smallest gap, rescaled, has a limiting density proportional to $x^{3k-1}e^{-x^3}$ [Source 1].\n\nBourgade then proved that these extreme gaps are universal: generalized Wigner matrices have the same limit, provided the entries have a smooth density [Source 2]. The proof follows the dynamical approach of Erdős, Schlein, and Yau, in which a short run of Dyson Brownian motion brings the local statistics to those of the Gaussian ensemble [Source 3].",
  },
  {
    id: "d3",
    role: "user",
    text: "Why is the scale $n^{-4/3}$ and not $1/n$?",
  },
  {
    id: "d4",
    role: "assistant",
    reasoningSeconds: 4,
    reasoning: "A union bound over the gaps in the bulk, with the level repulsion of the unitary ensemble.",
    sources: [firstSources[0]],
    text: "Typical gaps in the bulk are of order $1/n$. The smallest one is much smaller because there are many gaps to choose from. Eigenvalues repel, and for the unitary ensemble ($\\beta = 2$) the density of a rescaled gap vanishes like $s^2$ near zero, so the chance that a given gap is below $s/n$ behaves like $s^3$.\n\nWith about $n$ gaps in the bulk, the smallest sits where $n s^3 \\approx 1$, so $s \\approx n^{-1/3}$ and the gap itself is $s/n \\approx n^{-4/3}$ [Source 1]. Up to a scale fixed in the paper, the smallest gap then has the density $3x^2e^{-x^3}$, drawn below.",
    artifacts: [{ type: "graph", expressions: [{ id: "density", latex: "y=3x^{2}e^{-x^{3}}", hue: "blue" }], viewport: { xmin: -0.2, xmax: 2.6, ymin: -0.15, ymax: 1.5 } }],
  },
];

/* The page open in the reader beside the chat, with the passage the reply rests on marked, and a comment on it. */
export const demoReaderPage = {
  paper: demoPapers.bourgade,
  before: "The question is whether the extreme gaps of a Wigner matrix behave as those of the Gaussian ensembles do.",
  passage: "The distribution of the smallest and the largest gaps of generalized Wigner matrices is universal, under a smoothness assumption on the density of the entries.",
  after: "The proof follows the dynamical approach of Erdős, Schlein, and Yau, with an observable that reduces the local relaxation of Dyson Brownian motion to a maximum principle.",
  comment: { author: "Emmy Noether", note: "Can the smoothness assumption be dropped? Worth asking before the seminar.", createdAt: "2026-11-09T13:40:00Z" },
};

/* What the features page's chat answers when a visitor sends something: the page is a preview, so nothing leaves it, and the reply says so. */
export const demoPreviewReply = "This is a preview on Axya's website, so your question was not sent anywhere. In Axya it goes to the model you picked, which reads the papers in the chat and answers with citations you can open.";

/* A deep research run's questions before it starts. */
export const demoResearchQuestions = [
  {
    id: "scope",
    prompt: "What should the research cover?",
    mode: "multiple" as const,
    options: [
      { value: "theorem", label: "The theorem and its proof technique" },
      { value: "history", label: "How the result developed" },
      { value: "open", label: "Open questions" },
    ],
  },
  {
    id: "sources",
    prompt: "Which sources should it use?",
    mode: "multiple" as const,
    options: [
      { value: "arxiv", label: "arXiv" },
      { value: "library", label: "My library" },
      { value: "web", label: "The web" },
    ],
  },
  {
    id: "length",
    prompt: "How long should the answer be?",
    options: [
      { value: "short", label: "A paragraph" },
      { value: "page", label: "About a page" },
      { value: "long", label: "A full report" },
    ],
  },
];

/* Figures a reply can carry, drawn by the chat's own artifact views. */
export const demoFigures = {
  graph: { expressions: [{ id: "semicircle", latex: "y=\\frac{1}{2\\pi}\\sqrt{4-x^{2}}", hue: "blue" as const }], viewport: { xmin: -2.6, xmax: 2.6, ymin: -0.08, ymax: 0.42 } },
  diagram: "flowchart TD\n  A[Local law] --> B[Rigidity]\n  B --> C[Short-time Dyson Brownian motion]\n  C --> D[Universal extreme gaps]",
  tikz: [
    "\\begin{tikzpicture}",
    "  \\draw[->] (-0.3,0) -- (8.4,0) node[right] {$\\mathbb{R}$};",
    ...[0.4, 1.3, 2.1, 2.45, 3.6, 4.5, 5.6, 6.3, 7.5].map((x) => `  \\filldraw[blue] (${x},0) circle (0.07);`),
    "  \\draw[<->, red] (2.1,0.45) -- (2.45,0.45);",
    "  \\node at (2.27,0.95) {$\\delta_{\\min}$};",
    "  \\node at (4,-0.65) {$\\lambda_1 < \\lambda_2 < \\cdots < \\lambda_n$};",
    "\\end{tikzpicture}",
  ].join("\n"),
  /* Caffeine, as a reply in chemistry would draw it. */
  chemistry: "CN1C=NC2=C1C(=O)N(C(=O)N2C)C",
};

/* The reader's work as the Graph page maps it: projects in the middle, their chats around them, and the papers the chats cite outside. Positions are percentages of the map. */
export const demoMap = {
  nodes: [
    { id: "p-seminar", kind: "project", label: "Random matrix seminar", x: 38, y: 46 },
    { id: "p-zeta", kind: "project", label: "Zeta zeros and spacing", x: 66, y: 54 },
    { id: "c-gaps", kind: "chat", label: "Smallest gaps in Wigner spectra", x: 22, y: 24 },
    { id: "c-rigidity", kind: "chat", label: "Rigidity, step by step", x: 18, y: 66 },
    { id: "c-dbm", kind: "chat", label: "Dyson Brownian motion", x: 44, y: 80 },
    { id: "c-pair", kind: "chat", label: "Pair correlation", x: 82, y: 30 },
    { id: "c-edge", kind: "chat", label: "Tracy–Widom at the edge", x: 80, y: 78 },
    { id: "a-bab", kind: "paper", label: "Ben Arous and Bourgade, 2013", x: 50, y: 12 },
    { id: "a-b", kind: "paper", label: "Bourgade, 2022", x: 6, y: 42 },
    { id: "a-eyy", kind: "paper", label: "Erdős, Yau, and Yin, 2012", x: 12, y: 90 },
    { id: "a-esy", kind: "paper", label: "Erdős, Schlein, and Yau, 2011", x: 60, y: 94 },
  ],
  edges: [
    ["p-seminar", "c-gaps"],
    ["p-seminar", "c-rigidity"],
    ["p-seminar", "c-dbm"],
    ["p-zeta", "c-pair"],
    ["p-zeta", "c-edge"],
    ["c-gaps", "a-bab"],
    ["c-gaps", "a-b"],
    ["c-rigidity", "a-eyy"],
    ["c-dbm", "a-esy"],
    ["c-pair", "a-bab"],
  ],
} as const;

/* The marked passage as a chip for the next message, in the highlight's color. */
export function demoPassageChip(color: string): ContextItem {
  return { id: "passage", kind: "pdf", text: demoReaderPage.passage, fileName: demoReaderPage.paper.file, page: 1, color, preview: demoReaderPage.passage };
}

/* The hero's scene: the follow-up a reader types after the first answer (as people type mathematics, in TeX), and the reply that streams back, which is the conversation's fourth turn. */
export const demoFollowUp = { typed: "Why are the smallest gaps so much smaller than the typical spacing?", reply: demoConversation[3] };

/* The hero's Lean scene: the reader asks for a formal proof, and the reply gives the induction in words and then in Lean 4 with Mathlib (the proof in demoArtifacts.lean below, which checks). */
export const demoLeanFollowUp: { typed: string; reply: ChatMessage } = {
  typed: "Prove in Lean that the first n odd numbers sum to n squared.",
  reply: {
    id: "d4-lean",
    role: "assistant",
    reasoning: "An induction on n: the step adds the next odd number to the square.",
    reasoningSeconds: 3,
    text: [
      "By induction on $n$. Adding the next odd number $2n + 1$ to $n^2$ gives $(n+1)^2$. In Lean 4 with Mathlib:",
      "",
      "```lean",
      "open Finset in",
      "theorem sum_odd (n : ℕ) :",
      "    ∑ i ∈ range n, (2 * i + 1) = n ^ 2 := by",
      "  induction n with",
      "  | zero => simp",
      "  | succ n ih =>",
      "    rw [sum_range_succ, ih]",
      "    ring",
      "```",
      "",
      "After the rewrite the goal is $n^2 + (2n + 1) = (n + 1)^2$, which `ring` closes.",
    ].join("\n"),
  },
};

/* The hero's second scene: the reader asks for the proof's plan, and the reply outlines Bourgade's argument with its sources and draws the plan as a diagram. */
export const demoPlanFollowUp: { typed: string; reply: ChatMessage } = {
  typed: "Sketch the plan of Bourgade's proof.",
  reply: {
    id: "d4-plan",
    role: "assistant",
    reasoning: "Read the outline in Bourgade's introduction, then matched each step to the paper it rests on.",
    reasoningSeconds: 5,
    sources: firstSources,
    text: "The proof runs in four steps [Source 2]. A local law controls the eigenvalues down to the smallest scales, which makes them rigid. A short run of Dyson Brownian motion then brings the local statistics to those of the Gaussian ensemble [Source 3], where the extreme gaps are known [Source 1]. The plan, drawn:",
    artifacts: [{ type: "diagram", content: "flowchart LR\n  A[Local law] --> B[Rigidity]\n  B --> C[Dyson Brownian motion]\n  C --> D[Universal gaps]" }],
  },
};

/* The passage the follow-up's citation opens: Ben Arous and Bourgade's statement of the limit, paraphrasing their abstract. */
export const demoCitedPage = {
  paper: demoPapers.benArousBourgade,
  before: "We study the smallest and the largest gaps between consecutive eigenvalues of Haar distributed unitary matrices and of the Gaussian unitary ensemble.",
  passage: "Normalized by $n^{-4/3}$, the $k$-th smallest gap has a limiting density proportional to $x^{3k-1}e^{-x^3}$.",
  after: "The largest gaps, normalized by $n/\\sqrt{\\log n}$, converge to a constant, and both results are compared with the extreme gaps between zeros of the Riemann zeta function.",
};

/* The reader's note panel in the hero: what to check before the seminar, in the reader's own Markdown. */
export const demoNote = [
  "## Before Thursday",
  "",
  "- Gaps in the bulk are of order $1/n$; the smallest is of order $n^{-4/3}$.",
  "- Ben Arous and Bourgade: the $k$-th smallest gap, rescaled, has density proportional to $x^{3k-1}e^{-x^3}$.",
  "- Bourgade (2022): the same limit for generalized Wigner matrices, if the entries have a smooth density.",
  "- Ask: can the smoothness assumption be dropped?",
].join("\n");

/* The code panel in the hero: sampling the Gaussian unitary ensemble and sorting the gaps in the bulk. It runs as written. */
export const demoCode = [
  "import numpy as np",
  "",
  "def gue(n, rng):",
  "    a = rng.normal(size=(n, n)) + 1j * rng.normal(size=(n, n))",
  "    return (a + a.conj().T) / 2",
  "",
  "rng = np.random.default_rng(0)",
  "eigs = np.linalg.eigvalsh(gue(500, rng))",
  "bulk = eigs[np.abs(eigs) < 0.5 * np.abs(eigs).max()]",
  "gaps = np.sort(np.diff(bulk))",
  "print(gaps[:5])",
].join("\n");

/* The Wigner surmise for the unitary ensemble (beta = 2), the density of a normalized gap between neighbouring eigenvalues in the two by two approximation: p(s) = (32 / pi^2) s^2 exp(-4 s^2 / pi). */
export const demoSurmise = {
  expressions: [{ id: "surmise", latex: "y=\\frac{32}{\\pi^{2}}x^{2}e^{-4x^{2}/\\pi}", hue: "purple" as const }],
  viewport: { xmin: -0.3, xmax: 3.2, ymin: -0.1, ymax: 1.15 },
};

/* The answer pieces the home page's fields strip shows, as the source each fence carries, drawn by the chat's own artifact renderers (components/products/axya/artifacts). Each is correct for its field: the Lean proof is the one in the hero, with the goals Lean shows after the step case opens, after the rewrite, and after `ring`; the natural deduction proof derives p → r from p → q and q → r, and Axya's checker passes every step; the half adder's sum is A ⊕ B and its carry AB; the circuit prepares the three-qubit GHZ state; the Dafny loop's obligations are the four a verifier discharges for it; and Planck's law is evaluated from the CODATA values of h, c, and k. */
export const demoArtifacts = {
  lean: [
    "import Mathlib",
    "",
    "open Finset in",
    "theorem sum_odd (n : ℕ) :",
    "    ∑ i ∈ range n, (2 * i + 1) = n ^ 2 := by",
    "  induction n with",
    "  | zero => simp",
    "  | succ n ih =>",
    "    rw [sum_range_succ, ih]",
    "    ring",
    "/- goal 9",
    "case succ",
    "n : ℕ",
    "ih : ∑ i ∈ range n, (2 * i + 1) = n ^ 2",
    "⊢ n ^ 2 + (2 * n + 1) = (n + 1) ^ 2",
    "-/",
    "/- goal 10",
    "no goals",
    "-/",
  ].join("\n"),
  proof: JSON.stringify({ formula: "p -> r", rule: "->I", discharge: "1", from: [{ formula: "r", rule: "->E", from: [{ formula: "q", rule: "->E", from: [{ formula: "p", assume: "1" }, { formula: "p -> q" }] }, { formula: "q -> r" }] }] }),
  truthTable: "((p -> q) & (q -> r)) -> (p -> r)",
  halfAdder: ["inputs: A B", "outputs: S C", "S = XOR(A, B)", "C = AND(A, B)"].join("\n"),
  ghz: ["OPENQASM 2.0;", 'include "qelib1.inc";', "qreg q[3];", "creg c[3];", "h q[0];", "cx q[0], q[1];", "cx q[1], q[2];", "measure q -> c;"].join("\n"),
  verification: JSON.stringify({
    title: "Sum of 0 to n - 1",
    invariants: ["0 <= i <= n", "2 * s == i * (i - 1)"],
    variant: "n - i",
    post: "2 * s == n * (n - 1)",
    types: { n: "nat", i: "int", s: "int" },
    obligations: [
      { name: "Holds on entry", statement: "0 <= 0 <= n && 2 * 0 == 0 * (0 - 1)", status: "discharged" },
      { name: "Kept by the body", statement: "0 <= i <= n && 2 * s == i * (i - 1) && i < n ==> 2 * (s + i) == (i + 1) * i", status: "discharged" },
      { name: "Gives the postcondition", statement: "0 <= i <= n && 2 * s == i * (i - 1) && !(i < n) ==> 2 * s == n * (n - 1)", status: "discharged" },
    ],
  }),
  planck: JSON.stringify({
    title: "Planck's law",
    x: { label: "Wavelength", unit: "nm", min: 100, max: 2000 },
    y: { label: "Spectral radiance", unit: "kW sr⁻¹ m⁻² nm⁻¹", min: 0 },
    constants: { h: 6.62607015e-34, c: 299792458, k: 1.380649e-23 },
    curves: [7000, 5772, 5000].map((kelvin) => ({ label: kelvin === 5772 ? "5,772 K, the Sun" : `${kelvin.toLocaleString("en")} K`, y: `1e-12 * 2*h*c^2/(x*1e-9)^5/(exp(h*c/(x*1e-9*k*${kelvin}))-1)`, peak: true })),
  }),
};

/* More answer pieces for the home and features pages, each correct for its field: a Fitch proof of the contrapositive, whose every step Axya's checker passes; a full adder, two half adders and an OR; Grover's search on two qubits, which finds the marked state |11⟩ with probability one after a single iteration; the orbits of the inner planets drawn from their semi-major axes and eccentricities (the Sun at a focus), with Mars's period from Kepler's third law; and a Hertzsprung–Russell diagram of well-known stars from their published temperatures and luminosities, rounded. */
const kepler = (name: string, a: number, e: number, hue: string) => ({ label: name, x: `${a}*(cos(t)-${e})`, y: `${a}*sqrt(1-${e}^2)*sin(t)`, t: [0, "2*pi"], hue });

export const demoMoreArtifacts = {
  fitch: ["1 | p -> q          premise", "2 | | ~q            assumption", "3 | | | p           assumption", "4 | | | q           ->E 1, 3", "5 | | | ⊥           ~E 2, 4", "6 | | ~p            ~I 3-5", "7 | ~q -> ~p        ->I 2-6"].join("\n"),
  fullAdder: ["inputs: A B Cin", "outputs: S Cout", "P = XOR(A, B)", "S = XOR(P, Cin)", "G = AND(A, B)", "Q = AND(P, Cin)", "Cout = OR(G, Q)"].join("\n"),
  grover: ["OPENQASM 2.0;", 'include "qelib1.inc";', "qreg q[2];", "creg c[2];", "h q[0];", "h q[1];", "cz q[0], q[1];", "h q[0];", "h q[1];", "x q[0];", "x q[1];", "cz q[0], q[1];", "x q[0];", "x q[1];", "h q[0];", "h q[1];", "measure q -> c;"].join("\n"),
  kepler: JSON.stringify({
    title: "Orbits of the inner planets",
    x: { label: "x", unit: "AU", min: -2.7, max: 2.7 },
    y: { label: "y", unit: "AU", min: -1.7, max: 1.7 },
    aspect: "equal",
    parametric: [kepler("Mercury", 0.387, 0.2056, "grey"), kepler("Venus", 0.723, 0.0068, "amber"), kepler("Earth", 1, 0.0167, "blue"), kepler("Mars", 1.524, 0.0934, "red")],
    series: [{ label: "Sun", points: [[0, 0, "Sun"]], style: "points", hue: "orange" }],
    readouts: [{ label: "Period of Mars", value: "1.524^1.5", unit: "years" }],
  }),
  hr: JSON.stringify({
    title: "Hertzsprung–Russell diagram",
    x: { label: "Surface temperature", unit: "K", scale: "log", reverse: true, min: 2500, max: 40000 },
    y: { label: "Luminosity", unit: "L☉", scale: "log", min: 0.0005, max: 100000 },
    series: [
      { label: "Main sequence", style: "points", hue: "blue", points: [[5772, 1, "Sun"], [9940, 25.4, "Sirius A"], [9602, 40.1, "Vega"], [6530, 6.93, "Procyon A"], [7670, 10.6, "Altair"], [3042, 0.0017, "Proxima Centauri"]] },
      { label: "Giants", style: "points", hue: "orange", points: [[4286, 170, "Arcturus"], [3910, 439, "Aldebaran"], [6015, 1260, "Polaris"], [7400, 10700, "Canopus"]] },
      { label: "White dwarfs", style: "points", hue: "purple", points: [[25000, 0.056, "Sirius B"]] },
    ],
  }),
};

/* What Papers finds for one of its own suggested searches, "eigenvalue gaps of Wigner matrices": real papers with the authors, venues, years, DOIs, and arXiv ids the indexes return for them (checked against Papers' own lookup), each abstract paraphrased. Each is on arXiv, so Add to chat would bring its PDF into a chat. Nothing here is fetched. */
export const demoPaperQuery = "eigenvalue gaps of Wigner matrices";
export const demoFoundPapers = [
  { id: "doi:10.4171/jems/1141", title: "Extreme gaps between eigenvalues of Wigner matrices", authors: ["Paul Bourgade"], year: 2021, venue: "Journal of the European Mathematical Society", abstract: "The smallest and the largest gaps between eigenvalues of generalized Wigner matrices have universal distributions, under a smoothness assumption on the entries. The proof follows the dynamical approach, with an observable that reduces the local relaxation of Dyson Brownian motion to a maximum principle.", doi: "10.4171/jems/1141", arxiv_id: "1812.10376", pmid: null, sources: ["openalex", "arxiv", "semantic_scholar"], citation_count: null, open_access: { is_open: true, pdf_url: "https://arxiv.org/pdf/1812.10376" }, url: "https://doi.org/10.4171/jems/1141" },
  { id: "doi:10.1214/11-aop710", title: "Extreme gaps between eigenvalues of random matrices", authors: ["Gérard Ben Arous", "Paul Bourgade"], year: 2013, venue: "The Annals of Probability", abstract: "For Haar unitary matrices and the Gaussian unitary ensemble, the $k$-th smallest gap, normalized by $n^{-4/3}$, has a limiting density proportional to $x^{3k-1}e^{-x^3}$; the largest gaps, normalized by $n/\\sqrt{\\log n}$, converge to a constant.", doi: "10.1214/11-AOP710", arxiv_id: "1010.1294", pmid: null, sources: ["openalex", "arxiv", "semantic_scholar"], citation_count: null, open_access: { is_open: true, pdf_url: "https://arxiv.org/pdf/1010.1294" }, url: "https://doi.org/10.1214/11-AOP710" },
  { id: "doi:10.1016/j.aim.2011.12.010", title: "Rigidity of eigenvalues of generalized Wigner matrices", authors: ["László Erdős", "Horng-Tzer Yau", "Jun Yin"], year: 2011, venue: "Advances in Mathematics", abstract: "Each eigenvalue of a generalized Wigner matrix stays, with very high probability, within a small window around its classical location, down to the scale of the typical spacing.", doi: "10.1016/j.aim.2011.12.010", arxiv_id: "1007.4652", pmid: null, sources: ["openalex", "arxiv"], citation_count: null, open_access: { is_open: true, pdf_url: "https://arxiv.org/pdf/1007.4652" }, url: "https://doi.org/10.1016/j.aim.2011.12.010" },
] as const;
