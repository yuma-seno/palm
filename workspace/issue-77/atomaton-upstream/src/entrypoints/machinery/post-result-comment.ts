#!/usr/bin/env bun
/**
 * post-result-comment.ts — Post the agent's final output as a GitHub
 * comment, including token usage and (when nothing further will
 * happen automatically) a mention.
 *
 * Reads atomaton_output.txt (required) and atomaton_logs.txt (optional, for the
 * ATOMA_TOKEN_USAGE: line) from the current directory.
 *
 * Usage:
 *   post-result-comment.ts --number N --agent NAME [--notify LOGIN]
 *     [--directive NAME] [--chain-continues true|false]
 *     [--chain-continues-unread true]
 *     [--ended-because completed|runtime|iterations|stopped|loop|failed]
 *     [--readiness-blockers checks-pending] [--readiness-unread true]
 *     [--merged true] [--open-under N] [--open-under-unread true]
 *     [--outcome success|failure] [--atoma-failed true]
 *     --run-url URL [--ending-comment PATH]
 * Writes `comment_id=<id>` to $GITHUB_OUTPUT when a comment is posted -- the
 * comment that ended the run's turn, whichever of the two below wrote it.
 *
 * A person-ward ending whose turn something newer took is not posted at all (#998):
 * the shared handover judgment (`domain/work/handback.ts`) stands it down before the
 * post, `comment_id` stays empty, and the flow that took the turn speaks for the run.
 *
 * ## This is the only writer of a run's ending
 *
 * It used to speak only for a run whose "Run agent" step SUCCEEDED. The step can also
 * die — atoma exits non-zero, or the machinery inside the step does — and nothing
 * later in the run posted in that shape, so a second script (`report_run_failure.ts`)
 * posted the same notice from a step of its own. Two writers for one event, with the
 * second reachable only through a step outcome the first could not see, and the cost
 * is the bug that ordering invites: a run the core filed `failed` whose step succeeded
 * reached neither writer, and the thread got nothing at all.
 *
 * So the step now runs for both outcomes — `--outcome` carries GitHub's own word — and
 * `ended_because` is read through it: a step that failed with no ending recorded IS
 * `failed`, the word every decision below already keys off. One writer, one set of
 * sentences, one place where the run's colour is decided.
 *
 * ## The exit code is that colour
 *
 * A comment that landed heals the thread, and the run's colour then has to say what
 * the comment cannot. Three cases:
 *
 *   - **the agent's own failure, notice posted — 0.** The notice IS the run's report;
 *     a red run beside it would repeat that news in Notifications, where it drowns the
 *     runs whose red is their only signal.
 *   - **the machinery's failure, notice posted — non-zero.** A machinery failure inside
 *     the step (the tools file it could not write, a `sudo` it was refused, an ending it
 *     could not read) still says everything the thread needs, and the run goes red
 *     anyway: red is the machinery's signal, and the thread is healed beside it, not
 *     instead of it.
 *   - **a notice that could not be written — non-zero, raised.** Red is then the only
 *     signal left.
 *
 * Whose the failure was arrives as `--atoma-failed`, the output "Run agent" writes when
 * atoma's own exit is a failure and nothing else writes. Absent reads as NOT atoma's —
 * the machinery's, wherever it struck — so a future rename that loses the output turns
 * every failure red again, which is the conservative direction.
 *
 * ## The phases live in their own modules
 *
 * Reading what the run left (`lib/post-result/run-facts.ts`), classifying the ending
 * (`ending.ts`), assembling the body (`comment-body.ts`), and the footer
 * (`footer.ts`). What stays here is the arguments, the `ref` the runner imports, and
 * the posting in `main`.
 */
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { readEndingComment } from "../../adapters/github/ending-comment.ts";
import { parkedParentOf } from "../../adapters/github/parked-parent.ts";
import { addresseeOf } from "../../domain/work/addressee.ts";
import { loopAbortFromSession } from "../../domain/work/loop-continuation.ts";
import { toolTroubleLine } from "../../domain/record/tool-trouble.ts";
import { toolCallTally } from "../../domain/record/tool-tally.ts";
import { escapeUnknownMentions } from "../../domain/work/mention.ts";
import { calledHumans } from "../../domain/work/ending-calls.ts";
import { redact } from "../../shared/redaction.ts";
import { agentResolver } from "../../adapters/runner/agent-definitions.ts";
import { readCalleesFile } from "./lib/callees.ts";
import { logExcerptFrom } from "./lib/failure-notice.ts";
import { isTrue } from "./lib/flags.ts";
import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";
import { postCommentVerified } from "./lib/posted-comment.ts";
import { cutShort, howItWasCutShort, reachedLimit } from "./lib/post-result/ending.ts";
import { buildCommentBody, makesCompletionMention, endingHere } from "./lib/post-result/comment-body.ts";
import { appendFooter } from "./lib/post-result/footer.ts";
import { lastAgentText, nodeFacts, readSession, tokenUsageLine } from "./lib/post-result/run-facts.ts";
import { threadStandingOn } from "./lib/thread-standing.ts";
import { ownHold } from "../../domain/work/thread-standing.ts";
import { handbackStands } from "../../domain/work/handback.ts";

