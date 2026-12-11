/**
 * machinery-checkout.ts — where the tree that decides what runs comes from, and the
 * three shapes a job checks a tree out in.
 *
 * Every generated job runs Atomaton's own scripts, and which tree those come from is
 * the whole of the trust boundary: the default branch's, never the pull request's.
 * A job reaches it in one of three shapes, and the difference is which tree the job
 * needs:
 *
 *   defaultBranchCheckout(name)  the job's working tree IS the default branch, so its
 *                                scripts resolve against `.`
 *                                (`WORKTREE_MACHINERY`).
 *   machinerySteps()             the job works in another tree -- a pull request,
 *                                usually -- so the default branch is checked out
 *                                beside it, moved out of the work tree, and its path
 *                                exported (`EXPORTED_MACHINERY`).
 *   dataCheckout(name, at)       the tree is READ and never run: the pull request's
 *                                own, under its own path.
 *
 * ## Why functions rather than `new ActionsCheckoutV4({})`
 *
 * A bare checkout takes the ref the EVENT names, and for `pull_request_target` that
 * is the pull request's base branch -- which on a stacked pull request is its
 * parent's branch, not the default branch. The machinery would then come from a
 * branch no person released while looking exactly like the default one. Naming the
 * ref here once is what makes that unwritable by accident.
 *
 * `dataCheckout` requires a `path` for the same reason from the other side: data is
 * never the working tree, and a checkout that landed in it would be the tree a
 * project's own commands resolve against.
 */
import { ActionsCheckoutV4 } from "@github-actions-workflow-ts/actions";
import type { Step } from "@github-actions-workflow-ts/lib";
import { MACHINERY_ROOT_VAR } from "../../domain/machinery/machinery-layout.ts";
import { TypedOutputsStep } from "./base.ts";

/**
 * The default branch, spelled once.
 *
 * Not exported: a caller that could name the ref itself is a caller that could name
 * another one. What a job chooses is one of the three shapes below.
 */
const DEFAULT_BRANCH_REF = "${{ github.event.repository.default_branch }}";

/**
 * Where `actions/checkout` puts the machinery, before it is moved.
 *
 * `actions/checkout` can only write under `GITHUB_WORKSPACE` -- that is its rule, not
 * a choice here -- so the checkout lands in the work tree and is moved out
 * immediately afterwards. See `MACHINERY_ABS` for why it has to leave.
 */
export const MACHINERY_DIR = "atomaton-machinery";

/**
 * Where the machinery ends up, once it is out of the work tree.
 *
 * It has to leave, because while it was there `git status` was never clean:
 *
 *     ?? atomaton-machinery/
 *
 * Which meant `git add -A` committing it as a dangling gitlink with no
 * `.gitmodules`, and `create_pr` refusing for a dirty worktree, on every adopter.
 * The alternative was `.git/info/exclude`, which the directory would still be
 * visible to `ls` under -- so the invariant this exists to state,
 *
 *     Everything in the work tree is a deliverable.
 *
 * would need "except that one" appended, which is the sentence it was all meant to
 * avoid.
 */
export const MACHINERY_ABS = "\${RUNNER_TEMP}/atomaton-machinery";

/**
 * The tree that decides what runs, as this job's working tree.
 *
 * The one checkout a job needs when it has no tree of its own to work in -- every
 * workflow here but `atomaton-check` and `atomaton-runner`.
 */
export function defaultBranchCheckout(name: string): ActionsCheckoutV4 {
  return new ActionsCheckoutV4({ name, with: { ref: DEFAULT_BRANCH_REF } });
}

/**
 * A tree checked out to be read, never run — the pull request's own.
 *
 * `path` is required, so this cannot be the working tree by omission.
 */
export function dataCheckout(
  name: string,
  at: { readonly ref: string; readonly path: string },
): ActionsCheckoutV4 {
  return new ActionsCheckoutV4({ name, with: at });
}

/** The tree that decides what runs, beside a working tree that is something else. */
export function machineryCheckout(): ActionsCheckoutV4 {
  return new ActionsCheckoutV4({
    name: "Checkout the delivery machinery from the default branch",
    with: { ref: DEFAULT_BRANCH_REF, path: MACHINERY_DIR },
  });
}

/**
 * Straight back out of the work tree, before any step reads it.
 *
 * Rewriting the variable rather than the paths that use it: every later step reads
 * `${ATOMATON_MACHINERY_ROOT}` -- through `EXPORTED_MACHINERY` in the generated
 * text, and directly in the runner's own steps and the tool servers it starts. One
 * assignment moves all of them.
 */
export function machineryMovedStep(): TypedOutputsStep {
  return new TypedOutputsStep({
    name: "Move the machinery out of the work tree",
    shell: "bash",
    run: `rm -rf "${MACHINERY_ABS}"
mv "${MACHINERY_DIR}" "${MACHINERY_ABS}"
echo "${MACHINERY_ROOT_VAR}=${MACHINERY_ABS}" >> "$GITHUB_ENV"
echo "machinery moved to ${MACHINERY_ABS}; the work tree holds only the repository"
`,
  });
}

/**
 * Both halves, for a job whose working tree is not the machinery.
 *
 * A pair rather than two call sites, because the export is what every later step's
 * `EXPORTED_MACHINERY` resolves against and a move without it fails the job at the
 * first script rather than here.
 */
export function machinerySteps(): Step[] {
  return [machineryCheckout(), machineryMovedStep()];
}
