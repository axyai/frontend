import { describe, expect, it } from "vitest";
import { carryHomeLearn, chooseLearn, learnBody, learnOn, requestLearnPhase } from "./LearnChoice";

describe("the Learn choice", () => {
  it("is off by default, per chat, and a chat started from Home takes Home's", () => {
    expect(learnOn("a")).toBe(false);
    expect(learnBody("a")).toEqual({ learn: false });
    chooseLearn("a", true);
    expect(learnBody("a")).toEqual({ learn: true });
    expect(learnOn("b")).toBe(false);
    chooseLearn(null, true);
    carryHomeLearn("c");
    expect(learnOn("c")).toBe(true);
    chooseLearn("a", false);
    expect(learnOn("a")).toBe(false);
  });

  it("carries a phase asked for (the /practice command) on the next message only, with learning on", () => {
    requestLearnPhase("p", "practice");
    expect(learnBody("p")).toEqual({ learn: true, learn_phase: "practice" });
    expect(learnBody("p")).toEqual({ learn: false });
  });
});
