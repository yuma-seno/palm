/**
 * workflow-runs.ts — find the run a dispatch started, and wait for it to finish.
 *
 * `dispatchWorkflow` says GitHub accepted a `workflow_dispatch`. That is not the
 * same as the deployment having happened: it is a receipt for the request. A
 * deployment that creates a release tag dispatches the tag's own deployment and,
 * before this module existed, returned success the moment the request was
 * accepted. The merge-side run went green while the release it was supposed to
 * produce did not exist yet, and the next step in the chain failed looking for it.
 *
 * ## Which run is the one that was just asked for
 *
 * `gh workflow run` prints the run URL when it can, but not reliably and not as
 * machine-readable output. So the run is found by name: the shipped workflows carry
 * `run-name` ending in the ref they were dispatched FOR, and that is the only value
 * still saying which tree a run is about.
 *
 * `--branch` was what answered this before, and it stopped being an answer when the
 * deploy began to be dispatched at the default branch (#813): every run of that
 * workflow now records the default branch as its `headBranch`, whatever ref it
 * deploys, so a tag bridge would have waited on whichever run it found first --
 * another ref's, or none. The name is not a convenience there; it is the identity.
 *
 * ## Why polling rather than `gh run watch`
 *
 * `gh run watch` refuses to authenticate with a fine-grained PAT, because it wants
 * `checks: read` and no such fine-grained permission exists. The job that dispatches
 * holds an Actions token, which would work, but the helper stays a plain poll so a
 * different caller is not tied to that. It also makes the two questions separate:
 * "did the run appear" and "how did it end".
 */
import { gh, ghRead } from "./gh.ts";

/** A workflow run, as much of it as the wait needs. */
export interface WorkflowRun {
  readonly id: number;
  readonly status: string;
  readonly conclusion: string | null;
}

/** How long a wait may last, and how often it asks. */
export interface RunWaitOptions {
  /** Number of reads, one after the first. */
  readonly attempts: number;
  /** Milliseconds between reads. */
  readonly intervalMs: number;
}

/**
 * Test seam and operational bound, in the same shape as `ATOMATON_FAKE_GH`.
 *
 * The default is calibrated against a release publish: the tag deployment has a
 * sixty-minute job timeout, and the merge-side run holds its runner while it waits.
 * A test sets both to one attempt and no interval, so it exercises the answer
 * rather than the clock.
 */
export const RUN_WAIT_ATTEMPTS_VAR = "ATOMATON_RUN_WAIT_ATTEMPTS";
export const RUN_WAIT_INTERVAL_MS_VAR = "ATOMATON_RUN_WAIT_INTERVAL_MS";

const DEFAULT_ATTEMPTS = 420;
const DEFAULT_INTERVAL_MS = 10_000;

/**
 * A positive whole number from the environment, or the fallback.
 *
 * The interval used to accept `0`, and `Number("")` is `0`: an unset variable was
 * read as "poll with no sleep", spent the 420-poll bound in minutes, and reported a
 * deploy that was still building as unreadable. Neither setting has a useful zero,
 * so absent, zero and nonsense all fall back.
 */
function positiveInt(raw: string | undefined, fallback: number): number {
  const value = Number((raw ?? "").trim());
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/** The wait bounds this process was configured with. */
export function runWaitOptions(env: NodeJS.ProcessEnv = process.env): RunWaitOptions {
  return {
    attempts: positiveInt(env[RUN_WAIT_ATTEMPTS_VAR], DEFAULT_ATTEMPTS),
    intervalMs: positiveInt(env[RUN_WAIT_INTERVAL_MS_VAR], DEFAULT_INTERVAL_MS),
  };
}

function parseRun(raw: unknown): WorkflowRun | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.databaseId !== "number" || typeof record.status !== "string") return null;
  return {
    id: record.databaseId,
    status: record.status,
    conclusion: typeof record.conclusion === "string" ? record.conclusion : null,
  };
}

