#!/usr/bin/env bun
/**
 * update-atomaton.ts — take a newer template release onto this tree.
 *
 * This is the other face of the machinery the notice serves. The notice (see
 * `notify-new-release.ts`) computes a plan and renders it read-only; this script
 * runs the same plan for real, on the checkout the workflow ran it in:
 *
 *     a pull request a person closed on the branch? → stop: the version is declined
 *     plan → apply to the tree → branch → commit → read the remote head
 *        → absent:         push → pull request
 *        → the same tree:  stand down (the other run for this release got there)
 *        → a different one: stand down, and say why in the thread that asked
 *        → no conflict: wait for the checks, merge, close the notice
 *        → conflicts:   stop at the pull request, report where and why
 *
 * ## Why the push reads the branch's remote head first
 *
 * One release can be noticed twice: the release workflow applies it inline, and the
 * notice for a new release dispatches the same update for the same tag. Both runs
 * compute the same plan from the same base, so both commit the same TREE under
 * different commits — and the push below is a `--force`, which for the second run
 * means replacing the first's commit for no change at all, and replacing whatever a
 * resolver has committed onto that branch with it. So the remote head is read before
 * the push. A tree identical to this run's own is the same plan already applied: the
 * run stands down without pushing and carries on to the pull request, whose checks
 * and merge still apply. A tree that differs is content this run did not produce:
 * the branch is not this run's to rewrite, and nothing upstream is touched. The run
 * says so where a person will see it — the thread that asked, or the notice when
 * nobody did — because this is the one stop that leaves no pull request behind, and
 * a WARN in an Actions log is not something the next person reads (#1202).
 *
 * Finishing that branch is a person's job, and the comment says what it amounts to.
 * It used to say "delete the branch and run the update again", which stopped being a
 * retry once a close without a merge became the way a version is declined (#1227):
 * deleting the branch of an open pull request closes it, and the next run reads that
 * close as the decision rather than as a failure to start.
 *
 * Nothing here decides policy. Whether a path is take/add/delete/merge is the
 * plan's answer (`domain/machinery/update-plan.ts`); whether a merge collides is
 * `git merge-file`'s measured answer (`lib/update-apply.ts`). A collision is not a
 * failure of the run: stopping at a pull request IS the design, and the run exits
 * green after reporting it. What is a failure is being unable to run at all — no
 * token, no manifest, no readable release — which exits red with the reason.
 *
 * ## Why the token, and why it is not the workflow's own
 *
 * The branch this pushes must run the repository's checks, and a push made with
 * the workflow's own `GITHUB_TOKEN` deliberately triggers none. The merge those
 * checks gate would then be merging unverified content. So the workflow that runs
 * this carries `ATOMATON_UPDATE_TOKEN`, a personal access token with `repo` and
 * `workflow` scope, the second because the release ships workflows and GitHub
 * refuses a push that updates one without it. A run without the token fails
 * loudly and does nothing — a person who pressed the button is standing there, and
 * silence is not an answer.
 *
 * ## Why the stop is a pull request, and why the token does the writing
 *
 * A pull request is the one place this repository already has everything a
 * resolution needs: visible diffs, checks that refuse broken content, and an agent
 * loop a person can address with a comment. The pull request is opened, and when
 * the plan is clean merged, as the update token -- an identity that starts runs.
 * A pull request opened with the workflow's own token fires no `pull_request_target`
 * event, so nothing would hand it to the validator and its required check would
 * never start; a merge made with it fires no `push`, so `deploy.on_merge` would
 * never run. The token is what makes this the same shape as a person pressing the
 * buttons: checks run on the pull request, and the merge's push starts the deploy.
 *
 * ## The one release whose pull request nothing hands over
 *
 * `pull_request_target` runs the workflow file the BASE branch holds, so the release
 * that ADDS `atomaton-pr-entry.yml` is applied by a default branch that does not have
 * it yet -- and the same pull request removes `atomaton-check.yml`'s `pull_request`
 * trigger, which is the other half of what used to start the check. A `pull_request`
 * run reads its workflow file from the pull request's own merge commit, so from that
 * commit's point of view neither trigger exists and no run is created either way.
 *
 * The check the ruleset requires would then never register, and the wait below would
 * time out with the pull request standing and `apply-to-self` green. So in that one
 * window this script starts the validation itself, which is the dispatch `release.yml`
 * makes for its own pull request. The condition is the absence of the entry workflow
 * on the default branch rather than a version number: once that file is there, it
 * hands every update pull request over, and a second start would validate one commit
 * twice.
 *
 * The plan being clean is the plan's claim; the checks are what makes it true.
 * The script waits for the required check to exist and pass before merging, and
 * a red change stays unmerged.
 *
 * Usage:
 *   update-atomaton.ts --repo OWNER/REPO [--source N] [--tag vX.Y.Z]
 */
import { parseArgs } from "node:util";
import { gh, ghRead, ghAs } from "../../adapters/github/gh.ts";
import { updateTokenFromEnv, type UpdateToken } from "../../adapters/github/update-token.ts";
import { executeMerge, type MergeExecution } from "../../adapters/github/merge-execution.ts";
import { commentOnDetailed } from "../../adapters/github/comments.ts";
import { commentBodies } from "../../adapters/github/thread.ts";
import { LLM_CONTEXT_TAG, withLLMContext } from "../../adapters/github/tags.ts";
import { machineryPath } from "../../adapters/runner/machinery.ts";
import { leftoversOf, planUpdate, verdictSentence, type UpdatePlan } from "../../domain/machinery/update-plan.ts";
import { defineScript } from "./lib/script-ref.ts";
import { prOnHead } from "./lib/open-pull-request.ts";
import { reportDeclinedUpdate } from "./lib/declined-update.ts";
import { dispatchPrValidation, dispatchUpdateConflictAgent } from "../../adapters/actions/dispatch-targets.ts";
import { PR_ENTRY_WORKFLOW } from "../../domain/delivery/shipped-workflows.ts";
import { tryGetUpdateConflictPolicy } from "../../adapters/runner/config.ts";
import { updateBranchFor } from "./lib/update-branch.ts";
import { findOpenNotice, NOTICE_MARKER } from "./lib/notice-issue.ts";
import { applyPlan } from "./lib/update-apply.ts";
import { waitForRequiredCheck } from "./lib/wait-for-required-check.ts";
import {
  UPSTREAM_REPOSITORY,
  latestReleaseTag,
  readLocalManifest,
  readTreeFiles,
  releaseFiles,
  treePaths,
} from "./lib/release-files.ts";