export interface PostResultCommentArgs {
  number: string | number;
  agent: string;
  type?: string;
  notify?: string;
  directive?: string;
  "chain-continues"?: string;
  /**
   * Whether the dispatch check itself could not be made (#1105), from
   * `read-chain-continues.ts`. Read beside the answer rather than folded into it: the
   * tag and the mention take the hold, and `false` would hand the node back.
   */
  "chain-continues-unread"?: string;
  /** How the core says the run ended. See `read-run-ending.ts`. */
  "ended-because"?: string;
  /**
   * Whether the run left a report, read off the session by `read-run-ending.ts`.
   *
   * Not derived here from `--output` being empty, though that is right there. The
   * output file is empty for every session-ending tool call as well — `create_pr`,
   * `launch_sub_agent`, `request_close_issue` all stop atoma's loop before the model
   * gets another turn — so reading it that way would call a hand-off silent. The
   * session says which of the two happened; this carries that answer.
   */
  reported?: string;
  /**
   * The blockers this run's own merge-readiness answer reported, comma-separated, and
   * whether it merged — the two facts that make the ending `awaiting-checks` (#937).
   *
   * Read from the ops log by `summarize-run.ts` and passed through here because the
   * comment is where the ending is WRITTEN: its tag has to say `waiting` so the
   * thread's ball reads as the machinery's, and the mention it would otherwise carry
   * ("no agent will be executed next") would be false — a validation is armed and the
   * verdict it brings back starts this agent again.
   */
  "readiness-blockers"?: string;
  /**
   * Whether that readiness read FAILED rather than answering (#947).
   *
   * The same ending follows, and the comment is where the ending is written: a turn
   * nobody could get an answer for still has the ball in the machinery's hands, so its
   * tag must say `waiting` and the mention must stay silent.
   */
  "readiness-unread"?: string;
  merged?: string;
  /**
   * How much work is open under this node, and whether that could be read (#1118),
   * as `read-open-under.ts` read it off the thread.
   *
   * The park, and this comment is where the ending is WRITTEN: its tag has to say
   * `waiting` for a node with work still open under it, and the mention it would
   * otherwise carry ("no agent will be executed next") is the same false claim when
   * children are running. Absent is a caller that predates the park — the direction
   * that cannot hold a node on a missing argument.
   */
  "open-under"?: string;
  "open-under-unread"?: string;
  "messages-before"?: string | number;
  /** "true" when this run pushed a commit, opened a pull request, or merged one. */
  changed?: string;
  /**
   * The session, read only to salvage something when the run ran out of iterations.
   *
   * Optional: a run that ends normally never opens it.
   */
  session?: string;
  "run-url": string;
  /**
   * The agent's stdout, and the log it wrote alongside.
   *
   * Arguments rather than the bare names this used to open. Those were relative
   * paths, correct only while the run's files sat in the repository root -- they
   * moved them to `$RUNNER_TEMP/atomaton-run` and every result comment since was
   * silently dropped, because `existsSync("atomaton_output.txt")` was false and the
   * skip branch reads exactly like a session that ended via a tool call.
   *
   * Two full releases went out that way. The step reported success, the agent wrote
   * its report -- 3,914 characters in the run that found this -- and nobody received
   * it.
   */
  output: string;
  "logs-file": string;
  /**
   * Where a session-ending tool recorded the comment this run ended on, when one
   * did (`ending-comment.ts`).
   *
   * Read only when the output is empty. That record is the ONE proof this run already
   * has an ending on the thread — the comment a session-ending tool posted — and the
   * footer goes onto it. Absent means nothing spoke for this run, so this script does.
   */
  "ending-comment"?: string;
  /**
   * "true" when the run's closing message called more than one thing.
   *
   * The runner asks such a run to write the message again, once. This is the answer
   * when the second attempt broke the rule too, or when there was no time left to
   * ask: the message was never a call, so nothing in it is made — its mentions are
   * left as text, the directive is dropped by the runner, and the machinery makes the
   * one call it still can. See `domain/work/ending-calls.ts`.
   */
  "ending-invalid"?: string;
  /**
   * The people the run was told it may call, written by `read-callees.ts` before the
   * run started (`lib/callees.ts`).
   *
   * Read here rather than asked of GitHub again: this comment's escaping and the
   * ending check's counting have to be the same set, and they were two reads once.
   * Absent or unreadable means nothing is confirmed, so every mention is escaped and
   * the machinery's own sentence reaches the person the work belongs to.
   */
  "people-file"?: string;
  /**
   * The ask comment id this run claimed (`TOOK_TAG`), and its own run id (#285).
   *
   * Together they are the second half of the turn's identity: the ending this comment
   * carries names what it answers and who answered. The runner passes both — the ask
   * it claimed at start (its own, or the marker a body-started run minted at claim
   * time, #636), its own `github.run_id`. Absent (`0`) is the honest "claimed no
   * ask" — this run backed off to another — and matches nothing, so a reader
   * comparing ids reads it as an answer to no ask rather than guessing one.
   */
  ask?: string | number;
  "run-id"?: string | number;
  /**
   * `steps.atoma.outcome` — whether the step the agent ran in came back at all.
   *
   * This is the one thing `ended_because` cannot carry on a hard crash: the reads that
   * turn atoma's own exit into an ending run only for the two statuses atoma handles
   * itself, so a step that failed leaves no ending behind, and the absence is the
   * answer. Absent, or anything but `"failure"`, reads as a step that came back — the
   * shape this script had before it was the only writer.
   */
  outcome?: string;
  /**
   * Whether atoma itself failed — the output "Run agent" writes when its exit is
   * neither success nor the soft stop. Absent, or anything but `"true"`, reads as the
   * machinery's, wherever it struck, which is the conservative direction: the notice
   * still posts, and the run stays red. See "The exit code is that colour".
   */
  "atoma-failed"?: string;
}

