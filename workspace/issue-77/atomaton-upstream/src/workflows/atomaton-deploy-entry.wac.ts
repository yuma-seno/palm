import { Workflow } from "@github-actions-workflow-ts/lib";
import type { GeneratedWorkflowTypes as GWT } from "@github-actions-workflow-ts/lib";
import { SCRIPT_JOB_TIMEOUT_MINUTES, startJob, TypedOutputsStep } from "./actions/base.ts";
import { WORKTREE_MACHINERY, scriptCommandWithArgs, scriptFile } from "./actions/script-call.ts";
import { defaultBranchCheckout } from "./actions/machinery-checkout.ts";
import { SetupBunAction } from "./actions/third-party.ts";
import { ref as dispatchDeployEntryRef } from "../entrypoints/machinery/dispatch-deploy-entry.ts";

// Turns a push into the deployment it wanted, from the default branch.
//
// ## Why a workflow of its own
//
// `atomaton-deploy` used to listen on `push` itself, and a `push` run takes its
// workflow file -- and every script the file names -- from the pushed commit. So a
// branch could carry a modified deployment and deploy with it: the deploy job holds
// `contents: write`, an OIDC identity and every credential an entry named, and the
// pushed copy decided what it ran. That is the rule #672 forbids: what executes is
// the default branch's, and the tree being deployed is data.
//
// The trigger has to be `push` all the same. A person's merge and a tag push are real
// events and nothing else in the system observes them -- there is no `pull_request`
// event for a direct push, and `github.event.repository.default_branch` is not
// something `on:` can branch on. So the exposure is moved instead of the trigger: this
// job can reach nothing worth taking. It holds a read-only token and `actions: write`
// only, it checks the DEFAULT branch out, it reads no event payload beyond the
// coordinates every push carries, and the single script it runs comes from the default
// branch's machinery. A doctored copy of this file can start workflows that then run
// their own default-branch definitions, and can read this repository; it cannot write
// it, cannot reach a secret, and cannot run a project's deployment commands.
//
// ## What it does not decide
//
// Whether a `push` deploys anything. `dispatch-deploy-entry.ts` reads `deploy` from the
// default branch, asks the same selector the deployment asks, and starts
// `atomaton-deploy.yml` at the default branch with the ref and the push's two ends as
// inputs -- or starts nothing, and is green. A push nobody deploys is an ordinary event
// here, not a red run.
//
// ## Why the checkout names the default branch
//
// Because that is the whole point, and naming it is what makes the point survive an
// edit: a `push` trigger checks out the pushed commit by default, so a checkout that
// merely did not say `ref:` would look identical here and be the opposite thing. This
// job exists because the default branch is the only tree whose scripts may run.
//
// ## The one push that finds no script
//
// The update pull request that puts this file on the default branch is itself pushed,
// and a push runs the pushed commit's copy of every workflow file -- so that push starts
// this job out of a branch that has the workflow and not yet the script it names, because
// the script arrives with the same pull request. The checkout is the default branch, which
// does not have it either until that pull request merges.
//
// It warns and exits green, as the deploy's plan step does for the same reason. Being red
// there would not mean "a deployment failed": it would mean `gh pr checks` on the update
// pull request sees a failed check, and `update-atomaton.ts` reads any failed check as
// "do not merge" -- so the release that ships this would leave `.github/` on the previous
// one, waiting for a person, which is exactly what it did when this path was missing.

const handOffStep = new TypedOutputsStep({
  name: "Start the deployment this push wanted",
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    ATOMATON_REPO: "${{ github.repository }}",
    // The coordinates of the push, which is all this job reads from the event. The
    // script does not look at the tree at all: what deploys is decided from the
    // default branch's `deploy`, and the pushed commit is only ever a value in a
    // dispatch's input.
    ATOMATON_PUSH_REF: "${{ github.ref }}",
    ATOMATON_PUSH_BEFORE: "${{ github.event.before }}",
    ATOMATON_PUSH_AFTER: "${{ github.event.after }}",
    // What an entry naming no branches means. Passed rather than derived in the script,
    // because the push payload is the only place it exists.
    ATOMATON_DEFAULT_BRANCH: "${{ github.event.repository.default_branch }}",
  },
  // The guard first, and for the reason `atomaton-deploy.wac.ts` states at its own plan
  // step: one push during one upgrade finds a workflow newer than the machinery it was
  // meant to run. Nothing is dispatched, which is the same answer as "no entry wanted
  // this push" -- and the warning is what keeps the two apart afterwards.
  run: [
    `SCRIPT=${scriptFile(WORKTREE_MACHINERY, dispatchDeployEntryRef)}`,
    'if [ ! -f "$SCRIPT" ]; then',
    '  echo "::warning::$SCRIPT is not on the default branch yet, so nothing was dispatched and nothing was deployed. This is expected once, on the upgrade that adds it."',
    "  exit 0",
    "fi",
    scriptCommandWithArgs(WORKTREE_MACHINERY, dispatchDeployEntryRef, { repo: "${ATOMATON_REPO}" }),
    "",
  ].join("\n"),
});

export const atomatonDeployEntry = new Workflow("atomaton-deploy-entry", {
  name: "Atomaton Deploy Entry",
  // One hand-off per ref at a time. Deployments queue rather than cancel, so a push
  // that lands mid-dispatch must not cancel the one before it -- it waits, and the
  // deployment it starts is the later commit's.
  concurrency: { group: "atomaton-deploy-entry-${{ github.ref }}", "cancel-in-progress": false },
  on: {
    // Every tag and every branch, filtered by `deploy` inside the script.
    //
    // `**`, not `*`: GitHub's `*` does not cross `/`, so a validated `tags:
    // ["release/*"]` entry would never have started a run at all, and `branches:
    // ["feature/*"]` would not either. `**` matches the separator too.
    push: { tags: ["**"], branches: ["**"] },
  } as unknown as GWT.Workflow["on"],
  // Two permissions and nothing else, which is the point of this file: every key left
  // out is one a pushed copy of it cannot reach. `actions: write` starts the
  // deployment; `contents: read` is the checkout that brings the script.
  permissions: { contents: "read", actions: "write" },
}).addJobs(
  startJob(
    "hand-off",
    {
      "runs-on": "ubuntu-latest",
      "timeout-minutes": SCRIPT_JOB_TIMEOUT_MINUTES,
    },
    [
      defaultBranchCheckout("Checkout the default branch, whose machinery this is"),
      new SetupBunAction({ name: "Setup Bun" }),
      handOffStep,
    ],
  ).jobs(),
);
