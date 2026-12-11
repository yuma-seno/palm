/**
 * pr-read.ts — the reading family: a pull request and its diff, its reviews and review
 * comments, branches, check runs, code search, and the readiness verdict that says
 * whether a pull request may be merged.
 */

import { gh } from "../../../../../adapters/github/gh.ts";
import { commentOnVerified } from "../../../../../adapters/github/comments.ts";
import { HOLD_TAG, withLLMContext } from "../../../../../adapters/github/tags.ts";
import { z } from "../../../../../adapters/mcp/mcp-tool.ts";
import { capText, fitItems } from "../../../../../shared/tool-output.ts";
import { readPullRequestDiff, readPullRequestOrThrow } from "../../../../../adapters/github/pull-request.ts";
import { savePrDiff } from "./pr-diff.ts";
import { dispatchPrValidation } from "../../../../../adapters/actions/dispatch-targets.ts";
import { decideMergeReadiness, formatBlockers, type MergeSignals } from "../../../../../domain/delivery/merge-readiness.ts";
import { gatherMergeSignals } from "../../../../../adapters/github/merge-signals.ts";
import { readTargetState } from "../../../../../adapters/github/target-state.ts";
import { logOp } from "../../../../../adapters/runner/ops-log.ts";
import { REPO, mcpFail, ghJsonOrThrow, ghJsonPagesOrThrow, filterCount, PR_CONTEXT_NUMBER_ARG_SCHEMA, prContextNumber, LIST_PRS_SCHEMA, SEARCH_CODE_SCHEMA, GET_BRANCH_SCHEMA, GET_CHECK_RUNS_SCHEMA, PER_ITEM_BUDGET, pick } from "./plumbing.ts";

export function getPr(a: z.infer<typeof PR_CONTEXT_NUMBER_ARG_SCHEMA>): string {
  const pr = readPullRequestOrThrow<{ body?: unknown }>(REPO, prContextNumber(a), [
    "number",
    "title",
    "body",
    "state",
    "baseRefName",
    "headRefName",
    "createdAt",
  ]);
  const { body, ...rest } = pr;
  // Same as `get_issue`: the description is the one unbounded field here.
  return JSON.stringify({ ...rest, body: typeof body === "string" ? capText(body).text : body });
}

export function getPrDiff(a: z.infer<typeof PR_CONTEXT_NUMBER_ARG_SCHEMA>): string {
  const number = prContextNumber(a);
  const read = readPullRequestDiff(REPO, number);
  if (!read.known) mcpFail(read.why);
  // The diff goes to a file and only its path and shape come back: a result is resent on
  // every later turn of the session, and the caller reads a few files of a diff rather
  // than all of it. `pr-diff.ts` says where the file goes, why there, and why nothing
  // falls back to the text when the write fails.
  return JSON.stringify(savePrDiff(REPO, number, read.diff));
}

/**
 * The state names `gh pr list` takes, in GitHub's own vocabulary.
 *
 * `closed` is closed AND merged, not closed alone: GitHub's API leaves a merged pull
 * request's state at `CLOSED` and carries the merge in `merged` beside it, so `gh pr
 * list --state closed` asks its lister for `[CLOSED, MERGED]` and the rows it returns
 * include the merged ones. Counting `CLOSED` alone reported a total below the rows that
 * had just come back -- `total: 12` beside `returned: 20`. Do not narrow it.
 */
const PR_STATES: Record<string, string[]> = {
  open: ["OPEN"],
  closed: ["CLOSED", "MERGED"],
  merged: ["MERGED"],
  all: ["OPEN", "CLOSED", "MERGED"],
};

/**
 * Pull request summaries, with the filters actually applied and how many there are in
 * all — the same answer `list_issues` gives, for the same reason: `state` and `limit`
 * are silently defaulted, so a bare array said neither what was searched nor whether
 * the 30 it held were all of them.
 */
