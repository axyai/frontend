import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import katex from "katex";
import { describe, expect, it } from "vitest";

/* The backend's seeds, read from the backend beside this repository: what the owner sees in the sidebar, the lists, the bell, and the library after seeding. Loaded by path at run time, so this project's compiler does not take the backend's files into its own check (they are written for the backend's settings). */
type Row = Record<string, unknown>;
const seedDemo = "../../../backend/prisma/seed-demo";
const { LIBRARIES } = (await import(/* @vite-ignore */ `${seedDemo}/library`)) as { LIBRARIES: { items: Row[] }[] };
const { buildWorld } = (await import(/* @vite-ignore */ `${seedDemo}/world`)) as { buildWorld: (now: Date) => { chats: Row[]; projects: Row[]; panels: Row[]; messages: Row[] } };

/* Every seeded title, description, note, and excerpt is drawn through MathText, which typesets only what is written as TeX between dollar signs. So mathematics there must be TeX that KaTeX accepts, never Unicode stand-ins (A₅, x⁴ − 2, ℤ, π) that would show in the text face beside real formulas. */

const prisma = resolve(__dirname, "../../../backend/prisma");

/* The quoted values of `title:`, `excerpt:`, `description:`, and `note:` in a seed file that cannot be imported without opening the database. Template strings come back with their `${…}` parts as written, which is enough to check the words around them. */
function fieldsOf(file: string): string[] {
  const source = readFileSync(resolve(prisma, file), "utf8");
  const found: string[] = [];
  const field = /\b(?:title|excerpt|description|note):\s*(?:r)?(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
  for (const match of source.matchAll(field)) found.push(match[1] === "`" ? match[2] : match[2].replace(/\\\\/g, "\\").replace(/\\(['"])/g, "$1"));
  return found;
}

/* A text as the pieces MathText splits it into: what lies between dollar signs is TeX. */
function split(text: string): { prose: string; formulas: string[] } {
  const parts = text.split(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/);
  const formulas: string[] = [];
  let prose = "";
  for (let index = 0; index < parts.length; index += 3) {
    prose += parts[index] ?? "";
    const formula = parts[index + 1] ?? parts[index + 2];
    if (formula !== undefined) formulas.push(formula);
  }
  return { prose, formulas };
}

/* Characters that are mathematics wherever they stand: subscripts and superscripts, blackboard letters, operators and relations, and the Greek letters formulas use. */
const STAND_INS = /[₀-₉⁰¹²³⁴-⁹ˣℕℤℚℝℂ∝√×−≤≥≠≈≡∞∑∏∫∂∇∈∉⊂⊆∪∩∧∨¬⟨⟩°½α-ωΑ-Ω]/u;

const world = buildWorld(new Date("2026-11-12T12:00:00Z"));
const text = (value: unknown) => (typeof value === "string" ? [value] : []);
const seeded: [string, string][] = [
  ...world.chats.flatMap((row) => text(row.title).map((value): [string, string] => ["chat title", value])),
  ...world.projects.flatMap((row) => [...text(row.title), ...text(row.description)].map((value): [string, string] => ["project", value])),
  ...world.panels.flatMap((row) => text(row.title).map((value): [string, string] => ["panel title", value])),
  ...LIBRARIES.flatMap((library) => library.items.flatMap((item) => text(item.note).map((value): [string, string] => ["library note", value]))),
  ...fieldsOf("seed-demo/notifications.ts").map((value): [string, string] => ["demo notification", value]),
  /* Every question and reply, without its fenced blocks (artifacts and stored records, which are not TeX) and inline code. */
  ...world.messages.flatMap((row) => text(row.content).map((value): [string, string] => ["message", value.replace(/```[\s\S]*?```/g, " ").replace(/`[^`\n]*`/g, " ")])),
];

describe("mathematics in what the seeds write", () => {
  it("reads enough of the seeds to mean something", () => {
    expect(world.chats.length).toBeGreaterThanOrEqual(10);
    expect(seeded.filter(([where]) => where === "message").length).toBeGreaterThanOrEqual(30);
    expect(seeded.filter(([where]) => where === "demo notification").length).toBeGreaterThanOrEqual(8);
  });

  it("is never a Unicode stand-in outside a formula", () => {
    const offenders = seeded.filter(([, value]) => STAND_INS.test(split(value).prose)).map(([where, value]) => `${where}: ${value}`);
    expect(offenders).toEqual([]);
  });

  it("is TeX that KaTeX renders, with errors on", () => {
    const broken: string[] = [];
    let formulas = 0;
    for (const [where, value] of seeded) {
      for (const formula of split(value).formulas) {
        formulas += 1;
        try {
          katex.renderToString(formula, { throwOnError: true, strict: "error" });
        } catch (error) {
          broken.push(`${where}: $${formula}$ (${(error as Error).message})`);
        }
      }
    }
    expect(broken).toEqual([]);
    expect(formulas).toBeGreaterThan(200);
  });

  it("leaves no dollar sign without its pair", () => {
    const odd = seeded.filter(([, value]) => (split(value).prose.match(/\$/g) ?? []).length > 0 && !/\$\{/.test(value)).map(([where, value]) => `${where}: ${value}`);
    expect(odd).toEqual([]);
  });
});
