/**
 * wait-for-required-check.test.ts — the CLI behind `release.yml`'s merge step,
 * wired into that workflow by a person's edit on top of #866 (the step needed a
 * credential allowed to write `.github/workflows/`, which no agent run has).
 *
 * Three paths, and the third is the one a merge depends on: the required check is
 * already there, it arrives while the script waits, or it never arrives and the step
 * fails with the sentence the person reading the run has to act on. The middle path
 * carries the second assertion that matters — a rollup full of OTHER checks is not an
 * answer, and a wait that stopped at one would recreate exactly the refused merge this
 * script exists to prevent.
 *
 * The wait's bounds come from the environment (the same seam `runWaitOptions()` uses),
 * which is what lets a test exercise a fifteen-minute timeout in milliseconds without
 * a clock of its own.
 */
import { describe, expect, test } from "bun:test";
import { runWithFakeGh, scriptPath, type FakeGhRule } from "./testing/harness.ts";

const SCRIPT = scriptPath("wait-for-required-check.ts");
const ARGS = ["--repo", "owner/repo", "--pr", "9"];

/** A rollup carrying only names that are not the required check. */
const OTHER_CHECKS = JSON.stringify({ statusCheckRollup: [{ name: "checks" }, { name: "atomaton-tools" }] });
/** A rollup carrying the required check. */
const REQUIRED = JSON.stringify({ statusCheckRollup: [{ name: "atomaton-check" }] });

const rollup = (stdout: string, attempt?: number): FakeGhRule =>
  attempt === undefined ? { match: ["pr", "view"], stdout } : { match: ["pr", "view"], stdout, attempt };

/** A wait whose bounds are exercised rather than waited out. */
const env = (attempts: number): Record<string, string> => ({
  ATOMATON_CHECK_WAIT_ATTEMPTS: String(attempts),
  ATOMATON_CHECK_WAIT_INTERVAL_MS: "1",
});

describe("wait-for-required-check", () => {
  test("a pull request that already reports the required check passes on the first read", () => {
    const run = runWithFakeGh(SCRIPT, ARGS, { rules: [rollup(REQUIRED)], env: env(5) });

    expect(run.status, run.stderr).toBe(0);
    expect(run.ghCalls).toHaveLength(1);
    expect(run.stderr).toContain("atomaton-check is registered on #9 (1 poll(s))");
  });

  test("it keeps waiting while the rollup carries only other checks, and passes when the required one arrives", () => {
    const run = runWithFakeGh(SCRIPT, ARGS, {
      // The first read sees a rollup of other checks; every read after it sees the
      // required one. A wait that treated "some checks are green" as an answer would
      // stop on the first read and exit 0, so the poll count is the assertion.
      rules: [rollup(OTHER_CHECKS, 1), rollup(REQUIRED)],
      env: env(5),
    });

    expect(run.status, run.stderr).toBe(0);
    expect(run.ghCalls).toHaveLength(2);
    expect(run.stderr).toContain("(2 poll(s))");
  });

  test("a check that never registers fails the step with the sentence a person can act on", () => {
    const run = runWithFakeGh(SCRIPT, ARGS, { rules: [rollup(OTHER_CHECKS)], env: env(2) });

    expect(run.status).toBe(1);
    expect(run.stderr).toContain("::error::the required check never registered on #9 in fifteen minutes.");
    expect(run.stderr).toContain("Read the check workflow's run");
    // Two attempts configured, two reads made: the poll count is honoured rather
    // than the loop running to its own idea of a bound.
    expect(run.ghCalls).toHaveLength(2);
  });

  test("a read that cannot be made is not the check having registered", () => {
    const run = runWithFakeGh(SCRIPT, ARGS, {
      rules: [{ match: ["pr", "view"], code: 1, stdout: "" }],
      env: env(1),
    });

    expect(run.status).toBe(1);
    expect(run.stderr).toContain("the required check never registered");
  });

  test("a call without a pull request number is a usage error, not a wait", () => {
    const run = runWithFakeGh(SCRIPT, ["--repo", "owner/repo"], { rules: [rollup(REQUIRED)] });

    expect(run.status).toBe(2);
    expect(run.stderr).toContain("usage: wait-for-required-check.ts --repo OWNER/REPO --pr NUMBER");
    expect(run.ghCalls).toHaveLength(0);
  });
});
