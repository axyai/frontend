import { describe, expect, it } from "vitest";
import { mentionedUsernames } from "../../../backend/src/notifications/mentions";
import { MENTION_PATTERN, detectMention, insertMention, matchPeople, mentionedPerson, type MentionPerson } from "./Mentions";

const person = (username: string, name: string): MentionPerson => ({ id: username, username, name, avatarUrl: null });
const people = [person("gauss", "Carl Friedrich Gauss"), person("noether", "Emmy Noether"), person("riemann", "Bernhard Riemann"), person("kovalevskaya", "Sofia Kovalevskaya"), person("e.galois", "Évariste Galois")];
const at = (text: string) => detectMention(text, text.length, people);

describe("naming a person in the composer", () => {
  it("offers everyone on a bare @, and narrows by username or any word of the name as it is typed", () => {
    expect(at("@")?.people.map((p) => p.username)).toEqual(["gauss", "noether", "riemann", "kovalevskaya", "e.galois"]);
    expect(at("ask @fr")?.people.map((p) => p.username)).toEqual(["gauss"]);
    expect(at("ask @no")?.people.map((p) => p.username)).toEqual(["noether"]);
    expect(at("(@ev")?.people.map((p) => p.username)).toEqual(["e.galois"]);
    expect(matchPeople(people, "e").map((p) => p.username)).toEqual(["noether", "e.galois"]);
    expect(matchPeople(people, "ov")).toEqual([]);
  });

  it("stays shut for an address, a finished mention, a name nobody has, and a chat with nobody to name", () => {
    expect(at("write to gauss@ex")).toBeNull();
    expect(at("@gauss can you")).toBeNull();
    expect(at("@zzz")).toBeNull();
    expect(detectMention("@", 1, [])).toBeNull();
    /* The caret decides: an @ further on in the text is not the one being typed. */
    expect(detectMention("hello @ga", 5, people)).toBeNull();
  });

  it("puts @username and one space where the fragment was, and the caret after it", () => {
    const text = "ask @ga about it";
    const match = detectMention(text, 7, people)!;
    expect(insertMention(text, match, 7, people[0])).toEqual({ text: "ask @gauss about it", caret: 11 });
    const end = at("ask @ga")!;
    expect(insertMention("ask @ga", end, 7, people[0])).toEqual({ text: "ask @gauss ", caret: 11 });
  });
});

describe("a mention in a sent message", () => {
  const mentions = (text: string) => text.split(MENTION_PATTERN).filter((_, index) => index % 2 === 1);

  it("is found exactly where the server finds one", () => {
    for (const text of ["@gauss can you look?", "ask (@noether) and @e.galois.", "mail gauss@example.org, not @riemann@x", "see @Gauss, then @kovalevskaya-", "@a and @_b_ but not a@b or @@c"]) {
      expect(mentions(text).map((m) => m.slice(1).toLowerCase())).toEqual(mentionedUsernames(text));
    }
  });

  it("names a person of the chat whatever the case, and nobody otherwise", () => {
    expect(mentionedPerson("@Gauss", people)?.name).toBe("Carl Friedrich Gauss");
    expect(mentionedPerson("@euler", people)).toBeNull();
  });
});
