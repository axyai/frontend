import { describe, expect, it } from "vitest";
import { starShown } from "./StarShown";

describe("the star beside an open chat's title", () => {
  it("follows the sidebar's list for a chat it holds", () => {
    expect(starShown(true, null, "a", false)).toBe(true);
    expect(starShown(false, { chatId: "a", starred: true }, "a", true)).toBe(false);
  });

  it("shows what the server said of a chat the sidebar does not hold, whenever that arrives", () => {
    /* The page moves to the chat first and reads it after: the star is right once the read lands, without a reload. */
    expect(starShown(null, null, "b", false)).toBe(false);
    expect(starShown(null, null, "b", true)).toBe(true);
  });

  it("keeps a press for the chat it was made on, and never carries it to another chat", () => {
    expect(starShown(null, { chatId: "b", starred: false }, "b", true)).toBe(false);
    expect(starShown(null, { chatId: "a", starred: true }, "b", false)).toBe(false);
    expect(starShown(null, { chatId: "a", starred: false }, "b", true)).toBe(true);
  });
});
