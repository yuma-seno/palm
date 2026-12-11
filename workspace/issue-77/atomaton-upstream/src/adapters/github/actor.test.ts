import { describe, expect, test } from "bun:test";
import { actorOfIsBot, actorOfUserType } from "./actor.ts";

/**
 * The one reading of "who did this", in both of the encodings GitHub answers with.
 *
 * The reading used to exist nine times, and two copies had drifted: `thread.ts` read
 * `user.type !== "Bot"` while the old handoff tally read `user.type === "User"`, so an
 * `Organization`'s comment was a person to one reader and not to the other. These
 * cases are the whole of the reading, so a tenth caller has one place to be right and
 * one place to add a case.
 */
describe("who a user.type is", () => {
  test("`Bot` is the machinery", () => {
    expect(actorOfUserType("Bot")).toBe("machinery");
  });

  // The REST API capitalises, and a caller that lowercased or trimmed a value on the
  // way in must not get a different answer.
  test("the word is read without regard to case or surrounding space", () => {
    expect(actorOfUserType("bot")).toBe("machinery");
    expect(actorOfUserType(" BoT ")).toBe("machinery");
    expect(actorOfUserType(" user ")).toBe("person");
  });

  /**
   * Every other value is a person, and the missing and unrecognised cases go the same
   * way. The failure worth avoiding is a person read as the machinery, which hides a
   * runaway chain; a value nobody could read is not evidence of a machine.
   */
  test("every other value, and no value at all, is a person", () => {
    for (const type of ["User", "Organization", "Mannequin", "", undefined, "SomethingNew"]) {
      expect(actorOfUserType(type), `user.type=${String(type)}`).toBe("person");
    }
  });
});

describe("who an author.is_bot is", () => {
  test("true is the machinery and false is a person", () => {
    expect(actorOfIsBot(true)).toBe("machinery");
    expect(actorOfIsBot(false)).toBe("person");
  });

  // The same rule as an absent `user.type`: no answer reads as a person.
  test("a missing answer is a person", () => {
    expect(actorOfIsBot(undefined)).toBe("person");
  });
});
