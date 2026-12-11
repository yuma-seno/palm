import { describe, expect, test } from "bun:test";
import {
  type ChainComment,
  DEFAULT_NO_PROGRESS_LIMIT,
  noProgressLimitReached,
  resolveNoProgressLimit,
  runsWithoutChange,
  stopReason,
} from "./progress.ts";

/** Stands in for the tag reader the script passes; here, a marker in the body. */
const noChange = (body: string) => body.includes("[no-change]");

const changed: ChainComment = { body: "engineer: pushed a fix" };
const unchanged: ChainComment = { body: "engineer: [no-change] nothing to do" };
const person: ChainComment = { body: "please try again" };
const machinery: ChainComment = { body: "PR #12 created" };

describe("counting runs that changed nothing", () => {
  test("none, when the last run changed something", () => {
    expect(runsWithoutChange([unchanged, unchanged, changed], noChange)).toBe(0);
  });

  test("consecutive ones are counted from the newest backwards", () => {
    expect(runsWithoutChange([changed, unchanged, unchanged], noChange)).toBe(2);
  });

  test("a person's comment ends the walk", () => {
    expect(runsWithoutChange([unchanged, person, unchanged], noChange)).toBe(1);
  });

  /**
   * The case that decides the direction of this whole module. A run that ends by
   * creating a pull request posts no result comment -- its tool posts one instead --
   * so its progress is invisible here. Stopping at anything unrecognised means the
   * runs either side of it are not read as consecutive.
   */
  test("a comment from the machinery ends it too, so progress it cannot see is not ignored", () => {
    expect(runsWithoutChange([unchanged, machinery, unchanged], noChange)).toBe(1);
  });

  test("an empty thread counts nothing", () => {
    expect(runsWithoutChange([], noChange)).toBe(0);
  });
});

describe("the limit", () => {
  test("two are allowed and the third is refused", () => {
    expect(noProgressLimitReached(1, 2)).toBe(false);
    expect(noProgressLimitReached(2, 2)).toBe(true);
    expect(noProgressLimitReached(3, 2)).toBe(true);
  });

  test("zero and nonsense mean the default, as everywhere else here", () => {
    for (const configured of [undefined, null, 0, -3, "", "many", {}]) {
      expect(resolveNoProgressLimit(configured), JSON.stringify(configured) ?? "undefined").toBe(
        DEFAULT_NO_PROGRESS_LIMIT,
      );
    }
  });

  test("a configured limit is used, floored", () => {
    expect(resolveNoProgressLimit(4)).toBe(4);
    expect(resolveNoProgressLimit("3")).toBe(3);
    expect(resolveNoProgressLimit(2.9)).toBe(2);
  });
});

describe("what a person is told about why it stopped", () => {
  const limit = { noProgressLimit: 2 };

  test("nothing, while the limit is unreached", () => {
    const decision = stopReason({ runsWithoutChange: 1, ...limit });
    expect(decision.stop).toBe(false);
    expect(decision.reason).toBeUndefined();
  });

  test("the run that reaches it is counted, and the sentence says what to look at", () => {
    const decision = stopReason({ runsWithoutChange: 2, ...limit });
    expect(decision.stop).toBe(true);
    expect(decision.reason).toContain("The last 2 agent runs changed nothing");
    expect(decision.reason).toContain("no commit was pushed");
    expect(decision.reason).toContain("limit 2");
  });

  /**
   * The sentence a person receives when the limit is one, which a project may set to
   * stop at the first run that changes nothing. It came back as "1 agent runs", on the
   * one message anyone gets.
   */
  test("reads correctly when the count is one", () => {
    const stalled = stopReason({ runsWithoutChange: 1, noProgressLimit: 1 });
    expect(stalled.reason).toContain("The last 1 agent run changed nothing");
  });
});