export function listPrs(a: z.infer<typeof LIST_PRS_SCHEMA>): string {
  const state = a.state ?? "open";
  const limit = a.limit ?? 30;
  const pullRequests = ghJsonOrThrow<unknown[]>("pr", "list", "--repo", REPO, "--state", state, "--limit", String(limit), "--json", "number,title,state,headRefName,baseRefName") ?? [];
  const counts = pullRequests.length < limit ? { total: pullRequests.length } : filterCount("pullRequests", PR_STATES[state]!, []);
  return JSON.stringify({ state, limit, returned: pullRequests.length, ...counts, pull_requests: pullRequests });
}

/**
 * How long to keep waiting out a rate limit before reporting one.
 *
 * GitHub allows ten code searches a minute, which is why this was the most-failed
 * read in the catalog: 30 refusals, all quota, none of them anything the query could
 * have avoided. A 429 names its own wait -- "try again in 2.32s" -- so most of these
 * are two seconds away from succeeding, and the agent was paying an iteration for
 * each one instead.
 *
 * Bounded, because the run holds a runner while it sleeps. Two minutes clears the
 * per-minute limit comfortably; the hourly installation limit it will not clear, and
 * sitting on a runner for an hour to find that out is worse than saying so.
 */
const SEARCH_WAIT_BUDGET_MS = 120_000;

/** The wait GitHub stated, in ms, when it stated one. */
function statedWait(text: string): number | undefined {
  const match = /try again in ([0-9.]+)s/i.exec(text);
  if (!match) return undefined;
  return Math.min(60_000, Math.ceil(Number(match[1]) * 1000));
}

export function searchCode(a: z.infer<typeof SEARCH_CODE_SCHEMA>): string {
  const backoff = [5_000, 15_000, 30_000, 60_000];
  let waited = 0;
  for (let attempt = 0; ; attempt += 1) {
    const { code, stdout, stderr } = gh("search", "code", a.query, "--repo", REPO, "--limit", "30");
    if (!code) return capText(stdout).text;
    const text = `${stderr} ${stdout}`;
    // Both shapes GitHub uses: 429 for the per-minute limit, 403 for the installation
    // quota. Anything else is a real failure and is reported as it always was.
    if (!/HTTP 429|rate limit/i.test(text)) mcpFail(stderr || stdout);
    const delay = statedWait(text) ?? backoff[Math.min(attempt, backoff.length - 1)] ?? 60_000;
    if (waited + delay > SEARCH_WAIT_BUDGET_MS) {
      mcpFail(
        `GitHub's code search quota is still exhausted after waiting ${Math.round(waited / 1000)}s, ` +
          "so this search did not run. For code in this repository use search_code, " +
          "which reads the checkout and has no quota. This tool is the one to use for a " +
          "repository that is not checked out, and it will be available again shortly.",
      );
    }
    Bun.sleepSync(delay);
    waited += delay;
  }
}

/**
 * Branch metadata, or a plain report that there is no such branch.
 *
 * The comment below used to describe this as serving "a caller asking whether a
 * branch exists" while the only available answer to that question was a thrown 404.
 * Six calls in the recorded sessions asked about `atomaton/issue-104`, `atomaton/issue-190`
 * and `atomaton/issue-219` before creating them, and each was charged an error for
 * asking. A tool that cannot say "no" makes every correct check look like a fault,
 * and it buries the 404s that ARE faults among them.
 *
 * Only 404 becomes an answer. A 403 or a 500 is still the absence of one, and
 * reporting "this branch does not exist" because GitHub was unreachable would be a
 * confident lie in the one place a caller is deciding whether to create something.
 */
export function getBranch(a: z.infer<typeof GET_BRANCH_SCHEMA>): string {
  const found = gh("api", `repos/${REPO}/branches/${a.branch}`);
  if (found.code) {
    const text = `${found.stderr} ${found.stdout}`;
    if (/HTTP 404|Branch not found|Not Found/i.test(text)) {
      return JSON.stringify({ branch: a.branch, exists: false });
    }
    mcpFail(found.stderr || found.stdout);
  }
  // 11,614 bytes to 81. The whole `commit` object -- author, committer, tree,
  // parents, verification and the message -- was 11,164 of it, for a caller asking
  // whether a branch exists and what its head is.
  const branch = (found.stdout ? JSON.parse(found.stdout) : {}) as {
    name?: string;
    commit?: { sha?: string };
    protected?: boolean;
  };
  return JSON.stringify({
    branch: branch.name,
    exists: true,
    sha: branch.commit?.sha,
    protected: branch.protected,
  });
}

