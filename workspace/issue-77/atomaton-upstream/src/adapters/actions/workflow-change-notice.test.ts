/**
 * workflow-change-notice.test.ts — what a pull request that edits `.github/workflows/` is
 * told, and when it is told nothing.
 *
 * Spawned through a shim, like `adapters.test.ts`: calling a `gh`-shelling function inside
 * the long-lived bun:test process has produced wrong answers before, and the fake `gh` is
 * an environment variable the child reads.
 *
 * The assertions are about what lands on the thread rather than about the calls made to
 * get there, except where the point IS the call — "the thread was never even read" is
 * what makes the detection a gate rather than a filter over a comment already written.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importable, runWithFakeGh, type FakeGhRule } from "../../entrypoints/machinery/testing/harness.ts";

const NOTICE = join(import.meta.dir, "workflow-change-notice.ts");
const ENTRANCE = join(import.meta.dir, "dispatch-targets.ts");

/** What was posted onto the pull request, as bodies. */
function postedComments(calls: string[][]): string[] {
  return calls
    .filter((call) => call[0] === "issue" && call[1] === "comment")
    .map((call) => {
      const at = call.indexOf("--body");
      return at === -1 ? "" : (call[at + 1] ?? "");
    });
}

/** The file list the fake answers `pulls/7/files` with, as `[filename, previous_filename]` pairs. */
function filesRule(...pairs: [string, string][]): FakeGhRule {
  return {
    match: ["api", "repos/owner/repo/pulls/7/files"],
    stdout: pairs.map((pair) => JSON.stringify(pair)).join("\n"),
  };
}

/** The pull request's thread, as bodies. */
function threadRule(...bodies: string[]): FakeGhRule {
  return {
    match: ["api", "repos/owner/repo/issues/7/comments"],
    stdout: JSON.stringify(bodies.map((body, index) => ({ id: index + 1, body, user: { type: "Bot" } }))),
  };
}

const POST_RULE: FakeGhRule = { match: ["issue", "comment", "--repo"], stdout: JSON.stringify({ id: 99 }) };

interface Run {
  status: number | null;
  stdout: string;
  stderr: string;
  ghCalls: string[][];
}

