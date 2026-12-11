#!/usr/bin/env bun
/**
 * validate-pull-request.ts — runs the repository's CI against an agent's pull
 * request, writes the result where the branch ruleset will look for it, and says
 * who works next.
 *
 * ## Why this exists at all
 *
 * An agent's pull request cannot satisfy a required status check on its own.
 *
 * GitHub changed on 2026-06-11 ("Bot-created pull requests can run workflows if
 * approved"): a workflow triggered by a pull request that the default
 * `GITHUB_TOKEN` created or updated is held for human approval, even on a branch
 * in the same repository. The intent is that generated code should not
 * automatically run workflows that may reach secrets. No setting disables it.
 *
 * So the run that would normally produce the required check sits at
 * `action_required` and never reports. This script dispatches CI itself, waits
 * for it, and republishes its conclusion as a check run the ruleset accepts.
 *
 * ## Two things here look like redundancy and are not
 *
 * **The mirrored check is not a duplicate of the dispatched run's own check.**
 * Both carry the same name on the same commit. Only the mirror satisfies the
 * ruleset: a check derived from a `workflow_dispatch` run does not count toward a
 * required status check, while one created through the Checks API does. Measured
 * with every confounder removed — a human-opened pull request, a fresh commit, no
 * held run, nothing deleted, a successful check on the head commit, still
 * blocked. Delete the mirror and agent pull requests stop merging.
 *
 * That is also why there is exactly ONE mirror per commit and context, moved by each
 * verdict rather than added to: a second run of the same name is a second answer to a
 * question a ruleset asks once, and a re-run of the CI job never reaches a mirror, so a
 * mirror left failing goes on saying so beside a green job. `writeCheckRun` holds the
 * mechanism and #807 the incident.
 *
 * **The held `action_required` run must be left alone.** Every agent pull request
 * carries one, it shows as a pending check, and deleting it is the obvious
 * cleanup. Doing so destroys the commit's check rollup permanently: REST goes on
 * reporting the check runs and suites as successful and associated with the pull
 * request while GraphQL reports `statusCheckRollup: null`, and re-running CI does
 * not repair it, because the damage is to the commit rather than to any run.
 * Left in place it is harmless — with the mirror present the pull request reaches
 * `UNSTABLE`, which the ruleset permits.
 *
 * ## Why the waiting happens here rather than in an agent
 *
 * Nothing wakes an agent when CI finishes. A completed run fires `workflow_run`
 * only when the originating event came from something other than `GITHUB_TOKEN`,
 * and neither a bot's `pull_request` (even after approval) nor a
 * `workflow_dispatch` qualifies — the documented `workflow_dispatch` exemption
 * covers creating a run, not its completion. Agents also have no sleep.
 *
 * A workflow job can wait, because a loop inside a live job is not a new trigger.
 * That is the whole reason this sequencing lives in a script the runner calls.
 *
 * ## If GitHub closes this
 *
 * The mechanism is sanctioned — Checks API check runs are how third-party CI
 * reports into a pull request, and `GITHUB_TOKEN` satisfies the app-only
 * restriction because it is an installation token for the github-actions app. The
 * purpose is not: it satisfies a required check for code GitHub held back. The
 * narrowest closure would stop `GITHUB_TOKEN` creating check runs on a commit
 * whose pull request `GITHUB_TOKEN` opened, which would leave third-party CI
 * intact.
 *
 * Two retreats, each giving up something this design keeps:
 *
 * - Drop the required check from the ruleset. Merging then needs only a pull
 *   request, and whether CI passed becomes the reviewer's judgement rather than a
 *   server-side rule — one ruleset no longer governs humans and agents alike.
 * - Give the agent a trusted identity, a GitHub App or a personal access token,
 *   for opening and pushing to the pull request. Nothing is held, so nothing needs
 *   mirroring and no human acts — at the cost of an adoption step, and of
 *   attributing the agent's commits to whoever owns the token.
 *
 * ## The verdict is recorded on the head, whatever the branch requires
 *
 * The dispatched check run computes its jobs' own check runs on the commit the
 * workflow ran at — the default branch's, because the dispatch names the head as an
 * input — so the head the pull request carries never sees them. On a base whose
 * ruleset requires the context, the mirror below is what the head receives. Where the
 * base requires no checks — a stacked pull request, whose head merges into another
 * issue's branch — the mirror loop used to have no names to write and the verdict was
 * recorded nowhere a reader could find it: `get_check_runs` on that head is `[]`
 * forever, and the machinery that convened on the absence concluded "no check ever
 * ran" (#910) on a head CI had actually passed. `mirrorNames` writes
 * `CHECK_JOB_NAME` beside whatever is required, so every validated head carries the
 * verdict, and every later validation moves it rather than adding to.
 *
 * ## The deliverable is checked before CI is asked to run
 *
 * `--deliverable-report` names the file `validate-deliverable.ts` wrote for this
 * pull request. A non-empty one means the pull request would merge a
 * `.github/atomaton/` that cannot start a run, and this script then writes the failing
 * checks and hands it back WITHOUT dispatching CI — there is nothing to learn from
 * running a pipeline against a deliverable that cannot be loaded.
 *
 * `--cannot-check` is the other answer that same check gives: it could not be performed,
 * because the rules the tree would be judged by cannot be established (a tree from a
 * release whose asset carries no config declaration). Nobody's defect, and still nobody's
 * pass: the checks are written failing and the thread is told why, in the same comment and
 * by the same take-down as any other verdict that dispatches nobody (#1185). Failing the
 * job there instead left a person's `/<agent>` on the thread with no reply and no run
 * behind it — the residue the take-down exists for, in the one case where nothing else
 * would ever look at it.
 *
 * ## A dispatch form that cannot be used is a third answer, and it is said out loud
 *
 * The check workflow is dispatched by `adapters/actions/dispatch-targets.ts`, whose
 * `ciDispatchArgs` answers with a form or with a reason there is none. Two kinds, two
 * outcomes: a READ that failed ends this run with exit 2 and nothing written on the
 * pull request (no run exists, so there is no verdict to report), and a default branch
 * whose workflow cannot check this commit out comes back as `dispatch-refused` — failing
 * checks, and a brief whose sentence is the reason. The shipped workflow never falls back
 * to being dispatched at the pull request's branch, which is what it used to do without
 * telling anybody (#832).
 *
 * ## A tree carrying conflict markers is waiting, not failing
 *
 * `--head-tree` — the pull request's own checkout — is scanned for git's
 * conflict markers before anything is said about the verdict. Markers are what the
 * update machinery leaves where a release and this tree both changed a file, and a
 * pull request holding them is waiting for somebody to resolve it rather than failing
 * at the work (#674). Where they are found, the comment posted says that, instead of
 * the failure brief: the brief's "what CI concluded" is the markers, and the agent it
 * offers to start is not what is missing. The check runs are NOT otherwise changed —
 * the verdict is still CI's, and a marker tree still fails it — so what a reader of
 * the pull request gets is the red they had, with the reason it is red.
 *
 * The notice shares the failure brief's slot on the thread: one report comment per head,
 * edited in place by a re-validation of the same commit, so a tree re-validated while its
 * markers are still unresolved is told about them once rather than once per round (#995).
 *
 * Usage:
 *   validate-pull-request.ts --repo owner/name --number N --branch atomaton/issue-N
 *     --def-dir DIR --deliverable-report FILE --cannot-check FILE --head-tree DIR
 *     [--asked-by-person true] [--ask ID] [--timeout-seconds 2400]
 */
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { commentOnDetailed, updateCommentDetailed } from "../../adapters/github/comments.ts";
import { addresseeName, addresseeOf } from "../../domain/work/addressee.ts";
import {
  contextsPassed,
  decideValidationOutcome,
  failureBrief,
  handsToPerson,
} from "../../domain/work/pr-validation.ts";
import { dispatchWorkflow, gh, ghRead } from "../../adapters/github/gh.ts";
import { ciDispatchArgs } from "../../adapters/actions/dispatch-targets.ts";
import { readBranchRules } from "../../adapters/github/branch-rules.ts";
import { readPullRequest } from "../../adapters/github/pull-request.ts";
import { ORIGIN_AGENT_TAG, REPORT_HEAD_TAG, withLLMContext } from "../../adapters/github/tags.ts";
import type { RequestClaim, ResolvedRequest, ThreadHold } from "../../domain/work/thread.ts";
import type { Comment, ThreadRequest } from "../../adapters/github/thread.ts";
import { latestRequestOn, listComments } from "../../adapters/github/thread.ts";
import { actorOfUserType } from "../../adapters/github/actor.ts";
import { takeDownPersonCommand, takeDownUnclaimedHoldMarkers } from "../../adapters/github/removed-comment.ts";
import { findConflictMarkers } from "./lib/conflict-markers.ts";
import { agentResolver } from "../../adapters/runner/agent-definitions.ts";
import { getWorkflowName } from "../../adapters/runner/config.ts";
import { DEFAULT_CI_WORKFLOW, type DispatchableWorkflow } from "../../domain/delivery/shipped-workflows.ts";
import { CHECK_JOB_NAME } from "../../domain/delivery/required-check.ts";
import { isTrue } from "./lib/flags.ts";
import { defineScript } from "./lib/script-ref.ts";
import { threadStandingOn } from "./lib/thread-standing.ts";
import { writeStepOutput } from "./lib/step-output.ts";
import {
  isPassingCheckRun,
  mirrorCheckRuns,
  type ReportedCheckRun,
} from "../../domain/delivery/standing-verdict.ts";
import { mirrorCheckRunBody, type CheckRunFields } from "../../adapters/github/mirror-checks.ts";