export function getCheckRuns(a: z.infer<typeof GET_CHECK_RUNS_SCHEMA>): string {
  const d = ghJsonOrThrow<{ check_runs?: unknown[] }>("api", `repos/${REPO}/commits/${a.ref}/check-runs`);
  // `html_url` and not `output`: the summary GitHub puts in `output` is usually
  // empty and never the failure, and the URL is what a reader follows to the log.
  // `details_url` is dropped as a near-duplicate of it.
  return JSON.stringify((d?.check_runs ?? []).map((run) => pick(run, ["name", "status", "conclusion", "html_url"])));
}

export function getPrReviews(a: z.infer<typeof PR_CONTEXT_NUMBER_ARG_SCHEMA>): string {
  const d = readPullRequestOrThrow<{ reviews?: unknown[] }>(REPO, prContextNumber(a), "reviews");
  // `reactionGroups`, `includesCreatedEdit` and `authorAssociation` are dropped:
  // nothing an agent does with a review depends on them. Each body is capped on its
  // own, because a count of reviews says nothing about the size of one.
  const reviews = (d?.reviews ?? []).map((review) => {
    const kept = pick(review, ["author", "state", "submittedAt"]);
    const body = (review as { body?: unknown }).body;
    return { ...kept, body: typeof body === "string" ? capText(body, PER_ITEM_BUDGET).text : body };
  });
  // Whole reviews go, not a slice of the JSON: cutting the array mid-string
  // returns text that no longer parses. `omitted` is what stops "not shown" being
  // read as "not there".
  const { kept, omitted } = fitItems(reviews);
  return JSON.stringify({ total: reviews.length, omitted, reviews: kept });
}

/**
 * The inline comments a pull request's review carries.
 *
 * Not `pull-request.ts`'s read, and not a second spelling of it: this is a paginated
 * sub-resource (`pulls/<n>/comments`) — a list of review objects, projected down to
 * where each comment is and what it says. The pull request's own object does not carry
 * them, and its projection is what a caller names fields of rather than a list.
 */
export function listPrReviewComments(a: z.infer<typeof PR_CONTEXT_NUMBER_ARG_SCHEMA>): string {
  // Every page, and `?per_page=100` so that "every page" is one or two requests: the
  // cost of this read is the number of requests, not of comments, and the default 30
  // turns a 200-comment pull request into seven of them.
  const comments = ghJsonPagesOrThrow<unknown>(
    "api", `repos/${REPO}/pulls/${prContextNumber(a)}/comments?per_page=100`,
  );
  // The raw REST review comment carries about thirty fields, including a `user`
  // object of roughly a kilobyte to convey one login and a `diff_hunk` repeating
  // code the caller can read from the diff. What acting on a review comment needs
  // is where it is and what it says.
  const projected = comments.map((comment) => {
    const record = (typeof comment === "object" && comment !== null ? comment : {}) as Record<string, unknown>;
    const user = record.user as { login?: unknown } | undefined;
    const body = record.body;
    return {
      author: user?.login,
      path: record.path,
      line: record.line ?? record.original_line,
      in_reply_to: record.in_reply_to_id,
      body: typeof body === "string" ? capText(body, PER_ITEM_BUDGET).text : body,
    };
  });
  const { kept, omitted } = fitItems(projected);
  return JSON.stringify({ total: projected.length, omitted, comments: kept });
}

/** True if `number` is currently closed (used to skip a pointless post-merge re-invocation when native "Closes #N" auto-close already did the job). */
export function isIssueClosed(number: number): boolean {
  // `readTargetState`, not a second read of `gh issue view --json state`. That copy
  // looked for the literal `"CLOSED"` and could not tell a merged pull request from a
  // closed one -- the distinction `target-state.ts` exists to make.
  const state = readTargetState(number, REPO);
  return state.known && state.state !== "open";
}