/** Call a module under `src/adapters/actions/` in a child process, as `target.<what>()`. */
function call(module: string, statement: string, rules: FakeGhRule[]): Run {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-workflow-notice-"));
  const shim = join(dir, "shim.ts");
  writeFileSync(shim, `import * as target from ${JSON.stringify(importable(module))};\n${statement}\n`);
  try {
    return runWithFakeGh(shim, [], { rules });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("the notice about a workflow change", () => {
  test("a pull request that edits a workflow is told the edits are not live yet", () => {
    const r = call(NOTICE, `target.notifyWorkflowChanges("owner/repo", 7);`, [
      filesRule([".github/workflows/atomaton-check.yml", ""], ["src/index.ts", ""]),
      threadRule(),
      POST_RULE,
    ]);

    const posted = postedComments(r.ghCalls);
    expect(posted.length, "one notice").toBe(1);
    expect(posted[0]).toContain(".github/workflows/");
    expect(posted[0]).toContain("take effect when this pull request merges");
    expect(posted[0]).toContain("run the workflow definitions as the base branch holds them");
  });

  /** A person reading this later is not being told anything, and no run should read it as such either. */
  test("the notice is marked as not part of the model's context", () => {
    const r = call(NOTICE, `target.notifyWorkflowChanges("owner/repo", 7);`, [
      filesRule([".github/workflows/ci.yml", ""]),
      threadRule(),
      POST_RULE,
    ]);
    expect(postedComments(r.ghCalls)[0]?.startsWith("<!-- atomaton:llm-context=exclude -->")).toBe(true);
  });

  /** A push is a second entrance to the pipeline, and the notice is a fact about the pull request. */
  test("a pull request already carrying the notice is not told twice", () => {
    const r = call(NOTICE, `target.notifyWorkflowChanges("owner/repo", 7);`, [
      filesRule([".github/workflows/ci.yml", ""]),
      threadRule("<!-- atomaton:workflow-notice=posted -->\nAtomaton: this pull request changes files under `.github/workflows/`."),
      POST_RULE,
    ]);
    expect(postedComments(r.ghCalls)).toEqual([]);
  });

  /** The prose may be rewritten; the marker is what stops a second copy. */
  test("an earlier notice whose words have changed still counts as told", () => {
    const r = call(NOTICE, `target.notifyWorkflowChanges("owner/repo", 7);`, [
      filesRule([".github/workflows/ci.yml", ""]),
      threadRule("<!-- atomaton:workflow-notice=posted -->\nWhatever this said before."),
      POST_RULE,
    ]);
    expect(postedComments(r.ghCalls)).toEqual([]);
  });

  test("a pull request that touches no workflow is told nothing, and its thread is not read", () => {
    const r = call(NOTICE, `target.notifyWorkflowChanges("owner/repo", 7);`, [
      filesRule(["src/index.ts", ""], ["README.md", ""], [".github/atomaton/config.yaml", ""]),
      threadRule(),
      POST_RULE,
    ]);
    expect(postedComments(r.ghCalls)).toEqual([]);
    expect(
      r.ghCalls.filter((call) => call.some((arg) => arg.includes("issues/7/comments"))),
      "the comments were never read: the file list answered the question",
    ).toEqual([]);
  });

  /** `.github/workflows-old/` is a different directory, and the trailing slash is what says so. */
  test("a path that merely starts with the same characters is not a workflow", () => {
    const r = call(NOTICE, `target.notifyWorkflowChanges("owner/repo", 7);`, [
      filesRule([".github/workflows-old/ci.yml", ""]),
      threadRule(),
      POST_RULE,
    ]);
    expect(postedComments(r.ghCalls)).toEqual([]);
  });

  /** A file moved out of the directory changes how CI runs as much as one edited in it. */
  test("a workflow renamed away from the directory counts", () => {
    const r = call(NOTICE, `target.notifyWorkflowChanges("owner/repo", 7);`, [
      filesRule(["ci/legacy.yml", ".github/workflows/ci.yml"]),
      threadRule(),
      POST_RULE,
    ]);
    expect(postedComments(r.ghCalls).length).toBe(1);
  });

  /**
   * Fail OPEN: "I could not tell whether this touches a workflow" is answered by saying
   * nothing, not by posting a claim the file list never supported.
   */
  test("an unreadable file list posts nothing and does not throw", () => {
    const r = call(NOTICE, `target.notifyWorkflowChanges("owner/repo", 7);`, [
      { match: ["api", "repos/owner/repo/pulls/7/files"], code: 1, stdout: "boom" },
      threadRule(),
      POST_RULE,
    ]);
    expect(r.status).toBe(0);
    expect(postedComments(r.ghCalls)).toEqual([]);
    expect(r.stderr).toContain("could not read the changed files of #7");
  });

  /** A second copy is the failure worth avoiding, so an unreadable thread means silence. */
  test("an unreadable thread posts nothing and does not throw", () => {
    const r = call(NOTICE, `target.notifyWorkflowChanges("owner/repo", 7);`, [
      filesRule([".github/workflows/ci.yml", ""]),
      { match: ["api", "repos/owner/repo/issues/7/comments"], code: 1, stdout: "boom" },
      POST_RULE,
    ]);
    expect(r.status).toBe(0);
    expect(postedComments(r.ghCalls)).toEqual([]);
    expect(r.stderr).toContain("could not read the thread of #7");
  });

  test("a refused post is logged, and the run carries on", () => {
    const r = call(NOTICE, `target.notifyWorkflowChanges("owner/repo", 7);`, [
      filesRule([".github/workflows/ci.yml", ""]),
      threadRule(),
      { match: ["issue", "comment", "--repo"], code: 1, stdout: "boom" },
    ]);
    expect(r.status).toBe(0);
    expect(r.stderr).toContain("could not post the workflow-change notice on #7");
  });
});

describe("the entrance every pull request passes through", () => {
  const DISPATCH: FakeGhRule = { match: ["workflow", "run", "atomaton-validate-pr.yml"], stdout: "" };

  test("validation is dispatched, and the notice is posted beside it", () => {
    const r = call(ENTRANCE, `console.log(target.dispatchPrValidation("owner/repo", 7, "feature"));`, [
      filesRule([".github/workflows/ci.yml", ""]),
      threadRule(),
      POST_RULE,
      DISPATCH,
    ]);
    expect(r.stdout.trim()).toBe("true");
    expect(postedComments(r.ghCalls).length).toBe(1);
    expect(r.ghCalls.some((call) => call.includes("atomaton-validate-pr.yml"))).toBe(true);
  });

  /**
   * The dispatch is the thing that matters, and a notice beside it is a courtesy: nothing
   * about the notice may reach this function's verdict.
   */
  test("the dispatch's verdict is the same when the notice cannot be posted", () => {
    const r = call(ENTRANCE, `console.log(target.dispatchPrValidation("owner/repo", 7, "feature"));`, [
      { match: ["api", "repos/owner/repo/pulls/7/files"], code: 1, stdout: "boom" },
      DISPATCH,
    ]);
    expect(r.stdout.trim()).toBe("true");
    expect(postedComments(r.ghCalls)).toEqual([]);
  });

  test("a failed dispatch is still reported as failed", () => {
    const r = call(ENTRANCE, `console.log(target.dispatchPrValidation("owner/repo", 7, "feature"));`, [
      filesRule([".github/workflows/ci.yml", ""]),
      threadRule(),
      POST_RULE,
      { match: ["workflow", "run", "atomaton-validate-pr.yml"], code: 1, stdout: "boom" },
    ]);
    expect(r.stdout.trim()).toBe("false");
  });
});
