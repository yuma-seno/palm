/**
 * The branch this run works on: the workspace restored and the branch resolved.
 */

import { TypedOutputsStep } from "../actions/base.ts";
import { EXPORTED_MACHINERY, scriptCommandWithArgs } from "../actions/script-call.ts";
import { ref as resolveIssueBranchRef } from "../../entrypoints/machinery/resolve-issue-branch.ts";
import { ref as resolvePrBranchRef } from "../../entrypoints/machinery/resolve-pr-branch.ts";
import { ref as restoreWorkspaceRef } from "../../entrypoints/machinery/restore-workspace.ts";
import { WORKSPACE_DIR } from "./paths.ts";

export const restoreWorkspaceStep = new TypedOutputsStep(
  {
    name: "Restore the agent's workspace",
    id: "workspace",
    shell: "bash",
    env: { GH_TOKEN: "${{ github.token }}" },
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, restoreWorkspaceRef, {
      type: "${{ inputs.type }}",
      number: "${{ inputs.number }}",
      dest: WORKSPACE_DIR,
      repo: "${{ github.repository }}",
    })}\n`,
  },
  ["root_issue", "restored"] as const,
);

export const resolveIssueBranchStep = new TypedOutputsStep(
  {
    name: "Resolve the issue's branch",
    id: "issue-branch",
    if: "inputs.type == 'issue'",
    shell: "bash",
    env: { GH_TOKEN: "${{ github.token }}" },
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, resolveIssueBranchRef, {
      repo: "${{ github.repository }}",
      issue: "${{ inputs.number }}",
    })}\n`,
  },
  ["branch", "base"] as const,
);

/**
 * The branch the pull request a `pr` run is on is already from.
 *
 * A `pr` run checks `refs/pull/N/head` out, and that is not a branch: git leaves
 * the run detached, so `git rev-parse --abbrev-ref HEAD` answers `HEAD`, and
 * `commit_and_push` built a refspec out of git's own description of that state --
 * `fatal: invalid refspec '(HEAD detached at pull/802/head)'`. This is the path
 * `atomaton-validate-pr.yml` dispatches when CI fails, so the one agent whose job
 * is to push a fix onto a red pull request was the one that could not. Observed
 * twice: #247, and the run that filed #803.
 *
 * Best-effort, exactly like the issue's own resolution: an empty output means
 * there is no branch this run may push to, it stays on the detached checkout, and
 * the tool that needs a branch says so.
 */
export const resolvePrBranchStep = new TypedOutputsStep(
  {
    name: "Resolve the pull request's head branch",
    id: "pr-branch",
    if: "inputs.type == 'pr'",
    shell: "bash",
    env: { GH_TOKEN: "${{ github.token }}" },
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, resolvePrBranchRef, {
      repo: "${{ github.repository }}",
      number: "${{ inputs.number }}",
    })}\n`,
  },
  ["branch"] as const,
);
