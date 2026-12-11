/**
 * shipped-workflows.ts — the workflows this template ships, and the one way to name
 * a workflow Atomaton may start.
 *
 * The constants live in `domain/` rather than beside the dispatch code, because three
 * unrelated callers need them and one of those callers cannot reach into `adapters/`.
 * The dependency rule is why: `domain/` imports none of it.
 * `adapters/actions/dispatch-targets.ts` was their home: a module that runs `gh`,
 * reads config.yaml off the disk and dispatches workflow runs. Importing it to
 * learn a default file name pulled all of that in — `atomaton-validate-pr.wac.ts`
 * does exactly that today at generation time, and `domain/delivery/deliverable-integrity.ts`
 * cannot, being pure by construction.
 *
 * The shipped ones are the default because they are the arrangement this template
 * is for: a pipeline expressed as commands in config.yaml, which an agent can
 * write and a workflow file is not. A project that has its own workflows says so
 * in `checks.your_workflow` / `deploy.your_workflow` and neither of these is
 * consulted.
 *
 * Guessing `ci.yml` instead — a name a repository may or may not use — would
 * dispatch a workflow that does not exist and leave every pull request waiting
 * for a check that never reports.
 *
 * ## Why a name Atomaton may start is a type
 *
 * GitHub starts no workflow run for an event its own token triggered, so a template
 * that keeps its own chains moving has to dispatch. `tests/contract/dispatch-sites.test.ts`
 * used to be what stopped a dispatch being written somewhere else, by matching the
 * text `"workflow", "run"` in the source. A scan reads what was typed; it cannot see
 * a REST call to `/actions/workflows/<file>/dispatches`, nor an argv assembled from
 * parts. Enforcement that lives in a test is enforcement that a fifth caller can
 * satisfy by writing the same thing differently.
 *
 * So a name that may be started is `DispatchableWorkflow`, and it can only be
 * obtained from `dispatchableWorkflow` below — at the three places a workflow name is
 * chosen (this module's constants, config.yaml, the runner's env seam). `dispatchWorkflow` takes the type, so writing a name of one's own is a
 * type error rather than a review comment, and `adapters/github/gh.ts` refuses the
 * argv at the spawn as a second line rather than a first one.
 */

/**
 * The brand. A symbol, so nothing but the constructor below can produce the type by
 * writing what it is made of.
 */
declare const dispatchable: unique symbol;

/**
 * A workflow name Atomaton may start.
 *
 * Not every workflow name is one of these, and that is the point. A project's own
 * workflow becomes startable only by naming it in config.yaml, which is one of the
 * three places below — and `PR_ENTRY_WORKFLOW` is not startable at all: one caller
 * only asks whether the file exists, so it stays a plain string.
 */
export type DispatchableWorkflow = string & { readonly [dispatchable]: true };

/**
 * Declare a workflow name startable, where the name is chosen.
 *
 * Eight lines, and the whole of the interface: `dispatchWorkflow` accepts nothing
 * else, so this is the call a reviewer sees beside every new name, and it is where
 * the question "should Atomaton be able to start this?" is asked and answered.
 *
 * Trimmed and refused when empty, because an empty workflow name is a caller that
 * lost its argument rather than a workflow nobody has named — and `gh workflow run
 * ""` would report a dispatch for a run that cannot exist.
 */
export function dispatchableWorkflow(name: string): DispatchableWorkflow {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error("a workflow can only be dispatched by a name, and this one is empty");
  }
  return trimmed as DispatchableWorkflow;
}

/**
 * Put a required check on a pull request's head commit before merging.
 *
 * Imported rather than repeated: `validate-pull-request.ts` reads `checks.your_workflow`
 * through `getWorkflowName` and passes this constant as the fallback, and
 * `dispatch-targets.ts` does the same on the dispatch side. The fallback used to be
 * written out at both places with a comment saying it matched this value — which is
 * the admission that nothing checked. Rename the shipped check workflow and the tool
 * side would dispatch the new name while the validation side dispatched the old one,
 * `gh workflow run` would fail, and every agent pull request would lose its required
 * check with no agent scheduled after it.
 */
export const DEFAULT_CI_WORKFLOW = dispatchableWorkflow("atomaton-check.yml");

/** Dispatched after a successful merge. No-ops with no merge targets. */
export const DEFAULT_CD_WORKFLOW = dispatchableWorkflow("atomaton-deploy.yml");

/**
 * The reusable workflow every agent run enters through.
 *
 * Named here rather than at `dispatch.ts`'s call site so that the one name a
 * hand-off sends is a constant like the others: it is the name every workflow's
 * `workflow_run` watch is written against, and a typo in it is a chain that stops
 * with nothing to say so.
 */
export const RUNNER_WORKFLOW = dispatchableWorkflow("atomaton-runner.yml");

/**
 * The validator a pull request is handed to.
 *
 * Started by `dispatchPrValidation` for an agent's pull request, and — because the
 * validator is what starts CI and waits for it — the name `validate-pull-request.ts`
 * dispatches too, from inside the run this one starts.
 */
export const PR_VALIDATION_WORKFLOW = dispatchableWorkflow("atomaton-validate-pr.yml");

/** The update machinery, started by `!upgrade` and by the release that just landed. */
export const UPDATE_WORKFLOW = dispatchableWorkflow("atomaton-update.yml");

/**
 * The workflow that hands a person's pull request to validation.
 *
 * A plain string, not a `DispatchableWorkflow`, and deliberately: nothing dispatches
 * it. It is named here because one caller asks whether it EXISTS yet —
 * a `pull_request_target` workflow is read from the base branch, so the release
 * that adds this file cannot be handed over by it -- see `update-atomaton.ts`.
 */
export const PR_ENTRY_WORKFLOW = "atomaton-pr-entry.yml";
