import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { SWEEP_INTERVAL_MS, sweepDue, type IndexedIssue } from "./issue-index.ts";
import { hermeticEnv } from "../../entrypoints/machinery/testing/harness.ts";
import { FAKE_GH_IMPL } from "../../entrypoints/machinery/testing/fake-gh-env.ts";

/**
 * The sweep is the backstop for the `?since=` cursor, which can skip an issue
 * GitHub's listing had not caught up with. What matters here is only WHEN it runs:
 * too often and every search pays for a full listing, never and a skipped issue is
 * never found.
 */
describe("sweepDue", () => {
  const now = new Date("2026-10-02T12:00:00Z");

  test("a sweep that has never run is due", () => {
    expect(sweepDue(undefined, now)).toBe(true);
  });

  test("a sweep whose record is unreadable is due", () => {
    expect(sweepDue("not a date", now)).toBe(true);
  });

  test("a sweep inside the interval is not due", () => {
    const anHourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
    expect(sweepDue(anHourAgo, now)).toBe(false);
  });

  test("a sweep past the interval is due", () => {
    const twoDaysAgo = new Date(now.getTime() - 2 * SWEEP_INTERVAL_MS).toISOString();
    expect(sweepDue(twoDaysAgo, now)).toBe(true);
  });

  test("exactly at the interval it is due", () => {
    const exactly = new Date(now.getTime() - SWEEP_INTERVAL_MS).toISOString();
    expect(sweepDue(exactly, now)).toBe(true);
  });
});

const INDEX = join(import.meta.dir, "issue-index.ts");
const LISTING = "repos/o/r/issues?state=all&per_page=100";

/** An issue as the issues endpoint returns it. */
function apiIssue(number: number, updatedAt = "2026-09-06T00:00:00Z") {
  return { number, title: `issue ${number}`, body: `body ${number}`, state: "open", updated_at: updatedAt };
}

/** An issue as this module stores it. */
function storedIssue(number: number, comments: string[]): IndexedIssue {
  return {
    number,
    title: `issue ${number}`,
    body: `body ${number}`,
    state: "open",
    updatedAt: "2026-09-01T00:00:00Z",
    comments,
  };
}

/**
 * Answer one question from the real module, in a child process, with the fake `gh`
 * answering `rules`.
 *
 * A child process because the `gh` seam is an environment variable read out of the
 * environment the runtime started with — and because the module's own reads are what
 * this is about, so the `gh` argv has to be real.
 */
function inChild<T>(rules: unknown[], script: string): T {
  const proc = Bun.spawnSync({
    cmd: [process.execPath, "-e", script],
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...hermeticEnv(),
      ATOMATON_FAKE_GH: FAKE_GH_IMPL,
      FAKE_GH_RESPONSES: JSON.stringify(rules),
      GH_TOKEN: "fake-gh-must-be-used",
      GITHUB_TOKEN: "fake-gh-must-be-used",
    },
  });
  if (proc.exitCode !== 0) throw new Error(`child failed: ${proc.stderr.toString() || proc.stdout.toString()}`);
  return JSON.parse(proc.stdout.toString()) as T;
}

/**
 * The failure these exist for: a comment read that failed was stored as an empty
 * conversation, so the issue answered nothing in a comment search — and kept answering
 * nothing, because its `updated_at` matched the index's and nothing asked for it again.
 */
describe("an issue whose comments cannot be read", () => {
  const failure = { match: ["repos/o/r/issues/8/comments"], code: 1, stderr: "HTTP 403: Resource not accessible by integration" };

  test("is left out of a refresh rather than indexed with no comments", () => {
    const refreshed = inChild<IndexedIssue[]>(
      [
        { match: [LISTING], stdout: JSON.stringify([apiIssue(7), apiIssue(8)]) },
        { match: ["repos/o/r/issues/7/comments"], stdout: JSON.stringify([{ body: "seven's comment" }]) },
        failure,
      ],
      `
        const { fetchIssues } = await import(${JSON.stringify(INDEX)});
        process.stdout.write(JSON.stringify(fetchIssues("o/r", "2026-09-01T00:00:00Z")));
      `,
    );

    expect(refreshed.map((issue) => issue.number)).toEqual([7]);
    expect(refreshed[0]?.comments).toEqual(["seven's comment"]);
  });

  test("keeps the entry the index already had when the sweep reaches it", () => {
    const swept = inChild<IndexedIssue[]>(
      [
        { match: [LISTING], stdout: JSON.stringify([apiIssue(7), apiIssue(8)]) },
        { match: ["repos/o/r/issues/7/comments"], stdout: JSON.stringify([{ body: "seven's new comment" }]) },
        failure,
      ],
      `
        const { sweepIssues } = await import(${JSON.stringify(INDEX)});
        const stored = [
          ${JSON.stringify(storedIssue(7, ["seven's old comment"]))},
          ${JSON.stringify(storedIssue(8, ["eight's old comment"]))},
        ];
        process.stdout.write(JSON.stringify(sweepIssues("o/r", stored)));
      `,
    );

    // Both issues are stale, so both are re-read; #7's read answers and #8's does not.
    const seven = swept.find((issue) => issue.number === 7);
    const eight = swept.find((issue) => issue.number === 8);
    expect(seven?.comments).toEqual(["seven's new comment"]);
    expect(seven?.updatedAt).toBe("2026-09-06T00:00:00Z");
    // Kept whole, including the old `updatedAt` that makes the next sweep ask again.
    expect(eight).toEqual(storedIssue(8, ["eight's old comment"]));
  });
});
