import { describe, expect, it } from "vitest";
import { initialChoice, type ModelOption } from "./ModelChoice";

const option = (provider: string, id: string): ModelOption => ({ provider, providerName: provider, id, name: id, contextTokens: null });
const local = option("local", "local-test-model");
const none = { provider: null, model: null, temperature: null, max_output_tokens: null, system_note: null };

describe("the model the composer shows before the person picks one", () => {
  it("is nothing when the server says nothing can answer, even with the local test model offered", () => {
    expect(initialChoice({ available: false, provider: null, source: null, preferences: none }, [local])).toBeNull();
  });

  it("is the saved default when it is still offered, whatever the server would use otherwise", () => {
    expect(initialChoice({ available: true, provider: "local", source: "local", preferences: { ...none, provider: "local", model: "local-test-model" } }, [option("openai", "gpt"), local])).toEqual({ provider: "local", model: "local-test-model" });
    expect(initialChoice({ available: true, provider: "openai", source: "own", preferences: { ...none, provider: "openai", model: "gpt-b" } }, [option("openai", "gpt-a"), option("openai", "gpt-b")])).toEqual({ provider: "openai", model: "gpt-b" });
  });

  it("is the first model of the provider the server would answer with, when nothing is saved or the saved one is gone", () => {
    expect(initialChoice({ available: true, provider: "platform", source: "platform", preferences: none }, [option("platform", "axya"), local])).toEqual({ provider: "platform", model: "axya" });
    expect(initialChoice({ available: true, provider: "openai", source: "own", preferences: { ...none, provider: "mistral", model: "gone" } }, [local, option("openai", "gpt-a")])).toEqual({ provider: "openai", model: "gpt-a" });
  });

  it("is nothing, not some other provider's model, when the answering provider lists no models", () => {
    expect(initialChoice({ available: true, provider: "openai", source: "own", preferences: none }, [local])).toBeNull();
  });
});