export function checkMergeReadiness(a: z.infer<typeof PR_CONTEXT_NUMBER_ARG_SCHEMA>): string {
  const num = prContextNumber(a);
  // A read that failed is a different fact from "there is no blocker" (#947), and the
  // answer the runner decides a turn's ending from is the LAST entry of this op: an
  // empty blocker list says the merge is ready, which is the opposite of "nobody could
  // tell". So the failure is recorded as its own entry before it reaches the agent as a
  // tool error, and the turn waits for a validation to read it again rather than
  // falling through to `finished` with a ball nobody holds.
  //
  // The reason is cut short because it is a `gh` message, which can be a whole stderr —
  // and this log is read back by `summarize-run.ts` on every run.
  let gathered: ReturnType<typeof gatherMergeSignals>;
  try {
    gathered = gatherMergeSignals(REPO, num, mcpFail);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    logOp("merge-readiness", {
      number: num,
      read: "failed",
      blockers: [],
      dispatched: false,
      error: reason.slice(0, 200),
    });
    throw error;
  }
  const { signals, refs } = gathered;
  const headRefName = refs.headRefName;
  // As an agent: this is the answer a run is given, and it is the stricter one — the
  // machinery's exemptions are for the merges the machinery makes itself, not for a
  // report about somebody else's pull request.
  const readiness = decideMergeReadiness(signals, "agent");

  // Validation, not the check workflow directly: the required context is written by the
  // mirror validation writes, and a check run of a dispatch counts for nothing on its
  // own. See `dispatchPrValidation`. Three states ask for one run, and one dispatch
  // answers whichever holds: a required context nothing has written yet
  // (`needsCiDispatch`), and the two `needsValidationDispatch` covers — a mirror holding
  // an older verdict than CI's own run of that name (#807), and a head commit nothing was
  // ever started for. The second is the stacked pull request #1229 was left with: no
  // check, no run naming it, and therefore no agent ever scheduled to look at the change.
  const dispatched =
    (readiness.needsCiDispatch || readiness.needsValidationDispatch) && headRefName
      ? dispatchPrValidation(REPO, num, headRefName, { askedByPerson: false })
      : false;

  // The pull request's own hold (#971), the one `commit_and_push`, `create_pr` and
  // `check_merge_readiness` post — see `adapters/github/tags.ts`'s `HOLD_TAG`. After a dispatch that was ACCEPTED, never
  // before: a refused one starts nothing, and a hold standing for a run nobody started
  // makes the guard remove every comment a person writes there. This dispatch names no
  // ask, so no run claims the marker; `validate-pull-request.ts` takes it down where a
  // verdict dispatches nobody.
  let holdProblem: string | undefined;
  if (dispatched) {
    const holdBody = withLLMContext(
      "exclude",
      `${HOLD_TAG.write("validation")}\nAtomaton: CI is running on this pull request; the result routes what happens next.`,
    );
    // Posted and read back (#1127), the same way `create_pr` writes the same hold: the
    // exit code says what `gh` thought, and the marker is what the guard reads for the
    // whole check. A hold that is not there is a failure of this call, not a line in the
    // log — the dispatch it stands for is already out, so the answer has to say so.
    //
    // Carried to the end rather than thrown here: this run's readiness answer is a real
    // answer and is recorded below, and that record is what keeps the turn on
    // `awaiting-checks` while the dispatch it just made lands (see the note there).
    const hold = commentOnVerified(REPO, num, holdBody);
    holdProblem = hold.ok ? undefined : hold.stderr;
  }

  // The answer, recorded where the runner can read it (#937).
  //
  // A reviewer that is told a required check has not landed reports that and stops, and
  // that fact is nowhere on the thread: `summarize-run.ts` reads the last entry of this
  // op to decide whether the turn ended waiting for a check rather than handing the node
  // back. `dispatched` is recorded beside it for the reader of the log — the dispatch
  // above names no ask, so the recovery arms its own and this record is how a later
  // investigation tells the two dispatches apart.
  //
  // The kinds only, not the details: the reader compares kinds, and the details are
  // already in this result for whoever asked.
  //
  // A hold that did not land is recorded here too, before this call fails. The answer
  // above is the answer either way, and the entry is what `summarize-run.ts` reads to
  // leave the turn waiting for the check this dispatch started: failing without it would
  // hand the node back to a second run while the verdict that routes it is still in
  // flight — the same reason a failed READ is recorded rather than thrown.
  logOp("merge-readiness", {
    number: num,
    blockers: readiness.blockers.map((b) => b.kind),
    dispatched,
    ...(holdProblem === undefined ? {} : { hold: holdProblem.slice(0, 200) }),
  });
  if (holdProblem !== undefined) {
    mcpFail(
      `CI was dispatched for PR #${num}, but the validation hold could not be confirmed on it (${holdProblem}), so a ` +
        "comment a person writes there while CI runs is removed with a notice to wait. The readiness answer above is " +
        "recorded and the turn is left waiting for that check; run this tool again to post the hold, or report this " +
        "so a person can.",
    );
  }

  return JSON.stringify({
    number: num,
    ready: readiness.ready,
    blockers: readiness.blockers,
    ...stackedMergeFields(signals),
    // The branch protection this verdict came from, so a refusal is auditable
    // rather than an assertion: `merge_state_status` is GitHub's own evaluation
    // and `required_checks` is what the ruleset currently demands. Both the field
    // and the two under `checks` are the words GitHub reported, out of the evidence
    // the decision carries but does not read — the tool result is unchanged by the
    // domain having a verdict of its own.
    merge_state_status: signals.evidence.mergeStateStatus,
    required_checks: signals.requiredChecks,
    checks: signals.checks.map((c) => ({
      name: c.name,
      status: c.evidence.status,
      conclusion: c.evidence.conclusion,
    })),
    // Which recovery this was, if any: the two are one dispatch but not one reason.
    ci_dispatched: dispatched && readiness.needsCiDispatch,
    validation_dispatched: dispatched && readiness.needsValidationDispatch,
    // A dispatch is never silent, including on a pull request that is otherwise
    // mergeable: a stacked merge into a branch that requires no check reports `ready`
    // while nothing has validated its head, and "Ready to merge." alone would read as
    // "nothing is running here".
    summary: readiness.ready
      ? `Ready to merge.${dispatchedNote(dispatched)}`
      : `Not mergeable:\n${formatBlockers(readiness.blockers)}${dispatchedNote(dispatched)}`,
  });
}