export interface ValidatePullRequestArgs {
  repo: string;
  number: string;
  branch: string;
  /**
   * Directory holding `agent-definitions/*.md`, for resolving the `/<agent>` line
   * the pull request's body carries.
   *
   * A name is only accepted when a definition exists for it, which is the same
   * check an agent's handoff goes through -- so a body that mentions `/engineer`
   * in prose dispatches nobody, and a name with no definition cannot reach
   * `gh workflow run`, where there would be nowhere left to report it.
   */
  "def-dir": string;
  /**
   * File `validate-deliverable.ts` wrote, one problem per line and empty when
   * there are none.
   *
   * A path that does not exist stops the run rather than standing in for "no
   * problems". The step that writes it always writes it, so an absent file means
   * the step did not run — and a validation that did not happen must not be
   * reported as one that passed. Same reasoning as `required.known` below.
   */
  "deliverable-report": string;
  /**
   * File `validate-deliverable.ts` wrote, saying why the deliverable could not be checked
   * at all — and empty whenever the check ran, whatever it concluded (#1185).
   *
   * Absent stops the run, for the reason `deliverable-report` does: the step writes it
   * unconditionally, so an absent file means the step did not run. Non-empty is a verdict
   * of its own — `deliverable-unchecked` — rather than a failure of this job, because a
   * job that dies here leaves the person's `/<agent>` command on the thread with nothing
   * behind it and nothing said about it.
   */
  "cannot-check": string;
  /**
   * The pull request's own checkout, which the workflow brings in as data.
   *
   * Read for git's conflict markers before the verdict is reported on. Required, not
   * optional, and for the reason `deliverable-report` is: an absent tree means nothing
   * was measured, and that must not be able to look like a tree with nothing wrong in
   * it. The workflow always checks this tree out.
   */
  "head-tree": string;
  /**
   * Whether a person asked for this run, rather than an agent.
   *
   * It decides one thing now: whether the "CI is running" comment is worth a
   * person's thread. It no longer routes the verdict -- red and green read the same
   * hold gate, so asking as a person changes nobody who runs -- and the flag stays
   * only because the waiting comment is the one thing a person-asked run owes that
   * an agent's own push does not.
   * See `notifyCiWaiting`.
   */
  "asked-by-person"?: string;
  /**
   * The ask this validation was started for: the person's command comment, or the
   * `waiting` ending `create_pr` left (#285).
   *
   * It is what the dispatch step verifies the CI wait against, and it is what comes
   * down when the verdict dispatches nobody and the ask is a person's command: after
   * this run concludes, nothing is left that would ever act on that comment (#822).
   */
  ask?: string;
  /**
   * Defaults to 2400. The check the wait is for has its own ceiling
   * (`timeout-minutes: 30` in the generated check workflow), but a run's wall clock is
   * that ceiling PLUS the minutes the job waited for a runner: measured at 34m18s on
   * run 46879864483, against the 1800 this used to say — six verdicts in one window
   * reported no conclusion while the run they dispatched was still going green. The
   * validate job's own `timeout-minutes: 45` still clears everything before the wait
   * resets, so a stall is reported as "no conclusion" here rather than killed there
   * with nothing written.
   */
  "timeout-seconds"?: string;
}

export const ref = defineScript<ValidatePullRequestArgs>(import.meta.url);

function log(message: string): void {
  console.error(`[atomaton-validate-pr] ${message}`);
}

export interface RunRef {
  id: number;
  status: string;
  conclusion: string | null;
}

/**
 * Find the dispatched run.
 *
 * `gh workflow run` returns nothing identifying, so the run has to be recognised
 * afterwards. Matching on the HEAD COMMIT rather than the branch is what keeps a
 * human's concurrent push to the same branch from being mistaken for this one: that
 * push produces a different commit.
 *
 * `since` excludes runs that already existed, so a previous validation of the
 * same commit cannot be adopted as this one.
 */
export function pickDispatchedRun(
  runs: {
    id: number;
    status: string;
    conclusion: string | null;
    head_sha: string;
    display_title: string;
    created_at: string;
    event: string;
  }[],
  headSha: string,
  since: string,
): RunRef | undefined {
  const candidates = runs
    .filter((run) => run.event === "workflow_dispatch")
    .filter((run) => aboutHead(run, headSha))
    .filter((run) => run.created_at >= since)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const run = candidates[0];
  return run ? { id: run.id, status: run.status, conclusion: run.conclusion } : undefined;
}

/**
 * Whether a run was dispatched for this pull request head.
 *
 * The head is recorded in one of two places, and both are proof. A dispatch at the
 * pull request's branch ran ON that commit, so `head_sha` names it. A dispatch at the
 * default branch runs on the default branch's head instead and carries the commit
 * under test in its title -- `run-name` reading the `pr_head` input -- because
 * `head_sha` can no longer say which pull request the run is about. The first form is
 * what a repository without the input still produces; neither is a guess.
 *
 * A run that records neither is some other pull request's run of the same workflow,
 * and adopting it would report a stranger's verdict as this one's.
 */
function aboutHead(run: { head_sha: string; display_title: string }, prHead: string): boolean {
  if (!prHead) return false;
  return run.head_sha === prHead || run.display_title.includes(prHead);
}

/** A CI run as the Actions API reports it, for the question asked of it here. */
interface CiRun {
  id: number;
  status: string;
  conclusion: string | null;
  head_sha: string;
  /** The run's own title, which a default-branch dispatch writes the head commit into. */
  display_title: string;
  path: string;
  created_at: string;
  event: string;
}

/**
 * The events whose run says something about this commit.
 *
 * `workflow_dispatch` is what this script starts. `pull_request` is what GitHub
 * starts by itself when a person opens or pushes to a pull request -- and a person's
 * `/reviewer` arriving while that run was already green used to dispatch a second
 * run for the same commit, wait for it, and announce "CI is running" on a pull
 * request whose checks were all green (#471). Reading the run GitHub had already
 * finished is the whole fix; the announcement then has no wait left to describe.
 *
 * ## The two runs do not check out the same tree, and that is why this is right
 *
 * A `pull_request` run takes the merge of base and head; a run this script dispatches
 * takes the head branch alone. So a green `pull_request` run is not literally the same
 * test. Two things decide that it is still the verdict to report:
 *
 * - **For an agent's pull request -- the case this script exists for -- it cannot
 *   arise.** GitHub holds the `pull_request` run a bot's pull request triggered at
 *   `action_required`, so it never executes, and `reusableVerdict` excludes that
 *   conclusion by name. Nothing here changes what an agent's validation runs against.
 * - **For a person's pull request, the merge tree is the one a merge produces.** That
 *   run is not held, it executes, and it is the green the person is looking at on the
 *   pull request. Its tree is what merging this pull request yields, so its verdict
 *   answers the question a merge asks at least as well as the head alone -- and the
 *   commit it is tied to is this head, which is the commit the verdict is mirrored
 *   onto.
 */
const VERDICT_EVENTS = new Set(["workflow_dispatch", "pull_request"]);

/**
 * Whether a run concluded a pass, and so may be adopted instead of asking CI again.
 *
 * A pass and nothing else. `findReusableCiRun` says why a failure is not adopted; the
 * other two conclusions excluded here never judged the commit at all:
 *
 * - `cancelled` was superseded rather than judged.
 * - `action_required` never ran -- that is the hold GitHub puts on a bot's pull request.
 */
