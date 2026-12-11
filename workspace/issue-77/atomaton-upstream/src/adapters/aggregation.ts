/**
 * aggregation.ts — the ONE canonical implementation of "check whether all
 * sub-issues of an orchestrated parent are done, and if so, dispatch the
 * atomaton for re-invocation".
 *
 * It sits at the root of `adapters/` rather than under one of the layer's
 * folders because it reaches across them (`github/` and `actions/`), the way a
 * test that spans folders sits above them. architecture.md declares this as the
 * layer's mediation: use-case orchestration among its own adapters is one of
 * the things `adapters/` holds, and there is no separate `app/` layer.
 *
 * Three call sites need this exact gate, previously reimplemented
 * independently with subtly different retry/exclude/idempotency behavior:
 *
 * - `dispatchOrchestratorIfSubIssueReady` below, reached from the MCP server
 *   whenever an agent closes a sub-issue (atomaton-side, post-close). The close
 *   that precedes it has just posted the child's report on this parent's thread
 *   (`adapters/github/sub-issue-report.ts`).
 * - dispatch-if-siblings-done.ts (workflow-side, manual-close fallback).
 * - aggregate-sub-issues.ts (workflow-side, PR-merge primary path).
 *
 * The gate carries nothing into the parent's session. It used to offer a
 * `beforeDispatch` hook, and `aggregate-sub-issues.ts` was its only user: it read
 * every child's title and linked pull requests and overwrote the parent's last tool
 * message with them. The other two callers never passed one, which is why a parent
 * woken by an in-process close was re-invoked knowing nothing about its children —
 * and why the summary those closers held was posted to the child's thread, where the
 * parent never looks. One route replaced both: the child's closing run writes the
 * report on the parent's thread, and every path that re-invokes the parent reads the
 * same thread.
 *
 * Idempotency: two of the three can race for the SAME completion -- a PR merge
 * triggers the event-driven aggregate-sub-issues.ts AND, asynchronously, an
 * origin-agent re-invocation that eventually closes the sub-issue itself and
 * reaches the first path. The `atomaton:aggregated` marker check below makes
 * whichever caller gets here first win and the other a no-op.
 */
