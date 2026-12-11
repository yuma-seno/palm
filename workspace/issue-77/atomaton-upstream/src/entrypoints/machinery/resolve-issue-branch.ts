#!/usr/bin/env bun
/**
 * resolve-issue-branch.ts — says which branch a run should check out, if any, and
 * which branch it starts from when there is none to resume.
 *
 * Branches are created when work is committed, not when a run starts. Most runs
 * never commit: a run that reports a CI failure, confirms a merge, or closes an
 * issue produces no code. Creating a branch for those left one behind per run,
 * and the repository had accumulated 72 of them.
 *
 * Deciding by what a run does rather than by which agent it is matters. Agents
 * are the adopter's to edit, rename and add to, so nothing here may key off an
 * agent's name — a branch appears when something is committed, whoever committed
 * it.
 *
 * Usage:
 *   resolve-issue-branch.ts --repo owner/name --issue 12
 *
 * Writes `branch=<name-or-empty>` and `base=<base-branch-or-empty>` to
 * $GITHUB_OUTPUT. An empty `branch` means there is nothing to resume, and `base` is
 * what the run checks out instead — read here, through `getBaseBranch`, so the step
 * that does the checkout holds no config path of its own.
 */
import { parseArgs } from "node:util";
import { collectIssueBranches, resumableBranch } from "../../adapters/github/issue-branches.ts";
import { getBaseBranch } from "../../adapters/runner/config.ts";

import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";

export interface ResolveIssueBranchArgs {
  repo: string;
  issue: string;
}

export const ref = defineScript<ResolveIssueBranchArgs>(import.meta.url);

function log(message: string): void {
  console.error(`[atomaton-issue-branch] ${message}`);
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: { repo: { type: "string" }, issue: { type: "string" } },
  });

  const repo = (values.repo ?? "").trim();
  const issue = Number(values.issue);

  // Never fails the run. A run that cannot resolve its branch should start on the
  // base and let `commit_and_push` sort it out, not stop before the agent has
  // said anything.
  let branch = "";
  if (repo && Number.isInteger(issue) && issue > 0) {
    // An unread list is safely "start from the base branch" HERE, and only here:
    // resuming nothing costs a run its previous work tree, while creating a branch
    // blind risks an existing one. `collectIssueBranches` says which answer it is
    // giving so the two callers can differ.
    const listed = collectIssueBranches(repo, issue);
    if (listed.known) branch = resumableBranch(listed.branches);
    else log(`${listed.why}; staying on the base branch`);
  } else {
    log("missing --repo or --issue; staying on the base branch");
  }

  log(branch ? `resuming ${branch}` : "no branch to resume; starting from the base branch");
  writeStepOutput({ branch, base: branch === "" ? getBaseBranch() : "" });
}

if (import.meta.main) main();
