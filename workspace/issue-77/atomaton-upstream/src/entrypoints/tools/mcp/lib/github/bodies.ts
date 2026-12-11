/**
 * bodies.ts — what a body posted as an issue or a pull request has to survive first:
 * Atomaton's own tags, the mention rules, closing keywords that would close the wrong
 * issue, and command lines that are a directive rather than prose.
 *
 * Shared by both creation paths — `createSubIssue`/`createRootIssue` in `issues.ts` and
 * `createPr`/`openBaseEditPr` in `pr-write.ts` — because one body is often both things:
 * a pull request body that names an issue closes it, and an issue body that names a
 * person asks them. One rule, applied wherever a body is posted.
 */

import { knownParticipants } from "../../../../../adapters/github/participants.ts";
import { escapedMentionNotice, escapeUnknownMentions } from "../../../../../domain/work/mention.ts";
import { NOTIFY_TAG } from "../../../../../adapters/github/tags.ts";
import { closingKeywordRefusal, closingReferences } from "../../../../../domain/work/issue-links.ts";
import { commandInBodyRefusal, commandLinesIn } from "../../../../../domain/work/comment-command.ts";
import { nodeNumber } from "../../../../../adapters/runner/run-node.ts";
import { log, REPO, mcpFail } from "./plumbing.ts";

/**
 * The requester tag, and a refusal if the agent wrote one itself.
 *
 * The tag decides who hears about this work later, and the run that writes it is the
 * run being reported on. An agent that can set it can redirect the report of its own
 * failure, or address it to a name nobody reads and be silent in effect. Neither
 * needs intent: a login is a word, and agents repeat words they have read.
 *
 * `create_pr` has refused this since its parent-issue tag was added and the
 * issue-creating tools did not, and the asymmetry was load-bearing. `NOTIFY_TAG.read`
 * returns the first match, so the machine's tag wins while there is one -- and when the
 * requester is unknown there is none, which left the agent's as the only tag in the body.
 *
 * The `has` is raw, not `hasProse`: this is the agent's own DRAFT, not a body GitHub
 * wrote back, and the rule it enforces is "you do not write this tag anywhere in it" --
 * a sample of the tag in a fence still needs a person to look at why it is there (#304).
 */
export function notifyTagPrefix(body: string, what: string): string {
  if (NOTIFY_TAG.has(body)) mcpFail(`${what} body already contains a notify tag; refusing to add another`);
  const login = (process.env.NOTIFY ?? "").trim();
  return login ? `${NOTIFY_TAG.write(login)}\n` : "";
}

/**
 * An agent-written body, with mentions it cannot vouch for defused.
 *
 * The same check the result comment gets, for the same reason: a `@name` in an
 * issue or pull request body notifies a real account, and a name an agent read in
 * a commit log is a name it can repeat. See `domain/work/mention.ts`.
 *
 * The thread it checks against is the node this run sits on. On an issue run that
 * is the issue's own thread; on a pull request run the pull request's. For a new
 * issue the thread is the parent's rather than its own, which does not exist yet
 * -- and is the right set anyway: the people already talking about this work.
 *
 * The notice goes in the body rather than being logged, because the body is where
 * somebody will see it. A run log is read when something has already gone wrong.
 */
/**
 * Refuse text GitHub would act on, before it becomes something GitHub has acted on.
 *
 * Two places only, and they are the two the documentation names: a pull request's
 * description, and a commit message. A keyword in an issue body, a pull request comment
 * or a review does nothing -- checked against GitHub's own documentation rather than
 * assumed, because a guard on a path that cannot fire is a rule somebody has to read and
 * obey for no reason.
 */
export function refuseClosingKeywords(text: string, what: string): void {
  const refusal = closingKeywordRefusal(closingReferences(text), what);
  if (refusal !== undefined) mcpFail(refusal);
}

/**
 * Refuse a body an agent wrote that carries a command on a line of its own.
 *
 * A command is a request from someone entitled to make it, and a body an agent wrote
 * is not one — but the next reader takes it for one: `extract-directive.ts` reads a
 * pull request body for the agent to dispatch, and `resolve-entry-agent.ts` reads an
 * issue body the same way. So an agent that writes `/engineer` into a body is starting
 * a run by accident, and the route it meant to use is a tool argument.
 *
 * `instead` names that route, and is required: a refusal that says what to do instead
 * is followed, and one that only states a rule is not.
 */
export function refuseCommandLines(text: string, what: string, instead: string): void {
  const refusal = commandInBodyRefusal(commandLinesIn(text), what, instead);
  if (refusal !== undefined) mcpFail(refusal);
}

export function withCheckedMentions(body: string): string {
  const checked = escapeUnknownMentions(
    body,
    knownParticipants(REPO, nodeNumber() === undefined ? "" : String(nodeNumber())),
  );
  if (checked.escaped.length === 0) return body;
  log(`escaped ${checked.escaped.length} unconfirmed mention(s): ${checked.escaped.join(", ")}`);
  const notice = escapedMentionNotice(checked.escaped);
  return notice === undefined ? checked.text : `${checked.text}\n\n${notice}`;
}
