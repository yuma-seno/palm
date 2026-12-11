import { gh, mustSucceed } from "../../../adapters/github/gh.ts";
import { commentOnDetailed } from "../../../adapters/github/comments.ts";
import { resolveNotify } from "../../../adapters/github/notify.ts";
import {
  describeGateResult,
  dispatchOrchestratorIfSubIssueReady,
  type DispatchGateResult,
} from "../../../adapters/aggregation.ts";
import { conclusionComment, type CloseAsk } from "../../../domain/work/close-request.ts";
import {
  blockedCloseMessage,
  forceCloseComment,
} from "../../../domain/work/close-readiness.ts";
import { readBranchDelivery } from "../../../adapters/github/branch-delivery.ts";
import { actorOfIsBot } from "../../../adapters/github/actor.ts";
import { commentIdFromUrl } from "../../../adapters/github/ending-comment.ts";
import { turnCommentBody } from "../../../adapters/github/turn-comment.ts";
import { readTargetState } from "../../../adapters/github/target-state.ts";
import { reportSubIssueToParent } from "../../../adapters/github/sub-issue-report.ts";
import { endingIdentity } from "./turn-identity.ts";
import type { GhIssueAuthor } from "../../../adapters/github/wire-types.ts";

export interface ConcludeIssueResult {
  /**
   * What this call did about the issue, which is what its caller turns on.
   *
   * `"closed"` — the issue is closed: this call closed it, or it was already closed
   * when the person branch found it — and the parent's aggregation gate has been
   * asked. `"close-requested"` — it is open, its author is a person, and they were
   * asked on the thread to close it. `"state-unreadable"` — nobody could read it, so
   * nothing was asked and the comment says so. `"blocked"` — the branch gate refused
   * the close (#1156): the issue's branch holds work no merged pull request has
   * landed into the branch its work merges into, `message` says so, and the agent
   * that called keeps its turn.
   *
   * All of these except `"blocked"` are conclusions, and the caller ends the session
   * on any of them. `"blocked"` is not one: it is a refusal to act on, and it is what
   * hands the close back to the agent in charge of the branch. The distinction
   * otherwise exists because they leave the world differently — only a closed issue
   * wakes its parent — not because one of them failed. See
   * `domain/work/close-request.ts` for why the second is not a refusal, and for why
   * the third exists at all (#1054).
   */
  outcome: "closed" | "close-requested" | "state-unreadable" | "blocked";
  /**
   * Why the close did not happen, when the outcome is `blocked`.
   *
   * The caller turns this into the tool error the agent reads, so the wording is
   * `close-readiness.ts`'s and this field only carries it.
   */
  message?: string;
  /**
   * The comment this conclusion went out as, when GitHub gave one back.
   *
   * Carried out rather than recorded here, because whether the session ends on
   * this call is the caller's answer — a `stalled` aggregation keeps it open
   * (`mcp/atomaton.ts`), and a comment recorded as the run's ending while the run
   * went on would put the result footer on a comment that is not the ending.
   * The caller records it through `recordEndingComment` on exactly the paths
   * where its own meta carries `session_ends`.
   */
  commentId?: string;
  /**
   * What the parent's aggregation gate did afterwards, when this closed a
   * sub-issue.
   *
   * Carried out rather than discarded. `request_close_issue` ends the
   * atomaton's session, so if the gate could not read what it needed and
   * refused to dispatch, nothing else is left to notice -- the parent simply
   * waits for a re-invocation that will never come.
   */
  aggregation?: DispatchGateResult;
}

/**
 * Concludes the issue: closes an agent-opened one, and for a person-opened one says
 * what closing it now means — asks them to close an open issue, reports one that is
 * already closed, or says nobody could read it.
 *
 * The first three outcomes fail nothing, and the caller ends the session on them.
 * Who opened the issue is this function's question to ask, not its caller's to handle
 * — see `domain/work/close-request.ts` for the reports that came out of answering it
 * the other way, and for why the state is read before anything is written (#1054).
 *
 * `force` is the agent asking to close over undelivered work. It is honoured
 * only as far as #1156 allows: the gate on the bot path below still refuses to
 * close, and instead posts the warning that asks a person to decide. The no-force
 * path through the gate refuses outright and the run keeps its turn — the agent is
 * the one caller that can deliver the branch.
 */