/**
 * Whether a run's name says it was dispatched for `ref`.
 *
 * `run-name` ends in the ref -- `Atomaton Deploy tag refs/tags/v1.0.0` -- so the name
 * is matched from its end rather than anywhere inside it. Contained would be wrong
 * twice over: `refs/tags/v1.0.0` is inside the name of a run for
 * `refs/tags/v1.0.0-rc1`, and a branch called `release/v1.0.0` ends in a tag's name.
 * Ending at the ref itself has neither confusion, because a longer ref of the same
 * prefix continues with `/`, which the shorter one does not end with.
 */
function namesRef(title: unknown, ref: string): boolean {
  return typeof title === "string" && ref !== "" && title.trim().endsWith(ref);
}

/**
 * The newest `workflow_dispatch` run of `workflow` whose name ends with `ref`, or null
 * when there is none yet.
 *
 * Null rather than throwing for the same reason `readTagNames` returns null: "no run
 * yet" and "the question could not be asked" are both non-answers, and the caller
 * retries either.
 *
 * Fifty rather than one, because the branch filter is gone: the runs it has to look
 * through are every dispatch of this workflow, and the poll that follows a dispatch
 * starts within seconds of it, so the wanted run is at the top of a page this size in
 * every case worth handling.
 */
export function newestDispatchRunNamed(repo: string, workflow: string, ref: string): WorkflowRun | null {
  const { code, stdout } = ghRead(
    "run",
    "list",
    "--repo",
    repo,
    "--workflow",
    workflow,
    "--event",
    "workflow_dispatch",
    "--limit",
    "50",
    "--json",
    "databaseId,status,conclusion,displayTitle",
  );
  if (code !== 0) return null;
  try {
    const runs = JSON.parse(stdout || "[]") as unknown;
    if (!Array.isArray(runs)) return null;
    for (const raw of runs) {
      if (typeof raw !== "object" || raw === null) continue;
      if (!namesRef((raw as Record<string, unknown>).displayTitle, ref)) continue;
      return parseRun(raw);
    }
    return null;
  } catch {
    return null;
  }
}

/** Wait for the run a dispatch started, named for `ref`, to appear. */
export function waitForDispatchRunNamed(
  repo: string,
  workflow: string,
  ref: string,
  options: RunWaitOptions = runWaitOptions(),
): WorkflowRun | null {
  for (let attempt = 0; attempt < options.attempts; attempt += 1) {
    const run = newestDispatchRunNamed(repo, workflow, ref);
    if (run) return run;
    if (attempt + 1 < options.attempts) Bun.sleepSync(options.intervalMs);
  }
  return null;
}

/**
 * What a bounded wait saw.
 *
 * `finished` is the run once it completed. `null` means the bound was spent first,
 * and the other two fields are then the failure's evidence: how many reads were
 * made, and what the last one said. A wait that gives up and reports only "could
 * not be read" leaves the person who has to recover from it nothing to act on.
 */
export interface RunWaitOutcome {
  readonly finished: WorkflowRun | null;
  readonly polls: number;
  readonly last: WorkflowRun | null;
}

/**
 * Wait for `runId` to finish, and say how it ended and, when it did not, what was
 * seen instead.
 *
 * A run that has completed is returned even when its conclusion is not `success`;
 * deciding what a failure means belongs to the caller, and the dispatch script is
 * the one that fails its job over it.
 */
export function waitForRunCompletion(
  repo: string,
  runId: number,
  options: RunWaitOptions = runWaitOptions(),
): RunWaitOutcome {
  let last: WorkflowRun | null = null;
  let polls = 0;
  for (let attempt = 0; attempt < options.attempts; attempt += 1) {
    polls += 1;
    const { code, stdout } = ghRead(
      "run",
      "view",
      String(runId),
      "--repo",
      repo,
      "--json",
      "databaseId,status,conclusion",
    );
    if (code === 0) {
      try {
        const run = parseRun(JSON.parse(stdout || "{}") as unknown);
        if (run) {
          last = run;
          if (run.status === "completed") return { finished: run, polls, last };
        }
      } catch {
        // A malformed answer is not the run having finished; ask again.
      }
    }
    if (attempt + 1 < options.attempts) Bun.sleepSync(options.intervalMs);
  }
  return { finished: null, polls, last };
}
