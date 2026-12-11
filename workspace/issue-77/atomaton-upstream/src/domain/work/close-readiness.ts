/**
 * close-readiness.ts — an issue is not closed as complete while its branch is
 * undelivered (#1156).
 *
 * #1069 is the shape the rule answers: six children's pull requests merged into
 * `atomaton/issue-1069`, none out of it, and the issue closed as complete with a
 * comment promising the parent the aggregation — while every commit the branch
 * held stayed off main. The read that decides lives in
 * `adapters/github/branch-delivery.ts`, which answers with the names of the
 * branches whose work has landed in no merged pull request aimed at the branch
 * their work merges into; a non-empty answer holds the close, however many
 * other branches delivered. This module is the wording, so the close paths
 * cannot word the refusal differently or forget it.
 *
 * Pure: the caller reads the branch and the destination and passes what it read.
 */
import { mentionPrefix } from "./mention.ts";

/** The clause naming where an issue's work has to land. */
function destinationClause(destination: string): string {
  return `the branch its work merges into (\`${destination}\`)`;
}

/**
 * The refusal handed back to the agent that asked for the close.
 *
 * It is a tool error, so the run keeps its turn: the agent is the one caller that
 * can deliver the branch — `create_pr` from it — and then ask again. The last
 * paragraph names the force flag, because an agent that has just been told
 * "not yet" needs to know the deliberate way past this exists and that using it
 * still does not close the issue.
 */
export function blockedCloseMessage(
  issue: number,
  branches: readonly string[],
  destination: string,
): string {
  const held = branches.map((name) => `\`${name}\``).join(", ");
  const plural = branches.length > 1;
  return [
    `Issue #${issue} is not closed: its branch${plural ? "es" : ""} ${held} ` +
      `hold${plural ? "" : "s"} work that has not been delivered — no merged pull request has landed ` +
      `the current tip into ${destinationClause(destination)}.`,
    "",
    "Deliver the branch first: open its pull request with create_pr, and request this close again once it has merged.",
    "If the work is unwanted, or has landed another way, call this again with force: true — that still does not " +
      "close the issue; it warns a person on the issue and asks them to decide.",
  ].join("\n");
}

/**
 * The warning posted on the issue when a close was asked for with force.
 *
 * The mention leads, because the person it names is the one being asked to
 * decide. The first sentence is the fact; the rest is what the decision is.
 * `body` underneath is the agent's own conclusion — the person judging whether
 * to close over the branch reads it too.
 */
export function forceCloseComment(request: {
  /** The login to ask, empty when nobody could be resolved. See `close-request.ts`. */
  notify?: string;
  issue: number;
  branches: readonly string[];
  destination: string;
  /** The agent's conclusion, posted underneath the warning. */
  body: string;
}): string {
  const mention = mentionPrefix(request.notify);
  const held = request.branches.map((name) => `\`${name}\``).join(", ");
  const plural = request.branches.length > 1;
  return [
    `${mention}**This issue was not closed: ${held} still hold${plural ? "" : "s"} work ` +
      `that has not been delivered into ${destinationClause(request.destination)}.**`,
    "",
    "The agent asked for the close to be forced, and that is still not a close: this asks you instead, " +
      "because the branch's current tip has landed in no merged pull request and the work may still be missing.",
    "",
    "Close the issue yourself only if that work is unwanted, or has landed another way; " +
      "otherwise the branch still needs its pull request upward.",
    "",
    request.body,
  ].join("\n");
}