export interface UpdateAtomatonArgs {
  /** `owner/name` of the repository being updated — the adopted tree's own. */
  repo: string;
  /**
   * The thread to answer in: the issue a `!upgrade` came from, or the notice. As
   * the workflow passes it, an empty string means nobody asked — which is what
   * starting from the Actions tab looks like.
   */
  source?: number | string;
  /** A specific release to take, instead of the newest one upstream has. */
  tag?: string;
}

export const ref = defineScript<UpdateAtomatonArgs>(import.meta.url);

/**
 * Who the machinery says this commit is from.
 *
 * A plain `atomaton[bot]` identity, not a person's: a tree that later wants to
 * audit what the machinery touched finds it by author, and the machinery must not
 * borrow whoever happened to be running the workflow.
 */
const COMMIT_NAME = "atomaton[bot]";
const COMMIT_EMAIL = "atomaton[bot]@users.noreply.github.com";

/**
 * The branch every update lands on, named for the release it takes.
 *
 * Defined in `lib/update-branch.ts` because the notice reads the same name: a head
 * branch written twice is one that drifts once, and the drift is silent.
 */
export { updateBranchFor };

/** The pull request's title. */
export function updateTitle(tag: string): string {
  return `Take Atomaton ${tag} onto this tree`;
}

/** Everything the pull request's body is rendered from. */
export interface UpdateReport {
  readonly plan: UpdatePlan;
  /** Paths whose merge collided, as `applyPlan` measured them. */
  readonly conflicts: readonly string[];
  /** Paths whose merge resolved with no conflict. */
  readonly merged: readonly string[];
  /** Paths the target no longer ships — reported, never acted on. */
  readonly leftovers: readonly string[];
}

/** How many of a list a report renders before it counts the rest. */
const MAX_LISTED = 15;

/**
 * What the body says about who resolves the conflicts, given what is known at the moment
 * it is written (#1055).
 *
 * `undefined` is "the dispatch has not answered yet" — which is when the body is first
 * written, because it is an argument of the call that OPENS the pull request. So the
 * first wording is an intention, never a result: the body used to say the agent "is
 * started on it" before anything was started, and a refused dispatch left that promise
 * standing on a pull request whose reader saw no run. Once the dispatch has answered, the
 * body is written again with the answer (`main`), so the pull request itself says whether
 * the resolver is coming.
 */
function conflictParagraph(conflictAgent: string, resolution?: ConflictResolution | null): string {
  const head =
    "This pull request does not merge on its own: the conflicted files above carry markers naming both sides.";
  const workflowFiles =
    "One kind is not the agent's: a path under `.github/workflows/` cannot be written with its token, so " +
    "those markers are left for a person, and a pull request carrying both kinds is handled the same way.";
  if (conflictAgent === "") {
    return `${head} Comment on this pull request and ask an agent to resolve them — the checks will run on the resolved tree, and only then can this merge.`;
  }
  if (resolution !== undefined && resolution !== null && !resolution.started) {
    return resolution.why === "kept"
      ? `${head} \`${conflictAgent}\` was not started: this update stopped at the kept paths above, and each ` +
          `of them needs a person's decision first. The markers stay — comment here once you have decided and an ` +
          `agent will resolve them, or resolve them yourself. ${workflowFiles}`
      : `${head} \`${conflictAgent}\` was to resolve them and could not be started — the run's log says why. ` +
          `The markers stay: comment here to ask an agent, or resolve them yourself. ${workflowFiles}`;
  }
  const started = resolution === undefined ? "will be started on it" : "has been started on it";
  return (
    `${head} \`${conflictAgent}\` ${started} to resolve them — the checks run on the resolved tree, and ` +
    `then it can merge. ${workflowFiles}`
  );
}

/**
 * The body of the pull request, whatever the plan turned out to be.
 *
 * `conflictAgent` is the agent `update.on_new_release: pr-agent` names, or "": the
 * body is what a resolver reads first, so it has to say whether one is coming. What it
 * says at first is the INTENTION — the body is an argument of the call that opens the
 * pull request, so it is written before the dispatch — and the outcome is written into
 * the same body once the dispatch has answered (#1055; `stopComment` says it in the
 * thread that asked).
 */
export function updateBody(
  report: UpdateReport,
  conflictAgent = "",
  resolution?: ConflictResolution | null,
): string {
  const { plan } = report;
  const lines: string[] = [
    "<!-- atomaton:update -->",
    verdictSentence(plan.base, plan.target, report.conflicts.length, plan.kept.length),
    "",
    "## The plan",
    "",
    "| | |",
    "| --- | --- |",
    `| Files updated (untouched here) | ${plan.take.length} |`,
    `| Files added | ${plan.add.length} |`,
    `| Files removed (unmodified here) | ${plan.delete.length} |`,
    `| Files changed on **both** sides | ${plan.merge.length} |`,
    `| Resolved by the merge itself | ${report.merged.length} |`,
    `| Left with conflict markers | ${report.conflicts.length} |`,
    `| Paths the plan will not touch | ${plan.kept.length} |`,
    "",
  ];

  const list = (title: string, paths: readonly string[]): void => {
    if (paths.length === 0) return;
    lines.push(title, "", ...paths.slice(0, MAX_LISTED).map((path) => `- \`${path}\``));
    if (paths.length > MAX_LISTED) lines.push(`- …and ${paths.length - MAX_LISTED} more`);
    lines.push("");
  };
  list("Conflicted — resolve here, then the checks finish the job:", report.conflicts);
  list("Merged cleanly by the machinery:", report.merged);
  list(
    "Left alone for a person to look at:",
    plan.kept.map((entry) => entry.path),
  );

  if (report.leftovers.length > 0) {
    lines.push(
      "## Files upstream no longer ships",
      "",
      "Reported only — the manifest cannot tell these from files the adopter wrote,",
      "so nothing here deletes them on a guess:",
      "",
      ...report.leftovers.slice(0, MAX_LISTED).map((path) => `- \`${path}\``),
      ...(report.leftovers.length > MAX_LISTED ? [`- …and ${report.leftovers.length - MAX_LISTED} more`] : []),
      "",
    );
  }

  lines.push(
    "## What happens next",
    "",
    report.conflicts.length > 0
      ? conflictParagraph(conflictAgent, resolution)
      : plan.kept.length > 0
        ? "This pull request does not merge itself: the kept paths above are the plan declining to touch them without a person. Read them — each is a place this repository's words and the release disagree — and merge by hand when they read right, or ask an agent there to help."
        : "The repository's checks run on this pull request; when they pass, the update merges it and closes the notice.",
    "",
  );
  return `${lines.join("\n").trimEnd()}\n`;
}