export const ref = defineScript<PostResultCommentArgs>(import.meta.url);

/**
 * The colour a run keeps once its ending reached the thread.
 *
 * The comment heals the thread, and the run's colour then has to carry what the comment
 * cannot. Two shapes are green: a step that came back — every ordinary run and every
 * soft stop — and an agent failure whose notice landed, which has said everything there
 * is to say and whose red run would only repeat that news in Notifications. Every other
 * shape is red: the machinery failed inside the step (a tools file it could not write,
 * a `sudo` it was refused, an ending it could not read), or atoma's own exit was a
 * failure and the flag was never written, which is the conservative direction.
 */
function colourForStepFailure(stepFailed: boolean, atomaFailed: boolean, note?: string): void {
  if (!stepFailed || atomaFailed) return;
  console.error(note ?? "The machinery failed, not the agent; the notice healed the thread, but the run stays red.");
  process.exitCode = 1;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      number: { type: "string" },
      agent: { type: "string" },
      type: { type: "string" },
      notify: { type: "string" },
      directive: { type: "string" },
      "chain-continues": { type: "string" },
      "chain-continues-unread": { type: "string" },
      "ended-because": { type: "string" },
      reported: { type: "string" },
      "readiness-blockers": { type: "string" },
      "readiness-unread": { type: "string" },
      merged: { type: "string" },
      "open-under": { type: "string" },
      "open-under-unread": { type: "string" },
      "messages-before": { type: "string" },
      "run-url": { type: "string" },
      changed: { type: "string" },
      session: { type: "string" },
      output: { type: "string" },
      "logs-file": { type: "string" },
      "ending-comment": { type: "string" },
      "ending-invalid": { type: "string" },
      "people-file": { type: "string" },
      ask: { type: "string" },
      "run-id": { type: "string" },
      outcome: { type: "string" },
      "atoma-failed": { type: "string" },
    },
  });

  if (!values.number || !values.agent || !values["run-url"]) {
    console.error("usage: post-result-comment.ts --number N --agent NAME --run-url URL [...]");
    process.exit(2);
  }

  // Redacted on the way out, by shape only.
  //
  // GitHub Actions masks registered secrets in the workflow LOG and does nothing
  // for an issue comment, and this comment is the agent's own text -- whatever it
  // saw and chose to repeat. `redact()` with no literals applies the credential
  // shape patterns, which needs no knowledge of any particular value and so works
  // in this step, which deliberately holds none.
  //
  // A net, not a control: see shared/redaction.ts on what a shape check cannot
  // catch. The reason it is here at all is that this is one of the two sinks that
  // publish unmasked text (the other is the failure excerpt in
  // atomaton-runner.wac.ts).
  // Required, not defaulted. A default would put the old relative path back and
  // restore the exact silence this is fixing: a caller that forgot the argument
  // would look in the work tree, find nothing, and report a session that ended via
  // a tool call.
  const outputFile = values.output;
  if (!outputFile) {
    console.error("post-result-comment.ts: --output is required (the agent's stdout file)");
    process.exit(2);
  }
  const redacted = redact(existsSync(outputFile) ? readFileSync(outputFile, "utf8") : "");

  // `atomaton_output.txt` is empty whenever the run ended via a session-ending
  // tool call (launch_sub_agent, request_close_issue, create_pr -- see
  // src/content/tools/scripts/mcp/{atoma,github}.ts's `_meta.session_ends`):
  // atoma's own inference loop stops immediately in that case, before the
  // model ever gets a further turn to produce text. Each of those tools
  // already posts its OWN dedicated, meaningful comment (e.g. "Launched
  // sub-agent(s): ...", "PR #N created..."), so posting a second, essentially
  // content-free "run by [agent](url)" comment on top of that would be noise.
  //
  // But an empty file is a shape, not a fact, and the shapes are many: a tool that
  // spoke and ended the session; #194's run the core filed `completed` whose last
  // assistant message was empty (the model answered silence); #186's run with no
  // session at all; a stop landing between turns; and #441's failed run whose
  // session died mid-work. Every one of them looks identical from here.
  //
  // So the question is asked of EVIDENCE rather than of the file: has anything
  // already ended this run's turn on the thread? The one thing that says yes is the
  // record a session-ending tool writes when it posts its comment
  // (`ending-comment.ts`, in the run's own directory) -- and where that record
  // exists the footer is appended onto THAT comment, because it is the one that
  // ended this run.
  //
  // No record means nothing spoke for this run, and this step is the only thing left
  // that can. That direction is deliberate: a second comment under one a tool already
  // posted is noise a person reads past, while a run that ends with nothing on its
  // thread deletes the `atomaton:ended` tag that releases the thread's guard -- the
  // defect that let a guard delete a person's later comments forever (#194, #186).
  // Holding a thread's guard on a guess about another component is the larger harm.
  let output = redacted;
  let salvaged = false;
  let wroteNothing = false;
  // A step that failed left no ending behind: the reads that turn atoma's own exit into
  // one run only for the two statuses atoma handles itself, and a crash writes the
  // boundary flag instead. So the step's outcome IS the ending in that shape, and the
  // word it becomes is the one every decision below already keys off.
  const stepFailed = values.outcome === "failure";
  const endedBecause = values["ended-because"] || (stepFailed ? "failed" : "");
  const endedEarly = cutShort(endedBecause);
  const failed = endedBecause === "failed";

  if (!output.trim() && endedEarly) {
    const last = lastAgentText(values.session, Number(values["messages-before"]));
    if (last !== undefined) {
      output = redact(last);
      salvaged = true;
      console.error("salvaged the agent's last message from the session (cut short)");
    }
  }

  if (!output.trim()) {
    // Not asked of a failed step: what a session-ending tool recorded is the comment
    // THAT tool posted, and the old arrangement posted the failure notice beside it
    // anyway — the tool says what the run did, the notice says that it then died, and
    // only the second is an ending. Reading the record here would turn a crash into a
    // footer on a comment that reads as a hand-off.
    const ending = stepFailed ? undefined : readEndingComment(values["ending-comment"]);
    if (ending) {
      console.error(`appending the result footer onto the tool's ending comment ${ending.commentId} (on ${ending.node})`);
      appendFooter({
        repo: process.env.GITHUB_REPOSITORY ?? "",
        commentId: ending.commentId,
        agent: values.agent,
        runUrl: values["run-url"],
        tokenLine: tokenUsageLine(values["logs-file"] ?? ""),
        toolTrouble: toolTroubleLine(readSession(values.session), Number(values["messages-before"])),
      });
      // That comment IS the run's ending, so it is the one `comment_id` names. The
      // release step's label move anchors on it (#1242): with the output left empty
      // the anchor fell back to the ask while the thread's newest turn event was
      // this very ending, the handback judgment read that as the thread having
      // moved, and a run that ended `ended=done` kept `atomaton/in-progress`
      // forever. `notified` is deliberately left out: the machinery adds no mention
      // on this path, so claiming it would silence the limit notice's fallback on a
      // shape that never mentioned anybody.
      writeStepOutput({ comment_id: ending.commentId });
      return;
    }
    if (failed) {
      // Nothing to show, and nothing to invent: the failure notice itself is the body
      // (#441), so `output` stays empty rather than gaining a placeholder under it.
      // The same arm answers a hard crash now — the step failed, no ending was recorded,
      // and this is the only writer left to say so.
      console.error("the run failed with nothing to report -- posting the failure notice rather than nothing.");
    } else if (endedEarly) {
      // It is wrong for a run that was cut short, and this is the common shape
      // rather than the odd one. A stop lands at the next turn boundary, so a run
      // reading files when it arrives has said nothing at all and there is nothing
      // to salvage -- a run that spent nine iterations in tool calls and produced
      // no assistant text is the observed case (#831). Skipping there drops the
      // machinery's own sentence along with the agent's silence: that it stopped,
      // that the session survived, and how to resume.
      wroteNothing = true;
      output = endedBecause === "stopped"
        ? "_This run was stopped before it said anything._"
        : `_This run ${howItWasCutShort(endedBecause)} before it said anything._`;
      console.error("the run was cut short with nothing to report -- posting the notice rather than nothing.");
    } else {
      // A run that ended of its own accord without saying anything: the shape of
      // #194 (an empty final response `completed`) and #186 (no session at all).
      // Same treatment, no-report wording: the comment is the machinery's only
      // sentence on this thread, the `atomaton:ended` tag under it is what releases
      // the thread's guard, and the mention is what fetches a person -- see
      // `completion-mention.ts`, which already forces one for a run the session
      // shows reported nothing.
      wroteNothing = true;
      output = "_This run ended without saying anything._";
      console.error(
        "atomaton_output.txt is empty and no session-ending tool recorded a comment " +
          "-- posting the no-report notice rather than skipping.",
      );
    }
  }

  // A failed run reached no closing judgement of its own, so whatever text it left is
  // a fragment of the work rather than a conclusion -- the warning a salvage gets.
  // Without it the comment would present the last thing said before the failure as a
  // result, which is the false claim `salvaged` exists to prevent.
  if (failed && !salvaged && output.trim() !== "") salvaged = true;

  // Checked on the way out for the same reason it is redacted on the way out:
  // this text is whatever the agent decided to write, and a comment is the one
  // place it reaches people. A `@name` here notifies a real account -- see
  // `domain/work/mention.ts` for why a name it read somewhere is enough.
  //
  // The mention the RUNNER adds is not part of this. It is put in by
  // `buildCommentBody` below from a login `resolveNotify` produced, and never
  // passes through here.
  //
  // Three texts are not a call, and every mention in them is escaped rather than
  // confirmed: a salvaged fragment, a run that was cut short (its last message is
  // where the stop landed, not a hand-off), and a closing message the one-call rule
  // refused. In all three a name is a name in a sentence, not somebody being asked,
  // and letting one through would notify a person on the strength of a sentence the
  // machinery already knows is not the run's call. The notice under the text says
  // which of the three it was, and the machinery's own mention is what reaches
  // somebody.
  const endingInvalid = isTrue(values["ending-invalid"]);
  const notACall = endingInvalid || salvaged || endedEarly;
  // The two lists the run was given, from the same file the notice and the ending
  // check read: one read of the thread at the start of the run, not three that have
  // to agree. `known` may notify; `callable` may be handed the turn.
  //
  // Nothing in a text that was not a call is allowed to notify — a salvaged fragment,
  // a run that was cut short, a message the one-call rule refused. Every mention in
  // those is escaped, the owner's included: the machinery's own sentence is what
  // reaches them, and a live mention beside it would say "your turn" while that
  // sentence says nothing is running.
  const callees = readCalleesFile(values["people-file"]);
  const known = notACall ? [] : callees.participants;
  const callable = notACall ? [] : callees.humans;
  const checked = escapeUnknownMentions(output, known);
  if (checked.escaped.length > 0) {
    console.error(`escaped ${checked.escaped.length} mention(s): ${checked.escaped.join(", ")}`);
  }

  // Read off the unescaped text, against the people the run was told it may call.
  const called = calledHumans(output, callable);

  // One read of the node, because the mention decision is asked twice: for the
  // comment's own sentence, and for the output the runner gates the limit notice on.
  //
  // The state and the parent are read only when the ending is interrupted: they decide
  // whether the mention's advice can be followed, and the other two endings state what the
  // run did, which no thread can change. On a pull request that is the read that costs
  // nothing on the ordinary review.
  const facts = nodeFacts(values.number, values.type, cutShort(values["ended-because"]));
  // `--directive` arrives as the name `summarize-run.ts` wrote to a step output. A
  // process boundary cannot carry an `Addressee`, so it is resolved here, once, and
  // every question below reads the destination: the mention decision and the comment's
  // own advice cannot then disagree about whether the run handed off.
  const directive = addresseeOf(agentResolver()(values.directive ?? ""));
  // The park's count, or nothing when the read could not answer — which travels as
  // `--open-under-unread` beside it and never as a zero. See `read-open-under.ts`.
  const openUnderCount = Number.parseInt(values["open-under"] ?? "", 10);
  const mentionSignals = {
    notify: values.notify,
    directive,
    chainContinues: values["chain-continues"],
    chainContinuesUnread: isTrue(values["chain-continues-unread"]),
    // The ending this script resolved, not the flag it was handed: a crash carries no
    // `--ended-because` at all, and a mention decision that read the absent flag would
    // file the failure with the runs that finished.
    endedBecause,
    reported: isTrue(values.reported),
    readinessBlockers: (values["readiness-blockers"] ?? "").split(",").map((kind) => kind.trim()).filter(Boolean),
    readinessUnread: isTrue(values["readiness-unread"]),
    merged: isTrue(values.merged),
    openUnder: Number.isFinite(openUnderCount) ? openUnderCount : undefined,
    openUnderUnread: isTrue(values["open-under-unread"]),
    agentCalledHuman: called.length === 1,
    isSubIssue: facts.isSubIssue,
    issueClosed: facts.issueClosed,
  };
  // Kept apart from `mentionSignals` so the runner's gate sees exactly the signals it did
  // before, and spread in beside them: `mentionLine` receives the whole object and reads
  // these two only for the sentence about continuing.
  const advice = { target: facts.target, parentIssue: facts.parentIssue };
  // The parent, when it is parked on this node, for the ending that says the run
  // STOPPED: the close it waits on is the one this run was going to write, and this
  // comment is where its death is reported (`adapters/github/parked-parent.ts`). Asked
  // of the node rather than of `facts`, because `nodeFacts` reads the parent only on
  // the endings it was told are interrupted — and a crashed step carries no
  // `--ended-because`, which is exactly the shape whose death leaves the child open.
  const parentWait =
    endedEarly && makesCompletionMention(mentionSignals) && values.type === "issue"
      ? parkedParentOf(process.env.GITHUB_REPOSITORY ?? "", Number(values.number))
      : undefined;

  // ## The handover the comment is, and the judgment it passes (#998)
  //
  // Two endings here hand the turn somewhere other than to a run: the machinery's own
  // sentence hands it to a person (the mention — "no agent will run next, the turn is
  // yours"), and an `awaiting-checks` park holds it for the verdict flow the runner
  // arms behind it (`loop.ts`'s `Arm the wait`). Both were decided on reads that are
  // seconds old by the time the comment posts — the same window #961 closed on the
  // expiry — and a newer claim, dispatch or check conclusion makes the sentence false.
  // So both pass the shared handover judgment first (`domain/work/handback.ts`), and a
  // stand-down posts nothing: `comment_id` stays empty, which is what keeps `Record
  // run metadata` from building on a comment that was not written, and keeps `Arm the
  // wait` from arming a wait whose ask does not exist — that step fails loudly when
  // the ask is missing, and its expiry is what hands the node back.
  //
  // The gate is the run's claim. The step only runs when the claim succeeded, so a run
  // reaching here in production claimed an ask (#285) and `--ask`/`--run-id` carry its
  // identity; the anchor's word is that ask — the ending this comment is about to
  // write does not exist yet, and the claim is what keeps the turn. A run that claimed
  // nothing (`ask=0`) names no anchor, and the judgment is not asked: nothing this run
  // holds can be moved, and a handover judged on nothing would stand down every run
  // that reached here without a claim.
  const askId = Number(values.ask ?? 0) || 0;
  const runId = Number(values["run-id"] ?? 0) || 0;
  const ending = endingHere(mentionSignals);
  const personWard = makesCompletionMention(mentionSignals) || ending.ended === "awaiting-checks";
  if (personWard && askId > 0) {
    // The reads are the canonical read's, made at the judgment (#1066): the thread, the
    // node's closure — re-read here rather than taken from the `facts` the mention
    // decision read at the top of the step — and, on the park only, the head's required
    // checks. The checks are this handover's own wait only on the park — the
    // `concluded` scope: the verdict that wrote them owns the hand-off whichever way it
    // went. Every other ending has nothing machinery-side standing behind them.
    const standing = threadStandingOn({
      repo: process.env.GITHUB_REPOSITORY ?? "",
      number: values.number,
      checks: ending.ended === "awaiting-checks",
    });
    // The anchor's word: the run's claim on the thread — or the hold its own tool armed
    // on the way to this park. A hold (`atomaton:hold=validation`) is a turn event this
    // run itself wrote after its ask, and it did not move the turn: it is the machinery
    // holding it for the validation the tool dispatched. Naming it as the newest-expected
    // event is what keeps the park from standing down on its own machinery — while
    // anything newer than THAT (a person's command, a newer dispatch, a newer turn's
    // ending) still stands it down. On every other ending the hold is not this handover's
    // word, and the ask is: a hold is a turn event, so a turn that says "nothing runs
    // next" beside a hold in flight IS saying something false — and the ask's
    // newest-event rule is what reads it so.
    //
    // `ownHold`, not the newest hold on the thread: a run that resumed after this one
    // arms a hold of its own, and adopting it would make a park that is already over
    // anchor on the resumed run's word — posting "nothing is running" over a run that has
    // just started (#1046).
    const hold = ending.ended === "awaiting-checks" ? ownHold(standing, askId, runId) : undefined;
    const verdict = handbackStands({
      standing,
      checksScope: ending.ended === "awaiting-checks" ? "concluded" : "none",
      anchor: { newest: hold ?? askId, ask: askId, ...(runId > 0 ? { run: runId } : {}) },
    });
    if (!verdict.stands) {
      console.error(`the result comment on #${values.number} stands down: ${verdict.why}`);
      console.error("the run's ending was not posted: something newer owns the turn, and its flow will speak for it");
      // The run's colour is still the run's colour: a machinery failure whose ending
      // was stood down stays red for the same reason it would have with the notice.
      colourForStepFailure(stepFailed, isTrue(values["atoma-failed"]), "The machinery failed, not the agent; the run stays red even with the ending stood down.");
      return;
    }
  }

  const body = buildCommentBody({
    ...mentionSignals,
    ...advice,
    parentWait,
    agent: values.agent,
    salvaged,
    wroteNothing,
    endingInvalid,
    runUrl: values["run-url"],
    ask: values.ask,
    "run-id": values["run-id"],
    // From the environment rather than a flag: every caller is a workflow step, and
    // one more argument to thread through is one more place to forget it.
    repo: process.env.GITHUB_REPOSITORY ?? "",
    output: checked.text,
    escapedMentions: checked.escaped,
    escapedMentionsReason: notACall ? "not-a-call" : "unknown",
    changed: isTrue(values.changed),
    // The same boundary the salvage uses, for the same reason: a session accumulates
    // across runs, and a count taken from the top would put an earlier run's trouble
    // under this one's comment.
    toolTrouble: toolTroubleLine(readSession(values.session), Number(values["messages-before"])),
    tokenLine: tokenUsageLine(values["logs-file"] ?? ""),
    // The tally a person needs to decide between retrying and re-scoping. The
    // separate limit notice used to be the only place it appeared; it belongs on
    // the comment that already tells them the run stopped, and this is that comment.
    spentOn: reachedLimit(endedBecause) ? toolCallTally(readSession(values.session)) : undefined,
    // Only a failed run reads these, and only to say why it stopped — so the log is
    // opened only then. Read here rather than inside `buildCommentBody` because the
    // log is this file's input, not the body's: the same separation as the output,
    // the tokens and the session.
    excerpt: failed ? logExcerptFrom(values["logs-file"]) : undefined,
    // Read from the session, and from the last run entry only, for the same reason the
    // excerpt is read from the log: the fact is there. Not gated on `endedBecause` --
    // a tool-loop abort is recorded as `failed` with the verdict beside it, so the word
    // would suppress this on exactly the runs it is for. `decide-reask.ts` restores the
    // session when its second turn died, so the entry read here is the aborted run's.
    loopAbort: loopAbortFromSession(readSession(values.session)),
  });

  // Written, then read back before this step says a word about it. The comment IS the
  // run's ending: its `atomaton:ended` tag is how every later decision learns whose
  // turn this node is on, and a write whose failure was noticed only by its exit status
  // leaves the thread claiming a turn nobody can see. See `lib/posted-comment.ts`, and
  // `claim-turn.ts` — the write this machinery already held to that standard.
  const posted = await postCommentVerified({
    repo: process.env.GITHUB_REPOSITORY ?? "",
    number: values.number,
    body,
    what: `the result comment on #${values.number}`,
  }).catch((e: unknown) => {
    // Not converted into a comment, because there is nowhere left to put one: red is
    // then the only signal the run leaves, and the workflow log is where the reason
    // reaches somebody. See "The exit code is that colour".
    throw new Error(`Failed to post result comment: ${e instanceof Error ? e.message : String(e)}`);
  });

  const commentId = posted.id;
  writeStepOutput({
    comment_id: commentId,
    // Whether the comment named the person. The runner posts the separate limit
    // notice only when it did not: that notice says the same thing and mentions the
    // same login, and one event does not need two of them.
    notified: makesCompletionMention(mentionSignals),
  });
  console.error(`Posted comment ID: ${commentId}`);

  // The comment landed, so the thread is healed. What is left is the run's colour —
  // the one thing the thread cannot carry. See "The exit code is that colour".
  colourForStepFailure(stepFailed, isTrue(values["atoma-failed"]));
}

if (import.meta.main) void main();
