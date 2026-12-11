/**
 * wait-for-required-check.ts — hold a merge until the ruleset's required status
 * check is actually reported on the pull request.
 *
 * ## Why the wait exists at all
 *
 * The check the ruleset requires is written by the validator as its last act, after
 * CI has concluded. So on a pull request opened moments ago the required context is
 * NOT in the rollup yet, while every check that IS visible can be green. A merge
 * fired in that state is a merge the base branch policy refuses — measured, on #573 —
 * and it looks like a ruleset bug rather than a race.
 *
 * ## Why it is one function
 *
 * The same wait was written twice: a bash loop in `release.yml` and an inline loop in
 * `update-atomaton.ts`, with the check's name written a third time in each. A change
 * to one of those copies was invisible to the other two. `update-atomaton.ts` calls
 * this function now, and the name comes from `CHECK_JOB_NAME`.
 *
 * `release.yml`'s merge step runs the CLI over this function, so the loop that
 * workflow used to carry is gone. The step edit needed a credential allowed to
 * write `.github/workflows/`, which no agent run has, and landed as a person's
 * change on top of #866.
 *
 * ## Why the bounds come from the environment
 *
 * The same seam `runWaitOptions()` uses, for the same reason: a test exercises the
 * ANSWER rather than the clock, and 90 polls ten seconds apart is fifteen minutes.
 * Absent, zero and nonsense all fall back, because neither bound has a useful zero —
 * an interval of `0` spends the poll count in seconds and reports a check that was
 * still coming as one that never registered.
 */
import { readPullRequest } from "../../../adapters/github/pull-request.ts";
import { CHECK_JOB_NAME } from "../../../domain/delivery/required-check.ts";

/** How long a wait may last, and how often it asks. */
export interface CheckWaitOptions {
  /** Number of reads, the first one included. */
  readonly attempts: number;
  /** Milliseconds between reads. */
  readonly intervalMs: number;
}

/** The poll count and the interval, as the process was configured with them. */
export const CHECK_WAIT_ATTEMPTS_VAR = "ATOMATON_CHECK_WAIT_ATTEMPTS";
export const CHECK_WAIT_INTERVAL_MS_VAR = "ATOMATON_CHECK_WAIT_INTERVAL_MS";

/**
 * Ninety polls ten seconds apart: the fifteen minutes both callers' messages name.
 * A longer bound does not make a check appear, and a shorter one gives up on a
 * validator that is still running.
 */
const DEFAULT_ATTEMPTS = 90;
const DEFAULT_INTERVAL_MS = 10_000;

function positiveInt(raw: string | undefined, fallback: number): number {
  const value = Number((raw ?? "").trim());
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/** The wait bounds this process was configured with. */
export function checkWaitOptions(env: NodeJS.ProcessEnv = process.env): CheckWaitOptions {
  return {
    attempts: positiveInt(env[CHECK_WAIT_ATTEMPTS_VAR], DEFAULT_ATTEMPTS),
    intervalMs: positiveInt(env[CHECK_WAIT_INTERVAL_MS_VAR], DEFAULT_INTERVAL_MS),
  };
}

/** What a bounded wait saw: whether the check arrived, and how many reads it took. */
export interface RequiredCheckWait {
  readonly found: boolean;
  readonly polls: number;
}

/**
 * Wait for `CHECK_JOB_NAME` to appear in the pull request's `statusCheckRollup`.
 *
 * A read that failed is not an answer, so it waits like a rollup without the check
 * in it — the alternative is reporting "never registered" about a GitHub that did
 * not answer. Any OTHER name in the rollup is not a reason to stop either: the
 * visible checks passing while the required one is missing is exactly the state
 * this exists to refuse to merge in.
 */
export function waitForRequiredCheck(
  repo: string,
  pr: number,
  options: CheckWaitOptions = checkWaitOptions(),
): RequiredCheckWait {
  for (let attempt = 0; attempt < options.attempts; attempt += 1) {
    const rollup = readPullRequest<{ statusCheckRollup?: Array<{ name?: string }> }>(repo, pr, "statusCheckRollup");
    const seen =
      rollup.known && (rollup.value.statusCheckRollup ?? []).some((check) => check.name === CHECK_JOB_NAME);
    if (seen) return { found: true, polls: attempt + 1 };
    if (attempt + 1 < options.attempts) Bun.sleepSync(options.intervalMs);
  }
  return { found: false, polls: options.attempts };
}
