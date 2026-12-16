import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMarkdown } from "@razzui/ui/content/MarkdownParser";
import { artifactOfFence, checkArtifact } from "./Fence";

/* The backend teaches models the artifact formats (backend/src/ai/artifact-instructions.ts) and scripts answers that carry them for the local test model (backend/src/ai/local-model-artifacts.ts). Both are plain modules with no imports, so this test loads them from the backend checkout beside this one and runs every block through the same readers the chat uses: every example and every scripted block must read, and the correct ones must pass Axya's own checks. When the backend is not checked out beside the frontend, the test is skipped. */

const backend = resolve(__dirname, "../../../../backend/src/ai");
const present = existsSync(resolve(backend, "artifact-instructions.ts")) && existsSync(resolve(backend, "local-model-artifacts.ts"));

/* The fenced blocks of a Markdown text, by Markdown's own parser. */
function blocks(text: string) {
  const out: { language: string; code: string }[] = [];
  const walk = (list: ReturnType<typeof parseMarkdown>["blocks"]) => {
    for (const block of list) {
      if (block.type === "code" && block.fenced) out.push({ language: block.language.toLowerCase(), code: block.code });
      if ("blocks" in block && Array.isArray(block.blocks)) walk(block.blocks as typeof list);
    }
  };
  walk(parseMarkdown(text).blocks);
  return out;
}

describe.skipIf(!present)("artifact formats the backend teaches", () => {
  it("reads every example in the instructions, and each passes its checks", async () => {
    const { ARTIFACT_EXAMPLES } = (await import(resolve(backend, "artifact-instructions.ts"))) as { ARTIFACT_EXAMPLES: { fence: string; body: string }[] };
    expect(ARTIFACT_EXAMPLES.length).toBeGreaterThan(10);
    for (const example of ARTIFACT_EXAMPLES) {
      const artifact = artifactOfFence(example.fence, example.body);
      expect([example.fence, artifact === null]).toEqual([example.fence, false]);
      expect([example.fence, checkArtifact(artifact!, true)]).toEqual([example.fence, null]);
    }
  });

  it("reads every block of the scripted answers; only the broken answer fails", async () => {
    const { LOCAL_ARTIFACT_ANSWERS } = (await import(resolve(backend, "local-model-artifacts.ts"))) as { LOCAL_ARTIFACT_ANSWERS: Record<string, string> };
    for (const [word, answer] of Object.entries(LOCAL_ARTIFACT_ANSWERS)) {
      const found = blocks(answer);
      expect(found.length).toBeGreaterThan(0);
      for (const block of found) {
        const artifact = artifactOfFence(block.language, block.code);
        expect([word, block.language, artifact === null]).toEqual([word, block.language, false]);
        const problem = checkArtifact(artifact!, true);
        if (word === "broken") continue;
        expect([word, block.language, problem]).toEqual([word, block.language, null]);
      }
    }
    const broken = blocks(LOCAL_ARTIFACT_ANSWERS.broken).map((block) => checkArtifact(artifactOfFence(block.language, block.code)!, true));
    expect(broken.every((problem) => problem !== null)).toBe(true);
  });
});
