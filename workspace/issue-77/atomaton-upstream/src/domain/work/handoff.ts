/**
 * handoff.ts — decision logic for the serial "Handoff" edges that follow a
 * pull request's outcome: who (if anyone) should be re-invoked to conclude the
 * linked parent WorkItem, versus closing it directly ourselves right now.
 *
 * Two decisions live here, and deliberately not one function with a flag --
 * they read the same three signals and answer the "no origin agent" case with
 * opposite defaults:
 *
 *   - `decidePostMergeHandoff` — what follows a MERGE. Something was delivered,
 *     so a completion has to be processed even when nobody is named to judge
 *     it: the machine closes the issue itself.
 *   - `decideRejectionHandoff` — what follows a close WITHOUT a merge (#267).
 *     Whether the person meant "rejected" or "shipped some other way" is not
 *     readable from the event, so when nobody can be told, nothing happens.
 *
 * This module says nothing about GitHub, `gh`, or dispatch mechanics --
 * pure decision, testable with plain objects. The actual mechanism (gh pr
 * merge, gh workflow run, closing the issue) lives in mcp/github.ts's
 * mergePr()/dispatchPostMergeAgent()/closeIssueAndDispatch(), and in
 * notify-pr-rejected.ts for the rejection route.
 *
 * Before this module existed, the post-merge 4-way branch lived inline inside
 * mergePr(), interleaved with the `gh`/dispatch calls that carry it out --
 * readable only by tracing through a single large imperative function.
 */

import { addresseeName, type Addressee } from "./addressee.ts";

export type PostMergeHandoff =
  | { kind: "no-parent" }
  | { kind: "already-closed"; parentIssue: number }
  /** `agent` is the destination itself, resolved where the tag was read. */
  | { kind: "reinvoke-origin-agent"; parentIssue: number; agent: Addressee }
  | { kind: "close-directly"; parentIssue: number };

export interface PostMergeSignals {
  /** The parent WorkItem this merged PR is linked to, if any (from PARENT_ISSUE_TAG). */
  parentIssue: number | undefined;
  /** Is the parent already closed (e.g. GitHub's native "Closes #N" auto-close already succeeded)? */
  parentAlreadyClosed: boolean;
  /**
   * The agent that originally created this PR, if tagged (from ORIGIN_AGENT_TAG) and
   * resolved against the roster.
   *
   * `undefined` covers both "the tag is not there" and "the name it carries has no
   * definition": a destination that cannot be started is not an origin agent, and the
   * decision below treats the two the same way for the same reason. Resolving it here
   * rather than at the dispatch is what keeps `dispatchPostMergeAgent` from being
   * handed a name it would only discover is missing after posting the trigger comment.
   */
  originAgent: Addressee | undefined;
}

/**
 * Decides what should happen to the parent WorkItem right after a PR
 * merges:
 *
 *   1. no linked parent at all -> nothing to do.
 *   2. the parent is already closed (native auto-close beat us to it) ->
 *      nothing to do -- re-invoking an agent to close an already-closed
 *      issue would be a pointless extra LLM call AND risks racing
 *      adapters/aggregation.ts's idempotency marker against an independent
 *      event-driven aggregation path for the exact same completion.
 *   3. an origin agent is tagged -> prefer re-invoking THEM to confirm and
 *      close (they get a chance to give a final summary). The caller is
 *      still responsible for falling back to closing directly if that
 *      dispatch attempt itself fails -- this decision only expresses the
 *      PREFERRED handoff, not the outcome of attempting it.
 *   4. no origin agent tagged -> close the parent directly ourselves.
 */
export function decidePostMergeHandoff(signals: PostMergeSignals): PostMergeHandoff {
  if (signals.parentIssue === undefined) return { kind: "no-parent" };
  if (signals.parentAlreadyClosed) return { kind: "already-closed", parentIssue: signals.parentIssue };
  if (signals.originAgent) {
    return { kind: "reinvoke-origin-agent", parentIssue: signals.parentIssue, agent: signals.originAgent };
  }
  return { kind: "close-directly", parentIssue: signals.parentIssue };
}

/**
 * The hand-off for a pull request that was closed WITHOUT merging.
 *
 * `nothing` carries why nothing should happen; `notify-person` names the agent the
 * closing person can ask for, on the issue the pull request delivers.
 */
export type RejectionHandoff =
  | { kind: "nothing"; why: "no-parent" | "already-closed" | "no-origin-agent" }
  | { kind: "notify-person"; parentIssue: number; agent: Addressee };