function reusableVerdict(run: CiRun): boolean {
  return isPassingCheckRun(run);
}

/**
 * Whether a run is worth waiting for rather than duplicating.
 *
 * A run this script dispatched, and nothing else. The asymmetry is deliberate: a
 * verdict can be read off any event, but only a run known to count down is safe to
 * wait on.
 *
 * A `pull_request` run of an agent's pull request is GitHub's hold, and its listed
 * shape is `completed`/`action_required` -- measured on `cd27fe3` of #469, run
 * 42333586737. `reusableVerdict` rejects that conclusion, so it is never read as a
 * verdict.
 * Waiting on it would be right only while that shape holds; if the hold is ever listed
 * as running instead, every agent validation would sit out the full timeout and write a
 * failing check for a commit nothing was wrong with. So a `pull_request` run
 * contributes verdicts only.
 *
 * The cost is a duplicate in one narrow window -- a person pushes and comments
 * `/reviewer` before that push's own run finishes -- and it is the cheaper mistake: a
 * wasted runner and a real wait, against a pull request that could not merge at all.
 */
function waitable(run: CiRun): boolean {
  return run.status !== "completed" && run.event === "workflow_dispatch";
}

/**
 * A CI run this validation may adopt instead of asking CI again, if one does.
 *
 * CI is dispatched more than once for the same head. `create_pr` starts a
 * validation, `commit_and_push` starts another, a person's `/agent` comment
 * starts a third, and `check_merge_readiness` starts one when it finds
 * validation missing -- and each of those used to run CI again from scratch. Where the
 * commit already carries a PASS, the second and third runs bought nothing but runner
 * time.
 *
 * ## Only a pass, because a red run may be about something else
 *
 * What CI checks is not this pull request's tree alone: the machinery it runs includes
 * the default branch's own state, so a red run stays red after the default branch is
 * fixed -- and the head does not move when the default branch does, so nothing ever
 * asks the question again. #811 is that shape (a preceding deployment merged after the
 * pull request, validation re-asked, the old failure returned, a person re-ran the job
 * by hand); the pull request it was measured on is in the issue. Adopting a failure is
 * what made it permanent. So a failure is re-asked: the same commit, dispatched again,
 * is a run of a tree that has changed underneath it, and it is the only way a fixed
 * default branch reaches a head that has not moved.
 *
 * ## Which runs are about this head at all
 *
 * "For this head" is `aboutHead`'s question, not a `head_sha` comparison: the runs
 * this script dispatches now run on the default branch and name the commit in their
 * title. Both forms are candidates, because either one is a verdict on this commit.
 *
 * A run still going is worth waiting for rather than duplicating: it is counting down
 * to an answer about this commit, and the wait costs less than a second dispatch. It
 * comes second, so a commit that already passed is not made to wait for a run somebody
 * started afterwards. Among equals the newest wins, because a re-run is the one
 * somebody just asked for.
 */
export function findReusableCiRun(runs: CiRun[], workflow: string, headSha: string): RunRef | undefined {
  const onThisCommit = runs
    .filter((run) => VERDICT_EVENTS.has(run.event))
    .filter((run) => aboutHead(run, headSha))
    .filter((run) => run.path.endsWith(`/${workflow}`));
  const newest = (candidates: CiRun[]): CiRun | undefined =>
    [...candidates].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
  const run = newest(onThisCommit.filter(reusableVerdict)) ?? newest(onThisCommit.filter(waitable));
  return run ? { id: run.id, status: run.status, conclusion: run.conclusion } : undefined;
}

/**
 * The report comment already standing for this head, or `undefined` when there is none.
 *
 * `undefined` also on a read that failed, and the caller then posts a new comment — the
 * same trade the check-run mirror makes (#632, #807): a duplicate is cheaper than a
 * verdict nobody can read, and here the reader is whoever decides what happens next.
 *
 * Only a comment the machinery wrote is considered. `REPORT_HEAD_TAG` in a person's
 * comment is their words about the format, and editing a person's comment is not
 * something a marker in it licenses.
 */
function reportCommentFor(repo: string, number: string, headSha: string): number | undefined {
  let comments: Comment[];
  try {
    comments = listComments(repo, number);
  } catch (error) {
    log(
      "WARN could not read this pull request's thread, so the report is posted as a new comment: " +
        (error as Error).message,
    );
    return undefined;
  }
  // Oldest first, as the API returns them, so the last match is the newest: a head
  // validated twice by two overlapping runs can carry more than one, and the later report
  // is the one to keep moving.
  const standing = comments.filter(
    (comment) =>
      actorOfUserType(comment.user?.type) !== "person" && REPORT_HEAD_TAG.readProse(comment.body ?? "") === headSha,
  );
  return standing[standing.length - 1]?.id;
}

/**
 * Put one report on the thread — one comment per head, moved to say the newest thing.
 *
 * Validation reports on a pull request are the record of a verdict on ONE commit: the
 * failure brief, and the marker notice that replaces it when the tree is waiting for its
 * conflict markers to be resolved. Each was posted unconditionally, so a head validated
 * more than once collected a copy per validation — and the marker notice, re-posted in
 * full on every re-validation of an unresolved tree, had no duplicate check at all (#995).
 *
 * So the head is the slot. A later validation of the same head edits the comment the
 * earlier one left (`REPORT_HEAD_TAG` finds it), whichever of the two reports it now is —
 * the marker notice replaces the brief in place, as it does on a fresh head by posting
 * instead of the brief. A different head posts a new comment, and the old one stays: it is
 * what that commit was told.
 *
 * A failed edit posts instead, with a warning. The alternative — leaving the thread as it
 * is — would lose the report of the verdict that just landed, which is the one thing a
 * caller came here to say.
 */
function postReport(repo: string, number: string, headSha: string, text: string, what: string): void {
  const body = withLLMContext("include", [REPORT_HEAD_TAG.write(headSha), text].join("\n"));
  const standing = reportCommentFor(repo, number, headSha);
  if (standing !== undefined) {
    const updated = updateCommentDetailed(repo, standing, body);
    if (updated.ok) return;
    log(
      `WARN could not update this head's ${what} comment ${standing}, so a new one is posted: ` +
        `${updated.stderr || updated.stdout}`,
    );
  }
  const posted = commentOnDetailed(repo, number, body);
  if (!posted.ok) log(`WARN could not post the ${what} comment: ${posted.stderr}`);
}

/**
 * Leave whoever acts next what they need to act on.
 *
 * The failing job's URL rather than its log: whoever picks this up can fetch what
 * they want from there, and pasting a log costs tokens on every read whether or not
 * the relevant lines are in the part that fits.
 *
 * A red verdict may dispatch a run and still posts this: the URL and the problem
 * list are the record the dispatched run reads, and where nothing was dispatched
 * they are what a person reads instead.
 */
