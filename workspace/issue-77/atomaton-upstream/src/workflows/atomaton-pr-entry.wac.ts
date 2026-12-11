import { Workflow } from "@github-actions-workflow-ts/lib";
import type { GeneratedWorkflowTypes as GWT } from "@github-actions-workflow-ts/lib";
import type { PullRequestEvent } from "@octokit/webhooks-types";
import { SCRIPT_JOB_TIMEOUT_MINUTES, startJob, TypedOutputsStep } from "./actions/base.ts";
import { githubEvent } from "./actions/github-context.ts";
import { ATOMATON_WORKFLOW_PERMISSIONS } from "./actions/permissions.ts";
import { WORKTREE_MACHINERY, scriptCommandWithArgs } from "./actions/script-call.ts";
import { defaultBranchCheckout } from "./actions/machinery-checkout.ts";
import { SetupBunAction } from "./actions/third-party.ts";
import { ref as dispatchPrValidationRef } from "../entrypoints/machinery/dispatch-pr-validation.ts";

// Hands a PERSON's pull request to validation, which runs the checks and decides who
// works next.
//
// ## Why a workflow of its own
//
// `atomaton-check` used to listen on `pull_request` so that a person's pull request got
// a check at all: an agent's is dispatched by `create_pr`, and nothing dispatched
// anything for a person's. That trigger is gone, because a `pull_request` run takes its
// workflow file -- and every script the file calls -- from the pull request's own
// branch, so the change being judged decides how it is judged. A self-applied release
// across a rename failed on exactly that (#796): the pull request's text and the
// default branch's tool disagreed about a name.
//
// So the entry point moves one layer out, and it is the one trigger that always reads
// the DEFAULT branch's files. `pull_request_target` runs from the base branch of the
// pull request, whatever the pull request contains, and all this job does with the
// change is ask validation to look at it. Nothing from the pull request is checked out
// or executed here.
//
// ## Why validation, and not the checks directly
//
// Validation is what turns "a pull request exists" into a verdict: it starts the check
// workflow from the default branch with the head commit as its input, waits, mirrors
// the result onto the head commit where a ruleset can see it, and dispatches whoever
// the result calls for. Every entrance to an agent on a pull request goes through it
// (an agent's handoff, a person's `/<agent>` comment, the re-validation after a push),
// so this is the same path a person's command takes rather than a second one.
//
// ## What GitHub holds back, and why that is fine
//
// An agent's pull request does not arrive here: GitHub holds a `pull_request_target`
// run for a pull request its own token opened or updated, and `create_pr` /
// `commit_and_push` dispatch validation themselves. So this fires for people's pull
// requests, which is exactly the half that had no dispatch behind it.
//
// A fork's pull request DOES fire it, and the refusal is `dispatch-pr-validation.ts`'s
// -- the same three gates and the same comment on the pull request that a person's
// command meets (#344). This job holds no secret and reads nothing from the fork.

/**
 * Who a refusal is addressed to, and which pull request it is about.
 *
 * The author and the number come from the event rather than from the checkout: on
 * `pull_request_target` the checkout is the default branch, so the pull request the
 * person opened exists nowhere on disk. It is also the right reader for "this
 * repository does not validate a fork" -- they are the one who can push the branch
 * here instead.
 */
const AUTHOR = githubEvent<PullRequestEvent>((e) => e.pull_request.user.login);
const NUMBER = githubEvent<PullRequestEvent>((e) => e.pull_request.number);

const handOffStep = new TypedOutputsStep({
  name: "Hand the pull request to validation",
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    REPO: "${{ github.repository }}",
    NUMBER,
    COMMENTER: AUTHOR,
  },
  // `--asked-by-person` says the wait is worth a comment on this thread. The person
  // who opened the pull request is waiting with nothing to watch: the checks have not
  // started, and the only other thing that would have said so -- the `pull_request`
  // trigger this workflow replaced -- is gone. So the entry point is the request, and
  // validation's own "CI is running" comment is the answer, posted only when there is
  // a wait to describe (a reused pass says nothing; see `notifyCiWaiting`).
  //
  // `--ask` is deliberately NOT passed. The take-down after a verdict nobody was
  // dispatched for exists for a `/<agent>` comment, and it deletes that comment;
  // there is no comment here, so the gate that requires an ask id stays closed.
  run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, dispatchPrValidationRef, {
    repo: "\${REPO}",
    number: "\${NUMBER}",
    commenter: "\${COMMENTER}",
    "asked-by-person": "true",
  })}\n`,
});

export const atomatonPrEntry = new Workflow("atomaton-pr-entry", {
  name: "Atomaton PR Entry",
  // One hand-off per pull request at a time: a push that lands while the previous one
  // is still starting would otherwise open a second validation, and the newer commit is
  // the one worth validating. Only the hand-off is cancelled -- the validation it
  // dispatched has its own run and finishes on its own.
  concurrency: { group: "atomaton-pr-entry-${{ github.event.pull_request.number }}", "cancel-in-progress": true },
  on: {
    // The default set of pull request events, on the trigger that reads the base
    // branch's workflow file. Marking a draft ready changes no code, so the check on
    // that commit still stands and is not re-run.
    pull_request_target: { types: ["opened", "synchronize", "reopened"] },
  } as unknown as GWT.Workflow["on"],
  // The shared set, with `contents` cut to read. This job comments on the pull request
  // (the fork refusal) and dispatches a workflow run, which is `actions: write`; it
  // writes nothing to the repository. On the trigger that runs eagerly for a pull
  // request, the difference between read and write here is what a future edit could do
  // if it ever checked out the change.
  permissions: { ...ATOMATON_WORKFLOW_PERMISSIONS, contents: "read" },
}).addJobs(
  startJob(
    "hand-off",
    {
      "runs-on": "ubuntu-latest",
      "timeout-minutes": SCRIPT_JOB_TIMEOUT_MINUTES,
    },
    [
      // Explicitly the default branch, even though `pull_request_target` already checks
      // the base out: this job exists because the default branch is the only tree whose
      // scripts may run, and saying so here is what stops a later edit from making the
      // job's meaning depend on a trigger's default.
      defaultBranchCheckout("Checkout the default branch, whose machinery this is"),
      new SetupBunAction({ name: "Setup Bun" }),
      handOffStep,
    ],
  ).jobs(),
);