export async function concludeIssue(
  issue: number,
  summary: string,
  force = false,
): Promise<ConcludeIssueResult> {
  const repo = process.env.GITHUB_REPOSITORY ?? "";
  // The exit code decides, not just the presence of output. An unread author is
  // not a human author: closing the issue outright and telling a person "this was
  // opened directly by a human" are different acts, and picking either one on a
  // failed lookup asserts something this did not determine. The same question is
  // asked fail-loud in `mcp/github.ts` via `ghJsonOrThrow`.
  const { code, stdout } = gh("issue", "view", String(issue), "--repo", repo, "--json", "author");
  if (code !== 0) {
    throw new Error(
      `Could not read the author of issue #${issue}, so this cannot tell whether closing it is yours to do.`,
    );
  }
  const authorInfo = stdout ? (JSON.parse(stdout) as GhIssueAuthor) : {};
  // Absent field still means "treat as a person", which is the cautious half of
  // the pair: it hands the decision to someone rather than taking it. The rule is
  // `domain/work/actor.ts`'s, shared with every other reader of the same fact.
  const isBot = actorOfIsBot(authorInfo.author?.is_bot) === "machinery";

  // The conclusion is the comment. It carried a one-line `reason` above the `summary`
  // until #15: the two said the same thing, and a reader had to decide which of them
  // was the report.
  const body = `Atomaton: the agent on this issue considers its work complete.\n\n${summary}`;

  let commentId: string | undefined;

  if (!isBot) {
    // What closing this now means, decided from a state read immediately before the
    // comment is written. Reading it is the point of #1054: the request used to be
    // written over an issue that might have been closed by hand an hour earlier, and
    // the reader was asked to close something already closed.
    const { comment, ask } = conclusionComment({
      notify: resolveNotify(repo, issue),
      body,
      state: readTargetState(issue, repo),
    });
    // The request goes above the conclusion, not after it. It is the
    // only sentence in the comment addressed to the person reading it.
    //
    // `ended: "done"` because this IS the turn ending: the run is over and the ball is
    // with the person who was just asked to close it — or, when there is nothing to
    // ask, with nobody. Leaving it out left the node's last turn event as the `asked`
    // that started the run, so the guard read "the ball is with an agent" and DELETED
    // the person's next comment — which, on this path, is their agreement to close the
    // issue. The failure notice's half is #90's; this is the same defect here, in code
    // written to fix #90. See `turn-comment.ts`.
    const posted = commentOnDetailed(repo, issue, turnCommentBody({ ended: "done", audience: "person", body: comment, ...endingIdentity() }));
    mustSucceed(posted, `comment on issue #${issue}`);
    commentId = commentIdFromUrl(posted.stdout);
    // stderr, where the tool's own decisions belong. Putting it in the result is
    // what put it in the agent's report.
    console.error(describeCloseAsk(issue, ask));
    if (ask !== "already-closed") {
      return { outcome: ask === "asked" ? "close-requested" : "state-unreadable", commentId };
    }
    // Already closed, by someone else and before this call. Falling through rather
    // than returning: the issue is closed, so the parent is owed the report and its
    // aggregation gate is the one that decides whether it is now ready. Both are safe
    // on this path — a close that already ran the gate answers `already-aggregated`,
    // because the gate's marker is per closed sub-issue.
  } else {
    // The delivery gate (#1156). An issue is closed as complete only when its own
    // branch has been taken in — a merged pull request from it, aimed at the
    // branch its work merges into, has landed its current tip. #1069 closed
    // without that check and left main without every commit its branch held, six
    // children's pull requests having merged into it and none out of it. The gate
    // lives on the bot-authored path only: this is the point the machinery itself
    // closes, and the person-opened path never closes.
    //
    // A read that failed stops the close rather than answering it, whichever read
    // it was — the branches, the pull requests, or the destination the work has
    // to reach. Closing an issue on a guess about whether its work landed is the
    // failure this exists for, in the one direction that loses work.
    const delivery = readBranchDelivery(repo, issue);
    if (!delivery.known) {
      throw new Error(
        `Could not read the branch delivery of issue #${issue} — its branches, and where their work ` +
          `has to land — so this cannot tell whether closing it would leave undelivered work behind: ` +
          `${delivery.why}`,
      );
    }
    const undelivered = delivery.undelivered;
    if (undelivered.length > 0) {
      const to = delivery.destination!;
      if (force) {
        // Force is not a close either (#1156): it asks a person. The comment is the
        // run's ending, as the person-opened path's is — the run is over, the issue
        // stays open, and the ball is with the reader.
        const request = forceCloseComment({
          notify: resolveNotify(repo, issue),
          issue,
          branches: undelivered,
          destination: to,
          body,
        });
        const posted = commentOnDetailed(repo, issue, turnCommentBody({ ended: "done", audience: "person", body: request, ...endingIdentity() }));
        mustSucceed(posted, `comment on issue #${issue}`);
        console.error(`close held for a person: issue=#${issue} (branch undelivered, force asked)`);
        return { outcome: "close-requested", commentId: commentIdFromUrl(posted.stdout) };
      }
      // Returned, not thrown: the caller turns it into the tool error, without the
      // "Failed to conclude" prefix a thrown error would carry — this is not a
      // failure to conclude, it is the conclusion being refused until the branch
      // is delivered.
      console.error(`close blocked: issue=#${issue} (${undelivered.join(", ")} undelivered)`);
      return {
        outcome: "blocked",
        message: blockedCloseMessage(issue, undelivered, to),
      };
    }

    // The conclusion itself. `audience: "model"` because this is what the parent agent
    // reads when it aggregates what its children found — the summary is written for that
    // reader, and was reaching it only because an untagged comment is included by
    // default rather than by anybody deciding.
    //
    // `ended: "done"` for the same reason as the branch above: this run is over and the
    // session ends on this call. It closes the issue just below, so the thread has an
    // answer either way — but a close is not an event to `domain/work/thread.ts`, and the
    // turn's ending has to be written down rather than inferred from one.
    const posted = commentOnDetailed(repo, issue, turnCommentBody({ ended: "done", audience: "model", body, ...endingIdentity() }));
    mustSucceed(posted, `comment on issue #${issue}`);
    mustSucceed(gh("issue", "close", String(issue), "--repo", repo), `close issue #${issue}`);
    commentId = commentIdFromUrl(posted.stdout);
    console.error(`closed: issue=#${issue} (bot-authored)`);
  }

  // The parent's thread, not this one, is where the agent about to be re-invoked reads
  // what happened here. Posted before the gate, so it is there whether the gate
  // dispatches the parent or stands down with an outcome a person has to resolve.
  // The summary as written: it is the whole of this run's conclusion, and it is
  // already written for the same reader.
  reportSubIssueToParent(repo, issue, summary);
  const aggregation = await dispatchOrchestratorIfSubIssueReady(repo, issue);
  console.error(describeGateResult(aggregation, issue));
  return { outcome: "closed", aggregation, commentId };
}

/**
 * The run log's one line about what the person branch decided.
 *
 * stderr, where the tool's own decisions belong: putting this in the result is what
 * put it in the agent's report (#933), and the three cases are the tool's answer to a
 * question the agent did not ask.
 */
function describeCloseAsk(issue: number, ask: CloseAsk): string {
  if (ask === "asked") return `close requested: issue=#${issue} (opened by a person, left open for them)`;
  if (ask === "already-closed") return `close not requested: issue=#${issue} (already closed, no request written)`;
  return `close not requested: issue=#${issue} (its state could not be read, and the comment says so)`;
}
