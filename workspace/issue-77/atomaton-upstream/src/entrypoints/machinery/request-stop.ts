#!/usr/bin/env bun
/**
 * request-stop.ts — Act on a `/stop` comment: remove it, and post the request the
 * running job polls for.
 *
 * ## Why the request is a comment
 *
 * Nothing outside a workflow job can reach into that job's filesystem, so a stop has
 * to be left somewhere both sides can see. A comment is that place, and it is also
 * the record of who asked and when — a label would have needed a second thing to
 * carry the same information.
 *
 * The running job polls for `STOP_TAG` and, when it finds one newer than its own
 * start, writes the file `atoma run --stop-file` is watching. See `watch-for-stop.ts`.
 *
 * ## Why the human's comment is deleted, and why it is deleted LAST
 *
 * A stop must not become the next run's context. The whole point is that the run is
 * paused rather than told something; a `/stop` sitting in the session would be read
 * by the resumed agent as an instruction it has to account for.
 *
 * The notice this posts is tagged `llm-context=exclude`, so it is dropped by
 * `reconcile-github-session.ts` on the way into a session for the same reason.
 *
 * The delete runs AFTER the notice, and only once the notice has been read back. The two
 * are one order, not two steps: this notice is where the removed comment's own text is
 * preserved (see `preservedCommentBlock`), so deleting first loses the person's words the
 * moment the post fails — and the old order did exactly that, going green and leaving
 * `could not post the stop request` in the log over a comment that was already gone.
 * `commentOnVerified` is the read-back, and `result.root` being either `failed` (nothing
 * was posted) or `unverified` (a post answered with an id and the body did not read back)
 * is what stops the delete rather than merely reporting it.
 *
 * ## The rest of the comment (#297)
 *
 * The in-progress guard skips a comment whose FIRST command is `/stop`, because a stop
 * has to reach the running agent. That leaves the second command with no reader: the
 * parser acts on the first and drops the rest, so `/stop` + `/reviewer` stopped the
 * run and silently lost the review request. The receipt now names the commands after
 * the stop and says they were not acted on, and the removed text is preserved under
 * `<details>` (tagged `quotes`, so the thread readers do not take the quoted command
 * lines for fresh requests).
 *
 * The comment is still deleted. Keeping it would leave `/reviewer` in the thread as a
 * request that never ran -- the silent outcome this is meant to end, wearing a
 * different shape.
 *
 * ## Ending a park (#208)
 *
 * A node whose agent launched children and stopped is PARKED: its thread's newest
 * event is a `waiting` ending, and the claim it holds open has no run left to answer
 * it — the run that parked ended, and the aggregation re-invocation is not coming
 * for a stopped node. The person's `/stop` is what returns the turn, so when the
 * target's thread is parked the script posts a second comment carrying
 * `ended=stopped answers=<the open claim's ask> run=0` — no run wrote it, the
 * person did — and takes the `atomaton/in-progress` label down with it. The ending
 * is its own comment rather than a line on the receipt: the receipt quotes the
 * stopped comment when that comment carried more commands, and the thread skips a
 * quotation whole, so an ending inside one would reach no reader. Without this the
 * park would hold the node shut forever — the guard would keep removing everything
 * said there.
 *
 * ## A wait no run will ever end (#987)
 *
 * The park above has a claim on its thread: a run took the turn, ended inside a
 * child-starting call, and the person's stop answers that claim. The other shape has
 * no claim at all — a request the machinery put down (a person's command, a dispatch
 * marker, a hand-off's result comment) that no run ever took up. Nothing is polling
 * for the stop then, and nothing ever will, so before this the receipt was the last
 * word: the label kept saying `atomaton/in-progress`, and the guard kept removing what
 * a person wrote there because the ball was the machinery's and the machinery was not
 * coming (#984).
 *
 * What the stop writes for it is `domain/work/handover.ts`'s `wrapped-up` record, not an
 * ending: no turn was ever taken, so there is no turn to end, and the ending vocabulary
 * says a run took one. The record is the fact exactly — `ask` names the request nothing
 * took, and `run=0` names no run because none existed, the same honest zero `answers=0`
 * uses. It is also the record the guard already reads as the ball being a person's, so
 * the label and the guard agree about the node from the moment it lands.
 *
 * Whether the request really is dead is #985's device and not a second reading here:
 * `askFreshness`, whose `stale` is the one answer that says nothing is coming for an
 * unclaimed ask. `fresh` (a run exists, or the dispatch window has not passed) and
 * `unknown` (a read that failed) write nothing and leave the stop waiting for a run,
 * which is what it did before this existed.
 *
 * ## Why the notice says the comment is being removed
 *
 * Because the existing in-progress guard also deletes comments, and says so. Someone
 * whose `/stop` vanished with no explanation would have no way to tell "your stop is
 * being acted on" from "your comment was refused because a run is in progress".
 *
 * It says the removal FOLLOWS the notice rather than that it happened, because when the
 * notice is posted it has not happened yet — and a receipt that said "was removed" was a
 * claim about a write that had not run. The one case where the removal then fails gets
 * `stopCommentKeptNotice`, posted after the attempt.
 *
 * Usage:
 *   request-stop.ts --number N --comment-id ID --commenter LOGIN
 */
