#!/usr/bin/env bun
/**
 * dispatch-deploy-entry.ts — turn a push into a deployment run.
 *
 * The push arrives at `atomaton-deploy-entry.yml`, which does nothing but call this:
 * it holds a read-only token, it checks the DEFAULT branch out, and it runs this one
 * merged script. That is the whole reason the entry exists. A `push` run takes its
 * workflow file -- and every script the file names -- from the pushed commit, so a
 * branch could otherwise carry a modified deployment, with `contents: write`, an OIDC
 * identity and every credential an entry names, and deploy with it (#672 in the deploy
 * workflow). The trigger cannot be moved off `push` -- a person's merge and a tag push
 * are real events, and nothing else observes them -- so the exposure is moved down to
 * a job that can reach nothing: no secrets, no write, and one script from
 * `.github/` on the default branch.
 *
 * ## What it decides, and what it only asks
 *
 * Whether any `deploy` entry wanted this push, and if so, one dispatch of the shipped
 * workflow with the ref and the push's two ends as inputs. The decision is
 * `domain/delivery/deploy-jobs.ts`'s, reused rather than restated: this asks the same
 * selector the deployment itself asks, plus `needsReachableTags` -- a branch push can
 * make a tag deployable without naming it, so "no `on_merge` entry covers this branch"
 * is not yet "nothing to do".
 *
 * Asking at all is a courtesy, not the authority. The deployment run plans for real,
 * with the rules on the branch to check and the tag containment to prove; this only
 * decides whether starting it is worth a runner. Both directions are safe, but not
 * equally costly: over-starting costs a run that plans nothing and stays green, and
 * under-starting loses a deployment silently -- so the questions are asked in the form
 * that over-starts, and a `deploy` section that cannot be read fails this job instead
 * of answering "nothing".
 *
 * ## A project with its own deployment workflow
 *
 * Dispatch nothing. `deploy.your_workflow` names a file with its own triggers, and the
 * file listening for its own push is the correct arrangement -- a dispatch beside it
 * would deploy twice for one push. Their workflow is still dispatched for the events
 * nothing observes (`dispatchCd`, `dispatchTagDeploy`).
 *
 * ## Usage
 *
 *     dispatch-deploy-entry.ts --repo OWNER/REPO
 *
 * The coordinates of the push arrive in the environment, because they are what the
 * workflow has and an argv they could be is no clearer:
 *
 *     ATOMATON_PUSH_REF            refs/heads/<branch> or refs/tags/<tag>
 *     ATOMATON_PUSH_BEFORE         the commit the push started from
 *     ATOMATON_PUSH_AFTER          the commit it delivered
 *     ATOMATON_DEFAULT_BRANCH      what an entry naming no branches means
 */
import { parseArgs } from "node:util";
import { dispatchDeployForPush } from "../../adapters/actions/dispatch-targets.ts";
import { getDeploySection, getWorkflowName } from "../../adapters/runner/config.ts";
import { needsReachableTags, resolveDeployJobs, selectDeployJobs, type DeployRequest } from "../../domain/delivery/deploy-jobs.ts";
import { defineScript } from "./lib/script-ref.ts";

export interface DispatchDeployEntryArgs {
  /** `owner/name` of the repository — this one. */
  repo: string;
}

export const ref = defineScript<DispatchDeployEntryArgs>(import.meta.url);

function log(message: string): void {
  console.error(`[dispatch-deploy-entry] ${message}`);
}

function main(): void {
  const { values } = parseArgs({ args: Bun.argv.slice(2), options: { repo: { type: "string" } } });
  const repo = (values.repo ?? process.env.GITHUB_REPOSITORY ?? "").trim();
  const pushedRef = (process.env.ATOMATON_PUSH_REF ?? "").trim();
  const before = (process.env.ATOMATON_PUSH_BEFORE ?? "").trim();
  const after = (process.env.ATOMATON_PUSH_AFTER ?? "").trim();
  const defaultBranch = (process.env.ATOMATON_DEFAULT_BRANCH ?? "").trim();
  if (!repo || !pushedRef || !defaultBranch) {
    console.error(
      "usage: dispatch-deploy-entry.ts --repo OWNER/REPO  " +
        "(with ATOMATON_PUSH_REF, ATOMATON_PUSH_BEFORE, ATOMATON_PUSH_AFTER, ATOMATON_DEFAULT_BRANCH)",
    );
    process.exit(2);
  }

  const configured = getWorkflowName("cd");
  if (configured !== null) {
    log(`deploy.your_workflow names ${configured}, which listens for its own events; nothing was dispatched`);
    return;
  }

  const { jobs, problems } = resolveDeployJobs(getDeploySection());
  if (problems.length > 0) {
    for (const problem of problems) console.error(`::error::.github/atomaton/config.yaml: ${problem}`);
    console.error("::error::`deploy` could not be read, so this push was not classified and nothing was deployed.");
    process.exit(1);
  }

  const request: DeployRequest = {
    ref: pushedRef,
    defaultBranch,
    pushed: true,
    // A push is neither a dispatch's `trigger` nor a name somebody typed: the ref and
    // the delta say everything the selector reads.
    trigger: "",
    target: "",
    reachableTags: [],
  };
  const selection = selectDeployJobs(jobs, request);
  const wanted =
    selection !== null &&
    (selection.ready.length > 0 || selection.tagCandidates.length > 0 || needsReachableTags(jobs, request));
  if (!wanted) {
    log(`no \`deploy\` entry covers ${pushedRef}; nothing was dispatched`);
    return;
  }

  if (!dispatchDeployForPush(repo, { ref: pushedRef, before, after })) {
    console.error(
      `::error::could not start the deployment for ${pushedRef}. Nothing was deployed — ` +
        "check the workflow name, then re-run this workflow for the same push.",
    );
    process.exit(1);
  }
  log(`the deployment was started for ${pushedRef}`);
}

if (import.meta.main) main();