function reportFailure(
  repo: string,
  number: string,
  headSha: string,
  runUrl: string,
  summary: string,
  details: readonly string[] = [],
  /** The line the run URL carries: "Failing run", or the state a no-conclusion verdict's
   *  wait left the run in. See `runStatusLabel`. */
  runLabel = "Failing run",
): void {
  // `summary` is also a step output, which is one line by construction, so the list
  // of problems travels here rather than being folded into it. Whoever acts next
  // needs all of them at once: one per round trip costs a model run each.
  postReport(
    repo,
    number,
    headSha,
    [
      `Atomaton: ${summary}`,
      ...(details.length > 0 ? ["", ...details.map((detail) => `- ${detail}`)] : []),
      "",
      runUrl ? `${runLabel}: ${runUrl}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    "failure",
  );
}

/** How many marker paths the comment names before it summarises the rest. */
const LISTED_MARKERS = 20;

/**
 * Whether the commit whose tree this run scanned is still the pull request's head
 * (#1042).
 *
 * The marker scan is of the tree checked out at the start of the run, and the notice is
 * written after the CI wait — up to forty minutes later. A person resolving those
 * markers and pushing is exactly the change that makes the notice's file list a lie:
 * the head moves, the scanned list is the old commit's, and the pull request reads as
 * waiting for markers nobody can see any more. The read is taken here, at the post.
 *
 * A read that fails answers "still the head", because the alternative is losing this
 * commit's notice on a read nobody could make: the scanned list is true of the commit
 * the verdict judged, and the report is written to that commit's own slot. What the
 * failed read costs is knowing whether it is still the newest commit, and the warning
 * says so.
 */
function scannedHeadIsStillTheHead(repo: string, number: string, headSha: string): boolean {
  const read = readPullRequest<{ headRefOid?: string }>(repo, Number(number), ["headRefOid"]);
  if (!read.known) {
    log(`WARN could not read #${number}'s head again, so the marker notice is posted for ${headSha}: ${read.why}`);
    return true;
  }
  const now = (read.value.headRefOid ?? "").trim();
  if (now === headSha) return true;
  log(
    `#${number}'s head moved to ${now || "(nothing)"} while CI ran, so the conflict-marker notice for ` +
      `${headSha} is not posted: that commit is no longer the head, and the tree that was scanned is not the one a reader sees`,
  );
  return false;
}

/**
 * Say the tree is waiting for its conflict markers to be resolved, and where they are.
 *
 * This replaces the failure brief rather than joining it. The brief says what CI
 * concluded and offers the agent to ask for a fix; neither is the next thing here,
 * because the verdict was decided on a half-merged file and the resolution is an edit
 * rather than a review. The failing run's URL is carried when the verdict was red, so
 * a person who wants to read the run still can without it being the headline.
 *
 * It shares the brief's slot on the thread — one comment per head — because it IS the
 * same question's answer: `postReport` edits whatever this head's report already is.
 *
 * The file list is the actionable half: it is what says where to start, and the update
 * machinery's own conflict list lives in the pull request's body — a place a later
 * push rewrites — so this is the one on the thread that is current for this commit.
 * Capped, because a collision can name hundreds of paths and a comment longer than the
 * work is a comment nobody finishes.
 */
function reportConflictMarkers(
  repo: string,
  number: string,
  headSha: string,
  markers: readonly string[],
  failingRunUrl: string,
  runLabel = "Failing run",
): void {
  const shown = markers.slice(0, LISTED_MARKERS);
  const rest = markers.length - shown.length;
  postReport(
    repo,
    number,
    headSha,
    [
      "Atomaton: this pull request is waiting for its conflict markers to be resolved, so the checks on this tree are not a verdict on the work. Resolve them and push — the checks run their real judgement on the resolved tree.",
      "",
      "Files still carrying markers:",
      ...shown.map((marker) => `- \`${marker}\``),
      ...(rest > 0 ? [`- ...and ${rest} more`] : []),
      ...(failingRunUrl ? ["", `${runLabel}: ${failingRunUrl}`] : []),
    ].join("\n"),
    "conflict-marker",
  );
}

/** A check run as the list read reports it: an id to address, plus what it concluded. */
interface ListedCheckRun extends ReportedCheckRun {
  id: number;
}

/**
 * The check runs on this commit under this name — every one of them, or `null` when the
 * read could not answer.
 *
 * `filter=all` is the reason this read exists. The endpoint's default is `latest`, which
 * answers with one run per name, so the stale mirror a merge is blocked on is exactly
 * the one a default read leaves out.
 *
 * Which of these runs this repository may move is not asked here: `mirrorCheckRuns` says
 * so, from the same reading of a commit's checks that every other consumer makes.
 *
 * `null` rather than `[]` on a failure, because the two lead to different writes: an
 * empty list means no mirror has been written yet and one is created, while an
 * unanswerable read must not be able to look like that. The caller still writes in that
 * case — a commit with no mirror is the #632 merge — but it says so first, and it
 * creates rather than updates, so the worst case is the duplicate this change exists to
 * stop rather than a commit with nothing on it.
 */
function listCheckRuns(repo: string, headSha: string, name: string): ListedCheckRun[] | null {
  const path =
    `repos/${repo}/commits/${headSha}/check-runs` +
    `?check_name=${encodeURIComponent(name)}&filter=all&per_page=100`;
  // `ghRead`, because a blip here must not read as "no mirror yet".
  const { code, stdout, stderr } = ghRead("api", path);
  if (code) {
    log(`WARN could not list the check runs named "${name}" on ${headSha.slice(0, 7)}: ${stderr || stdout}`);
    return null;
  }
  try {
    const { check_runs = [] } = JSON.parse(stdout || "{}") as { check_runs?: ListedCheckRun[] };
    // `check_name` narrows server-side; this keeps a server that ignored the parameter
    // from handing back every check on the commit.
    return check_runs.filter((run) => run.name === name);
  } catch {
    log(`WARN the check runs named "${name}" on ${headSha.slice(0, 7)} were not JSON`);
    return null;
  }
}

/**
 * Send one check-run write — a `POST` that creates it or a `PATCH` that moves the one
 * already there — retrying a failed write once.
 *
 * Transport only: what goes in the body is the caller's, and a creation's body is built
 * by `mirrorCheckRunBody` so the marker identifying it cannot be left out.
 *
 * A failed write used to be a `WARN` and nothing else — the run went on to exit green,
 * the required context was absent from the commit, and a pull request could be handed
 * to a person who then could not merge it (#632). The `::error::` puts the failure
 * where the run's own summary is read and names the context, so "which check is
 * missing" does not have to be worked out from the commit afterwards.
 *
 * The exit code deliberately does not follow it. The steps after this one read this
 * script's outputs through `if:` conditions, so a red step stops the chain — the
 * verdict is never dispatched, the run's result is never posted — over a failure whose
 * only consequence is that the commit is not yet mergeable. `lib/handoff-validation.ts`
 * is the other half: it looks for exactly this gap when a turn reaches a person.
 */
function sendCheckRun(
  repo: string,
  headSha: string,
  name: string,
  conclusion: string,
  verb: "POST" | "PATCH",
  path: string,
  fields: CheckRunFields,
): void {
  const send = () =>
    gh("api", "--method", verb, path, ...Object.entries(fields).flatMap(([key, value]) => ["-f", `${key}=${value}`]));

  let written = send();
  if (written.code) {
    log(`WARN could not write check "${name}" as ${conclusion}: ${written.stderr || written.stdout}; retrying once`);
    written = send();
  }
  if (written.code) {
    console.error(
      `::error::could not write the required check "${name}" on ${headSha.slice(0, 7)}: ` +
        `${written.stderr || written.stdout}`,
    );
    return;
  }
  log(verb === "PATCH" ? `updated check "${name}" as ${conclusion}` : `wrote check "${name}" as ${conclusion}`);
}

/**
 * The names the verdict is mirrored under on the head commit.
 *
 * The required contexts the base branch names are in the list when there are any — the
 * ruleset is what the mirror exists to satisfy. And `CHECK_JOB_NAME` is always, in
 * addition, because on every base branch that requires no checks — a stacked pull request
 * merging into another issue's branch, the shape the tree delivers through — the required
 * list is empty, the loop below would write nothing, and the verdict CI reached would be
 * recorded nowhere: the dispatched check run lands on the commit the workflow ran at (the
 * default branch's), not on the head the pull request carries, so no reader of the head
 * — `get_check_runs` from a run, a person's Checks tab, the merge machinery — could ever
 * see what CI said. The issue that met this shape (#910) read a green round as "no check
 * ever ran".
 *
 * The name is the machinery's own one (see `required-check.ts`): the same name a shipped
 * ruleset requires, so the mirror a stacked base's verdict writes is the same kind of
 * fact main's ruleset would ask for — an unrequired check run on the head, and a
 * truthful one.
 *
 * Duplicates are removed with first-wins order, so a ruleset already naming
 * `CHECK_JOB_NAME` adds nothing.
 */
export function mirrorNames(requiredContexts: readonly string[]): string[] {
  return [...new Set([CHECK_JOB_NAME, ...requiredContexts])];
}

/**
 * Write the mirrored check run for one required context, moving the one already on the
 * commit rather than adding another beside it. The Checks API, not a workflow's own
 * check: see the header, only this form satisfies a required status check for an agent's
 * pull request.
 *
 * ## Why it updates instead of posting again
 *
 * It used to `POST` unconditionally, so every validation left another check run of the
 * same name on the same commit and none of them was ever revisited. A re-run of the CI
 * job updates the workflow's OWN check run and reaches no mirror, so a failing mirror
 * written before the re-run stays the newest thing the mirror ever said — and GitHub
 * documents repeated job names as producing "ambiguous status check results" that block
 * a pull request from being merged. #807 is that shape: a failing mirror from 11:43:38
 * and a green re-run of the job on the same head at 12:08:33, and the merge API still
 * answering `Required status check atomaton-check is failing`.
 *
 * So this is a single check run per commit and context, and a later verdict moves it:
 * whatever a ruleset reads among the mirrors of that name, it reads the verdict this
 * validation reached. The stale ones already on a commit are moved too — a head left
 * stuck by the old behaviour is repaired by the next validation rather than needing a
 * new push, which is what makes this fix reach the commits it is about.
 */
function writeCheckRun(repo: string, headSha: string, name: string, conclusion: string): void {
  const listed = listCheckRuns(repo, headSha, name);
  // Which of these runs is this repository's to write. The identification is not this
  // script's rule to hold: `standing-verdict.ts` is where a mirror is told apart from a
  // workflow's own run of the same name, and every other consumer of a commit's checks
  // reads it there.
  const mirrors = listed === null ? [] : mirrorCheckRuns(listed);
  // Every mirror of this name, not the newest: which one a ruleset reads is not
  // something this script can see, and a verdict that only one of them carries would
  // leave the question open again.
  const stale = mirrors.filter((run) => run.status !== "completed" || run.conclusion !== conclusion);
  if (stale.length > 0) {
    for (const run of stale) {
      sendCheckRun(repo, headSha, name, conclusion, "PATCH", `repos/${repo}/check-runs/${run.id}`, {
        conclusion,
      });
    }
    return;
  }
  if (mirrors.length > 0) {
    log(`check "${name}" is already ${conclusion} on ${headSha.slice(0, 7)}`);
    return;
  }

  sendCheckRun(
    repo,
    headSha,
    name,
    conclusion,
    "POST",
    `repos/${repo}/check-runs`,
    // Carries what a later validation recognises its own earlier run by, as a field of
    // the body rather than an argument: the marker the read in `standing-verdict.ts`
    // recognises cannot be left out. See `mirror-checks.ts`.
    mirrorCheckRunBody(name, headSha, "completed", conclusion),
  );
}

/**
 * Tell the person who asked for this run that CI is actually running, and where to
 * watch it.
 *
 * A person's `/agent` on a pull request is handed to validation, and the wait is
 * minutes long; a person who typed a command and saw nothing happen has no way to
 * tell a queued run from a broken workflow. So validation itself says the one fact
 * that is true while the run goes -- and nothing more. It does not name the agent
 * that will work next, because a verdict dispatches only where the thread's ball
 * says a call is waiting, and a name written here would promise a run the result
 * may not start. The workflow-side comment this replaces promised the agent
 * unconditionally, and said it even when CI was never going to run -- validation
 * reuses a run that already finished, so its most common case was a promise about a
 * wait that did not exist (#271).
 *
 * Person-asked only. An agent's push already knows its validation is running -- the
 * tool that started it says so in its result -- and a comment on every push would be
 * noise on the thread the agent is working in. A reused completed run says nothing
 * either: the person's own command is the record the run was asked for, the verdict
 * that reuse returns is seconds old, and wherever the hold lets a run start at all,
 * it starts seconds later. There is no wait left to describe.
 *
 * #471 is why the reused case has to include GitHub's own `pull_request` run: with
 * that run out of `findReusableCiRun`'s candidates, a green pull request went on to be
 * dispatched a second time and this comment appeared under a page of green checks.
 * Fixing the reader is what keeps this comment off that thread at all.
 */
function notifyCiWaiting(repo: string, number: string, askedByPerson: boolean, runUrl: string): void {
  if (!askedByPerson) return;
  const body = withLLMContext(
    "exclude",
    `Atomaton: CI is running on this pull request (${runUrl}). Its result decides who works next.`,
  );
  const posted = commentOnDetailed(repo, number, body);
  if (!posted.ok) log(`WARN could not post the CI-waiting comment: ${posted.stderr}`);
}

/**
 * What the wait for CI came back with.
 *
 * `runId` and `runStatus` are what a verdict about an EMPTY conclusion needs and what the
 * conclusion itself cannot carry: which run the wait was on, and what GitHub said about
 * it. `runStatus` is the run's own word — `queued`, `in_progress`, and `completed` when a
 * run ended without a conclusion — and "" only when no run of the workflow could be found
 * for the commit at all, which is the one case where nothing may be said about a run.
 */
interface CiWait {
  conclusion: string;
  /** The run this wait was on, or 0 when none was found. */
  runId: number;
  /** GitHub's status word for that run; "" only when no run was found at all. */
  runStatus: string;
  /** Where to watch it; "" when there is no run to name. */
  runUrl: string;
  /** Why the check workflow could not be started; "" when it was. */
  refused: string;
}

/**
 * The line a run URL carries, in the words of the status read when the wait ended.
 *
 * `queued` is a run that never started, and this comment is posted seconds after the
 * expiry that gave up on it — so it is the one place a person is told whether CI stalled
 * or was simply slow. It used to say "Run still in progress" for both (#1158), which is a
 * claim about a run that had not begun.
 *
 * The line is only ever read under a failing verdict, so a run that DID conclude is the
 * failed run, whatever word GitHub used for it. The interesting arm is `completed` with no
 * conclusion: the run is over and no answer came out of it, which is neither "still" nor
 * red as a CI result.
 */
function runStatusLabel(conclusion: string, runStatus: string): string {
  const status = runStatus.trim().toLowerCase();
  if (conclusion !== "" || status === "") return "Failing run";
  if (status === "completed") return "Run finished without a conclusion";
  return `Run still ${status.replace(/_/g, " ")}`;
}

/**
 * Dispatch CI and wait for it, or reuse a run that already passed, returning what
 * it concluded.
 *
 * A run that already passed on this commit is reused rather than duplicated. CI is
 * dispatched more than once for the same commit -- `create_pr`, `commit_and_push`,
 * a person's `/agent` comment, and `check_merge_readiness` each start a validation --
 * and each used to run CI again from scratch. A pass is the one answer that cannot have
 * changed between them; a failure is re-asked, because what it says may be about the
 * default branch rather than about this tree. See `findReusableCiRun`.
 *
 * When there is something to wait for -- a run already going, or one this call
 * dispatched -- it says so through `notifyCiWaiting`, which holds the rules for when
 * that comment is worth a person's thread and when it is noise.
 *
 * The wait itself only ever follows a `workflow_dispatch` run, which is what
 * `waitable` decides and why: a `pull_request` run of an agent's pull request is a
 * hold that never counts down. Its concluded shape is a verdict and is reused, where it
 * passed.
 *
 * A function rather than the body of `main`, so the one caller that must NOT run it
 * — a pull request whose own `.github/atomaton/` is broken — can skip it by not
 * calling it, instead of by an early return that would also skip writing the
 * checks and the comment.
 *
 * An empty `conclusion` means the run timed out, was cancelled, or was never
 * found. That is deliberately not an error here: `decideValidationOutcome` has a
 * verdict for it that dispatches nobody.
 *
 * ## A refused dispatch form is not a conclusion either
 *
 * `ciDispatchArgs` can answer that there is no form to start CI in, and the two kinds
 * of refusal are this script's to answer differently (`CiDispatchForm` says why):
 *
 * - `machinery` -- this side could not answer, so no run exists and none may be
 *   invented. The check did not happen, which is what exit 2 is for in
 *   `atomaton-validate-pr.wac.ts` (`1` is a verdict; anything above it means no
 *   verdict was reached). Nothing is written on the pull request.
 * - `workflow` -- the default branch's copy of the check workflow cannot check this
 *   commit out. The pull request's verdict is still decided, so it comes back as
 *   `dispatch-refused` rather than an exit: failing checks, and a brief whose sentence
 *   is the reason. A pull request refused this way is one whose checks never ran, and
 *   that has to block a merge and reach whoever reads it.
 */
function runCiAndWait(
  repo: string,
  number: string,
  workflow: DispatchableWorkflow,
  branch: string,
  headSha: string,
  timeoutSeconds: number,
  askedByPerson: boolean,
): CiWait {
  const runUrlFor = (id: number): string => `https://github.com/${repo}/actions/runs/${id}`;
  // The run's OWN status word, `completed` included. It is the only field that can tell a
  // run GitHub finished without recording a conclusion apart from a search that found no
  // run at all: both reach the verdict with an empty conclusion, and reporting "" for the
  // finished one made the brief deny a run it printed the URL of (#1158).
  const found = (run: { id: number; status: string }, conclusion: string | null): CiWait => ({
    conclusion: conclusion ?? "",
    runId: run.id,
    runStatus: run.status,
    runUrl: runUrlFor(run.id),
    refused: "",
  });

  // ONE read, scoped server-side to this workflow, because both callers below want only
  // runs of it: an unfiltered list is a bounded page, and on a busy repository the
  // just-dispatched run would not be on the first page -- the poll would never find it,
  // and validation would report "no conclusion" and write a failing check. Naming the
  // workflow narrows the list to a handful per commit, which no longer needs a
  // `head_sha` filter to be useful -- and cannot use one: the run this script dispatches
  // now runs on the DEFAULT branch, so its `head_sha` is that branch's head and the
  // commit under test is only in its title (`aboutHead`). Filtering by `head_sha` here
  // would make the dispatched run invisible to the very poll waiting for it.
  //
  // No event filter, because the answer spans events: `pull_request` is where a
  // project's own CI reports on the commit, and asking only for `workflow_dispatch` is
  // what made this script unable to see a green PR (#471). Which events count is
  // `findReusableCiRun`'s decision, and putting it there keeps this call one read.
  const listRuns = (): CiRun[] => {
    // `ghRead`, because this is a read: a blip here would otherwise parse as "no runs
    // for this commit", which is the answer that dispatches a duplicate.
    const listed = ghRead("api", `repos/${repo}/actions/workflows/${workflow}/runs?per_page=100`).stdout;
    const { workflow_runs = [] } = JSON.parse(listed || "{}") as { workflow_runs?: CiRun[] };
    return workflow_runs;
  };

  // Adopt a run already answering for this head only where it passed. `findReusableCiRun`
  // has excluded the runs that concluded anything else -- a failure may have been decided
  // by the default branch rather than by this tree, and reusing it is what kept such a
  // commit red forever (#811). That leaves GitHub's own `pull_request` run too, which is
  // what keeps a pull request already showing green from being run a second time (#471).
  const existing = findReusableCiRun(listRuns(), workflow, headSha);
  if (existing?.status === "completed") {
    log(`reusing CI run ${existing.id} for ${headSha.slice(0, 7)}: ${existing.conclusion}`);
    return found(existing, existing.conclusion);
  }

  // A run already going for this commit is waited for rather than duplicated. It is
  // the same commit and the same workflow, so a second run would answer the same
  // question twice.
  const alreadyRunning = existing !== undefined && existing.status !== "completed";
  const since = new Date().toISOString();
  // The person asked for a run and got silence so far; this is where a wait became
  // a fact, so this is where they are told. A reused run never reaches this, which
  // is the point -- see `notifyCiWaiting` for who is told and who is not.
  let notified = alreadyRunning;
  if (alreadyRunning) {
    log(`CI run ${existing.id} is already ${existing.status} for ${headSha.slice(0, 7)}; waiting for it`);
    notifyCiWaiting(repo, number, askedByPerson, runUrlFor(existing.id));
  } else {
    // `dispatchWorkflow` rather than a `gh workflow run` built here. This is the sixth
    // stand-in for the same hole — GitHub starts no workflow run for an event its own
    // token triggered — and the only one that cannot live in `adapters/actions/dispatch-targets.ts`,
    // because it has to RECOGNISE the run it started (see `pickDispatchedRun`: `gh
    // workflow run` returns nothing identifying, so the wait below matches on the head
    // commit and start time). What it shares is the call AND the arguments:
    // `ciDispatchArgs` is the one statement of which dispatch form is valid -- the head
    // commit as `pr_head`, the branch only where the project declared its own workflow,
    // and a refusal with a reason everywhere else.
    const dispatch = ciDispatchArgs(repo, workflow, headSha, branch);
    if (dispatch.form === "refused") {
      log(`::error::${dispatch.reason}`);
      if (dispatch.kind === "machinery") {
        // No form to start CI in, and no run to wait for: the check did not happen.
        // Exit 2 rather than a verdict, so the workflow's steps never read this as one
        // (see this function's doc). Nothing is written on the pull request, which is
        // the half that keeps a failed read from looking like a red verdict.
        process.exit(2);
      }
      return { conclusion: "", runId: 0, runStatus: "", runUrl: "", refused: dispatch.reason };
    }
    // Fatal here, unlike everywhere else that dispatch is best-effort: this function's
    // whole purpose is the verdict CI gives, and there is none without a run.
    if (!dispatchWorkflow(`validate-pull-request: CI for ${branch}`, workflow, dispatch.args, log)) {
      process.exit(1);
    }
  }

  const deadline = Date.now() + timeoutSeconds * 1000;
  while (Date.now() < deadline) {
    Bun.sleepSync(10_000);
    // A run that was already going is matched by id, not by `since`: it started
    // before this validation did, so `pickDispatchedRun`'s start-time filter would
    // never see it.
    const run = alreadyRunning
      ? listRuns().find((candidate) => candidate.id === existing.id)
      : pickDispatchedRun(listRuns(), headSha, since);
    if (!run) continue;
    // First sight of a run this call dispatched: say where to watch it, while it is
    // still going. A first sighting that is already completed says nothing -- "CI is
    // running" posted after it finished is the same lie the workflow-side comment
    // told -- and the verdict follows within seconds either way.
    if (!notified && run.status !== "completed") {
      notifyCiWaiting(repo, number, askedByPerson, runUrlFor(run.id));
      notified = true;
    }
    if (run.status !== "completed") continue;
    const concluded = run.conclusion ?? "";
    log(`CI run ${run.id} concluded ${concluded}`);
    return found(run, concluded);
  }

  // The read the last poll can miss: the loop above may end 10s short of a completion
  // it was still sleeping when it happened. One more list read, same match as inside
  // the loop; a run that has by now concluded IS the verdict — measured on run
  // 46879864483 of #859's first head: dispatched 12:19, finished green 34m18s later
  // (~12:53), against its validation's 1800s wait that had expired at ~12:47 and
  // posted "a human should look" at 12:49 — four minutes before the verdict landed,
  // which nothing else then read, because nothing else republishes a late verdict.
  //
  // Still in flight at this point, the run's URL comes back with the empty conclusion:
  // the no-conclusion comment then names the run a person should watch instead of
  // claiming nothing was running.
  const finishedLate = alreadyRunning
    ? listRuns().find((candidate) => candidate.id === existing.id)
    : pickDispatchedRun(listRuns(), headSha, since);
  if (finishedLate) {
    if (finishedLate.status === "completed") {
      log(`CI run ${finishedLate.id} concluded ${finishedLate.conclusion}, found after the wait had ended`);
      return found(finishedLate, finishedLate.conclusion);
    }
    log(`no conclusion within ${timeoutSeconds}s; run ${finishedLate.id} is still ${finishedLate.status}`);
    return {
      conclusion: "",
      runId: finishedLate.id,
      runStatus: finishedLate.status,
      runUrl: runUrlFor(finishedLate.id),
      refused: "",
    };
  }
  log(`no conclusion within ${timeoutSeconds}s, and the run this dispatch started was not found`);
  return { conclusion: "", runId: 0, runStatus: "", runUrl: "", refused: "" };
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      repo: { type: "string" },
      number: { type: "string" },
      branch: { type: "string" },
      "def-dir": { type: "string" },
      "deliverable-report": { type: "string" },
      "cannot-check": { type: "string" },
      "head-tree": { type: "string" },
      "asked-by-person": { type: "string" },
      ask: { type: "string" },
      "timeout-seconds": { type: "string" },
    },
  });

  const repo = values.repo ?? "";
  const branch = values.branch ?? "";
  const defDir = values["def-dir"] ?? "";
  if (!repo || !branch || !defDir) {
    console.error(
      "usage: validate-pull-request.ts --repo owner/name --number N --branch B " +
        "--def-dir DIR --deliverable-report FILE --cannot-check FILE --head-tree DIR",
    );
    process.exit(1);
  }
  // The workflow this project calls CI. Read here, through the typed reader, rather
  // than handed in by the step that runs this: a name that arrives as a string is a
  // second answer to a question `checks.your_workflow` already answers, and the
  // fallback used to be written on both sides with nothing keeping them equal. The
  // reader answers a `DispatchableWorkflow`, so this is also where the name becomes
  // one Atomaton may start.
  const workflow = getWorkflowName("ci", DEFAULT_CI_WORKFLOW);

  // One roster for the whole verdict: the thread's routing and the pull request's
  // origin tag are resolved against the same definitions directory, and it is read
  // once however many names the thread turns out to carry.
  const resolver = agentResolver(defDir);

  // Read before anything is decided, and an absent file stops the run. The step
  // that writes it writes it unconditionally, including empty, so absence means the
  // step did not run — and "we did not check" must never be able to look like
  // "there was nothing wrong". Same reasoning as `required.known` below.
  const reportPath = values["deliverable-report"] ?? "";
  if (!reportPath) {
    console.error("usage: validate-pull-request.ts ... --deliverable-report FILE");
    process.exit(1);
  }
  if (!existsSync(reportPath)) {
    log(`cannot validate: no deliverable report at ${reportPath}`);
    process.exit(1);
  }
  const deliverableProblems = readFileSync(reportPath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (deliverableProblems.length > 0) {
    log(`the deliverable is inconsistent (${deliverableProblems.length} problem(s)); CI will not be dispatched`);
  }

  // The other answer the same check gives (#1185): it could not be performed. Read with
  // the report's own rule and for its reason — the step writes this file unconditionally
  // too, so absent means the step did not run — while a file that is there and empty is
  // the ordinary case, where the report above is the whole answer.
  const cannotCheckPath = values["cannot-check"] ?? "";
  if (!cannotCheckPath) {
    console.error("usage: validate-pull-request.ts ... --cannot-check FILE");
    process.exit(1);
  }
  if (!existsSync(cannotCheckPath)) {
    log(`cannot validate: no deliverable check report at ${cannotCheckPath}`);
    process.exit(1);
  }
  const cannotCheck = readFileSync(cannotCheckPath, "utf8").trim();
  if (cannotCheck !== "") {
    log(`the deliverable could not be checked (${cannotCheck}); CI will not be dispatched`);
  }

  // Measured before anything reads CI, and an absent tree stops the run for the same
  // reason an absent report does: "we did not look" must never be able to read as "there
  // was nothing to find". Markers are what makes a tree unjudgeable, so they are the
  // first thing said about it.
  const headTree = values["head-tree"] ?? "";
  if (!headTree || !existsSync(headTree)) {
    log(`cannot check for conflict markers: no pull request tree at ${headTree || "(nothing given)"}`);
    process.exit(1);
  }
  const conflictMarkers = findConflictMarkers(headTree);
  if (conflictMarkers.length > 0) {
    log(
      `the pull request's tree carries conflict markers in ${conflictMarkers.length} file(s): ` +
        "the checks are reporting on a half-merged tree, not on the work",
    );
  }

  // Two fields, and the fields are the question: the commit CI runs against and the
  // branch whose rules say what passing means. A failed read is NOT "no head SHA" —
  // this script mirrors one check run per required context and decides with `every()`,
  // so a read treated as empty would report a failing run as passed. It stops instead.
  const prRead = readPullRequest<{ headRefOid?: string; baseRefName?: string }>(
    repo,
    Number(values.number),
    ["headRefOid", "baseRefName"],
  );
  if (!prRead.known) log(prRead.why);
  const headSha = prRead.known ? (prRead.value.headRefOid ?? "") : "";
  const baseRef = prRead.known ? (prRead.value.baseRefName ?? "") : "";
  if (!headSha) {
    log("could not read the pull request's head SHA");
    process.exit(1);
  }

  // An unknown answer stops the run rather than standing in for "nothing is
  // required". This is the caller that cannot treat the two alike: it mirrors one
  // check run per required context, and `passed` below is `every()` over that
  // list, which is `true` for an empty one. So a failed read would report a
  // FAILING run as passed and suppress the failure comment that names the defect.
  const required = readBranchRules(repo, baseRef);
  if (!required.known) {
    log(`cannot validate: ${required.why}`);
    process.exit(1);
  }
  const requiredContexts = required.contexts;
  log(`required contexts on ${baseRef}: ${requiredContexts.join(", ") || "(none)"}`);
  if (!required.enforceable) {
    // Not a misconfiguration and not something to fix: a free account cannot have
    // branch rules on a private repository, and this template is meant to be adopted
    // by people who have one. The verdict below is still decided by what CI actually
    // concluded, so a red run still fails and still posts its brief. What is gone is
    // GitHub refusing the merge -- merge_pr holds that line instead, and says so.
    log(`::notice::${required.why}. Atomaton enforces the CI result itself when merging.`);
  } else if (requiredContexts.length === 0) {
    // A different situation, and worth saying once: the rules ARE readable and
    // require nothing. That is usually a ruleset nobody imported rather than a
    // decision, so it reads as a warning where the case above reads as a notice.
    log(
      `::warning::${baseRef} requires no status checks, so CI results gate nothing here. ` +
        "Import .github/atomaton/rulesets/main.json if that was not intended.",
    );
  }

  // Not dispatched at all when the deliverable itself is inconsistent. CI would
  // either fail for an unrelated-looking reason or pass and say nothing, and the
  // verdict is decided either way: `decideValidationOutcome` reads the problems
  // first and never looks at a conclusion.
  const ci: CiWait =
    deliverableProblems.length > 0 || cannotCheck !== ""
      ? { conclusion: "", runId: 0, runStatus: "", runUrl: "", refused: "" }
      : runCiAndWait(
          repo,
          values.number ?? "",
          workflow,
          branch,
          headSha,
          Number(values["timeout-seconds"] ?? "2400"),
          isTrue(values["asked-by-person"]),
        );
  const { conclusion, runId, runStatus, runUrl } = ci;

  // A no-conclusion with a URL to name is the wait that ran out against a run that never
  // reached one, which is a different sentence addressed at a different reader than the
  // failed run's brief is — and the words have to be the run's own: a run GitHub still had
  // queued had not started, and the line calling it "in progress" was the lie #1158
  // reports. See `runStatusLabel`.
  const runLabel = runStatusLabel(conclusion, runStatus);

  // Read after the wait, so the thread's answer is for the moment the verdict is
  // decided, not the moment the push landed. One read answers both questions the
  // routing asks of the thread: who its newest call names (the body's line as the
  // fallback), and where the ball sits -- the hold the green verdict's dispatch
  // gates on. See `latestRequestOn`.
  //
  // A read that fails is answered `unreadable` rather than fatal, deliberately
  // unlike the reads above: by this point CI has run, the checks must be written
  // either way, and the hold's unreadable arm is the direction that starts nothing
  // -- the same answer the guard gives when it cannot tell.
  let hold: ThreadHold;
  let threadRequest: ThreadRequest | undefined;
  try {
    threadRequest = latestRequestOn(repo, values.number ?? "", resolver);
    hold = threadRequest.hold;
  } catch (e) {
    log(`could not read the thread for the routing gate: ${(e as Error).message}`);
    hold = { kind: "unreadable" };
  }
  // The ask this validation was started for (#822): the person's command, the push
  // comment, the run's own `awaiting-checks` result. Two things below are judged against
  // it — the failure brief's sentence, and the take-down of a command no run is coming
  // for — and it is also the identity of the run this verdict starts (#285), which is why
  // it is read here rather than after the verdict.
  const askId = Number((values.ask ?? "").trim());
  // WHICH request the dispatched run answers (#1230). The starting ask wins where there is
  // one: it is the identity the wait was armed against, and re-deriving it from the thread
  // would answer about a different ask. Where this validation was armed by nothing — a
  // `commit_and_push` push, a merge — the thread's newest request is the answer, and its
  // claim is what makes the body's `/<agent>` line nameable at all. That is the case which
  // used to arrive at the dispatcher as an empty ask and start nobody in silence.
  const requestClaim: RequestClaim | undefined =
    Number.isInteger(askId) && askId > 0 ? { kind: "comment", id: askId } : threadRequest?.newestRequest?.claim;
  const reviewerRequest: ResolvedRequest | undefined =
    threadRequest?.newestRequest === undefined || requestClaim === undefined
      ? undefined
      : { agent: threadRequest.newestRequest.agent, claim: requestClaim };
  // Degraded rather than fatal, unlike the reads above: by this point CI has run and the
  // verdict is mostly decided, and an empty body only means the origin agent is unknown.
  const bodyRead = readPullRequest<{ body?: string }>(repo, Number(values.number), "body");
  const prBody = bodyRead.known ? (bodyRead.value.body ?? "") : "";
  // A tag naming an agent with no definition is the same answer as no tag: a person
  // cannot ask for it, and the summary must not offer a name nothing can start.
  const engineerAgent = addresseeOf(resolver(ORIGIN_AGENT_TAG.readProse(prBody) ?? ""));

  // A refused dispatch form rides as its own field rather than joining the deliverable
  // problems: both mean "CI was not run", and the verdict they produce differs only in
  // what it says about why. The other kind of refusal never reaches here -- it ends the
  // run in `runCiAndWait`, because a read that failed must not become a verdict. See
  // `CiDispatchForm` for which is which.
  const outcome = decideValidationOutcome({
    conclusion,
    reviewerRequest,
    engineerAgent,
    hold,
    deliverableProblems,
    cannotCheck,
    dispatchRefused: ci.refused,
    // Only the no-conclusion verdict reads this, and it reads it for the one thing the
    // empty conclusion cannot say: whether CI never started, was still going, or was not
    // there at all.
    ciRunStatus: runStatus,
  });

  // One check run per required context, all carrying the same conclusion. The list
  // is this script's — it read the ruleset — and the conclusion is the domain's, in
  // one direction: a context passes when the verdict is `passed` and on no other.
  //
  // It used to arrive as a list on the outcome, one entry per context each holding
  // that same answer, and this script then had two places to read it from. It read
  // the wrong one; see `contextsPassed`.
  //
  // And the list is never empty: `mirrorNames` adds `CHECK_JOB_NAME` beside whatever
  // the ruleset requires, so the head commit carries the verdict on every base branch —
  // a stacked pull request's included, where the required list is empty and nothing
  // would otherwise be written anywhere readable from the head (#910).
  const conclusionForContexts = contextsPassed(outcome.verdict) ? "success" : "failure";
  for (const name of mirrorNames(requiredContexts)) writeCheckRun(repo, headSha, name, conclusionForContexts);

  // The hold markers this pull request was being validated under (#965), taken back before
  // the brief is posted.
  //
  // A validation puts a hold on the pull request — `commit_and_push`'s push comment,
  // `create_pr`'s marker, `check_merge_readiness`'s marker — because until its verdict
  // lands a person's comment there would race the run whose result decides what happens
  // next. A verdict that dispatches NOBODY is the end
  // of that: no run is coming to take the hold up, and a marker left standing would keep the
  // newest event `asked` forever — the guard would remove every comment a person writes on
  // this pull request, with a notice telling them to wait for a run nobody asked for.
  //
  // A marker a run has claimed stays: the push comment is also the ask the re-validated run
  // took up, so deleting it would erase the record of work that started.
  if (outcome.next === undefined) {
    takeDownUnclaimedHoldMarkers({ repo, number: values.number ?? "", log });
  }

  // The failure brief's sentence, judged on the thread as it reads NOW (#1041).
  //
  // The verdict decided "nothing was dispatched" from a read taken after the CI wait;
  // this brief is written seconds later, behind the check-run writes and the hold
  // markers' take-down, and a parallel validation can have dispatched a run — and
  // claimed the turn — in between. The shared handover judgment is asked on a read
  // taken here, with the ask as this validation's own identity; a verdict that started
  // somebody carries no such clause to judge, and one that names no ask has no identity
  // to judge against.
  const brief =
    outcome.handOver === undefined
      ? outcome.summary
      : failureBrief(
          outcome.handOver,
          // `nodeClosed: false`: this brief is the record of what the verdict concluded, not
          // a handover whose words a closure replaces. A pull request closed while CI ran
          // still needs its failure written down, and the judgment's closure rule would
          // report the closure as "a newer turn" instead of the reason CI failed.
          threadStandingOn({ repo, number: values.number ?? "", nodeClosed: false }),
          Number.isInteger(askId) && askId > 0 ? { newest: askId, ask: askId } : {},
        );

  // Posted whenever CI did not pass: the failing-run URL and the problem list are
  // what whoever acts next needs, whether that is the run this verdict dispatches or
  // the person its mention reaches.
  //
  // Read from the verdict, not re-derived from `checks`. It used to be
  // `checks.every((c) => c.conclusion === "success")`, which is `true` for the
  // empty list a base branch with no required checks produces -- so a failing
  // run posted no comment and the engineer was dispatched with no brief.
  //
  // A tree carrying conflict markers says its own thing instead. The brief would
  // report the markers as the conclusion (`Multiline implicit key`, a compile error
  // inside a half-merged file) and name an agent to fix work that is not what is
  // missing, which is the confusion the marker comment exists to end. The verdict,
  // the check runs and the dispatch are untouched — only which comment is posted.
  //
  // The marker notice is built from a scan taken at the START of the run, and the head
  // can move during the CI wait (#1042): a person resolving the markers and pushing is
  // exactly the change that makes the old file list a lie. So the head is read again
  // here, and where it moved nothing is posted — the new head's own validation is the
  // one that can say whether IT is waiting.
  if (conflictMarkers.length > 0) {
    if (scannedHeadIsStillTheHead(repo, values.number ?? "", headSha)) {
      reportConflictMarkers(
        repo,
        values.number ?? "",
        headSha,
        conflictMarkers,
        outcome.verdict !== "passed" ? runUrl : "",
        outcome.verdict !== "passed" ? runLabel : "",
      );
    }
  } else if (outcome.verdict !== "passed") {
    reportFailure(repo, values.number ?? "", headSha, runUrl, brief, deliverableProblems, runLabel);
  }

  // The last thing this run does with the ask it was started for (#822).
  //
  // An ask is a person's command comment, and this validation was the only thing that
  // would ever have turned it into a run: the dispatch step below is gated on
  // `next_agent`, and nothing else listens for that comment. Where the verdict
  // dispatches nobody, the comment is therefore left on the thread as a request
  // nobody is answering — the residue the reporter of #822 found on a pull request
  // where a `/reviewer` and an `/engineer` arrived fifteen seconds apart, the newer
  // one having taken the turn.
  //
  // After the brief, not before: what CI concluded is the record whoever reads the
  // pull request next needs, and a take-down notice above it would bury it. Red,
  // no-conclusion, deliverable-invalid and deliverable-unchecked all reach here; a green
  // verdict that dispatches nobody is the same residue with a nicer verdict. The unchecked
  // one is #1185's: the run that could not judge the tree used to die before any of this,
  // leaving the command above exactly as it found it.
  //
  // Only a person's ask, and only the narrow reading that can delete: the take-down
  // checks the author and the body itself, and keeps anything claimed or answered in
  // the meantime. An agent-asked validation names a machinery comment as its ask, and
  // does not get here at all.
  if (outcome.next === undefined && isTrue(values["asked-by-person"]) && Number.isInteger(askId) && askId > 0) {
    takeDownPersonCommand({ repo, number: values.number ?? "", askId, reason: outcome.summary, log });
  }

  writeStepOutput({
    next_agent: outcome.next === undefined ? "" : addresseeName(outcome.next.agent),
    // How the thread carries the request this verdict hands the turn to (#1230). The
    // dispatch step passes both on, and `dispatchRunner` verifies THAT request at the
    // moment it starts the run: a comment by id (#283/#285 — unchanged), or the pull
    // request's own body, whose `/<agent>` line has no comment to name it and used to
    // reach the dispatcher as an empty ask and be skipped in silence.
    next_claim_kind: outcome.next?.claim.kind ?? "",
    next_claim_id: outcome.next?.claim.kind === "comment" ? String(outcome.next.claim.id) : "",
    conclusion,
    // The run this wait was on, so the expiry that follows a no-conclusion verdict can
    // read that run AT ITS OWN MOMENT and say what it is doing — the one fact this
    // comment's read is too old to carry (#1158). Empty when no run was found.
    ci_run: runId > 0 ? String(runId) : "",
    // Whether the verdict this run judged the work `passed`, passed to the dispatch as
    // `--verdict-passed`. The answers-request check reads it when the thread's last
    // event is the dispatched agent's own `returned` verdict: green confirms it (#282 —
    // the same reviewer, the same head, again), red refutes it (the "done" the opener
    // left on its own push was wrong about the work). The thread cannot carry
    // this — a verdict comment does not name the commit it judged — so the caller that
    // judged it supplies it.
    verdict_passed: contextsPassed(outcome.verdict),
    // Whether this verdict leaves the pull request in a person's hands with nobody to
    // start (#821): green, no agent named, and a thread whose ball is free or parked.
    // The workflow reads it to move the turn labels, so a pull request opened with
    // `reviewer: ""` stops looking unattended the moment CI says it is ready. It is a
    // step output rather than something the label step re-derives, because the hold is
    // read here and re-reading it after the dispatch step could see a thread this
    // validation just changed.
    hand_to_person: handsToPerson(outcome, hold),
    summary: outcome.summary,
    // Whether the deliverable check could be performed at all (#1185). The workflow reads
    // it to keep the no-conclusion hand-back away: `conclusion` is empty for this verdict
    // too, and that step's sentence — the checks this wait was for never concluded — is
    // about a run that never finished rather than a check that was never asked for.
    cannot_check: cannotCheck !== "",
  });
}

if (import.meta.main) main();