import { parseArgs } from "node:util";
import { gh } from "../../adapters/github/gh.ts";
import { ENDED_TAG, LLM_CONTEXT_TAG, QUOTES_TAG, STOP_REQUEST_NOTICE, STOP_TAG, proseOnly } from "../../adapters/github/tags.ts";
import { commandLabel, commandsIn } from "../../domain/work/comment-command.ts";
import { openClaimOn } from "../../adapters/github/thread.ts";
import { standingAskOn } from "../../adapters/github/node-lock.ts";
import { handbackStands } from "../../domain/work/handback.ts";
import { handoverRecordBody } from "../../adapters/github/handover-record.ts";
import { askFreshness, type StandingAsk } from "../../domain/work/stale-lock.ts";
import type { WrappedUpHandover } from "../../domain/work/handover.ts";
import { commentOn } from "../../adapters/github/comments.ts";
import { requestStopAcross } from "../../adapters/github/work-tree.ts";
import type { RunHolding } from "../../domain/work/work-tree.ts";
import { applyTurnLabels } from "./lib/turn-labels.ts";
import { runHoldingOn } from "./lib/run-holding.ts";
import { preservedCommentBlock } from "../../adapters/github/removed-comment.ts";
import { defineScript } from "./lib/script-ref.ts";
import { threadStandingOn } from "./lib/thread-standing.ts";

export interface RequestStopArgs {
  number: string | number;
  "comment-id": string | number;
  commenter: string;
}

export const ref = defineScript<RequestStopArgs>(import.meta.url);

/**
 * What the receipt says about the rest of a comment that began with `/stop`.
 *
 * A comment whose first command is `/stop` takes the stop path, which the in-progress
 * guard skips. Anything else the comment asked for was therefore read by nobody, and a
 * person cannot tell "it ran" from "it was dropped" (#297). The receipt names them and
 * says they did not run; `commands` are the lines as the thread reader sees them.
 */
export interface StopNoticeExtra {
  /** Command lines after the `/stop`, as written. */
  commands: string[];
  /** The removed comment's text, preserved when it said more than the stop. */
  original: string;
  /** Its id, for the `quotes` tag: the preserved text is a quotation, not this notice. */
  commentId: string | number;
}

/**
 * The command lines after the `/stop`, as the receipt names them.
 *
 * Pure and exported so the rule is testable without a fake GitHub: the first command
 * is the stop (the workflow only takes this path when it is), and everything the same
 * reader finds after it was read by nobody.
 *
 * Read as prose (#311), like every other reader of a person's comment: a command
 * inside a fenced sample was never picked up, so the receipt must not name it as
 * something that was "not acted on" -- nothing was ever going to act on it.
 */
export function commandsAfterStop(original: string): string[] {
  return commandsIn(proseOnly(original)).slice(1).map(commandLabel);
}