/**
 * What became of the agent a `pr-agent` update started, or `null` when the mode
 * starts none.
 *
 * `started` is the dispatch's own answer rather than an intention: the comment below
 * tells the thread what is running, and a dispatch GitHub refused is a thread with
 * nobody on it.
 */
export interface ConflictResolution {
  readonly agent: string;
  readonly started: boolean;
  /**
   * Why nobody was started, when `started` is false. Two different facts with two
   * different sentences: a dispatch GitHub refused (`refused`, the default — "the run's log
   * says why"), and a run that stopped at the plan's kept paths before it dispatched
   * anybody (`kept`). The second is not a failure, and "the run's log says why" about it
   * sends a reader looking for an error that is not there.
   */
  readonly why?: "refused" | "kept";
}

/** The comment a stopped update leaves in the thread that asked for it. */
export function stopComment(
  report: UpdateReport,
  prNumber: number,
  resolution: ConflictResolution | null = null,
): string {
  const next =
    resolution === null
      ? "Comment on that pull request and ask an agent to resolve them — nothing merges until someone does."
      : resolution.started
        ? `\`${resolution.agent}\` has been started on that pull request to resolve them. A conflicted ` +
          "path under `.github/workflows/` is left for a person, because an agent's token cannot write " +
          "a workflow file; a pull request carrying those alongside ordinary conflicts is handled the " +
          "same way. The checks run on " +
          "the resolved tree, and when they are green the reviewer is dispatched: the ordinary route carries " +
          "the pull request through review to the merge."
        : `\`${resolution.agent}\` was to be started on that pull request and could not be — the run's log says ` +
          "why. Comment there and ask an agent, or resolve them yourself; nothing merges until someone does.";
  // Tagged `exclude`: this is addressed to the person (or the agent they will
  // ask) ON the pull request — the thread that asked learns where the work
  // stands, and the next run reading this thread gains nothing from it.
  return withLLMContext(
    "exclude",
    [
      `Taking ${report.plan.target} stopped at a pull request: ${report.conflicts.length} file(s) changed on both sides.`,
      "",
      ...report.conflicts.map((path) => `- \`${path}\``),
      "",
      `The plan is applied on #${prNumber}, where the conflicts carry markers naming both sides. ${next}`,
    ].join("\n"),
  );
}

/**
 * The comment a clean-but-kept update leaves in the thread that asked for it.
 *
 * `keep` entries are not conflicts: the plan applied cleanly and touched nothing
 * it was not sure about — but each one is a place this repository's words and
 * the release disagree, and merging it needs a person's look. The merge gate
 * treats kept paths like conflicts for exactly this reason: the plan's own
 * report says "needs a decision here", and the run does not get to say so and
 * then make it.
 */
export function keptComment(report: UpdateReport, prNumber: number): string {
  return withLLMContext(
    "exclude",
    [
      `Taking ${report.plan.target} stopped for a look: ${report.plan.kept.length} path(s) the plan will not touch without a person.`,
      "",
      ...report.plan.kept.map((entry) => `- \`${entry.path}\` (${entry.upstream})`),
      "",
      `The plan is applied on #${prNumber}, which does not merge itself. Read the kept paths there — ` +
        "each is this repository's words or files against a release that moved elsewhere — and merge by hand when they read right, " +
        "or comment on that pull request and ask an agent to help.",
    ].join("\n"),
  );
}

/** The comment a settled update leaves, when it was asked for from a thread. */
export function doneComment(plan: UpdatePlan, prNumber: number, merging: boolean): string {
  return withLLMContext(
    "exclude",
    [
      `Taking ${plan.target} onto ${plan.base} is applied on #${prNumber}.`,
      merging
        ? "The repository's checks passed there, and the merge is made; the merge's push starts the deploy."
        : "The repository's checks run on it; once they pass, it can merge.",
    ].join("\n"),
  );
}

/**
 * What a person does about a branch this run would not rewrite, in one sentence.
 *
 * Shared by the comment and the WARN, so the two cannot give two answers.
 *
 * The delete is where the two cases part, and #1227's decision is why they are asked
 * apart. A close without a merge is now the declaration that a version is declined
 * (`lib/declined-update.ts`), so with a pull request standing on the branch, deleting
 * that branch closes it — and the branch is never created again for that version. With
 * nothing standing on the branch there is no close to read, and the delete is the clean
 * slate it always was.
 */
function nextStepOnBranch(target: string, branch: string, openPr: number): string {
  if (openPr > 0) {
    return (
      `This one is a person's to finish on the branch: review what is on it, resolve what a resolver left, and ` +
      `merge #${openPr} once it reads right — the update stands down here for as long as the tree differs from ` +
      `its plan, so it will not do that for you. Deleting \`${branch}\` is not a reset: it closes #${openPr}, and ` +
      `a close without a merge is how the next run reads "${target} was declined" — the branch is not created ` +
      `again and ${target} is not applied here.`
    );
  }
  return (
    `This one is a person's to finish: review what is on the branch, and merge it from a pull request of its own ` +
    `if none stands. Deleting \`${branch}\` and running the update again is a fresh start while nothing has been ` +
    `opened on the branch — once a pull request has been, that delete closes it, and the next run reads the close ` +
    `as ${target} being declined.`
  );
}

