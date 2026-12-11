import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stopRequested, type StopComment } from "./watch-for-stop.ts";
import { STOP_TAG, LLM_CONTEXT_TAG, QUOTES_TAG } from "../../adapters/github/tags.ts";
import { hermeticEnv } from "./testing/harness.ts";
import { FAKE_GH_IMPL } from "./testing/fake-gh-env.ts";

const REQUEST = `${STOP_TAG.write("requested")}\n@someone Atomaton: stop requested.`;

describe("watch-for-stop.ts", () => {
  const since = new Date("2026-09-06T12:00:00Z");

  test("finds a stop request posted after the run started", () => {
    const comments: StopComment[] = [{ body: REQUEST, created_at: "2026-09-06T12:00:30Z" }];
    expect(stopRequested(comments, since)).toBe(true);
  });

  // Without the cutoff an issue that was ever stopped could never be worked on
  // again: every later run would find the old request on its first poll.
  test("ignores a stop request from an earlier run", () => {
    const comments: StopComment[] = [{ body: REQUEST, created_at: "2026-09-01T09:00:00Z" }];
    expect(stopRequested(comments, since)).toBe(false);
  });

  test("ignores ordinary comments", () => {
    const comments: StopComment[] = [
      { body: "please stop", created_at: "2026-09-06T12:00:30Z" },
      { body: "/stop", created_at: "2026-09-06T12:00:31Z" },
    ];
    expect(stopRequested(comments, since)).toBe(false);
  });

  // A stop somebody asked for must not be dropped because a timestamp was
  // unreadable. Stopping one run early is recoverable with a comment; the other
  // direction is a run nobody can interrupt.
  test("acts on a request whose timestamp cannot be read", () => {
    expect(stopRequested([{ body: REQUEST, created_at: "not a date" }], since)).toBe(true);
    expect(stopRequested([{ body: REQUEST }], since)).toBe(true);
  });

  test("nothing at all is not a stop", () => {
    expect(stopRequested([], since)).toBe(false);
  });

  // The guard's notice preserving a removed comment carries that comment verbatim, and
  // machinery text quotes machinery text: a stop tag inside the quoted text is the
  // DELETED author's words, on a notice whose own line says the comment will not be
  // acted on. Reading it would stop a run that nobody asked to stop.
  test("a stop tag inside a quoted notice is not a stop request", () => {
    const notice = [
      "<!-- atomaton:llm-context=exclude -->",
      "<!-- atomaton:quotes=7 -->",
      "@octocat Your comment was removed because the ball is with an agent on this issue/PR.",
      "<details><summary>Your comment, as you wrote it</summary>",
      "",
      "```",
      REQUEST,
      "```",
      "",
      "</details>",
    ].join("\n");
    expect(stopRequested([{ body: notice, created_at: "2026-09-06T12:00:30Z" }], since)).toBe(false);
  });

  // The rule is about whose words the tag is in, not about the body quoting anybody: a
  // stop receipt quotes the removed comment AND carries the stop tag in its own prose,
  // and it is a stop (#297). `proseOnly` is what separates them -- preserved text is
  // fenced, the notice's own speech is not.
  test("a stop tag in a notice's own prose is a request, even when it quotes", () => {
    const receipt = [
      LLM_CONTEXT_TAG.write("exclude"),
      QUOTES_TAG.write(77),
      STOP_TAG.write("requested"),
      "Atomaton: stop requested.",
      "```",
      "/stop",
      "/reviewer",
      "```",
    ].join("\n");
    expect(stopRequested([{ body: receipt, created_at: "2026-09-06T12:00:30Z" }], since)).toBe(true);
  });
});

const WATCH = join(import.meta.dir, "watch-for-stop.ts");

/** One comment as GitHub returns it, with the fields this watcher reads. */
function comment(body: string): StopComment {
  return { body, created_at: "2026-09-06T12:00:10Z" };
}

/**
 * Ask the real module, in a child process, with the fake `gh` answering `rules`.
 *
 * A child process because the `gh` seam is an environment variable read out of the
 * environment the runtime started with: setting it here would not reach a module this
 * process has already imported.
 */
function stopRequestedSince(rules: unknown[]): { found: boolean; calls: string[][] } {
  const dir = mkdtempSync(join(tmpdir(), "watch-for-stop-"));
  const log = join(dir, "gh-calls.jsonl");
  try {
    const script = `
      const { stopRequestedSince } = await import(${JSON.stringify(WATCH)});
      process.stdout.write(JSON.stringify(
        stopRequestedSince("o/r", "7", new Date("2026-09-06T12:00:00Z")),
      ));
    `;
    const proc = Bun.spawnSync({
      cmd: [process.execPath, "-e", script],
      stdout: "pipe",
      stderr: "pipe",
      env: {
        ...hermeticEnv(),
        ATOMATON_FAKE_GH: FAKE_GH_IMPL,
        FAKE_GH_RESPONSES: JSON.stringify(rules),
        FAKE_GH_LOG: log,
        GH_TOKEN: "fake-gh-must-be-used",
        GITHUB_TOKEN: "fake-gh-must-be-used",
      },
    });
    if (proc.exitCode !== 0) throw new Error(`child failed: ${proc.stderr.toString() || proc.stdout.toString()}`);
    const calls = readFileSync(log, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as string[]);
    return { found: JSON.parse(proc.stdout.toString()) as boolean, calls };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("stopRequestedSince", () => {
  const DELTA = "repos/o/r/issues/7/comments";

  /**
   * The failure this exists for: `?since=` narrows the read to the delta but does not
   * shrink it to one page, and a run was open to a stop only on page one. An issue that
   * gained a hundred-plus comments during a run — which is the issue a person is most
   * likely to want stopped — took `/stop` and kept going to its time limit.
   */
  test("finds a stop written on the second page of the delta", () => {
    const firstPage = Array.from({ length: 100 }, (_, i) => comment(`comment ${i}`));
    const secondPage = [{ body: REQUEST, created_at: "2026-09-06T12:00:30Z" }];
    const { found, calls } = stopRequestedSince([
      { match: [DELTA], stdout: JSON.stringify(firstPage) + JSON.stringify(secondPage) },
    ]);

    expect(found).toBe(true);
    // And the request itself asks for every page, a hundred at a time: one page it never
    // asked for is a page it cannot read.
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("--paginate");
    expect(calls[0]?.some((arg) => arg.includes("per_page=100") && arg.includes("since="))).toBe(true);
  });

  test("a second page with no stop on it is not a stop", () => {
    const firstPage = Array.from({ length: 100 }, (_, i) => comment(`comment ${i}`));
    const secondPage = [comment("still working on it")];
    const { found } = stopRequestedSince([
      { match: [DELTA], stdout: JSON.stringify(firstPage) + JSON.stringify(secondPage) },
    ]);

    expect(found).toBe(false);
  });

  // The watcher never fails the step: a poll that cannot answer is "no stop yet", and
  // the next poll asks again.
  test("a failed read is not a stop", () => {
    const { found } = stopRequestedSince([
      { match: [DELTA], code: 1, stderr: "HTTP 403: Resource not accessible by integration" },
    ]);

    expect(found).toBe(false);
  });
});