import { gh } from "./github/gh.ts";
import { countOpenSiblings } from "./github/sibling-check.ts";
import { dispatchRunner } from "./actions/dispatch.ts";
import { resolveNotify } from "./github/notify.ts";
import { AGGREGATED_TAG, DISPATCH_TAG, SUB_RESULT_TAG, withLLMContext } from "./github/tags.ts";
import { parentIssueOf } from "./github/parent-issue.ts";
import { mostRecentAgentOn } from "./github/agent-on-issue.ts";
import { commentBodies } from "./github/thread.ts";
import { commentOn, commentOnWithId } from "./github/comments.ts";
import { mergeProgressIntoReport, subIssueProgressLine } from "./github/sub-issue-report.ts";
import { dispatchFailedNotice } from "../domain/work/closed-target.ts";
import { mentionPrefix } from "../domain/work/mention.ts";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * The agent that was working on the parent issue, read from its own thread.
 *
 * This was the literal `"atomaton"`, and that is the defect the whole
 * `agents` section of config.yaml exists to remove: a project that renamed its
 * atomaton got an aggregation that dispatched an agent with no definition,
 * from a workflow nobody was watching. The name is in the thread already --
 * every result comment carries `atomaton:agent` -- so it is read rather than
 * remembered.
 *
 * The same reader `/resume` uses, deliberately: "which agent ran on this node" is
 * one question, and two answers to it would be two things to keep in step.
 *
 * Empty when nothing ran there, which `dispatchRunner` refuses rather than
 * dispatching an agent called "". The gate's caller reports that as
 * `dispatch-failed`, which is what it is: the work is done and nobody was
 * started to aggregate it.
 *
 * ## Why the request is read too
 *
 * This used to read only the result comment's `atomaton:agent`, and that is the
 * defect #18 walked into: an atomaton that decomposes work ends by calling
 * `launch_sub_agent`, a session-ending tool, so it posts no result comment and
 * leaves no `atomaton:agent`. The parent of every orchestrated subtree therefore
 * read `""`, and the gate dispatched an agent called "" -- which GitHub refused with
 * `HTTP 422: Required input 'agent' not provided`. The request that started the run
 * (a person's `/agent` command, or the `atomaton:dispatch` marker) is always there,
 * so `mostRecentAgent` reads the newest of the two records.
 */
function parentAgent(repo: string, parent: number): string {
  return mostRecentAgentOn(repo, parent);
}

export interface DispatchGateOptions {
  repo: string;
  parent: number;
  /** The sub-issue whose completion triggered this check. */
  closedNum: number;
  /**
   * Retry the sibling count with backoff (4 attempts), for the lag between
   * closing an issue and GitHub reporting it closed -- needed when called right
   * after OUR OWN close of `closedNum`.
   */
  retry?: boolean;
  /**
   * Exclude `closedNum` from the sibling count regardless of its live
   * open/closed state -- needed when called from a PR-merge event, where
   * `closedNum` may not be reflected as closed yet at all (native
   * "Closes #N" auto-close is unreliable under the Actions GITHUB_TOKEN).
   */
  exclude?: boolean;
  /**
   * Post the "N sub-task(s) still in progress" line when siblings remain. Omit to
   * post nothing in that case, which is the manual-close fallback's behaviour: a
   * person who closed an issue knows there is other work.
   *
   * Where the line goes is `sub-issue-report.ts`'s business, and it is edited into
   * the child's report when that report is already on the thread — one completion,
   * one comment. A boolean rather than the sentence itself, so that the writer and
   * the merger cannot describe the same line in two different shapes.
   */
  progress?: boolean;
  /**
   * The dispatch this gate is about to start is the calling run's own conclusion
   * continuing on the parent — not work started under the caller's node. Passed
   * through to `dispatchRunner` so the ops log records `dispatch` rather than
   * `dispatch-elsewhere`. Set by `merge_pr`'s close-directly fallback, which
   * concludes the pull request's own issue; the machinery callers omit it, because
   * their dispatches are work under the node that closed the sub-issue. See
   * `RunnerDispatch.continuesChain`.
   */
  continuesChain?: boolean;
}

/**
 * What the gate did, as one of seven distinguishable answers.
 *
 * It used to be `{ready, remaining, dispatched}`, in which
 * `{ready: true, dispatched: false}` meant four different things: another
 * caller won the race (benign), the comment read failed so the gate refused to
 * decide, the dispatch failed, or -- once the write below started being checked
 * -- the marker write failed. Only some of those leave work undone.
 *
 * Both callers knew, and papered over it with the same duplicated sentence:
 * "another caller already handled this completion, or the dispatch failed --
 * check for a WARN above." Both were already out of date, naming two causes
 * where there were three. A hedge repeated verbatim in two files is the tell
 * that the return type cannot say what happened.
 */
export type DispatchGateResult =
  /** Not this issue's business: GitHub has it under nothing. */
  | { kind: "not-tracked" }
  /** Siblings are still open. `remaining` is how many. */
  | { kind: "waiting"; remaining: number }
  /** Another caller reached this completion first. The normal race, and harmless. */
  | { kind: "already-aggregated" }
  /** The atomaton is running. */
  | { kind: "dispatched" }
  /** Everything was ready and the dispatch itself failed. The marker was taken back, so a later close retries. */
  | { kind: "dispatch-failed" }
  /**
   * Everything was ready and the parent is closed, so no atomaton was started.
   *
   * Distinct from `dispatch-failed` because nothing malfunctioned: somebody closed the
   * parent while its children were finishing. Work is still left undone, so this needs
   * a person as much as a failure does -- and `dispatchRunner` has already told the one
   * who asked for the run, which is why this kind carries no `why`.
   */
  | { kind: "parent-closed" }
  /**
   * Everything was ready and the parent already had an agent asked for on it, so no
   * atomaton was started.
   *
   * Distinct from `dispatch-failed` for the same reason `parent-closed` is: nothing
   * malfunctioned. Somebody asked for an agent on the parent while its children were
   * finishing, and that request stands. `dispatchRunner` removed its own marker and
   * said so in the log, and so did this gate: the aggregation marker is taken back so
   * this completion can still be aggregated once the earlier run is done.
   */
  | { kind: "parent-busy" }
  /**
   * Something could not be read or written, so the gate refused to decide.
   *
   * Distinct from every answer above, because the safe move here is to do
   * nothing and say so -- and a caller that cannot tell this from
   * `already-aggregated` reports a benign race when work has actually stalled.
   */
  | { kind: "undetermined"; why: string };

/** True when the atomaton was not started and something is left undone. */
export function needsAttention(result: DispatchGateResult): boolean {
  return (
    result.kind === "dispatch-failed" ||
    result.kind === "undetermined" ||
    result.kind === "parent-closed" ||
    result.kind === "parent-busy"
  );
}

/**
 * The one sentence a gate result deserves in a run log.
 *
 * Both callers used to print the same hedge -- "another caller already handled
 * this completion, or the dispatch failed" -- because the old return type could
 * not tell those apart. It listed two causes where there were three, in two
 * files, and neither noticed. A sentence duplicated verbatim across call sites
 * is a return type asking to be a union.
 */
export function describeGateResult(result: DispatchGateResult, closedNum: number, parent?: number): string {
  // `parent` is optional because the in-run callers do not know it: a close
  // reaches the gate through the sub-issue's own link. Named as "the parent"
  // there rather than printed as `#0`, which would be a number that identifies
  // a different thing.
  const which = parent === undefined ? "the parent issue" : `#${parent}`;
  switch (result.kind) {
    case "not-tracked":
      return `#${closedNum} is not a tracked sub-issue; nothing to aggregate.`;
    case "waiting":
      return `${result.remaining} sibling(s) of ${which} still open. No action needed.`;
    case "already-aggregated":
      return `Another caller already aggregated #${closedNum}. Nothing to do -- this is the normal race.`;
    case "dispatched":
      return `All sub-tasks of ${which} complete. The parent's agent was re-invoked.`;
    case "dispatch-failed":
      return (
        `All sub-tasks of ${which} complete, but the dispatch FAILED. ` +
        `The aggregation marker was removed, so closing a sub-issue again retries it -- ` +
        `or re-run the parent's agent by hand.`
      );
    case "parent-closed":
      return (
        `All sub-tasks of ${which} complete, but ${which} is closed, so no agent was started. ` +
        `The aggregation marker is already written, so no other caller will retry: ` +
        `reopen it and run the parent's agent by hand. Whoever asked for the run has been told on the issue.`
      );
    case "parent-busy":
      return (
        `All sub-tasks of ${which} complete, but ${which} already had an agent asked for on it, ` +
        `so no second one was started. The aggregation marker was removed, so closing a sub-issue ` +
        `again retries it once that run is done: the run that was asked for first is the one to ` +
        `wait for.`
      );
    case "undetermined":
      return `Did not aggregate #${closedNum}: ${result.why}. Nothing was dispatched, and nothing will retry.`;
  }
}
export async function dispatchOrchestratorIfReady(opts: DispatchGateOptions): Promise<DispatchGateResult> {
  const excludeNum = opts.exclude ? opts.closedNum : undefined;
  const count = () => countOpenSiblings({ repo: opts.repo, parent: opts.parent, exclude: excludeNum });

  // `countOpenSiblings` throws when the sub-issue links could not be read, while every other
  // failure in this module is a return value. That exception used to escape the
  // gate entirely, and the two call sites were inconsistent about it -- one
  // wrapped the whole thing in try/catch and the other did not, which is not a
  // policy, it is one of them having remembered. Caught here so the gate has one
  // way of saying "could not tell".
  let remaining: number;
  try {
    remaining = count();
    if (opts.retry) {
      for (let attempt = 1; remaining > 0 && attempt < 4; attempt++) {
        await sleep(2000 * attempt);
        remaining = count();
      }
    }
  } catch (error) {
    const why = `could not count #${opts.parent}'s open sub-issues: ${(error as Error).message}`;
    console.error(why);
    return withNotice(opts, { kind: "undetermined", why });
  }

  if (remaining > 0) {
    if (opts.progress) {
      const line = subIssueProgressLine(opts.closedNum, remaining);
      // The report the child's closing run posted on this thread is where this belongs:
      // one completion is one comment, and an edit notifies nobody while a second
      // comment notifies everyone watching. The POST below is the fallback, unchanged
      // from when it was the only route — no report on the thread yet (a person merging
      // a pull request is not a run with anything to say), or an edit that did not land.
      // Either way the fallback costs a comment and never information.
      if (!mergeProgressIntoReport(opts.repo, opts.parent, opts.closedNum, line)) {
        const posted = commentOn(
          opts.repo,
          opts.parent,
          withLLMContext("exclude", `${SUB_RESULT_TAG.write(opts.closedNum)}\n${line}`),
        );
        // Both routes are checked: an edit that did not land followed by a POST that did
        // not land leaves the thread saying nothing about the siblings still open, and
        // the `waiting` answer below is the only other record of it.
        if (!posted) {
          console.error(
            `could not post the "still in progress" line on #${opts.parent}: the edit did not land either, ` +
              `so the thread does not say ${remaining} sibling(s) remain`,
          );
        }
      }
    }
    return { kind: "waiting", remaining };
  }

  // The exit code matters here: this read IS the idempotency check. A failed one
  // returns no comments, the marker is not found, and both racing callers then
  // decide they are the first — which is the one thing the marker exists to
  // prevent. Not finding the marker and not being able to look are different
  // answers, and only one of them means "go ahead".
  //
  // `--paginate` (inside the shared `listComments`), because `gh issue view --json
  // comments` returns a bounded page: on a parent with a long thread the marker
  // written by the first racer is not in the page the second racer reads, so the
  // second concludes it is first and dispatches again. A missed aggregation is
  // recoverable by the other racer; a double dispatch is not, which is why this read
  // has to see the whole thread. The pagination used to be written here by hand, with
  // its own parse, because its exit code is load-bearing; it is now the one reader
  // every other caller uses, and the exit code is a throw this catches.
  //
  // Bodies, not joined text: the marker is decided per body with `readProse` (#304) —
  // a comment quoting the marker inside a fenced sample has not claimed anything, and
  // an unclosed fence in one comment cannot swallow the next comment's marker the way
  // one `proseOnly` over the joined stdout would.
  let markerAlreadyWritten: boolean;
  try {
    markerAlreadyWritten = commentBodies(opts.repo, opts.parent).some(
      (body) => AGGREGATED_TAG.readProse(body) === opts.closedNum,
    );
  } catch {
    const why = `could not read #${opts.parent}'s comments, so this cannot tell whether the aggregation already ran`;
    console.error(`${why}; not dispatching`);
    return withNotice(opts, { kind: "undetermined", why });
  }
  if (markerAlreadyWritten) {
    // Another caller already handled this exact completion (see module doc
    // comment for the race this guards against).
    return { kind: "already-aggregated" };
  }

  // The exit code matters here too, and used to be discarded.
  //
  // The read above is guarded, with five lines explaining why: not finding the
  // marker and not being able to look are different answers. The same argument
  // applies to writing it, and was not applied. A rate limit or a transient 5xx
  // on this one comment leaves no marker -- and the other racer, which by
  // construction is running at this same moment, then finds none, decides it is
  // first, and dispatches the atomaton a second time. Two runs aggregate the
  // same completion, post two final reports, and start two runs.
  //
  // A missed aggregation is recoverable by the other racer. A double dispatch is
  // not, and that asymmetry is exactly what the read already relies on.
  //
  // `--jq .id` so the marker can be taken back below. The id is what `/issues/comments/{id}`
  // deletes, and a marker this function cannot remove is one it can only apologise for.
  // `commentOnWithId` and not `gh issue comment ... --jq .id`, which cannot work:
  // `--jq` belongs to `gh api` and the list commands, and `gh issue comment` exits on
  // the unknown flag before writing anything — so every later caller's idempotency
  // read found nothing and the parent aggregated twice (#143).
  //
  // The body carries the dispatch tag as well, because this comment is now also the
  // dispatch's marker and the run's ask — see the dispatch below. The id is what the
  // dispatch's ordering check probes for, and the TAG is what keeps this one comment
  // being one comment: `claim-turn.ts` appends its `atomaton:took` line to a comment
  // carrying `atomaton:dispatch`, and posts a separate claim for any other. Without it
  // every aggregation would be two new comments, which is the thing this is here to
  // stop. `mostRecentAgentOn` reads the agent's name off it too, which is the same
  // answer it already took from the previous dispatch marker.
  //
  // Written from the agent the gate is about to re-invoke, and omitted when the thread
  // names none — an empty `atomaton:dispatch=` is a tag no reader matches, and the
  // dispatch below refuses an empty agent anyway.
  //
  // The two lines without the tag are kept apart because one outcome has to write the
  // marker WITHOUT it — see `takeBackDispatchTag` and the `parent-closed` branch below.
  const agent = parentAgent(opts.repo, opts.parent);
  const markerLines = [
    AGGREGATED_TAG.write(opts.closedNum),
    `Atomaton: All sub-tasks completed (last: #${opts.closedNum}). Re-invoking the parent's agent for aggregation.`,
  ];
  const markerId = commentOnWithId(
    opts.repo,
    opts.parent,
    [...(agent === "" ? [] : [DISPATCH_TAG.write(agent)]), ...markerLines].join("\n"),
  );
  if (markerId === null) {
    const why =
      `could not write the aggregation marker on #${opts.parent} (the comment POST failed)`;
    console.error(`${why}; not dispatching, because without the marker a second caller would dispatch too`);
    return withNotice(opts, { kind: "undetermined", why });
  }

  // The marker is the dispatch's evidence, not a comment posted beside it: it is the
  // ask the run claims and the record every later reader accounts the run by, so
  // `dispatchRunner` is told to use it instead of writing a second marker of its own.
  // What that buys is one comment per completion instead of two, and a dispatch whose
  // refusal removes the very comment the run would have claimed — so a refused
  // aggregation leaves nothing claiming it was aggregated.
  const context = `all sub-issues of #${opts.parent} are complete, so the agent that was on it was to be re-invoked`;
  const notify = resolveNotify(opts.repo, opts.parent);
  // GitHub's side of a failure, handed over rather than returned because `dispatchRunner`
  // answers only the outcome. Undefined is the one `failed` that never made a call — an
  // empty agent, refused before anything was sent — which `dispatchFailedNotice` cannot
  // quote; `withDispatchFailureNotice` says which of the two it is.
  let rejection: { readonly cause: string; readonly attempts: number } | undefined;
  const outcome = dispatchRunner({
    context,
    agent,
    type: "issue",
    number: opts.parent,
    notify,
    repo: opts.repo,
    continuesChain: opts.continuesChain,
    markerCommentId: markerId,
    onRejected: (failed) => {
      rejection = failed;
    },
  });

  // Reported rather than assumed. The marker is a claim that this completion has been
  // aggregated -- and it is only true if a run started. When the dispatch did not go
  // out, the claim is false and has to be taken back, or nothing will ever retry: the
  // marker is exactly what makes every later caller answer `already-aggregated`. #7 is
  // that sequence observed by hand -- marker written, dispatch failed, parent stayed
  // open with every child closed and no path back in.
  //
  // The removal is best-effort: if it fails too, the parent is where #7 left it, and
  // the log is the only record. Nothing here can make that worse — but the notice below
  // must not promise the retry it cannot deliver, so the answer is returned.
  //
  // It runs only for `failed`, the one outcome that leaves the marker standing. Since the
  // marker is the comment `dispatchRunner` was handed as its `markerCommentId`, its own
  // refusals (`refused-outstanding`, `unconfirmed`) have already deleted it — see the
  // outcomes below. `refused-closed` keeps it too, and edits it rather than deleting:
  // `takeBackDispatchTag`.
  const takeBackMarker = (why: string): boolean => {
    const removed = gh("api", "--method", "DELETE", `repos/${opts.repo}/issues/comments/${markerId}`);
    if (removed.code === 0) {
      console.error(`${why}; the aggregation marker was removed so this can be retried`);
      return true;
    }
    console.error(
      `${why}; AND the aggregation marker could not be removed (${removed.stderr.trim() || removed.stdout.trim()}), ` +
        `so nothing will retry: aggregate #${opts.parent} by hand`,
    );
    return false;
  };

  /**
   * Edit the marker back to the idempotency claim alone, without the dispatch tag.
   *
   * The one outcome that needs it is a closed parent, where no run will ever claim the
   * ask the tag writes — see that branch. Best-effort like the take-back: if the edit
   * does not land, the node is left holding a promise nothing keeps, which is worth a
   * line in the log and no more.
   */
  const takeBackDispatchTag = (): void => {
    const { code, stdout, stderr } = gh(
      "api",
      `repos/${opts.repo}/issues/comments/${markerId}`,
      "--method",
      "PATCH",
      "-f",
      `body=${markerLines.join("\n")}`,
    );
    if (code !== 0) {
      console.error(
        `#${opts.parent} is closed, and the dispatch tag could not be taken off its marker ` +
          `(${stderr.trim() || stdout.trim()}): the thread will read as though a run were coming.`,
      );
    }
  };

  if (outcome === "dispatched") return { kind: "dispatched" };
  // A closed parent is not a fault, and the person who asked for the run has already
  // been told by `dispatchRunner` itself. Kept apart from `dispatch-failed` so this
  // does not read in the log as GitHub having rejected something. The marker STAYS:
  // the parent is closed, so there is nothing a retry could start, and leaving the
  // claim says "this completion was dealt with", which is true.
  //
  // The dispatch TAG comes off it, though, and this is the one outcome that edits the
  // marker rather than deleting or keeping it whole. `atomaton:dispatch` is a promise
  // that a run is coming; on a closed node no run will ever claim it, and `runInFlight`
  // reads a standing request as a run working or coming — forever. That is #449's
  // shape, which left merged pull requests reading as live runs, and `prune-atomaton-data`
  // would never prune this node either. The idempotency line stays, because "aggregated"
  // is the true half: this completion was dealt with as far as it can be.
  if (outcome === "refused-closed") {
    takeBackDispatchTag();
    return { kind: "parent-closed" };
  }
  // The parent already had an agent asked for on it, so this dispatch stood down. The
  // marker has to come back for the same reason as a failure: it claims an aggregation
  // that did not happen, and the run that was asked for first is not this one. If that
  // first run finishes without aggregating, this completion must still be able to.
  // `dispatchRunner` deleted it, because the marker it was given is the one it removes
  // on this outcome — so there is no DELETE here, and a second one would answer 404.
  if (outcome === "refused-outstanding") return { kind: "parent-busy" };
  // `unconfirmed`: the marker never became visible, or never got posted, so nothing
  // started and `dispatchRunner` has already deleted it — the same end state as a
  // rejection, reached by the other route. No `takeBackMarker`: a second DELETE answers
  // 404, which would be reported as "the marker could not be removed, so nothing will
  // retry", the opposite of what happened.
  //
  // `dispatchRunner` also told the parent's thread, through `dispatchUnconfirmedNotice`,
  // before answering — so this outcome is the one `dispatch-failed` that posts nothing here.
  if (outcome === "unconfirmed") return { kind: "dispatch-failed" };
  // What is left is `failed`: GitHub rejected the dispatch itself, having been given a
  // marker that is now a phantom ask nothing will claim, or the thread named no agent to
  // re-invoke. That is the one outcome whose marker is still standing, so this is the one
  // take-back — and whether it worked decides what the notice may promise.
  const markerRemoved = takeBackMarker(`the dispatch of ${agent || "(no agent)"} onto #${opts.parent} failed`);
  withDispatchFailureNotice(opts, { agent, notify, context, rejection, markerRemoved });
  return { kind: "dispatch-failed" };
}

/**
 * An `undetermined` result, with a comment left on the parent when the caller asked for
 * one.
 *
 * ## The gap this closes
 *
 * Every other `needsAttention` outcome tells somebody. `parent-busy` takes the marker
 * back, so closing the sub-issue again retries and the retry speaks. `parent-closed`
 * posts a refusal notice on the parent through `dispatchRunner`, and `dispatch-failed`
 * posts one through `withDispatchFailureNotice` below. `undetermined` did neither: it
 * wrote to the log and returned — and the log of a job that nobody was watching is not a
 * place a person finds out.
 *
 * Measured, on the release whose marker write was broken (#143): three runs closed
 * their sub-issues, the gate answered `undetermined` every time, the parent was never
 * aggregated, and **nothing in the thread said so**. The only reason it was found is
 * that a person read the sub-issue's own close comment and noticed the sentence about
 * aggregation was missing.
 *
 * The notice says what could not be read or written, in the words of the machine that
 * failed, and names the two things a person can do: fix the cause and comment
 * `/atomaton` on the parent, or close a sub-issue again. It carries
 * `llm-context=exclude`, because it is bookkeeping about a failure rather than a turn:
 * it must not be read as somebody having asked the parent for work.
 *
 * Best-effort, and never changes the answer. A comment that cannot be posted leaves
 * the run exactly where it was — `needsAttention` still true, the exit code still
 * non-zero — and it is said in the log, because that is now the only place left that
 * knows the notice is missing.
 */
function withNotice(opts: DispatchGateOptions, result: DispatchGateResult): DispatchGateResult {
  if (result.kind !== "undetermined") return result;
  const body = withLLMContext(
    "exclude",
    `Atomaton: this sub-issue's completion could not be aggregated into this issue — ` +
      `${result.why}.\n\n` +
      `Nothing will retry on its own, and the work under this issue is done. ` +
      `Fix the cause and comment \`/atomaton\` here to continue, or close one of the ` +
      `sub-issues again to retry the aggregation.`,
  );
  // The exit code is READ, not caught. `gh` returns a result and does not throw, so the
  // `try { … } catch { }` that used to stand here caught nothing at all: a failed post
  // of the notice that exists to say "this completion reached nobody" reached nobody
  // either, silently. A guard around a call that cannot throw is not a guard.
  if (!commentOn(opts.repo, opts.parent, body)) {
    console.error(
      `could not post the "could not aggregate" notice on #${opts.parent}, so nothing on the thread says ` +
        `this completion was not aggregated — the log line above is the only record`,
    );
  }
  return result;
}

/**
 * A `dispatch-failed` result, with the parent's thread told (best-effort).
 *
 * ## The gap this closes
 *
 * `dispatch-failed` was the one `needsAttention` outcome that told nobody on the thread.
 * `undetermined` got the notice above; `parent-closed` and `unconfirmed` are told by
 * `dispatchRunner` itself; `parent-busy` leaves a retry that speaks. This one took its
 * marker back, wrote the account to the job log and returned — and the log of a job nobody
 * is watching is not a place a person finds out. With every sibling already closed, the
 * recovery that log named ("close a sub-issue again") is not something anyone knows to do,
 * so the parent sat open with no way back in (#1059).
 *
 * The reason it was missing was a comment in `refuseRejectedDispatch` saying a notice there
 * "would be a second one" because the aggregation "takes its marker back itself" — read as
 * though the gate posted one. It did not: the take-back is only a DELETE. `onRejected` is
 * the seam that carries the cause across, and this is the writer it carries it to.
 *
 * ## Two causes, two sentences
 *
 * "GitHub refused the call" and "this thread names no agent to re-invoke" are different
 * events, and only the first leaves something to quote: `dispatchRunner` refuses an empty
 * agent before it calls `gh`, so a notice claiming a refusal there would describe a call
 * nobody made. That is why `rejection` being undefined is the discriminant rather than an
 * empty string.
 *
 * ## Why `dispatchFailedNotice`'s own ending is replaced
 *
 * That notice ends "Nothing will retry this", which is true for the hand-off it was written
 * for — the refusal settles its promise — and false here whenever the marker came back.
 * The advice is passed in, and it says which retry actually exists: the take-back has
 * already happened by then, so a DELETE that failed cannot be promised away. The mention,
 * the quoted cause and the attempt count stay the one writer's.
 *
 * Best-effort like `withNotice`, and like it never changes the answer: a comment that cannot
 * be posted leaves the `dispatch-failed`, the take-back and the caller's exit code as they
 * were — and is said in the log, since the thread is exactly what did not get it.
 */
function withDispatchFailureNotice(
  opts: DispatchGateOptions,
  failed: {
    agent: string;
    notify: string;
    context: string;
    rejection: { readonly cause: string; readonly attempts: number } | undefined;
    /** Whether the marker really came back: a marker that stayed makes a retry impossible. */
    markerRemoved: boolean;
  },
): void {
  // Both ways back are named, and which of them exists depends on the take-back: a marker
  // that stayed put makes every later close answer `already-aggregated`, so "close one
  // again" would be advice that cannot work.
  const retry = failed.markerRemoved
    ? "The aggregation marker was removed, so closing one of the sub-issues again retries this."
    : "The aggregation marker could not be removed, so no later close will retry this.";
  const body =
    failed.rejection !== undefined
      ? // Reachable only with an agent, because an empty one never reaches the call that was
        // refused: `dispatchFailedNotice` writes the agent's name into its first sentence.
        dispatchFailedNotice({
          agent: failed.agent,
          number: opts.parent,
          context: failed.context,
          notify: failed.notify,
          rejection: failed.rejection.cause,
          attempts: failed.rejection.attempts,
          advice: `${retry} Comment \`/${failed.agent}\` here to start the aggregation by hand.`,
        })
      : [
          `${mentionPrefix(failed.notify)}Atomaton: all sub-tasks of #${opts.parent} are complete, ` +
            `but no agent was started to aggregate them: this thread names no agent to re-invoke. ` +
            `Nothing was sent to GitHub, so there is no rejected call to quote.`,
          "",
          `${retry} Comment a \`/agent\` command here, naming the one that should aggregate, ` +
            `to start it by hand.`,
        ].join("\n");
  // Read rather than caught, for `withNotice`'s reason: `gh` answers with a result and
  // never throws, so the `try/catch` that stood here was a guard around nothing and the
  // failure notice could be dropped without a trace.
  const notice = withLLMContext("exclude", body);
  if (!commentOn(opts.repo, opts.parent, notice)) {
    console.error(
      `could not post the "the dispatch failed" notice on #${opts.parent}, so nothing on the thread says the ` +
        `aggregation did not happen — the log line above is the only record`,
    );
  }
}

/**
 * Resolves `subIssueNum`'s atomaton parent from GitHub's own sub-issue link,
 * then runs the dispatch gate on it with retry enabled (the sub-issue we just closed
 * a moment ago may still be reported as open for a second or two).
 * Returns `not-tracked` when `subIssueNum` is under nothing (not every closed issue
 * is a tracked Atomaton sub-issue), and `undetermined` when its parent could not be
 * read -- which is a different thing, because an unread one may belong to a sub-issue
 * that just completed.
 *
 * The one canonical "a sub-issue just closed -- is its parent ready?"
 * entry point, used identically by mcp/github.ts's closeIssueAndDispatch() and
 * concludeIssue's bot-authored-issue branch (previously both
 * spawned the now-removed dispatch_orchestrator_if_ready.ts script).
 *
 * Both callers reach it only on a close that actually happened. An issue whose
 * author was merely asked to close it is still open, and asking this about it
 * would be asking whether every sibling is closed while holding one that is not.
 */
export async function dispatchOrchestratorIfSubIssueReady(
  repo: string,
  subIssueNum: number,
  options: { continuesChain?: boolean } = {},
): Promise<DispatchGateResult> {
  // `adapters/github/parent-issue.ts`, the same reader `countOpenSiblings` now agrees with.
  //
  // This used to insist on the `atomaton:parent` tag alone and said why: the sibling
  // count was a search for `atomaton:parent=N in:body`, so a parent found through
  // GitHub's native link would have had no countable siblings and the gate would have
  // concluded "all done" on the strength of a search that could never have found any.
  // Two halves that had to agree about what a sibling is, agreeing by both being
  // wrong in the same way. Both halves read the link now, so the constraint is met by
  // the answer being one answer rather than by neither half looking.
  const found = parentIssueOf(repo, subIssueNum);
  // A parent that could not be READ is not an issue without one. Reported as itself,
  // because the two lead to opposite places: no parent means this issue is untracked
  // and there is nothing to do, while an unread one means a tracked sub-issue may
  // have just completed and the atomaton is never told.
  if (!found.known) {
    const why = `could not read the parent of #${subIssueNum}: ${found.why}`;
    console.error(why);
    return { kind: "undetermined", why };
  }
  if (!found.parent) {
    console.error(`issue #${subIssueNum} is not a sub-issue of anything, nothing to do`);
    return { kind: "not-tracked" };
  }
  return dispatchOrchestratorIfReady({ repo, parent: found.parent, closedNum: subIssueNum, retry: true, continuesChain: options.continuesChain });
}