/**
 * The comment an update leaves when it stands down at a branch this run did not write.
 *
 * The reason and the next step in one place. Nothing else in this run reaches anybody
 * on that path — no push, no pull request, no merge — so a WARN in the log is all the
 * record there would be, and the person watching the update is not reading the log.
 */
export function branchDisagreementComment(target: string, branch: string, openPr: number): string {
  return withLLMContext(
    "exclude",
    [
      `Taking ${target} stopped before anything was pushed: \`${branch}\` already holds a tree this run did not produce.`,
      "",
      "That is a resolver's commit on the branch, or an application from a different base. Either way the branch " +
        "is not this run's to rewrite, so nothing was pushed, no pull request was touched and nothing upstream changed.",
      "",
      nextStepOnBranch(target, branch, openPr),
    ].join("\n"),
  );
}

/**
 * Put a stood-down update where a person will read it.
 *
 * In priority order, because the two are not the same audience: the thread that asked
 * (`--source`) is where somebody is watching THIS update, and the open notice is the
 * standing broadcast for every release — a second copy of the same news there is noise
 * on the thread that belongs to all of them.
 *
 * The comment is posted once per (target, branch), not once per run (#1223): the notice
 * re-dispatches this update hourly for as long as the branch stands, and the identical
 * report on top of the first one is noise a person reads every hour until they delete
 * the branch. `alreadyReported` below reads the thread before the write.
 *
 * Neither is an Actions button or a scheduled run, which has no thread at all. Then the
 * WARN the caller has already logged is the whole of what this run can say, and nothing
 * is posted.
 */
function reportBranchDisagreement(
  repo: string,
  target: string,
  branch: string,
  openPr: number,
  source: number,
): void {
  const said = branchDisagreementComment(target, branch, openPr);
  const thread = source > 0 ? source : findOpenNotice(repo);
  if (thread === null || thread <= 0) return;
  if (alreadyReported(repo, thread, said)) {
    log(`${branch}: this stand-down is already reported on #${thread}; nothing more was posted`);
    return;
  }
  const told = commentOnDetailed(repo, thread, said);
  if (!told.ok) log(`WARN could not report the stand-down in #${thread}: ${told.stderr.trim()}`);
}

/**
 * Whether the identical comment is already on the thread.
 *
 * The body is built from `target` and `branch` alone, so the same stand-down produces
 * the same words, and an exact match against the thread's comments is the same report —
 * including one an earlier run posted before this check existed.
 *
 * A read that fails answers "no", and the comment is posted anyway: the report reaching
 * a person is worth more than the dedupe is, and the read the next hour's run makes
 * still dedupes what this one posts.
 */
function alreadyReported(repo: string, number: number, said: string): boolean {
  try {
    return commentBodies(repo, number).some((body) => body === said);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    log(`WARN could not read #${number} to check whether the stand-down was already reported: ${why}`);
    return false;
  }
}

function log(message: string): void {
  console.error(`[update] ${message}`);
}

/** One `git` invocation in the checkout this run is in. */
function git(args: string[]): { code: number; stdout: string; stderr: string } {
  const run = Bun.spawnSync({ cmd: ["git", ...args], stdout: "pipe", stderr: "pipe" });
  return {
    code: run.exitCode ?? 1,
    stdout: run.stdout?.toString("utf8") ?? "",
    stderr: run.stderr?.toString("utf8") ?? "",
  };
}

/** `git` failing is a red run with the command that failed, not a stack trace. */
function gitOrFail(args: string[], what: string): { stdout: string } | { fail: string } {
  const result = git(args);
  if (result.code !== 0) {
    return { fail: `could not ${what}: ${result.stderr.trim() || `git exited ${result.code}`}` };
  }
  return { stdout: result.stdout };
}

/**
 * The argv that pushes `branch`, with the update token as the only credential
 * when the remote is a GitHub https one.
 *
 * Why the two `-c` resets: `actions/checkout` leaves `persist-credentials` on by
 * default, which writes `http.https://github.com/.extraheader` into the
 * repository's config. Git sends a configured `Authorization` header *instead of*
 * the userinfo in the URL, so the push would authenticate as the run's own token
 * — and `apply-to-self` runs with `contents: read`, so that push is a 403. An
 * empty `http.extraheader` value resets the header list to empty, and both the
 * unscoped and the URL-scoped forms are cleared because either one can be set.
 *
 * A remote that is not GitHub https (a test's file remote, an SSH remote the
 * checkout already carries) keeps the checkout's own credentials: no `-c`, no
 * rewrite, the URL exactly as the origin carries it.
 *
 * That branch is also why the parameter is `UpdateToken` rather than `string`. A push is
 * one of the four things the update lane does standing in for a person, and a push made
 * as the workflow's own token starts no `push` event at all — so the deploy the merge
 * chains to would never run. This URL and `ghAs`'s child environment are the only two
 * places that credential exists as text.
 */
export function pushArgs(url: string, token: UpdateToken, branch: string): string[] {
  const github = /^https:\/\/github\.com\/(.+?)(?:\.git)?$/.exec(url);
  if (!github) return ["push", "--force", url, `HEAD:refs/heads/${branch}`];
  return [
    "-c", "http.extraheader=",
    "-c", "http.https://github.com/.extraheader=",
    "push", "--force", `https://x-access-token:${token}@github.com/${github[1]}`, `HEAD:refs/heads/${branch}`,
  ];
}

/**
 * Push `branch`, with the update token if the remote is this script's to
 * credential.
 *
 * A `https://github.com/` remote gets the token as its only credential (see
 * `pushArgs`). Anything else (a test's file remote, an SSH remote the checkout
 * already carries) is pushed as-is, on the checkout's own credentials.
 */
function pushBranch(branch: string, token: UpdateToken): { ok: true } | { fail: string } {
  const origin = gitOrFail(["remote", "get-url", "origin"], "read the origin remote");
  if ("fail" in origin) return origin;
  const pushed = gitOrFail(pushArgs(origin.stdout.trim(), token, branch), `push ${branch}`);
  return "fail" in pushed ? pushed : { ok: true };
}

