import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FAKE_GH_IMPL } from "../../entrypoints/machinery/testing/fake-gh-env.ts";

/**
 * One issue's conversation, through the real adapter with a fake `gh` answering.
 *
 * What is asserted is not the arithmetic of a range — that is `comment-range.ts`,
 * tested on its own — but the two things that made the answer lie: whether the count
 * comes from GitHub's `totalCount` or from a page's length, and whether a range past
 * the first page is read or silently lost.
 */
const SRC = join(import.meta.dir, "issue-comments.ts");

type Rule = { match: string[]; stdout?: string; code?: number };

interface Read {
  comments: { body: string; index: number }[];
  range: { showing: string };
  total: number;
}

/** Call one export of the adapter, and keep every argv its `gh` received. */
function run<T>(script: string, rules: Rule[]): { answer: T; calls: string[][] } {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-issue-comments-"));
  const logPath = join(dir, "calls.jsonl");
  const proc = Bun.spawnSync({
    cmd: [
      process.execPath,
      "-e",
      `const m = await import(${JSON.stringify(SRC)});\nprocess.stdout.write(JSON.stringify(${script}));`,
    ],
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      ATOMATON_FAKE_GH: FAKE_GH_IMPL,
      FAKE_GH_RESPONSES: JSON.stringify(rules),
      FAKE_GH_LOG: logPath,
      // Nothing here may reach the real CLI; see `fake-gh-env.ts`.
      GH_TOKEN: "fake-gh-must-be-used",
      GITHUB_TOKEN: "fake-gh-must-be-used",
    },
  });
  const out = proc.stdout.toString();
  if (proc.exitCode !== 0) throw new Error(`child failed: ${proc.stderr.toString() || out}`);
  try {
    const calls = readFileSync(logPath, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as string[]);
    return { answer: JSON.parse(out) as T, calls };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const read = (request: { from?: number; to?: number }, rules: Rule[]) =>
  run<Read>(`m.readComments("o/r", 1, ${JSON.stringify(request)})`, rules);

/** A page of the connection, naming the comments it carries so a test can see which came back. */
function page(first: number, count: number, total: number, next?: string) {
  return {
    data: {
      repository: {
        issueOrPullRequest: {
          comments: {
            nodes: Array.from({ length: count }, (_, i) => ({ body: `comment ${first + i}` })),
            pageInfo: { hasNextPage: next !== undefined, endCursor: next ?? null },
            totalCount: total,
          },
        },
      },
    },
  };
}

describe("issue-comments", () => {
  test("the count is GitHub's totalCount, not the length of a page", () => {
    const { answer, calls } = run<{ total: number }>('m.commentCount("o/r", 1)', [
      {
        match: ["graphql", "comments { totalCount }"],
        stdout: JSON.stringify({ data: { repository: { issueOrPullRequest: { comments: { totalCount: 130 } } } } }),
      },
    ]);
    expect(answer.total).toBe(130);
    // Nothing but the count was read: the comment bodies are not in the request at all.
    expect(calls).toHaveLength(1);
    expect(calls[0]?.join(" ")).not.toContain("nodes");
  });

  test("a range past the first page is read from the next one", () => {
    const { answer, calls } = read({ from: 101, to: 102 }, [
      { match: ["graphql", "after=CURSOR2"], stdout: JSON.stringify(page(101, 30, 130)) },
      { match: ["graphql", "first=100"], stdout: JSON.stringify(page(1, 100, 130, "CURSOR2")) },
    ]);
    expect(answer.total).toBe(130);
    expect(answer.comments).toEqual([
      { body: "comment 101", index: 101 },
      { body: "comment 102", index: 102 },
    ]);
    // And it says so, which is the half that stops comment 102 reading as the last one.
    expect(answer.range.showing).toBe("comment(s) 101-102 of 130; pass from/to to read the rest");
    expect(calls).toHaveLength(2);
    expect(calls[1]?.join(" ")).toContain("after=CURSOR2");
  });

  test("the default read is the end of the conversation, in one request", () => {
    const { answer, calls } = read({}, [{ match: ["graphql", "last=5"], stdout: JSON.stringify(page(126, 5, 130)) }]);
    // Comments 96-100 of a 130-comment thread is neither end: it is what one page held,
    // reported as the conversation. The last five are what "where things stand" means.
    expect(answer.comments.map((c) => c.index)).toEqual([126, 127, 128, 129, 130]);
    expect(answer.total).toBe(130);
    expect(answer.range.showing).toBe("comment(s) 126-130 of 130; pass from/to to read the rest");
    expect(calls).toHaveLength(1);
  });

  test("a comment number past the conversation is answered as absent, with the count", () => {
    const { answer } = read({ from: 300 }, [{ match: ["graphql", "first=100"], stdout: JSON.stringify(page(1, 100, 130)) }]);
    expect(answer.comments).toEqual([]);
    expect(answer.range.showing).toBe("there is no comment 300; this issue has 130");
  });
});