/**
 * Whether a `/stop` on this node writes the ending that closes a park (#208), from
 * the claim the thread leaves open.
 *
 * Both gates are about not writing an ending a lie would cost:
 *
 *   - `parked` — the newest event is a `waiting` ending that no later claim has taken
 *     back up. A live run's thread has an `asked` or nothing newest, and a park a resumed
 *     run took back up is not parked — an ending written here would release the guard
 *     while that run is still going: the interruption window 案1 exists to close, reopened
 *     by the stop itself.
 *   - `!claimed` — no claim took the park back up. A re-invoked parent claims the parked
 *     ask without writing a turn event, and its own ending will answer the claim in time.
 *
 * The two are one comparison in `openClaimOn` (`parkReading`), read by position so that a
 * notice the resumed turn drew afterwards cannot resurrect the park (#1210). `parkExit`
 * checks each gate on the shape it is handed rather than re-reading the thread, so a
 * caller holding the park and the claim as two facts gets the same answer.
 *
 * The ending's `run` is 0: no run wrote it, the person did. Everything else about
 * the shape is an ordinary ending, because the readers are the same readers.
 *
 * ## Why `/stop` is not the only way out any more, and why this shape stays (#462)
 *
 * This was the ONLY escape from a lock whose run had died: a claim with no ending after
 * it holds the turn forever, and before #462 nothing could take it away but a person
 * running `/stop` — or, worse, a hand-edited tag. The shape is unchanged on purpose, and
 * not because it went unnoticed: the escape route is now TWO others, and both are the
 * reason this one can stay as narrow as it is.
 *
 *   - a cancelled run closes its own claim from inside (`report-cancelled-run.ts`),
 *     and a claim whose run finished and never answered is ignored on the read — by
 *     the claim path (`claim-turn.ts`'s dead-claim exception) and by the dispatch
 *     hold (`latestRequestOn` in `adapters/github/thread.ts`, the judgement
 *     `domain/work/stale-lock.ts` makes) — so the node comes back without a person
 *     having to know `/stop` exists;
 *   - the guard no longer deletes a comment made under a stale lock
 *     (`domain/work/stale-lock.ts`), so the way in is open even before anything
 *     else heals.
 *
 * Widening this would be a second spelling of the same judgement, made from inside a run
 * with less information than either of those has: `/stop` sees one node's thread and
 * nothing about whether the run it names is still going. So it keeps its two gates and
 * answers the park a person is explicitly abandoning, which is a different act from the
 * read handing back a lock nobody is coming for.
 */
export function parkExit(
  openClaim: { ask: number; run: number; parked: boolean; claimed: boolean } | undefined,
): { ask: number; run: number } | undefined {
  if (openClaim === undefined || !openClaim.parked || openClaim.claimed) return undefined;
  return { ask: openClaim.ask, run: 0 };
}

/**
 * The comment that ends a park, as the person who stopped it reads it.
 *
 * Its own comment rather than a line on the receipt, because the receipt quotes the
 * stopped comment when that comment carried more commands — and the thread reads a
 * quotation as somebody else's words, so an ending inside one would reach no reader
 * and the park would stay shut. No `quotes` tag here either: this is the machinery
 * ending the turn, not preserving anybody's words.
 */
export function parkEndedNotice(park: { ask: number; run: number }): string {
  return [
    LLM_CONTEXT_TAG.write("exclude"),
    ENDED_TAG.write({ verb: "stopped", answers: park.ask, run: 0 }),
    "Atomaton: the turn this node's agent parked on its subtree came back to you — your stop ended the park. " +
      "Nothing is running on this node. Comment again to start new work.",
  ].join("\n");
}

/**
 * The settlement a stop writes when the node's last request never reached a run (#987),
 * from the ask #985's device read.
 *
 * `askFreshness` is the whole decision, and the reason this is not a second reading:
 * `stale` is the one answer that says no run is coming for an ask nobody claimed — no
 * claim, no ending, no settlement, no run for the node queued or running, and the
 * dispatch window passed. `fresh` and `unknown` return nothing, so a run that exists
 * (or a read that failed) leaves the stop waiting for it, exactly as before.
 *
 * The record is `wrapped-up` and not an ending, because no run took this turn: an
 * ending would say one had, and the readers that treat an answered ask as a completed
 * handover would believe it (`domain/work/handover.ts`). `run=0` names no run, which is
 * the truth here — none existed — and is the same honest zero `answers=0` uses.
 */
export function strandedAskExit(standing: StandingAsk | undefined, nowMs: number): WrappedUpHandover | undefined {
  if (standing === undefined) return undefined;
  if (askFreshness(standing, nowMs) !== "stale") return undefined;
  return { state: "wrapped-up", ask: standing.ask, run: 0 };
}

/**
 * The comment that hands a node back whose request no run ever took up (#987).
 *
 * Its own comment after the receipt, for the reason the park's ending is: the receipt
 * quotes the stopped comment when that comment carried more commands, and the thread
 * reads a quotation whole — a record inside one would reach no reader.
 */
