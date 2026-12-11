#!/usr/bin/env bun
/**
 * merge-pr.ts — merge one pull request from a workflow step, through the gate.
 *
 * The release workflow used to merge its own pull request with a bare `gh pr merge`
 * in bash. That was the third path to the merge API and the second that asked nothing
 * before it: `merge_pr` consulted the verdict and the two workflow paths did not, so
 * a change to what "may be merged" means reached one of three callers.
 *
 * This script is the thin shell between that step and `executeMerge`, the way
 * `dispatch-cd.ts` is the shell between a step and the deploy bridge. The step still
 * owns what is a step's: waiting for the required check to exist, watching it, and
 * polling for the merge commit afterwards. What it does not own is the merge.
 *
 * The actor is the machinery, because this is the release: the pull request declares a
 * version in `package.json`, which is a governed path, and merging it is the release
 * itself — see the `merge` paragraph in `.github/atomaton/config.yaml`. The exemption
 * is bounded by the pull request: the machinery merges only one it could have opened.
 *
 * A refusal is a red step, never a silent one — the release pull request then stands
 * for a person, with the reason in the log.
 *
 * Usage:
 *   merge-pr.ts --repo OWNER/REPO --number N
 */
import { parseArgs } from "node:util";
import { executeMerge } from "../../adapters/github/merge-execution.ts";
import { defineScript } from "./lib/script-ref.ts";

export interface MergePrArgs {
  /** `owner/name` of the repository — this one. */
  repo: string;
  /** The pull request to merge. */
  number: number;
}

export const ref = defineScript<MergePrArgs>(import.meta.url);

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      repo: { type: "string" },
      number: { type: "string" },
    },
  });

  const repo = (values.repo ?? process.env.GITHUB_REPOSITORY ?? "").trim();
  const number = Number((values.number ?? "").trim());
  if (!repo || !Number.isInteger(number) || number <= 0) {
    console.error("usage: merge-pr.ts --repo OWNER/REPO --number N  (or set GITHUB_REPOSITORY)");
    process.exit(2);
  }

  // The merge is made with the ambient token — the workflow's own — so it fires no
  // `push`, and the step's `dispatch-cd.ts` call is the bridge for the deploy.
  const execution = executeMerge({
    repo,
    number,
    actor: "machinery",
    throwOnFailure: (message) => {
      console.error(`::error::#${number} could not be judged for merging: ${message}`);
      process.exit(1);
    },
  });

  if (execution.stage !== "merged") {
    console.error(`::error::#${number} was not merged: ${execution.detail}`);
    process.exit(1);
  }
  console.error(`[merge-pr] merged #${number} into ${execution.refs.baseRefName}`);
}

if (import.meta.main) main();
