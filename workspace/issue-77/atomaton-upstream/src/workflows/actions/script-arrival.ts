/**
 * script-arrival.ts — what a step does when the machinery script it needs is not on
 * the machinery root.
 *
 * Two steps in `atomaton-check.wac.ts` run a script out of the machinery checkout, and
 * both have to survive the release that first carries that script: a pull request
 * applying a release is judged by a default branch that predates the file, and the pull
 * request is where the file arrives. Both answered "not there" with a warning and
 * `exit 0`, so the only record that a check never ran was one line of prose in a log
 * nobody reads — and the same warning appeared for a pull request carrying nothing,
 * which then passed green with no check having run at all.
 *
 * So the absence is measured instead of assumed. `git cat-file -e FETCH_HEAD:<deployed
 * path>` asks whether THIS change carries the script to where the workflow reads it,
 * and the answer decides: it does, so the step may skip and records the degrade in a
 * step output the verdict counts; it does not, or cannot be measured at all, so the step
 * fails saying what did not run and how it is repaired.
 *
 * Only the deployed path is measured, never `src/`. A decoy in the source tree would let
 * a pull request arm its own degrade; `.github/atomaton-runtime/` is under
 * `merge.governed_paths` and cannot arrive that way, and it is the path the update
 * machinery's own pull requests actually carry.
 *
 * The pull request stays DATA: one commit fetched by SHA into the machinery checkout,
 * never checked out and never executed, so the plan job needs no checkout of its own and
 * keeps reading the default branch alone. See `atomaton-check.wac.ts` on why that
 * boundary is the workflow's.
 */
import { basename } from "node:path";
import type { ScriptRef } from "../../entrypoints/machinery/lib/script-ref.ts";
import { type MachineryTree, machineryRoot } from "./script-call.ts";

/**
 * What a missing script means for the step, and where the degrade is recorded.
 *
 * The machine facts — which script, which deployed path, which variable holds the
 * pull-request head — come from the `ref` and from here. Only the two sentences a person
 * reads are the caller's, because only the caller knows what did not run.
 */
export interface ScriptArrivalPolicy {
  /**
   * The shell variable holding this run's pull request head.
   *
   * Empty is not "no pull request": it is an inputless dispatch, which carried no
   * `pr_head` at all. Nothing can be measured then, so that is a failure rather than a
   * degrade.
   */
  readonly prHeadVar: string;
  /** What did not happen, as the second half of every message: "no check could be planned". */
  readonly blocked: string;
  /** Why a change that carries the script may still skip: "this change carries it". */
  readonly reason: string;
  /** The step output that records a permitted degrade, and the reason it holds. */
  readonly output: string;
  /** The step's own work on the permitted path, before it exits: `jobs=[]` and the like. */
  readonly degraded?: readonly string[];
}

/**
 * The `run:` body of a step that runs `ref` out of `tree`, whose absence is measured
 * rather than assumed away.
 *
 * `tree` is the same `MachineryTree` argument every script caller takes (see
 * `script-call.ts`): the step says out loud which tree it runs its script from, and the
 * root here is that tree's, never a shell default — `worktree` reads the job's own
 * checkout, `exported` reads what `machinerySteps()` exported, and a step that runs
 * before the export fails at the variable rather than silently measuring the work tree.
 *
 * Three failures and one permission, each one line: what is missing, what that means,
 * and the step that puts it back. A step that cannot say how it is repaired is a step
 * whose failure ends in somebody reading the workflow file.
 */
export function scriptArrivalRun<TArgs>(
  tree: MachineryTree,
  ref: ScriptRef<TArgs>,
  policy: ScriptArrivalPolicy,
): string {
  const path = ref.runtimePath;
  const name = basename(path);
  const missing = `no ${name} on the machinery root`;
  const head = `$${policy.prHeadVar}`;
  const state = `${missing}; ${policy.reason}`;
  return [
    // The root itself, because the measurement is made in the machinery's own clone:
    // that clone is the one with credentials on its origin, and in the jobs whose
    // working tree is the pull request it is the only one that is the machinery.
    `MACHINERY="${machineryRoot(tree)}"`,
    `SCRIPT="$MACHINERY/${path}"`,
    // A git pathspec is relative to the repository, and this is that path: the script's
    // own, with the machinery root taken off. The workflow never spells it a second
    // time, which is the whole of `script-call.ts`'s argument, and a bare runtime path
    // in a `run:` is what the contract test refuses -- there it would be a script out of
    // whatever tree the step happens to be in.
    `DEPLOYED=\${SCRIPT#"$MACHINERY"/}`,
    'if [ ! -f "$SCRIPT" ]; then',
    `  if [ -z "${head}" ]; then`,
    `    echo "::error::${missing}, and nothing names the pull request to measure this change against, so ${policy.blocked}. Recover by dispatching this workflow with ${policy.prHeadVar} set to the pull request's head commit."`,
    "    exit 1",
    "  fi",
    // One commit by SHA, no tags and no branch tracking: the answer is about one tree,
    // and a shallow clone is not a reason to ask a different question.
    `  if ! git -C "$MACHINERY" fetch --no-tags origin "${head}"; then`,
    `    echo "::error::${missing}, and ${head} could not be fetched to measure whether this change carries it, so ${policy.blocked}. Recover by dispatching this workflow again with ${policy.prHeadVar} set to a commit this repository can fetch."`,
    "    exit 1",
    "  fi",
    `  if git -C "$MACHINERY" cat-file -e "FETCH_HEAD:$DEPLOYED" 2>/dev/null; then`,
    `    echo "${policy.output}=${state}" >> "\$GITHUB_OUTPUT"`,
    `    echo "::warning::${state}, so ${policy.blocked}. The verdict counts this run as degraded."`,
    ...(policy.degraded ?? []).map((line) => `    ${line}`),
    "    exit 0",
    "  fi",
    `  echo "::error::${missing}, and ${head} does not carry $DEPLOYED either, so ${policy.blocked}. Recover by deploying $DEPLOYED to the default branch ahead of this change."`,
    "  exit 1",
    "fi",
    `bun run "$SCRIPT"`,
    "",
  ].join("\n");
}
