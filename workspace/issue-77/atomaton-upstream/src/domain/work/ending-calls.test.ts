import { describe, expect, test } from "bun:test";
import { addresseeName, resolver } from "./addressee.ts";
import { endingCallProblem, endingCalls, rejectionMessage } from "./ending-calls.ts";
import { addressed } from "./testing/addressee.ts";

const CALLABLE = {
  resolveAgent: resolver(() => ["engineer", "reviewer", "atomaton"]),
  humans: ["yuma-seno", "some-reviewer"],
};

/** The agents a message called, by name: the count is about names, not identities. */
const agentNames = (output: string, callable = CALLABLE) => endingCalls(output, callable).agents.map(addresseeName);

describe("what a closing message calls", () => {
  test("a bare directive line calls that agent", () => {
    expect(agentNames("/engineer\n\nPlease build it.")).toEqual(["engineer"]);
    expect(endingCalls("/engineer\n\nPlease build it.", CALLABLE).humans).toEqual([]);
  });

  /** The markdown-mangled form still dispatches, so it still counts. */
  test("a backticked directive line counts the same", () => {
    expect(agentNames("/`engineer`")).toEqual(["engineer"]);
  });

  /** A line naming something with no definition dispatches nothing. */
  test("a name with no definition is not a call", () => {
    expect(agentNames("/nobody")).toEqual([]);
    expect(agentNames("/agent reviewer")).toEqual([]);
  });

  /**
   * A reader acts on what the roster held, and on nothing else. When the roster cannot
   * be READ (#823's empty environment) the name is `unverified`, which a writer may
   * accept and a reader may not -- so the count here does not depend on an environment
   * it cannot see.
   */
  test("a name nothing could check is not a call", () => {
    expect(agentNames("/engineer", { ...CALLABLE, resolveAgent: resolver(() => []) })).toEqual([]);
  });

  test("a known participant mentioned in prose is a call", () => {
    expect(endingCalls("I think @Yuma-Seno should decide.", CALLABLE).humans).toEqual(["Yuma-Seno"]);
  });

  test("a stranger is not a call, because the comment will not reach them", () => {
    expect(endingCalls("Thanks to @torvalds.", CALLABLE).humans).toEqual([]);
  });

  test("a mention inside a code span is not a call", () => {
    expect(endingCalls("Write `@yuma-seno` to ask.", CALLABLE).humans).toEqual([]);
    expect(endingCalls("```\n@yuma-seno\n```", CALLABLE).humans).toEqual([]);
  });

  test("the same name twice is one call", () => {
    const calls = endingCalls("@yuma-seno and again @YUMA-SENO\n/engineer\n/engineer", CALLABLE);
    expect(calls.agents.map(addresseeName)).toEqual(["engineer"]);
    expect(calls.humans).toEqual(["yuma-seno"]);
  });
});

describe("the one-call rule", () => {
  test("nobody is allowed, and is how a run asks the machinery to notify", () => {
    expect(endingCallProblem({ agents: [], humans: [] })).toBeUndefined();
  });

  test("one agent is allowed", () => {
    expect(endingCallProblem({ agents: [addressed("engineer")], humans: [] })).toBeUndefined();
  });

  test("one person is allowed", () => {
    expect(endingCallProblem({ agents: [], humans: ["yuma-seno"] })).toBeUndefined();
  });

  test("an agent and a person is two calls, and the problem names both", () => {
    expect(endingCallProblem({ agents: [addressed("engineer")], humans: ["yuma-seno"] })).toBe(
      "it calls 2 things: `/engineer`, `@yuma-seno`",
    );
  });

  test("two of either is two calls", () => {
    expect(endingCallProblem({ agents: [addressed("engineer"), addressed("reviewer")], humans: [] })).toBe(
      "it calls 2 things: `/engineer`, `/reviewer`",
    );
    expect(endingCallProblem({ agents: [], humans: ["a", "b"] })).toBe("it calls 2 things: `@a`, `@b`");
  });
});

describe("the message handed back to the run", () => {
  test("states what was wrong and what the rule is", () => {
    const message = rejectionMessage("it calls 2 things: `/engineer`, `@yuma-seno`");
    expect(message).toContain("Your closing message was not posted");
    expect(message).toContain("it calls 2 things: `/engineer`, `@yuma-seno`");
    expect(message).toContain("calls at most one thing");
    // The fallback is stated, because it is what happens next and not a threat.
    expect(message).toContain("with its calls left as text");
  });
});
