/**
 * resume-subtree.test.ts — what a `!resume` over a subtree does with a node whose thread
 * it could not read (#1047).
 *
 * The third condition for a resume is how the node's last run ended, and it is read one
 * candidate at a time. That read can fail, and it used to answer `undefined` for both a
 * failure and a thread with no ending on it, so the caller dropped the node as "nothing
 * interrupted here": a stop held a run and the resume walked past it without a word.
 *
 * The cases below are the two answers side by side, on one fixture:
 *
 *   - the read FAILS — the node is not resumed, a `::warning::` names it, and the closing
 *     line says what could not be read rather than claiming nothing was waiting;
 *   - the read SUCCEEDS and says something other than `stopped` — nothing is resumed and
 *     nothing is warned about, which is the behaviour a resume always had.
 *
 * Neither case reaches a dispatch, which is why neither needs the dispatch fixture: a
 * node that is not resumable is decided before the first runner is called.
 */
import { describe, expect, test } from "bun:test";
import { runWithFakeGh, scriptPath, type FakeGhRule } from "./testing/harness.ts";

/**
 * The tree: #5, with one open child #6 that nothing is running on, so #6 is the one
 * candidate whose ending is asked for.
 *
 * `#6` is idle on its first thread read — that is `readWorkTree` asking whether a run is
 * in flight, and `[]` is no turn event at all — and the SECOND read of the same endpoint
 * is `lastEnding`, which each case answers its own way. One rule per attempt, because
 * the two reads are the same call.
 */
function fixture(ending: Omit<FakeGhRule, "match">): FakeGhRule[] {
  return [
    { match: ["api", "issues/5/comments"], stdout: "[]" },
    { match: ["api", "repos/o/r/issues/5"], stdout: '{"state":"open","body":"","labels":[]}' },
    { match: ["pr", "list", "parent-issue="], stdout: "[]" },
    {
      match: ["graphql", "number=5"],
      stdout: JSON.stringify({
        data: {
          repository: {
            issueOrPullRequest: {
              __typename: "Issue",
              parent: null,
              subIssues: { nodes: [{ number: 6, title: "#6", state: "OPEN", labels: { nodes: [] } }] },
              closedByPullRequestsReferences: { nodes: [] },
              timelineItems: { nodes: [] },
            },
          },
        },
      }),
    },
    {
      match: ["graphql", "number=6"],
      stdout: JSON.stringify({
        data: {
          repository: {
            issueOrPullRequest: {
              __typename: "Issue",
              parent: null,
              subIssues: { nodes: [] },
              closedByPullRequestsReferences: { nodes: [] },
              timelineItems: { nodes: [] },
            },
          },
        },
      }),
    },
    { match: ["api", "issues/6/comments"], attempt: 1, stdout: "[]" },
    { match: ["api", "issues/6/comments"], attempt: 2, ...ending },
  ];
}

/** A thread that was read and says the last run on it ended somewhere other than a stop. */
const ENDED_WAITING: Omit<FakeGhRule, "match"> = {
  stdout: JSON.stringify([{ id: 9, body: "<!-- atomaton:ended=waiting answers=0 run=0 -->" }]),
};

/** A thread that could not be read: `gh` exited non-zero, so nothing says anything. */
const UNREADABLE: Omit<FakeGhRule, "match"> = { code: 1, stdout: '{"message":"Not Found"}' };

describe("resume-subtree.ts", () => {
  test("a node whose thread could not be read is warned about, not called unstopped", () => {
    const r = runWithFakeGh(scriptPath("resume-subtree.ts"), ["--number", "5"], {
      env: { GITHUB_REPOSITORY: "o/r" },
      rules: fixture(UNREADABLE),
    });

    // The failure is visible as itself, and names the node it left alone.
    expect(r.stderr).toContain("::warning::could not read the thread on #6");
    expect(r.stderr).toContain("whether a stop held #6 is unknown, so it was not resumed");
    // And the closing line does not answer "nothing was waiting" for a node nobody read.
    expect(r.stderr).toContain("Nothing under #5 was seen waiting to be resumed");
    expect(r.stderr).toContain("how the last run on #6 ended could not be read");
    // Left alone, not resumed.
    expect(r.ghCalls.some((argv) => argv.includes("workflow"))).toBe(false);
  });

  test("a node whose last run ended otherwise is not resumed, and nothing is warned about", () => {
    const r = runWithFakeGh(scriptPath("resume-subtree.ts"), ["--number", "5"], {
      env: { GITHUB_REPOSITORY: "o/r" },
      rules: fixture(ENDED_WAITING),
    });

    expect(r.stderr).toContain("Nothing under #5 was waiting to be resumed.");
    expect(r.stderr).not.toContain("::warning::");
    expect(r.ghCalls.some((argv) => argv.includes("workflow"))).toBe(false);
  });
});
