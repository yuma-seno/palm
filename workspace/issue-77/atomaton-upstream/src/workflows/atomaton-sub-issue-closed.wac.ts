import { Workflow } from "@github-actions-workflow-ts/lib";
import type { IssuesClosedEvent } from "@octokit/webhooks-types";
import { DefinedJob, JobCondition, SCRIPT_JOB_TIMEOUT_MINUTES, startJob, TypedOutputsStep } from "./actions/base.ts";
import { githubEvent, githubEventRaw } from "./actions/github-context.ts";
import { ATOMATON_WORKFLOW_PERMISSIONS } from "./actions/permissions.ts";
import { WORKTREE_MACHINERY, scriptCommand, scriptCommandWithArgs } from "./actions/script-call.ts";
import { defaultBranchCheckout } from "./actions/machinery-checkout.ts";
import { SetupBunAction } from "./actions/third-party.ts";
import { ref as dispatchIfSiblingsDoneRef } from "../entrypoints/machinery/dispatch-if-siblings-done.ts";
import { ref as checkSubIssueClosureRef } from "../entrypoints/machinery/check-sub-issue-closure.ts";
import { ref as pruneAtomaDataRef } from "../entrypoints/machinery/prune-atomaton-data.ts";
import { ref as stopOnCloseRef } from "../entrypoints/machinery/stop-on-close.ts";
import { ref as manageTurnLabelsRef } from "../entrypoints/machinery/manage-turn-labels.ts";

// FALLBACK for manually closed sub-issues.
// Primary aggregation happens in atomaton-pr-closed.wac.ts (pull_request_target).
// This handles the case where a human closes a sub-issue manually.
//
// Job graph:
//   check --> aggregate
//   prune            (independent; every closed issue, not only sub-issues)
//   stop-run         (independent; a person closing an issue an agent is working on)
//   strip-turn-labels (independent; every closed issue -- a closed node carries
//                     neither turn label, #352)
//
// `stop-run` rides on this event for the same reason `prune` does: closing is the
// moment the question becomes askable, so the trigger and the condition are one thing.
// It is not about sub-issues either, and depends on nothing above it.

// Pruning rides on this event rather than on a schedule, because closing an issue is
// the moment its stored session becomes dead -- so the trigger and the condition are
// the same thing, and a cron would only be a worse approximation of it that also has
// to exist as a workflow of its own. Anything a run misses is picked up the next time
// any issue closes, which is why this needs no catch-up pass.
//
// It does not depend on `check`: that job answers a question about sub-issues, and a
// root issue's session is just as dead.
const pruneStep = new TypedOutputsStep(
  {
    name: "Prune stored data for issues that are over",
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      GITHUB_REPOSITORY: "${{ github.repository }}",
    },
    run: `${scriptCommand(WORKTREE_MACHINERY, pruneAtomaDataRef)}\n`,
  },
  [] as const,
);

/**
 * A person closed an issue an agent is working on, so the run is asked to stop.
 *
 * Gated on the closer being a person. An agent closing the issue it is working on is
 * a normal path -- `domain/machinery/atomaton-data-pruning.ts` is built around it -- and
 * stopping that run would cut it off in the middle of finishing. The script checks
 * the in-progress label and does nothing when no run holds it, so this job is cheap
 * on the ordinary close.
 */
const stopOnCloseStep = new TypedOutputsStep(
  {
    name: "Stop the run this close did not stop",
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      GITHUB_REPOSITORY: "${{ github.repository }}",
      NUMBER: githubEvent<IssuesClosedEvent>((e) => e.issue.number),
      CLOSER: githubEvent<IssuesClosedEvent>((e) => e.sender.login),
      CLOSER_TYPE: githubEvent<IssuesClosedEvent>((e) => e.sender.type),
    },
    run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, stopOnCloseRef, {
      number: "\${NUMBER}",
      closer: "\${CLOSER}",
      "closer-type": "\${CLOSER_TYPE}",
    })}
`,
  },
  [] as const,
);

const checkStep = new TypedOutputsStep(
  {
    name: "Check sub-issue closure (native parent link)",
    id: "check",
    shell: "bash",
    env: {
      CLOSED_NUM: githubEvent<IssuesClosedEvent>((e) => e.issue.number),
      GH_TOKEN: "${{ github.token }}",
      OWNER: "${{ github.repository_owner }}",
      REPO: githubEvent<IssuesClosedEvent>((e) => e.repository.name),
    },
    run: `${scriptCommand(WORKTREE_MACHINERY, checkSubIssueClosureRef)}\n`,
  },
  ["is_sub_issue", "parent_number"] as const,
);

/**
 * A closed issue carries neither turn label (#352).
 *
 * Independent of `check`, and riding this event for the same reason `prune` does:
 * closing is the moment the question becomes askable. Only a person's close
 * reaches this workflow — GITHUB_TOKEN's own actions raise no event cascade, so an
 * agent closing the issue it is finishing is the runner's end-of-run strip and the
 * write-point guard in `lib/turn-labels.ts` instead — and the label a turn left on
 * it, the `waiting-for-person` of a turn the person held when they decided to
 * close, comes off here rather than riding on the close.
 */
const stripTurnLabelsStep = new TypedOutputsStep(
  {
    name: "Take the turn labels off the closed issue",
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      NUMBER: githubEvent<IssuesClosedEvent>((e) => e.issue.number),
    },
    run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, manageTurnLabelsRef, { phase: "closed", number: "\${NUMBER}" })}
`,
  },
  [] as const,
);