/** The sentence a dispatch adds to a readiness answer, one spelling for both branches. */
function dispatchedNote(dispatched: boolean): string {
  return dispatched ? "\n\nValidation has been started for the head commit; re-check shortly." : "";
}

/**
 * What a merge into a work branch did NOT check, said in the answer rather than
 * left to be inferred.
 *
 * `merge.policy`, `merge.governed_paths` and `merge.gates` describe the merge that
 * carries the work to the base branch, so a stacked merge skips all three. An
 * answer that only said `ready: true` would be indistinguishable from one where the
 * three were consulted and found nothing — and that difference is the whole reason
 * a stacked pull request can merge without a person. A run that later asks "why did
 * nothing stop this?" has this field to read.
 */
export function stackedMergeFields(signals: MergeSignals): {
  stacked_merge: boolean;
  stacked_merge_note?: string;
} {
  const stacked = signals.stackedMerge;
  if (!stacked) return { stacked_merge: false };
  // The tree, named: what this pull request delivers, whose child that is, and the
  // branch that parent owns. Those three are the whole basis of the exemption, so a
  // reader can check it against the issues rather than take the word "stacked".
  return {
    stacked_merge: true,
    stacked_merge_note:
      `this pull request delivers #${stacked.deliveryIssue}, whose parent is #${stacked.parentIssue}, and it ` +
      `merges into ${stacked.baseRefName} — the branch that parent owns. That makes this a checkpoint ` +
      "inside the tree, not the merge that delivers the work: `merge.policy`, `merge.governed_paths` and " +
      "`merge.gates` describe the delivery merge and were not applied here. The pull request that carries " +
      `${stacked.baseRefName} to the base branch is judged on that aggregate instead.`,
  };
}