export function strandedAskNotice(record: WrappedUpHandover): string {
  return handoverRecordBody(
    record,
    "Atomaton: the request this node was waiting on never reached a run — your stop ended the wait. " +
      "Nothing is running on this node. Comment again to start new work.",
  );
}

/**
 * The receipt, as the person who typed `/stop` will read it.
 *
 * A receipt, and deliberately not a record. The run posts its own result comment
 * seconds later, and the two used to say the same thing twice and mention the same
 * person twice. So this says only what is true when it is posted: the command was
 * received, what became of the comment, and that the stop is not instant. Whether
 * the run stopped, whether the session survived, and that `!resume` works are the
 * run's to say — it is the one that does them.
 *
 * ## Every past tense here is one the caller watched happen
 *
 * The comment is NOT deleted yet when this is posted, and deliberately: this comment is
 * where the text of the deleted one is preserved, so deleting first lost the person's
 * words outright whenever the post failed. That ordering costs the "your comment was
 * removed" line — it has not happened yet — and the line says instead that the removal
 * follows this receipt, which is exactly the order the caller runs. `stopCommentKeptNotice`
 * is the correction for the one case where the removal does not happen.
 *
 * `reached` is the nodes a stop request was actually posted on, and `unreached` the ones
 * it was not: the receipt used to name the work a stop was ABOUT to walk, so a descendant
 * whose post failed was named as reached and the only trace was a warning in the job log.
 *
 * No mention either. A mention means "your turn", and the person who just typed
 * `/stop` has taken theirs; the turn comes back when the run reports, and that
 * comment mentions them. The login is still named, because whose comment was removed
 * is a fact worth recording — written without the `@`, which is what would turn a
 * record into a second notification.
 *
 * `holding` is the thread read at the moment this is written (#1051). The sentence about a
 * run used to be unconditional, so a `/stop` on a node nothing was working on told the
 * person to expect a stop that was already true and a report that was never coming.
 */
export function stopRequestedNotice(
  commenter: string,
  reached: number[],
  unreached: number[],
  holding: RunHolding,
  extra?: StopNoticeExtra,
): string {
  const whose = commenter ? `${commenter}'s` : "The";
  const quoted = extra !== undefined && extra.original !== "";
  const lines = [
    LLM_CONTEXT_TAG.write("exclude"),
    ...(quoted ? [QUOTES_TAG.write(Number(extra.commentId))] : []),
    STOP_TAG.write("requested"),
    STOP_REQUEST_NOTICE,
    "",
    `${whose} \`!stop\` comment is removed once this receipt is posted, so it does not become part of the agent's context.`,
  ];
  if (extra && extra.commands.length > 0) {
    const named = extra.commands.map((line) => `\`${line}\``).join(", ");
    lines.push(
      "",
      `It also carried ${named}, which was not acted on. Atomaton acts on one command per comment, and a stop ` +
        "is the one command that has to reach a running agent, so the stop is the one that ran. Comment " +
        `${extra.commands.length > 1 ? "each of them" : "it"} on its own` +
        // The advice is about the in-progress guard, which a run holds up: with no run
        // there is nothing to wait for, and with an unreadable thread nobody knows.
        `${holding === "run" ? " once the run has reported" : ""}.`,
    );
  }
  lines.push(
    "",
    // The lag is real and it is the thing people will misread. A stop is picked up on
    // the next poll and taken at the next turn, so the agent can finish a tool call
    // and start another one after the request. Without this line that reads as the
    // command having done nothing.
    stopLagNotice(holding),
  );
  if (extra && quoted) {
    // There was more in the comment than the stop: show the text so it can be copied
    // back, whether or not the removal that follows this receipt succeeds. The `quotes`
    // tag above is what keeps the command lines inside this block from being read as
    // fresh requests by the thread readers.
    lines.push("", ...preservedCommentBlock(extra.original));
  }
  if (reached.length > 0) {
    // Named rather than counted, so a person can see whether the stop went where they
    // meant it to. This used to be the opposite list — the work a stop could NOT
    // reach, with instructions to go and stop each piece by hand — which was the
    // machinery handing somebody a checklist because its own vocabulary was one node
    // wide. See `domain/work/work-tree.ts`.
    lines.push(
      "",
      `It also reached the work running on ${reached.map((n) => `#${n}`).join(", ")}, ` +
        "which is under this issue. `!resume` here brings all of it back.",
    );
  }
  if (unreached.length > 0) {
    // The other half, and the one that used to be a warning in a log nobody reads: a
    // node whose notice could not be posted was still named above as reached.
    lines.push(
      "",
      `The stop could not reach ${unreached.map((n) => `#${n}`).join(", ")}: nothing there was asked to stop, ` +
        "so whatever is running there is still going. The issue is still yours to close, which stops it the " +
        "way closing anything does.",
    );
  }
  return lines.join("\n");
}

