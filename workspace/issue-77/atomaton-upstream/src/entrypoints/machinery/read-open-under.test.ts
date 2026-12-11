/**
 * read-open-under.test.ts — the one read the park is decided from (#1118).
 *
 * Two things are pinned. That the count is the node's sub-issues AND its pull requests
 * open together — a leaf issue that parked on the pull request it opened has no
 * sub-issue at all, and counting only children would read its park as "nothing open"
 * and release the node mid-review. And that a read that failed travels as its own
 * answer rather than as a zero: the ending holds the node on it.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type FakeGhRule,
  parseGithubOutput,
  removeTemp,
  runWithFakeGh,
  scriptPath,
} from "./testing/harness.ts";

/** The GraphQL answer `issueLinks` reads, with the children and pull requests asked for. */
function links(args: { children?: string[]; pullRequests?: string[] }) {
  return {
    data: {
      repository: {
        issueOrPullRequest: {
          __typename: "Issue",
          parent: null,
          subIssues: {
            nodes: (args.children ?? []).map((state, index) => ({
              number: 100 + index,
              title: `child ${index}`,
              state,
              stateReason: state === "open" ? null : "COMPLETED",
              labels: { nodes: [] },
            })),
          },
          closedByPullRequestsReferences: {
            nodes: (args.pullRequests ?? []).map((state, index) => ({
              number: 200 + index,
              title: `pr ${index}`,
              state,
              merged: false,
              body: "",
            })),
          },
          timelineItems: { nodes: [] },
        },
      },
    },
  };
}

function run(rules: FakeGhRule[]) {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-open-under-"));
  try {
    const outputFile = join(dir, "out");
    writeFileSync(outputFile, "");
    const r = runWithFakeGh(scriptPath("read-open-under.ts"), ["--repo", "owner/repo", "--number", "7"], {
      rules,
      env: { GITHUB_OUTPUT: outputFile },
    });
    expect(r.status, r.stderr).toBe(0);
    return parseGithubOutput(readFileSync(outputFile, "utf8"));
  } finally {
    removeTemp(dir);
  }
}

describe("read-open-under.ts", () => {
  test("open sub-issues and open pull requests are one count", () => {
    const both = run([
      { match: ["graphql"], stdout: JSON.stringify(links({ children: ["open", "open"], pullRequests: ["open"] })) },
    ]);
    expect(both.open_under).toBe("3");
    expect(both.open_under_unread).toBe("false");
  });

  test("closed work is not open work", () => {
    const closed = run([
      { match: ["graphql"], stdout: JSON.stringify(links({ children: ["closed"], pullRequests: ["closed"] })) },
    ]);
    expect(closed.open_under).toBe("0");
  });

  /** A read that failed is not a count of zero, and says so in its own output. */
  test("links nobody could read are published as unread, not as nothing open", () => {
    const unread = run([{ match: ["graphql"], code: 1, stdout: "" }]);
    expect(unread.open_under).toBe("");
    expect(unread.open_under_unread).toBe("true");
  });
});
