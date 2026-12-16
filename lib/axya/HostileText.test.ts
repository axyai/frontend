import { describe, expect, it } from "vitest";
import { blockJson, withoutBlock } from "./StoredBlock";
import { readGrounding, readResearch, withoutStoredBlocks } from "./research/StoredBlocks";
import { plainAnswer, readFusion, SUPPORT_PATTERN, withoutFusionBlock } from "./fusion/FusionFormat";
import { artifactOfFence, checkArtifact, fenceNames } from "./artifacts/Fence";
import { parseMarkdown, settleStreaming } from "@razzui/ui/content/MarkdownParser";
/* The server's own reader, so the page and the server leave out the same block. */
import { withoutBlocks } from "../../../backend/src/ai/stored-block";

/* A reply's text is whatever a model (or a person) wrote, up to 200,000 characters, and every participant's page reads it each time it draws the chat. Each of these took the tab for seconds, some for most of a minute, at 100,000 characters before the readers were made linear; the bound is far above what they take now and far below what they took then. */
const BOUND_MS = 1500;
const n = 100_000;
const timed = (read: () => unknown) => {
  const started = performance.now();
  read();
  return performance.now() - started;
};

const hostile: [string, string][] = [
  ["line breaks before an open block", "\n".repeat(n) + "```grounding\nx"],
  ["line breaks", "\n".repeat(n)],
  ["open blocks", "```fusion\n".repeat(n / 10)],
  ["unclosed support marks", "[Support: A1".repeat(n / 12)],
  ["unclosed disagreements", "```disagreement\n".repeat(n / 16)],
  ["unclosed emphasis", "*a ".repeat(n / 3)],
  ["unclosed brackets", "[".repeat(n)],
  ["nested brackets", "[".repeat(n / 2) + "]".repeat(n / 2)],
  ["footnote openers", "[^".repeat(n / 2)],
  ["a long run of spaces", " ".repeat(n) + "x"],
  ["a heading with a long run of spaces", "# a" + " ".repeat(n) + "x"],
  ["a spoiler label with a long run of spaces", ":::spoiler a" + " ".repeat(n) + "b"],
  ["a table delimiter with a long run of spaces", "a|b\n-" + " ".repeat(n) + "x"],
  ["unclosed spoilers", ":::spoiler a\n".repeat(n / 13)],
];

describe("reading hostile text in linear time", () => {
  it.each(hostile)("reads %s quickly", (_label, text) => {
    for (const read of [
      () => readGrounding(text),
      () => readResearch(text),
      () => withoutStoredBlocks(text),
      () => readFusion(text),
      () => withoutFusionBlock(text),
      () => plainAnswer(text),
      () => text.split(new RegExp(SUPPORT_PATTERN.source, "g")),
      () => parseMarkdown(text),
      () => parseMarkdown(text, { streaming: true, inlineSpoilers: true }),
      () => settleStreaming(text),
    ])
      expect(timed(read)).toBeLessThan(BOUND_MS);
  });

  it.each(hostile.filter(([label]) => label.includes("spaces") || label.includes("line breaks")))("reads a fence of %s quickly, in every artifact reader", (_label, text) => {
    for (const name of fenceNames)
      expect(
        timed(() => {
          const artifact = artifactOfFence(name, text);
          if (artifact) checkArtifact(artifact);
        }),
      ).toBeLessThan(BOUND_MS);
  });

  it("leaves out a block as the server does", () => {
    for (const text of ["a\n\n\n```research\n{}\n```\n\nb", "```research\n{}\n```", "x```research\n{}\n```", "a\n```research\n{}\n```\n```research\n{}\n```"]) {
      expect(withoutBlock(text, "research")).toBe(withoutBlocks(text, ["research"], false));
      expect(blockJson(text, "research")).toBe("{}");
    }
  });
});