/**
 * What this node's stop does next, in the three states the read at the write can answer
 * (#1051).
 *
 * A stop is not instant, and that is the part people misread — but only a run that is
 * watching this thread will stop and report here. A node with none says so, and a thread
 * nobody could read says that instead of either answer, because "nothing was running"
 * is the one guess this must not make.
 */
function stopLagNotice(holding: RunHolding): string {
  if (holding === "idle") {
    return "No run was working on this node when the stop arrived, so there is nothing here to stop.";
  }
  if (holding === "unknown") {
    return (
      "Whether a run was working on this node could not be read, so this receipt cannot say " +
      "whether anything here has to stop. The stop went out anyway, in case one is there."
    );
  }
  return "The run will stop after its current step, so it may take a minute, and it will report here when it has.";
}

/**
 * The correction for a stop whose comment could not be removed.
 *
 * Posted after the delete was attempted and failed, because the receipt cannot say what
 * became of the comment before that attempt: it is posted first, on purpose, so the text
 * it preserves exists before the original is taken away. No `STOP_TAG` — the request has
 * already gone out, and a second one would read as a second stop.
 */
export function stopCommentKeptNotice(commenter: string): string {
  const whose = commenter ? `${commenter}'s` : "The";
  return [
    LLM_CONTEXT_TAG.write("exclude"),
    `${whose} \`!stop\` comment could not be removed, so it may end up in the agent's context. ` +
      "The stop itself was requested.",
  ].join("\n");
}

/**
 * The run making this read — Actions' `GITHUB_RUN_ID` — so #985's device does not count
 * the stop's own workflow as the run that is coming.
 *
 * It matters here more than anywhere: a `/stop` on an issue is handled by a step of
 * `atomaton-manual-comment`, whose run is titled `#N` for the node it is about, so the
 * listing `liveRunForNode` reads contains the asker itself. Counting it would answer "a
 * run is coming" always, and the branch this exists for would never fire.
 */
