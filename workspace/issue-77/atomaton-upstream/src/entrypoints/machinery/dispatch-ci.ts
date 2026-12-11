#!/usr/bin/env bun
/**
 * dispatch-ci.ts — start the repository's check workflow for a pull request head.
 *
 * A pull request opened with `GITHUB_TOKEN` fires no `pull_request` event, so no
 * run of the check workflow exists for it. This is the same hole
 * `adapters/actions/dispatch-targets.ts` states once — GitHub starts no workflow
 * run for an event its own token triggered — and the bridge there (`dispatchCi`)
 * is what closes it. This script is the thin shell between a workflow's step and
 * that bridge, the way `dispatch-update.ts` is for `!upgrade`: the arguments come
 * from the caller, the decision is the bridge's.
 *
 * ## What it does not do
 *
 * Register a required status check. A check run derived from a `workflow_dispatch`
 * run is reported on the commit but does not count toward a required status check;
 * only one written through the Checks API does (see `validate-pull-request.ts`).
 * So a pull request whose required context has to appear goes through
 * `dispatch-pr-validation.ts`, which starts CI and writes that check run. Reaching
 * for this one left the release pull request waiting for a context nothing would
 * register.
 *
 * Usage:
 *   dispatch-ci.ts --repo OWNER/REPO --pr-head SHA --branch BRANCH
 *
 * The head commit is what the checks are started for. The branch belongs to a project's
 * OWN check workflow (`checks.your_workflow`), whose two documented shapes it chooses
 * between; for the shipped workflow it is not used at all -- that one is started at the
 * default branch with the head as an input, or not started at all. See `ciDispatchArgs`,
 * which owns that decision and answers with the reason when there is no form to use.
 */
import { parseArgs } from "node:util";
import { dispatchCi } from "../../adapters/actions/dispatch-targets.ts";
import { defineScript } from "./lib/script-ref.ts";

export interface DispatchCiArgs {
  /** `owner/name` of the repository — this one. */
  repo: string;
  /** The pull request's head commit, which is the tree the checks run against. */
  "pr-head": string;
  /**
   * The branch that commit is the head of. Used only for a project's own check workflow
   * (`checks.your_workflow`): where their file declares no `pr_head` it is started AT
   * this branch, which is the documented second shape for their workflow. The shipped
   * one is never started here.
   */
  branch: string;
}

export const ref = defineScript<DispatchCiArgs>(import.meta.url);

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      repo: { type: "string" },
      "pr-head": { type: "string" },
      branch: { type: "string" },
    },
  });

  const repo = (values.repo ?? process.env.GITHUB_REPOSITORY ?? "").trim();
  const prHead = (values["pr-head"] ?? "").trim();
  const branch = (values.branch ?? "").trim();
  if (!repo || !prHead || !branch) {
    console.error(
      "usage: dispatch-ci.ts --repo OWNER/REPO --pr-head SHA --branch BRANCH  (or set GITHUB_REPOSITORY)",
    );
    process.exit(2);
  }

  const sent = dispatchCi(repo, prHead, branch);
  if (!sent) {
    console.error(
      `::error::could not dispatch the check workflow for ${prHead}. Nothing was started — ` +
        "the reason is in the log above, and it is one of a failed read or a workflow that " +
        "cannot be started in any form.",
    );
    process.exit(1);
  }
  console.error(`[dispatch-ci] the check workflow was started for ${prHead}`);
}

if (import.meta.main) main();