export const atomatonSubIssueClosed = new Workflow("atomaton-sub-issue-closed", {
  name: "Atomaton Sub-Issue Closed",
  on: {
    issues: { types: ["closed"] },
  },
  permissions: ATOMATON_WORKFLOW_PERMISSIONS,
}).addJobs(
  startJob(
    "check",
    {
      "runs-on": "ubuntu-latest",
      "timeout-minutes": SCRIPT_JOB_TIMEOUT_MINUTES,
      // No trust guard here, and none is needed. This workflow fires on
      // `issues: closed`, and GitHub starts no run for an event its own token
      // raised -- so an agent closing a sub-issue (GITHUB_TOKEN) never reaches
      // it, and the only closes that do are a person's. A person can close a
      // sub-issue only as its author or with triage rights, and the author is
      // `github-actions[bot]`, so whoever gets here is a repository member.
      //
      // It used to guard on `issue.author_association`, which is the SUB-ISSUE's
      // author -- always the bot, always `NONE` -- so the condition was false for
      // every close and this job never ran. The parent was never re-invoked. The
      // guard was copied from `atomaton-entry.wac.ts`, where the issue's author IS
      // the person acting; here the actor is the closer, not the author.
      outputs: {
        is_sub_issue: checkStep.outputs.is_sub_issue,
        parent_number: checkStep.outputs.parent_number,
      },
    },
    [defaultBranchCheckout("Checkout the default branch, whose machinery this is"), new SetupBunAction({ name: "Setup Bun" }), checkStep],
  )
    .then(
      (checkJob) =>
        new DefinedJob(
          "aggregate",
          {
            "runs-on": "ubuntu-latest",
            "timeout-minutes": SCRIPT_JOB_TIMEOUT_MINUTES,
            if: JobCondition.is(checkJob.rawOutputs.is_sub_issue, "true"),
            needs: [checkJob],
          },
          [
            defaultBranchCheckout("Checkout the default branch, whose machinery this is"),
            new SetupBunAction({ name: "Setup Bun" }),
            new TypedOutputsStep({
              name: "Check siblings and re-trigger atomaton",
              shell: "bash",
              env: {
                GH_TOKEN: "${{ github.token }}",
                OWNER: "${{ github.repository_owner }}",
                REPO: githubEvent<IssuesClosedEvent>((e) => e.repository.name),
                PARENT: checkJob.outputs.parent_number,
                CLOSED_NUM: githubEvent<IssuesClosedEvent>((e) => e.issue.number),
              },
              run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, dispatchIfSiblingsDoneRef, { repo: "\${OWNER}/\${REPO}", parent: "\${PARENT}", "closed-num": "\${CLOSED_NUM}" })}
`,
            }),
          ],
        ),
    )
    .jobs()
    .concat([
      new DefinedJob(
        "stop-run",
        {
          "runs-on": "ubuntu-latest",
          "timeout-minutes": SCRIPT_JOB_TIMEOUT_MINUTES,
          if: JobCondition.isNot(githubEventRaw<IssuesClosedEvent>((e) => e.sender.type), "Bot"),
        },
        [defaultBranchCheckout("Checkout the default branch, whose machinery this is"), new SetupBunAction({ name: "Setup Bun" }), stopOnCloseStep],
      ),
      new DefinedJob(
        "strip-turn-labels",
        {
          "runs-on": "ubuntu-latest",
          "timeout-minutes": SCRIPT_JOB_TIMEOUT_MINUTES,
        },
        [defaultBranchCheckout("Checkout the default branch, whose machinery this is"), new SetupBunAction({ name: "Setup Bun" }), stripTurnLabelsStep],
      ),
      new DefinedJob("prune", { "runs-on": "ubuntu-latest", "timeout-minutes": SCRIPT_JOB_TIMEOUT_MINUTES }, [
        defaultBranchCheckout("Checkout the default branch, whose machinery this is"),
        new SetupBunAction({ name: "Setup Bun" }),
        pruneStep,
      ]),
    ]),
);
