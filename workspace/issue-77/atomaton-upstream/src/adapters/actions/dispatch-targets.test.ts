/**
 * dispatch-targets.test.ts — which form a pull request's check workflow is started in,
 * and what happens when there is no form to start it in (#832).
 *
 * The assertion this file exists for is the ABSENCE of `--ref` on the shipped path,
 * whatever the declaration read answers. A dispatch at the pull request's branch runs
 * that branch's copy of the workflow and of every script it calls, so the pull request
 * judges itself. Reaching that form from a read that failed or found nothing was the
 * silent fallback #832 closed: it is now a refusal, and a refusal is something the step
 * exits on and the log names.
 *
 * Run through a subprocess, like `dispatch.test.ts` and `dispatch-cd.test.ts`: the
 * script reads `config.yaml` off its cwd and shells out to `gh`, and mutating either
 * inside the long-lived bun:test process has given wrong results before.
 */
import { describe, expect, test } from "bun:test";
import { DEFAULT_CI_WORKFLOW } from "../../domain/delivery/shipped-workflows.ts";
import { ciDispatchArgs } from "./dispatch-targets.ts";
import {
  makeConfigDir,
  removeTemp,
  runWithFakeGh,
  scriptPath,
  type FakeGhRule,
} from "../../entrypoints/machinery/testing/harness.ts";

const SHA = "4f2a1c0e9b7d3a5f6c8e0d1b2a3c4d5e6f708192";
const BRANCH = "atomaton/issue-832";

/** `gh workflow view --yaml`, cut down to the part that answers the question. */
const DECLARES_PR_HEAD = `
'on':
  workflow_dispatch:
    inputs:
      pr_head:
        type: string
`;

/** The default branch as a release BEFORE `pr_head` existed declares its workflow. */
const DECLARES_NO_PR_HEAD = `
'on':
  workflow_dispatch:
    inputs:
      ref:
        type: string
`;

interface Dispatch {
  status: number | null;
  stderr: string;
  /** The one `gh workflow run`, if one was made at all. */
  run?: string[];
  /** Whether the declaration was read. */
  viewed: boolean;
}

/**
 * Run `dispatch-ci.ts` with a config of the test's own, never this repository's.
 *
 * `view` is what `gh workflow view --yaml` answers; omitting it means the fake has no
 * rule for that call at all, so a probe made would show up as a failed read rather than
 * as a quiet answer.
 */
function dispatch(config: Record<string, unknown>, view?: { stdout?: string; code?: number }): Dispatch {
  const dir = makeConfigDir(config);
  try {
    const rules: FakeGhRule[] = [];
    if (view) rules.push({ match: ["workflow", "view"], ...view });
    rules.push({ match: ["workflow", "run"], stdout: "" });
    const r = runWithFakeGh(
      scriptPath("dispatch-ci.ts"),
      ["--repo", "o/r", "--pr-head", SHA, "--branch", BRANCH],
      { cwd: dir, rules },
    );
    return {
      status: r.status,
      stderr: r.stderr,
      run: r.ghCalls.find((call) => call[0] === "workflow" && call[1] === "run"),
      viewed: r.ghCalls.some((call) => call[0] === "workflow" && call[1] === "view"),
    };
  } finally {
    removeTemp(dir);
  }
}

describe("dispatch-ci.ts", () => {
  test("the shipped workflow is started at the default branch, with the head as its input", () => {
    const r = dispatch({}, { stdout: DECLARES_PR_HEAD });
    expect(r.status).toBe(0);
    const call = r.run ?? [];
    expect(call).toContain(DEFAULT_CI_WORKFLOW);
    expect(call, "the commit under test travels as data").toContain(`pr_head=${SHA}`);
    expect(call.join(" "), "a dispatch at the branch would run the pull request's own copy").not.toContain(
      "--ref",
    );
  });

  /**
   * The half #832 is about. A default branch whose check workflow does not declare
   * `pr_head` used to be dispatched AT the pull request's branch, which runs that
   * branch's workflow — the pull request judging itself, chosen by a read, reported by
   * nothing. There is no form that is safe instead, so nothing is started and the step
   * exits on the reason.
   */
  test("a default branch that does not declare the input is refused, not dispatched at the branch", () => {
    const r = dispatch({}, { stdout: DECLARES_NO_PR_HEAD });
    expect(r.run, "no form can check this commit out").toBeUndefined();
    expect(r.status, "nothing was started, and the step says so").toBe(1);
    expect(r.stderr).toContain("::error::");
    expect(r.stderr).toContain("does not declare the pr_head input");
  });

  /** The other half: a read that could not answer is not an answer of "not declared". */
  test("a declaration that cannot be read is refused with the read's failure, not fallen back from", () => {
    const r = dispatch({}, { code: 1, stdout: "HTTP 404: Not Found" });
    expect(r.run).toBeUndefined();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("::error::");
    expect(r.stderr).toContain(`could not read ${DEFAULT_CI_WORKFLOW} at the default branch`);
  });

  /**
   * A project's own workflow, and the two shapes
   * `docs/pipeline/tasks/make-a-workflow-of-your-own-work-when-atomaton-starts-it.md`
   * documents for it: one that declares `pr_head` is started from the default branch with
   * the head commit as its input, exactly as the shipped one is. Dropping that form is not
   * this issue's to do, and it would leave a workflow that marks `pr_head` required
   * undispatched -- `--ref` names no inputs at all.
   */
  test("a project's own workflow that declares pr_head gets the default-branch form too", () => {
    const r = dispatch({ checks: { your_workflow: "mine.yml" } }, { stdout: DECLARES_PR_HEAD });
    expect(r.status).toBe(0);
    const call = r.run ?? [];
    expect(call).toContain("mine.yml");
    expect(call, "the commit under test travels as data, from their own workflow").toContain(`pr_head=${SHA}`);
    expect(call.join(" "), "their file at the pull request's branch would judge it").not.toContain("--ref");
  });

  /** The other documented shape: no `pr_head` declared, so their file runs from the branch. */
  test("a project's own workflow that declares no pr_head is started at the branch", () => {
    const r = dispatch({ checks: { your_workflow: "mine.yml" } }, { stdout: DECLARES_NO_PR_HEAD });
    expect(r.status).toBe(0);
    const call = r.run ?? [];
    expect(call).toContain("mine.yml");
    expect(call).toContain("--ref");
    expect(call, "the pull request's branch, as their file expects").toContain(BRANCH);
  });
});

/**
 * The two arguments a form cannot be built without.
 *
 * Answered without a `gh` call, which is why these are asserted here rather than through
 * the script: the script refuses an empty `--pr-head` or `--branch` before it starts,
 * and these are the refusals for a caller that reaches the shared code with one.
 */
describe("ciDispatchArgs' refusals", () => {
  test("no head commit cannot be turned into the head form", () => {
    const form = ciDispatchArgs("o/r", DEFAULT_CI_WORKFLOW, "", BRANCH);
    expect(form.form).toBe("refused");
    expect(form.form === "refused" ? form.kind : "").toBe("machinery");
    expect(form.form === "refused" ? form.reason : "").toContain("no head commit was given");
  });

  test("no branch cannot be turned into the branch form", () => {
    const form = ciDispatchArgs("o/r", "mine.yml", SHA, "");
    expect(form.form).toBe("refused");
    expect(form.form === "refused" ? form.kind : "").toBe("machinery");
    expect(form.form === "refused" ? form.reason : "").toContain("no branch was given");
  });
});
