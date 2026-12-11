/**
 * check-jobs.ts — the one list `checks` is made of.
 *
 * Every entry is a `domain/delivery/declared-jobs.ts` list entry. What an entry names
 * chooses a JOB, and the two kinds of job differ in one thing: where the pull request is.
 *
 * An entry that names no secret runs in the pull request's tree, executing the change
 * in place, with no secret slot in the job at all. An entry that names one runs in the
 * default branch's tree and reads the pull request at `$ATOMATON_PR_TREE`, so a relative
 * path in its commands is a file a person released rather than one the change wrote.
 *
 * The rule underneath is a sentence: **the list and the commands are the default
 * branch's; a pull request's tree is data.** A pull request cannot add a check, rename
 * one, or widen the secrets one receives, because the list it could edit is not the
 * list that runs. That is what makes an entry naming `secrets` safe anywhere in it.
 */
import type { DeclaredJobsResolution, DeclaredJobsRules } from "./declared-jobs.ts";
import { resolveDeclaredJobs } from "./declared-jobs.ts";
import { CHECK_JOB_RESERVED } from "./declared-secrets.ts";

/**
 * The list of checks.
 *
 * Read from the default branch, always — the planning job checks that branch out and
 * nothing reads a pull request's copy — so an entry may name its own `secrets`, and the
 * job that takes it runs in the default branch's tree.
 */
export const CHECKS: DeclaredJobsRules = { where: "checks.jobs", secrets: CHECK_JOB_RESERVED };

/**
 * Every check this configuration declares.
 *
 * Takes the `checks` section rather than its list because both callers hold the section:
 * where the list sits inside it is this module's to know, and `your_workflow` sitting
 * beside it is `deliverable-integrity.ts`'s to judge.
 *
 * `keys` overrides the entry key set for a validator judging another release's tree --
 * see `DeclaredJobsRules.keys`.
 */
export function resolveChecks(section: unknown, keys?: readonly string[]): DeclaredJobsResolution {
  const container = typeof section === "object" && section !== null ? (section as Record<string, unknown>) : {};
  return resolveDeclaredJobs(container.jobs, { ...CHECKS, keys });
}

/**
 * Said when the list is empty, and only then.
 *
 * A project that declares nothing to verify a change with has a required check that
 * passes every pull request without looking at it, which is the shape this repository
 * keeps finding: cover that is not. A project that named `your_workflow` has its own
 * check and this one is not dispatched for it, so it is not surprising there.
 */
export const NO_CHECKS =
  "This check verified nothing: `checks.jobs` in .github/atomaton/config.yaml is empty, " +
  "so a pull request satisfying it has not been tested. Add the commands that check this project, " +
  "or point `checks.your_workflow` at a workflow of your own.";