/**
 * Decides what should happen when a pull request is closed without merging --
 * the outcome `decidePostMergeHandoff` never sees, because every job that acted
 * on a closed pull request was gated on `merged == true` and a close-only event
 * started nothing at all (#267).
 *
 * A close is a person's decision, but WHICH decision it is -- "rejected" or
 * "shipped some other way" -- is not readable from the event. The machinery used
 * to return the close to the agent that opened the pull request and let it judge;
 * starting an agent without a call is what that was, so the close is now told to a
 * PERSON, with the origin agent named for the resume the person can ask for. The
 * machine closes nothing itself, and starts nothing itself.
 *
 *   1. no linked issue -> nothing. There is nobody to tell.
 *   2. the issue is already closed -> nothing. The person closing the pull
 *      request is saying the issue is finished.
 *   3. an origin agent is tagged -> tell a person, naming that agent. Whether the
 *      branch the pull request came from can still carry that resume is read where
 *      the notice is written (`rejectionResumeSentence`), not asserted from the tag:
 *      the tag proves who can be asked, not what still exists.
 *   4. no origin agent tagged (a person's own pull request) -> nothing. There is
 *      no agent to name, and a person closing their own pull request needs no
 *      notice about it.
 *
 * A fifth case never reaches this decision: the workflow's `notify-rejected` job
 * gates on the pull request's head branch being this repository's, so an outside
 * contribution's close is stopped before the body is read (see
 * `isOwnPullRequest` for why the head repository and not the association).
 *
 * The signals are `PostMergeSignals` shared for shape, not for meaning: for a
 * rejection, `parentIssue` is the issue the pull request DELIVERS (what
 * `PARENT_ISSUE_TAG` names) and `parentAlreadyClosed` is that issue's state --
 * not the orchestrator parent the merge route resolves.
 *
 * This is deliberately not `decidePostMergeHandoff` with a flag. The two read
 * the same three signals and answer the "no origin agent" case with opposite
 * defaults: a merge nobody authored the judgement for still has a completion to
 * process, so there the machine closes the issue directly (`close-directly`);
 * a close nobody can interpret means the machine does nothing. Sharing the
 * function would put one of the two cases on a default chosen for the other.
 */
export function decideRejectionHandoff(signals: PostMergeSignals): RejectionHandoff {
  if (signals.parentIssue === undefined) return { kind: "nothing", why: "no-parent" };
  if (signals.parentAlreadyClosed) return { kind: "nothing", why: "already-closed" };
  if (signals.originAgent) {
    return { kind: "notify-person", parentIssue: signals.parentIssue, agent: signals.originAgent };
  }
  return { kind: "nothing", why: "no-origin-agent" };
}

/**
 * The head branch as the close notice reads it — AT the notice, not at the tag.
 *
 * The notice used to say "the branch still exists" because the origin-agent tag was
 * there, which is a fact about the tag and not about the branch: the branch may have
 * been deleted, or the pull request may be from a fork, or the read may have failed.
 * #1070: a sentence that says what exists is written from a read made when the sentence
 * is written, and a read that failed is carried as a fact rather than silently turned
 * into the assertion it cannot support.
 */
export type RejectionBranch =
  | { readonly read: "present"; readonly name: string }
  | { readonly read: "absent" }
  | { readonly read: "unreadable" };

/**
 * The resume sentence of the close notice, from the branch fact read at the act.
 *
 * All three sentences name the agent — that much the tag proves — and all three leave
 * the decision with the person; what differs is what the read supports. Origin having
 * answered "not there" is a fact said outright, not folded into "could not read": a
 * sentence that hides a measured absence behind an unreadable answer takes from the
 * reader the one thing the read was for (#1070 review). A fork's head, a failed read
 * and a pull request with no branch are the opposite direction — nothing was measured —
 * so they say only that the resume path is unconfirmed.
 */
export function rejectionResumeSentence(agent: Addressee, branch: RejectionBranch): string {
  const name = addresseeName(agent);
  const ask = `comment /${name} on this issue`;
  const close = `or close this issue if the close settled it`;
  if (branch.read === "present") {
    return (
      `The branch the pull request came from (\`${branch.name}\`) still exists and \`${name}\` can resume from it: ` +
      `${ask} to carry on, ${close}.`
    );
  }
  if (branch.read === "absent") {
    return (
      `The branch the pull request came from is gone now, so \`${name}\` has nothing there to resume from: ` +
      `${ask} if the work is still wanted, ${close}.`
    );
  }
  return (
    `\`${name}\` may still be able to carry on, but the pull request's head branch could not be read just now, ` +
    `so the resume path is not confirmed: ${ask}, ${close}.`
  );
}
