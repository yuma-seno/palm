#!/usr/bin/env bun
/**
 * wait-for-required-check.ts — the CLI `release.yml`'s merge step is to run before
 * merging its own pull request.
 *
 * The wait itself is `lib/wait-for-required-check.ts`, which `update-atomaton.ts`
 * calls too. This script is the thin shell between a workflow step and that function,
 * the way `dispatch-cd.ts` is for the merge bridge: nothing here decides anything the
 * function does not, and the only thing this adds is the exit status the shell needs.
 *
 * `release.yml`'s merge step runs this script: the workflow edit needed a
 * credential allowed to write `.github/workflows/`, which no agent run has, so it
 * landed as a person's change on top of #866.
 *
 * A timeout is an `::error` and a failed step rather than a warning: the release does
 * not merge itself if its required check never registered, and the person reading the
 * run needs the sentence that says so and where to look.
 *
 * Usage:
 *   wait-for-required-check.ts --repo OWNER/REPO --pr NUMBER
 */
import { parseArgs } from "node:util";
import { CHECK_JOB_NAME } from "../../domain/delivery/required-check.ts";
import { waitForRequiredCheck } from "./lib/wait-for-required-check.ts";
import { defineScript } from "./lib/script-ref.ts";

export interface WaitForRequiredCheckArgs {
  /** `owner/name` of the repository — this one. */
  repo: string;
  /** The pull request whose required check must register. */
  pr: string;
}

export const ref = defineScript<WaitForRequiredCheckArgs>(import.meta.url);

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      repo: { type: "string" },
      pr: { type: "string" },
    },
  });

  const repo = (values.repo ?? process.env.GITHUB_REPOSITORY ?? "").trim();
  const pr = Number((values.pr ?? "").trim());
  if (!repo || !Number.isInteger(pr) || pr <= 0) {
    console.error("usage: wait-for-required-check.ts --repo OWNER/REPO --pr NUMBER  (or set GITHUB_REPOSITORY)");
    process.exit(2);
  }

  const wait = waitForRequiredCheck(repo, pr);
  if (!wait.found) {
    console.error(
      `::error::the required check never registered on #${pr} in fifteen minutes. ` +
        "Read the check workflow's run; once it has run, merge by hand and re-run this job.",
    );
    process.exit(1);
  }
  console.error(`[wait-for-required-check] ${CHECK_JOB_NAME} is registered on #${pr} (${wait.polls} poll(s))`);
}

if (import.meta.main) main();