/**
 * The tree the remote `branch` carries, or `null` when the remote does not have it.
 *
 * `FETCH_HEAD` is the answer rather than a remote-tracking ref: this is the only read
 * of the branch and it should leave nothing behind. Tags are not followed for the
 * same reason — the commit's tree is all that is asked.
 *
 * A fetch that fails because the ref is not there is the ordinary first push. Any
 * other failure is a red run: this is about to replace whatever that ref points at,
 * and a ref it could not read is not one it may overwrite. `git` words the missing
 * ref as "couldn't find remote ref", whatever the branch is called.
 */
function remoteBranchTree(branch: string): { tree: string | null } | { fail: string } {
  const fetched = git(["fetch", "--quiet", "--no-tags", "origin", `refs/heads/${branch}`]);
  if (fetched.code !== 0) {
    if (/find remote ref/i.test(fetched.stderr)) return { tree: null };
    return { fail: `could not read ${branch} from origin: ${fetched.stderr.trim() || `git exited ${fetched.code}`}` };
  }
  const tree = gitOrFail(["rev-parse", "FETCH_HEAD^{tree}"], "read the fetched branch's tree");
  return "fail" in tree ? tree : { tree: tree.stdout.trim() };
}

/** The repository's default branch, as the pull request's base. */
function defaultBranch(repo: string): string | null {
  const result = ghRead("api", `repos/${repo}`, "--jq", ".default_branch");
  if (result.code !== 0) {
    log(`WARN could not read ${repo}'s default branch: ${result.stderr.trim() || `gh exited ${result.code}`}`);
    return null;
  }
  const branch = result.stdout.trim();
  return branch === "" ? null : branch;
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      repo: { type: "string" },
      source: { type: "string" },
      tag: { type: "string" },
    },
  });

  const repo = (values.repo ?? process.env.GITHUB_REPOSITORY ?? "").trim();
  if (!repo) {
    console.error("usage: update-atomaton.ts --repo OWNER/REPO [--source N] [--tag vX.Y.Z]");
    process.exit(2);
  }
  const source = values.source !== undefined && values.source !== "" ? Number(values.source) : 0;

  const token = updateTokenFromEnv();
  if (token === null) {
    console.error(
      "::error::ATOMATON_UPDATE_TOKEN is not set. The update pushes a branch and asks for a merge, " +
        "which this workflow's own token may not do: a push from it would run none of the checks the " +
        "merge is meant to gate. Set the repository secret ATOMATON_UPDATE_TOKEN to a classic PAT " +
        "with repo and workflow scope, or a fine-grained token with Contents and Pull requests read " +
        "and write and Workflows write — the release ships workflows, and a push that updates one is " +
        "refused without it. Then run this again. Nothing has been changed.",
    );
    process.exit(1);
  }

  const local = readLocalManifest();
  if (!("manifest" in local)) {
    console.error(`::error::${local.why}. An update cannot be applied to a tree that cannot say what it is on.`);
    process.exit(1);
  }

  const targetTag = (values.tag ?? "").trim() || latestReleaseTag();
  if (targetTag === null) {
    console.error(
      `::error::could not read ${UPSTREAM_REPOSITORY}'s latest release, so there is nothing to take. ` +
        "A failed read is not an answer of 'up to date'.",
    );
    process.exit(1);
  }

  if (targetTag === local.manifest.version) {
    log(`${local.manifest.version} is the release this tree is on; nothing to take`);
    if (source > 0) {
      const said = commentOnDetailed(repo, source,
        withLLMContext("exclude", `This tree is already on ${targetTag}, which is the release asked for. Nothing to do.`));
      if (!said.ok) log(`WARN could not answer in #${source}: ${said.stderr.trim()}`);
    }
    return;
  }

  // The run is about to write to the checkout and push a branch. A dirty tree
  // would mix a person's or another run's work into the update's commit — refuse
  // before anything is written, not after.
  const status = gitOrFail(["status", "--porcelain"], "read the working tree's status");
  if ("fail" in status) {
    console.error(`::error::${status.fail}. The update applies to a checkout, and this run is not standing in one it can trust.`);
    process.exit(1);
  }
  if (status.stdout.trim() !== "") {
    console.error(
      "::error::the working tree is not clean. The update writes whole files and pushes a branch; " +
        "uncommitted work would be mixed into its commit. Run it from a clean checkout.",
    );
    process.exit(1);
  }

  // The three sides, read before anything is decided. A release that cannot be
  // read is a red run with the reason — never a guess about what it held.
  const baseRelease = releaseFiles(local.manifest.version);
  if ("why" in baseRelease) {
    console.error(`::error::this tree's own release (${local.manifest.version}) could not be read: ${baseRelease.why}`);
    process.exit(1);
  }
  const targetRelease = releaseFiles(targetTag);
  if ("why" in targetRelease) {
    console.error(`::error::the target release (${targetTag}) could not be read: ${targetRelease.why}`);
    process.exit(1);
  }

  const paths = new Set([...baseRelease.files.files.keys(), ...targetRelease.files.files.keys()]);
  const tree = readTreeFiles(paths);
  const plan = planUpdate(local.manifest.version, targetTag, baseRelease.files.files, targetRelease.files.files, tree);
  if (plan.take.length + plan.add.length + plan.delete.length + plan.merge.length === 0) {
    log(`${targetTag} changes nothing here; nothing to apply`);
    if (source > 0) {
      const said = commentOnDetailed(repo, source,
        withLLMContext("exclude", `${targetTag} differs from ${local.manifest.version} by name only: applying it would change nothing on this tree.`));
      if (!said.ok) log(`WARN could not answer in #${source}: ${said.stderr.trim()}`);
    }
    return;
  }

  // A pull request a person closed without merging is a decision about THIS version:
  // no second pull request is opened and no update is started for it. Reopening the pull
  // request is the way back, and needs no state of its own: an open one on the branch is
  // what the ordinary path below resumes on.
  const branch = updateBranchFor(targetTag);
  const standDownDeclined = (closed: number): void => {
    log(
      `pull request #${closed} on ${branch} was closed without being merged, so ${targetTag} is declined: ` +
        "no pull request is opened for it and no update is started",
    );
    reportDeclinedUpdate(repo, { tag: targetTag, branch, pr: closed, source });
  };

  // Asked here, before the plan is written into the tree, so a declined version does not
  // rewrite the branch the person just closed the pull request of.
  const onHead = prOnHead(repo, branch, token);
  if (onHead.kind === "closed") {
    standDownDeclined(onHead.number);
    return;
  }

  const leftovers = leftoversOf(targetRelease.files.manifest, treePaths());
  const applied = applyPlan(machineryPath("."), plan, baseRelease.files.files, targetRelease.files.files, tree);
  if ("why" in applied) {
    console.error(`::error::the plan could not be applied: ${applied.why}. The tree is left as it was before this run.`);
    process.exit(1);
  }
  const { conflicts, merged } = applied.result;
  log(
    `applied: ${applied.result.taken.length} taken, ${applied.result.added.length} added, ` +
      `${applied.result.removed.length} removed, ${merged.length} merged, ${conflicts.length} conflicted`,
  );

  const branched = gitOrFail(["switch", "-C", branch], `create the branch ${branch}`);
  if ("fail" in branched) {
    console.error(`::error::${branched.fail}. The tree holds the applied plan but nothing has been committed.`);
    process.exit(1);
  }
  const staged = gitOrFail(["add", "-A"], "stage the applied plan");
  if ("fail" in staged) {
    console.error(`::error::${staged.fail}. The tree holds the applied plan but nothing has been committed.`);
    process.exit(1);
  }
  const committed = gitOrFail(
    ["-c", `user.name=${COMMIT_NAME}`, "-c", `user.email=${COMMIT_EMAIL}`, "commit",
      "-m", updateTitle(targetTag), "-m",
      conflicts.length === 0
        ? `Applied by the update machinery from ${plan.base}. Nothing here collided.`
        : `Applied by the update machinery from ${plan.base}. ${conflicts.length} file(s) carry conflict markers for a person or an agent to resolve on the pull request.`,
    ],
    "commit the applied plan",
  );
  if ("fail" in committed) {
    console.error(`::error::${committed.fail}. The tree holds the applied plan but nothing has been committed.`);
    process.exit(1);
  }

  // The push is a `--force`, which is right for a branch nobody else has filled and
  // destructive for one somebody has. Two runs for one release are the ordinary case
  // (the release applies it inline and the notice dispatches the same update), so the
  // remote head is read before it is written: the same tree means this plan is already
  // there under an earlier run's commit, and a different one means the branch carries
  // content this run did not produce.
  const remote = remoteBranchTree(branch);
  if ("fail" in remote) {
    console.error(`::error::${remote.fail}. Nothing was pushed; the commit exists locally as ${branch}.`);
    process.exit(1);
  }
  if (remote.tree === null) {
    const pushed = pushBranch(branch, token);
    if ("fail" in pushed) {
      console.error(`::error::${pushed.fail}. The commit exists locally as ${branch}; nothing has been opened upstream.`);
      process.exit(1);
    }
  } else {
    const local = gitOrFail(["rev-parse", "HEAD^{tree}"], "read the tree this run committed");
    if ("fail" in local) {
      console.error(`::error::${local.fail}. Nothing was pushed; the commit exists locally as ${branch}.`);
      process.exit(1);
    }
    if (local.stdout.trim() === remote.tree) {
      // The same plan from the same base produces the same tree under a different
      // commit, so the second run for a release sees exactly this. Its own commit is
      // not worth replacing the first one's: the pull request, its checks and its
      // merge are the work, and they already describe this tree.
      log(`${branch} already carries this plan's tree; standing down instead of pushing a second commit for it`);
    } else {
      // A resolver's committed work, or an application from a different base. The
      // branch is not this run's to rewrite — and rewriting the pull request's body
      // from this run's plan would describe a tree the branch does not hold.
      //
      // Read AGAIN, for the reason the edit-or-open decision below is read again: that
      // answer is from before the tree was applied, committed and pushed, and the other
      // run for this release can have opened this branch's pull request in that window.
      // What a person is told about deleting the branch depends on whether one stands
      // there now — with one, the delete closes it and ends the version (#1227).
      const standing = prOnHead(repo, branch, token);
      const openPr = standing.kind === "open" ? standing.number : 0;
      log(
        `WARN ${branch} holds a tree this run did not produce, so nothing was pushed and no pull request was ` +
          `touched; nothing upstream changed. ${nextStepOnBranch(targetTag, branch, openPr)}`,
      );
      reportBranchDisagreement(repo, targetTag, branch, openPr, source);
      return;
    }
  }

  const base = defaultBranch(repo);
  if (base === null) {
    console.error(`::error::could not read ${repo}'s default branch, so no pull request can be opened against it.`);
    process.exit(1);
  }

  // The collision policy, read HERE rather than carried in from whoever started this
  // run. The notice read the same key to decide whether to start the run at all, and
  // a project can change the value in between; what happens on a collision is this
  // run's to decide, so this is the reading that counts. `kept` is deliberately not
  // covered: the plan declined to decide there, and a person decides -- whatever the
  // mode says.
  //
  // Non-throwing, because the file it reads is one this run has just written: when
  // config.yaml is itself a path both sides changed, it carries conflict markers, and
  // an exception here would end the run after the push and before the pull request --
  // leaving a marker-carrying branch, no pull request, and nobody told (#638).
  const policy = tryGetUpdateConflictPolicy();
  if (!policy.readable) {
    log(
      "WARN config.yaml could not be read after the plan was applied — it is one of the paths the merge left with conflict markers. " +
        "The collision policy is unknown, so no agent is started and the run stops for a person at the pull request.",
    );
  }
  const conflictAgent = policy.agent;

  const report: UpdateReport = { plan, conflicts, merged, leftovers };
  // Asked AGAIN here, and not carried down from the top: that answer was from before the
  // tree was applied, committed and pushed, and two runs for one release is this script's
  // ordinary case (see the push above) -- the other one can have opened this branch's
  // pull request in that window, and a person can have closed it, so the reuse would be a
  // second `pr create` refused as a duplicate, or an edit of a pull request that was just
  // declined. The edit-or-open decision is about now.
  const atUse = prOnHead(repo, branch, token);
  if (atUse.kind === "closed") {
    standDownDeclined(atUse.number);
    return;
  }
  const existing = atUse.kind === "open" ? atUse.number : 0;
  let prNumber: number;
  if (existing > 0) {
    // Ambient on purpose: this rewrites the title and body of a pull request that
    // already exists, and the identity making that change starts nothing either way. The
    // token matters for the read above, the create below and the merge later.
    const edited = gh("pr", "edit", String(existing), "--repo", repo, "--title", updateTitle(targetTag), "--body", updateBody(report, conflictAgent));
    if (edited.code !== 0) {
      console.error(`::error::could not update the pull request #${existing}: ${edited.stderr.trim() || `gh exited ${edited.code}`}`);
      process.exit(1);
    }
    prNumber = existing;
    log(`updated pull request #${existing}`);
    // An existing pull request was opened under the token on a previous run, so
    // its check is already running or done; a fresh push to the branch (this
    // run's) fires the `synchronize` event `atomaton-pr-entry.yml` listens for,
    // which hands the pull request to validation and starts the check again.
    // The exception is the release that adds that workflow: see the dispatch
    // below, which covers this branch too.
  } else {
    // Opened as the update token, not as this workflow's own: GitHub holds the
    // `pull_request_target` run of a pull request the workflow's token opened, and
    // that run is what hands the pull request to validation -- a person's pull
    // request is what the token is standing in for. The token is an identity that
    // starts runs, the same fact the push above already relies on.
    const created = ghAs(
      token,
      "pr", "create", "--repo", repo, "--base", base, "--head", branch,
      "--title", updateTitle(targetTag), "--body", updateBody(report, conflictAgent),
    );
    if (created.code !== 0) {
      console.error(`::error::could not open the pull request: ${created.stderr.trim() || `gh exited ${created.code}`}`);
      process.exit(1);
    }
    const number = /\/pull\/(\d+)/.exec(created.stdout.trim())?.[1];
    if (number === undefined) {
      console.error(
        `::error::the pull request was opened (${created.stdout.trim()}) but its number could not be read, ` +
          "so the merge request and the notices cannot reference it.",
      );
      process.exit(1);
    }
    prNumber = Number(number);
    log(`opened pull request #${prNumber}`);
  }

  // The one window where no event can start this pull request's check: the release
  // that adds `atomaton-pr-entry.yml`. `pull_request_target` runs the file the default
  // branch holds and there is none there yet, while the `pull_request` trigger the pull
  // request itself removes is the other half of what used to start it. Without this the
  // required check never registers and the wait below ends in a WARN with `apply-to-self`
  // green and the tree still on the previous release.
  //
  // Validation, not the check workflow directly: it is what writes the mirrored
  // `atomaton-check` context a ruleset requires, and what every other entrance to an
  // agent on a pull request already goes through.
  if (!defaultBranchHasPullRequestEntry(repo)) {
    const started = dispatchPrValidation(repo, prNumber, branch, { askedByPerson: false });
    log(
      started
        ? `dispatched validation for #${prNumber}: the default branch carries no ${PR_ENTRY_WORKFLOW} to hand it over`
        : `WARN could not dispatch validation for #${prNumber}, and the default branch carries no ${PR_ENTRY_WORKFLOW} to hand it over — its required check will not register by itself`,
    );
  }

  const notice = findOpenNotice(repo);

  // The merge gate is conflicts AND kept paths. A clean plan with `keep`
  // entries has applied everything but decided nothing where the plan was not
  // sure -- and the plan's own report says "needs a decision here", so the run
  // does not get to say so and then make it. The self-merging path below runs
  // only when there is neither kind of stop.
  const selfMerging = conflicts.length === 0 && plan.kept.length === 0;
  let merging = false;
  if (selfMerging) {
    // Not `--auto`. Auto-merge is a repository setting, and depending on it made
    // every clean update on a repository that had not flipped the setting stop
    // at a WARN with its pull request standing. The wait it stood in for is one
    // this script can make itself: the pull request was opened as the update
    // token, so its `pull_request_target` event is real, and the check is coming.
    // The only wait that matters is for it to EXIST -- the entry workflow starts
    // validation, validation starts the check workflow, and that one plans its
    // jobs first, so a merge fired while the visible checks are green races the
    // dispatch and loses.
    // The measured failure was a merge the base branch policy refused in
    // exactly that state, every check on screen green. The wait is
    // `lib/wait-for-required-check.ts`, the function `release.yml`'s merge calls
    // through its CLI.
    const wait = waitForRequiredCheck(repo, prNumber);
    if (!wait.found) {
      log(
        `WARN the required check never registered on #${prNumber} in fifteen minutes — the pull request stands, ` +
          "and merges when a person or a run asks again.",
      );
    } else if (
      gh("pr", "checks", String(prNumber), "--repo", repo, "--watch", "--fail-fast", "--interval", "10").code !== 0
    ) {
      // A red change is not merged, and the pull request stands with the checks
      // that said so.
      log(`WARN the checks on #${prNumber} did not pass — the pull request stands with them.`);
    } else {
      // Merged as the update token, like the opening above: a merge made with
      // the workflow's own token fires no `push`, and `deploy.on_merge` is what
      // a push starts. The token's merge IS the push, so the repository's
      // ordinary deploy chain runs with no bridge at all -- the same shape as a
      // person pressing merge.
      //
      // Through `executeMerge`, like every other merge in this repository: the same
      // gate an agent merge is held to, asked as the machinery. `governed_paths` is a
      // rule about AGENT merges and this path is exempt by design (the `merge`
      // paragraph in `.github/atomaton/config.yaml` says so); that exemption is the
      // actor argument now, instead of being the reason this call was written here.
      // What bounds it is the pull request rather than a path list: the machinery
      // merges only one it opened itself, and this run opened this one above.
      let execution: MergeExecution | null = null;
      try {
        execution = executeMerge({
          repo,
          number: prNumber,
          actor: "machinery",
          token,
          throwOnFailure: (message) => {
            throw new Error(message);
          },
        });
      } catch (error) {
        // A read that fails hard is not a merge. The pull request stands, exactly as
        // it did when this was a bare `gh` call that exited non-zero.
        log(`WARN the merge on #${prNumber} could not be judged: ${(error as Error).message}`);
      }
      merging = execution?.stage === "merged";
      if (execution !== null && !merging) log(`WARN the merge on #${prNumber} was refused: ${execution.detail}`);
    }
  }
  // A kept update stops like a conflicted one, and for the same reason in the
  // plan's own words: the run says "this needs a person", so it leaves the
  // person the deciding. The notice stays open -- no merge happened, so its
  // promise is still unkept -- and both advice lists name the paths.
  if (!selfMerging && plan.kept.length > 0) {
    // The body promised a resolver ("will be started", #1055) and this path stops BEFORE
    // the dispatch below it: a kept path is a person's decision, so nobody is started. The
    // pull request's own description has to say that, or it keeps a promise the comment
    // beside it contradicts — `keptComment` asks the reader to decide, and "will be
    // started" above it reads as work already in hand.
    if (conflicts.length > 0 && conflictAgent !== "") {
      const stopped: ConflictResolution = { agent: conflictAgent, started: false, why: "kept" };
      const rewritten = gh(
        "pr", "edit", String(prNumber), "--repo", repo, "--body", updateBody(report, conflictAgent, stopped),
      );
      if (rewritten.code !== 0) {
        log(
          `WARN could not say in #${prNumber}'s body that no resolver was started: ` +
            `${rewritten.stderr.trim() || `gh exited ${rewritten.code}`}`,
        );
      }
    }
    const said = keptComment(report, prNumber);
    if (notice !== null && notice !== 0) {
      const told = commentOnDetailed(repo, notice, said);
      if (!told.ok) log(`WARN could not report to the notice #${notice}: ${told.stderr.trim()}`);
    }
    if (source > 0 && source !== notice) {
      const told = commentOnDetailed(repo, source, said);
      if (!told.ok) log(`WARN could not answer in #${source}: ${told.stderr.trim()}`);
    }
    log(`update to ${targetTag} is applied on #${prNumber}, held for a person: ${plan.kept.length} kept path(s)`);
    return;
  }
  // Conflicts stop the run the way the plan says: the pull request carries the
  // markers, and the threads that asked are told where to resolve them. The
  // notice stays open — no merge happened, so its promise is still unkept.
  if (conflicts.length > 0) {
    // The agent first, so the comment below reports what actually happened to it
    // rather than what this run meant to do. A dispatch GitHub refuses leaves the
    // pull request for a person, which is `pr`'s behaviour and not a failed run.
    const resolution: ConflictResolution | null =
      conflictAgent === ""
        ? null
        : {
            agent: conflictAgent,
            started: dispatchUpdateConflictAgent(repo, prNumber, conflictAgent),
          };
    if (resolution !== null && !resolution.started) {
      log(`WARN could not start ${conflictAgent} on #${prNumber}; the pull request stands for a person`);
    }
    // The body said what was going to happen (#1055). Now that the dispatch has answered,
    // it says what happened: a refused one leaves no run, and the promise "will be started"
    // standing in the pull request's own description would be corrected only in a thread a
    // reader of the description may never open. Nothing carries the body anywhere else —
    // Actions buttons and scheduled runs have no notice issue to report into — so this is
    // the one place that reaches every update.
    if (resolution !== null) {
      const rewritten = gh(
        "pr", "edit", String(prNumber), "--repo", repo, "--body", updateBody(report, conflictAgent, resolution),
      );
      if (rewritten.code !== 0) {
        log(`WARN could not record ${conflictAgent}'s outcome in #${prNumber}'s body: ${rewritten.stderr.trim() || `gh exited ${rewritten.code}`}`);
      }
    }
    const said = stopComment(report, prNumber, resolution);
    if (notice !== null && notice !== 0) {
      const told = commentOnDetailed(repo, notice, said);
      if (!told.ok) log(`WARN could not report to the notice #${notice}: ${told.stderr.trim()}`);
    }
    if (source > 0 && source !== notice) {
      const told = commentOnDetailed(repo, source, said);
      if (!told.ok) log(`WARN could not answer in #${source}: ${told.stderr.trim()}`);
    }
    log(`stopped at pull request #${prNumber}: ${conflicts.length} conflicted file(s)`);
    return;
  }

  // selfMerging and past the poll above: the merge was made, or one of the WARN
  // paths left the pull request standing. Either way the notice closes only on
  // a merge that happened, and the thread that asked hears where things stand.
  if (merging && notice !== null && notice !== 0) {
    const closed = gh("issue", "close", String(notice), "--repo", repo, "--comment",
      `${NOTICE_MARKER}\n${LLM_CONTEXT_TAG.write("exclude")}\n${doneComment(plan, prNumber, merging)}`);
    if (closed.code !== 0) log(`WARN could not close the notice #${notice}: ${closed.stderr.trim()}`);
  }
  if (source > 0 && source !== notice) {
    const said = commentOnDetailed(repo, source, doneComment(plan, prNumber, merging));
    if (!said.ok) log(`WARN could not answer in #${source}: ${said.stderr.trim()}`);
  }
  log(`update to ${targetTag} is on #${prNumber}${merging ? ", merged after the repository's checks passed" : ""}`);
}

/**
 * Whether the default branch holds the workflow that hands a pull request over.
 *
 * Read from `contents`, which answers the default branch's tree -- the same file
 * `pull_request_target` would run. A failed read answers "no", which dispatches a
 * validation that may be redundant: a redundant validation reuses the CI run already
 * going for the commit (`findReusableCiRun`), while the other direction leaves a
 * release with no check at all and nothing able to merge it.
 */
function defaultBranchHasPullRequestEntry(repo: string): boolean {
  const read = ghRead("api", `repos/${repo}/contents/.github/workflows/${PR_ENTRY_WORKFLOW}`);
  return read.code === 0;
}

if (import.meta.main) main();
