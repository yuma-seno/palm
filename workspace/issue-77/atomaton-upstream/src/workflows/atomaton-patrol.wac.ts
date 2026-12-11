import { Workflow } from "@github-actions-workflow-ts/lib";
import { startJob, SCRIPT_JOB_TIMEOUT_MINUTES, TypedOutputsStep } from "./actions/base.ts";
import { WORKTREE_MACHINERY, scriptCommandWithArgs } from "./actions/script-call.ts";
import { defaultBranchCheckout } from "./actions/machinery-checkout.ts";
import { SetupBunAction } from "./actions/third-party.ts";
import { ref as patrolTurnsRef } from "../entrypoints/machinery/patrol-turns.ts";

// The half-hourly look for a turn nobody is taking up.
//
// ## Why the machinery has to look at all
//
// Every other workflow here answers an event. The state this one is for has no event:
// an agent was asked for, the dispatch that was to start it did not take, and nothing
// will ever look again — so the thread keeps saying "a run is coming" and none is. The
// pass reads the open nodes' threads and asks the question the dispatch hold already
// asks (`domain/work/stale-lock.ts`), and when the answer is "nothing can still take
// this up" it dispatches again. `patrol-turns.ts` is the whole of the reasoning; this
// file is the schedule and the permission to act on it.
//
// ## Half an hour, and what it costs
//
// The interval is not the grace. A request has to be `ASK_RUN_GRACE_MINUTES` old before
// any pass will act on it, because a pull request's command waits through a validation
// whose run the listing cannot attribute to the node — so the pass that finally acts is
// the first one after that grace, not the next one after the dispatch failed.
//
// A pass reads one thread per open node and lists runs only for the few that look
// stranded, so the cost is one API call per open node per half hour, in a job that
// starts nothing unless it found something.
//
// ## One pass at a time
//
// Two passes interleaving would each read a thread the other is about to act on and
// dispatch twice for one stranded ask. The marker a dispatch posts makes the second
// refusal likely rather than certain — and "likely" is not what a guard is for. No
// cancellation either: a pass that is already starting runs should finish the sweep.
//
// ## The disable switch is `patrol.mode`
//
// Not deleting this workflow: the file is Atomaton's tree and every release replaces it,
// so a project that wants the pass off sets `patrol.mode: off` in config.yaml and the
// script returns before it lists anything.
export const atomatonPatrol = new Workflow("atomaton-patrol", {
  name: "Atomaton Patrol",
  on: {
    schedule: [{ cron: "*/30 * * * *" }],
    workflow_dispatch: {},
  },
  // Narrower than ATOMATON_WORKFLOW_PERMISSIONS -- no `contents: write` -- because the
  // pass reads a tree and writes nothing to it. The five keys are what it reaches:
  // `contents: read` for the checkout it runs from; `issues: write` for the comments and
  // the turn labels on an issue; `actions: write` for the dispatch; `pull-requests: write`
  // for the same two labels on a pull request -- a pull request's labels are not
  // `issues: write`, which is what refused this workflow's hand-over until #1154 -- and
  // for the escalation's own hand-over, which runs the same `ensureMergeableAtHandoff` a
  // run's own hand-off does: it reads the pull request, its base branch's rules and its
  // head's check runs to repair the #632 merge (a pull request handed to a person with a
  // required check missing from its head), and without that read the repair degrades to a
  // warning on exactly the state it exists for.
  permissions: {
    contents: "read",
    issues: "write",
    actions: "write",
    "pull-requests": "write",
    checks: "read",
  },
  concurrency: { group: "atomaton-patrol", "cancel-in-progress": false },
}).addJobs(
  startJob(
    "patrol",
    {
      "runs-on": "ubuntu-latest",
      // The shared script budget. A pass is one listing plus one thread read per open
      // node, and a dispatch for the few that need one — minutes, not the shape of a
      // job that waits for anything. A killed pass is safe by construction: every node
      // it acted on carries the record of what it did.
      "timeout-minutes": SCRIPT_JOB_TIMEOUT_MINUTES,
    },
    [
      defaultBranchCheckout("Checkout the default branch, the tree the patrol reads"),
      new SetupBunAction({ name: "Setup Bun" }),
      new TypedOutputsStep({
        name: "Look for a turn nobody is taking up",
        shell: "bash",
        env: {
          GH_TOKEN: "${{ github.token }}",
          REPO: "${{ github.repository }}",
        },
        run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, patrolTurnsRef, { repo: "\${REPO}" })}\n`,
      }),
    ],
  ).jobs(),
);