function ownRunId(): number | undefined {
  const id = Number(process.env.GITHUB_RUN_ID ?? "");
  return Number.isFinite(id) && id > 0 ? id : undefined;
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      number: { type: "string" },
      "comment-id": { type: "string" },
      commenter: { type: "string" },
    },
  });

  if (!values.number || !values["comment-id"]) {
    console.error("usage: request-stop.ts --number N --comment-id ID --commenter LOGIN");
    process.exit(2);
  }

  const repo = process.env.GITHUB_REPOSITORY ?? "";
  const number = String(values.number);

  // The comment's own text, not the page: it is deleted just below, and a comment that
  // began with `/stop` may have asked for more. The reader is the one the dispatch and
  // the guard use, so a command quoted in somebody's prose is not a second command here
  // either. Absent in a direct call, which leaves the receipt exactly as it was.
  const original = process.env.ATOMATON_COMMENT_BODY ?? "";
  const others = commandsAfterStop(original);
  const extra =
    others.length > 0
      ? { commands: others, original, commentId: values["comment-id"]! }
      : undefined;

  // The subtree, not this node. A person points at an issue and means the work under
  // it — `domain/work/work-tree.ts` has why stop and close differ in finality rather than
  // in reach.
  //
  // Not read here any more: the adapter posts the notices and hands the receipt the nodes
  // each post actually got, so the receipt names what the stop reached rather than what it
  // was about to reach.
  const root = Number(number);

  // The target's own thread, read for the park (#208): a `/stop` on a node whose
  // turn is parked on its subtree is the ONLY thing that returns the turn — the run
  // that parked it is long gone, and nothing else writes an ending there. Best-
  // effort, because a failed read must not lose the receipt: the stop stands either
  // way, and the park it might have ended is the smaller loss. `parkExit` decides
  // whether an ending applies at all.
  let park: { ask: number; run: number } | undefined;
  try {
    park = parkExit(openClaimOn(repo, number));
  } catch (e) {
    console.error(`::warning::could not read the thread on #${number}, so a parked turn could not be ended by this stop: ${e}`);
    park = undefined;
  }

  // And the other shape: a request no run ever took up (#987), read through #985's
  // device so this is not a second judgement about the same thread. Read only when the
  // park did not answer — a park's claim is the newer fact and ends with its own record,
  // and asking both questions about one node is how the two writers would come to
  // disagree about it.
  let stranded: WrappedUpHandover | undefined;
  if (park === undefined) {
    try {
      stranded = strandedAskExit(standingAskOn(repo, number, ownRunId()), Date.now());
    } catch (e) {
      console.error(
        `::warning::could not read the standing request on #${number}, so this stop could not end a wait no run was coming for: ${e}`,
      );
      stranded = undefined;
    }
  }

  const commenter = values.commenter ?? "";
  const result = requestStopAcross(repo, root, {
    receipt: (facts) => stopRequestedNotice(commenter, facts.reached, facts.unreached, facts.holding, extra),
    actor: commenter,
    // A receipt that also says what became of a deleted comment's other commands is
    // the only copy of that, so it is posted whoever reads it (#297).
    rootReceiptOnlyRepeats: extra === undefined,
    // Whether a run holds the root is read by the adapter at the write, not from the
    // tree it walks: the walk read the thread seconds earlier, and the receipt's
    // sentence about a run is about now (#1051).
    runHoldingRoot: () => runHoldingOn({ repo, number: root }),
  });
  // Fatal when the root got nothing, and it is also what decides the delete below.
  // That comment IS the request: without it the run polls, finds nothing, and keeps
  // going, and the person is told a stop is coming that never arrives. It is also where
  // the deleted comment's own text is preserved, so a receipt that did not land is a
  // reason NOT to delete — the text would be gone with nowhere to read it back from.
  // A descendant that could not be reached is a warning on the job and a named fact on
  // the receipt: the rest of the stop stands, and failing the step would report that
  // none of it happened. "Suppressed" is neither: the tag landed, and the prose was left
  // off on purpose.
  for (const problem of result.problems) console.error(`::warning::${problem}`);
  if (result.root === "failed") {
    console.error(
      `::error::nothing was posted on #${root}, so the stop request did not reach it; ` +
        `comment #${values["comment-id"]} is left in place, where its text still exists`,
    );
    process.exit(1);
  }

  // The other way the receipt can fail, and it is a different fact: the post answered with
  // a comment id, so the receipt may well be on the thread saying the removal follows it.
  // The read-back is the part that could not be trusted, so the comment stays — and the
  // thread is told it stayed, because the receipt already promised it would not. That
  // correction is the whole difference between this branch and `failed`.
  if (result.root === "unverified") {
    console.error(
      `::error::the receipt on #${root} was posted but did not read back as it was written, so ` +
        `comment #${values["comment-id"]} is left in place`,
    );
    if (!commentOn(repo, number, stopCommentKeptNotice(commenter))) {
      console.error(
        `::error::#${number} could not be told that comment #${values["comment-id"]} stayed; the ` +
          "receipt on the thread still says the removal followed it",
      );
    }
    process.exit(1);
  }

  // The removal, now that the receipt that preserves the comment's text has been read
  // back. This used to run first, so a failed post took the person's words with it.
  let failed = false;
  const { code: delCode, stdout: delOut, stderr: delErr } = gh(
    "api", "--method", "DELETE", `repos/${repo}/issues/comments/${values["comment-id"]}`,
  );
  if (delCode !== 0) {
    // The receipt said the removal follows it, and it did not happen. The correction is
    // its own comment because the receipt is already posted and could not know.
    console.error(`::warning::failed to delete comment #${values["comment-id"]} on #${number}: ${delErr || delOut}`);
    if (!commentOn(repo, number, stopCommentKeptNotice(commenter))) {
      console.error(
        `::error::comment #${values["comment-id"]} could not be removed and #${number} could not be told so; ` +
          "it may end up in the agent's context with nothing on the thread saying why",
      );
      failed = true;
    }
  }

  // The park is ended by its own comment, not by a tag on the receipt: a receipt
  // that quotes the stopped comment carries `atomaton:quotes`, and the thread skips
  // a quotation whole — an ending inside one would reach no reader. The labels move
  // with it (#223): the in-progress guard comes off, the waiting-for-person label
  // goes on — the node the park held is now the person's. When the node closed
  // meanwhile, `applyTurnLabels` takes both off instead (#352). Verified like every
  // label write (#1125): a move that does not land fails this run.
  if (park !== undefined) {
    // ## The deliberate exception to the shared handover judgment (#998)
    //
    // The park exit does NOT pass `handbackStands`. A person's `/stop` is what the
    // machinery dispatches over: `parkExit` re-read the claim moments ago, the ending
    // it writes closes the turn the claim holds, and a newer dispatch on the thread is
    // the very thing a stop exists to overrule. Wiring the judgment here would let a
    // stale dispatch marker out-prioritize the person's stop, which is backwards. The
    // call site is where the exception is pinned, and the test that fixes it is the
    // one with a newer dispatch marker on the thread.
    //
    // No `--repo`, and not through `commentOn`: the repository here comes from the
    // environment `gh` resolves it from, which is the argv this call has always run with.
    // See `adapters/github/comments.ts` for why that is left alone rather than given an
    // optional repo.
    const ending = gh("issue", "comment", String(number), "--body", parkEndedNotice(park));
    if (ending.code !== 0) {
      // The ending IS the park's exit: without it the thread still reads parked, and the
      // labels are left where they are because moving them would say the turn is the
      // person's while nothing on the thread agrees.
      console.error(
        `::error::could not post the ending on #${number}, so the park still holds the node: ${ending.stderr || ending.stdout}`,
      );
      failed = true;
    } else {
      applyTurnLabels("with-person", repo, String(number));
      console.error(`#${number} was parked; the stop ended the park and returned the turn.`);
    }
  } else if (stranded !== undefined) {
    // The same shape as the park's ending and for the same reason: its own comment, so
    // the receipt's quotation cannot carry it out of every reader's sight. The record
    // says no run took the request, which is what makes the guard keep the person's next
    // comment rather than remove it for a run that is not coming.
    //
    // ## This one passes the shared handover judgment first (#998)
    //
    // "No run ever took the request, so the turn is a person's" was decided on the
    // read that found the ask stranded — seconds old by the time the notice and the
    // labels write. A run that claimed the ask in the window, or a newer dispatch
    // somebody put on the thread, makes both false. The anchor is the stranded ask
    // itself with run `0`: no run ever took it, so the judgment's in-place claim check
    // (which reads the marker's one took line, and here reads ANY claim as a takeover
    // against run 0) is the check that can catch the window, and a newer event is
    // what the newest-event rule catches. A stand-down posts no notice and moves no
    // labels — the newer flow will speak for the node.
    const verdict = handbackStands({
      // Read at the judgment (#1066): the ask was found stranded on an earlier read,
      // and a run that claimed it in the window makes "no run ever took it" false.
      standing: threadStandingOn({ repo, number }),
      // Nothing machinery-side stands behind the head's checks for a stranded ask.
      checksScope: "none",
      anchor: { newest: stranded.ask, ask: stranded.ask, run: 0 },
    });
    if (verdict.stands) {
      const record = gh("issue", "comment", String(number), "--body", strandedAskNotice(stranded));
      if (record.code !== 0) {
        // Same rule as the park's ending: the record is the write that hands the node
        // back, and labels moved over a record that never landed would leave the guard
        // and the thread disagreeing about whose turn this is.
        console.error(
          `::error::could not post the record on #${number}, so the wait it settles is still standing: ${record.stderr || record.stdout}`,
        );
        failed = true;
      } else {
        applyTurnLabels("with-person", repo, String(number));
        console.error(`#${number}'s last request never reached a run; the stop ended the wait and returned the turn.`);
      }
    } else {
      console.error(`#${number}'s stranded-ask handback stands down: ${verdict.why}`);
    }
  }

  console.error(
    `Stop requested across #${root}: ${result.stopped.length ? result.stopped.map((n) => `#${n}`).join(", ") : "no run was holding anything"}` +
      (result.suppressed.length > 0
        ? `. Receipt left off on ${result.suppressed.map((n) => `#${n}`).join(", ")}: the run's own report reaches the same person.`
        : ""),
  );
  // A red step is the point: every write above that did not land has left the thread
  // saying less than the machine did, and a green step is what tells the next reader
  // there is nothing here to look at.
  if (failed) process.exit(1);
}

if (import.meta.main) main();
