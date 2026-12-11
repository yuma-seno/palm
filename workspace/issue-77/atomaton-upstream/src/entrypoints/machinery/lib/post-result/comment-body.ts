/**
 * comment-body.ts — the phase of `post-result-comment.ts` that assembles the body.
 *
 * What the agent wrote, the warnings that say what it is, the ending tag, and the
 * sentence that fetches a person when nothing runs next. It closes with the footer,
 * which lives in `footer.ts` because the comment a session-ending tool posted carries
 * the same one.
 */
import { AGENT_TAG, CHANGED_TAG, ENDED_TAG, withoutTags } from "../../../../adapters/github/tags.ts";
import type { Addressee } from "../../../../domain/work/addressee.ts";
import { isMerged, type TargetState } from "../../../../domain/work/closed-target.ts";
import { shouldMentionOnCompletion } from "../../../../domain/work/completion-mention.ts";
import { loopAbortLines, type LoopAbort } from "../../../../domain/work/loop-continuation.ts";
import { escapedMentionNotice } from "../../../../domain/work/mention.ts";
import { parkedParentLine, type ParentWait } from "../../../../domain/work/parked-parent.ts";
import { endingOf, type TurnEnding } from "../../../../domain/work/turn.ts";
import { redact } from "../../../../shared/redaction.ts";
import { failureLines } from "../failure-notice.ts";
import { isTrue } from "../flags.ts";
import { cutShort, endedTag, howItWasCutShort } from "./ending.ts";
import { buildFooter } from "./footer.ts";

/**
 * The sentence that fetches a person, named by how the run actually ended.
 *
 * It used to say "task completed" whatever happened, which no one saw on a stopped
 * run because a stopped run rarely got a mention at all -- and the moment it did, it
 * was telling the person who had just stopped it that it had finished. "Review the
 * results" is dropped for the same reason: a run cut short may have none.
 *
 * `failed` gets its own sentence because "did not finish before it finished" is what
 * the cut-short wording would build from it, and because it is the one interrupted
 * ending whose text may be a fragment of ordinary work rather than a stop landing
 * between sentences.
 *
 * `no-report` is the third sentence, and it is here rather than sharing the ordinary
 * one because the ordinary one is the false claim this change exists to stop making.
 * A run that produced no closing text has no results to review; what it did is in a
 * saved session, and the person is being told so they can go and look.
 *
 * ## Why the two interrupted arms read the thread's state (#455)
 *
 * "Resume it" is advice, and advice can be wrong. On a merged pull request it is: the
 * review target is on the default branch, GitHub cannot reopen the pull request, and no
 * run can be started there — so the sentence invited a person to resume work that had
 * already landed. It was observed exactly that way, in a stopped reviewer's report on a
 * merged pull request.
 *
 * The branch is taken on the THREAD's state rather than on `endedBecause`, because the
 * state is what makes the advice wrong, and it is the same wrong for a merge-derived stop
 * and for a failure that happened to land on a merged pull request. Only the continuation
 * sentence changes: what the run did, and that nothing runs next, are true either way.
 */
function mentionLine(
  ending: TurnEnding,
  args: {
    agent: string;
    notify?: string;
    endedBecause?: string;
    /** What became of the node this run worked on. Absent keeps the resume sentence. */
    target?: TargetState;
    /** The issue a merged pull request delivered, when there is one to point at. */
    parentIssue?: number;
    /** The parent parked on this node, when it is — see `parked-parent.ts`. */
    parentWait?: ParentWait;
  },
): string {
  // The parent's own sentence, added only to the two endings that say this run
  // STOPPED: the ordinary endings hand the node on, and the parent is not waiting on
  // them. It goes under the mention rather than into it, because the mention's advice
  // is about this node and this is about the one above.
  const parent = parkedParentLine(args.parentWait);
  if (args.endedBecause === "failed") {
    return (
      `@${args.notify} — **${args.agent}** stopped mid-run, and no agent will run next. ` +
      continuation(args, "Resume it, or say what to do instead.") +
      (parent === undefined ? "" : `\n\n${parent}`)
    );
  }
  if (cutShort(args.endedBecause)) {
    return (
      `@${args.notify} — **${args.agent}** ${howItWasCutShort(args.endedBecause)} ` +
      `before it finished, and no agent will run next. ` +
      continuation(args, "Resume it, or say what to do instead.") +
      (parent === undefined ? "" : `\n\n${parent}`)
    );
  }
  if (ending.ended === "no-report") {
    return (
      `@${args.notify} — **${args.agent}** ended without writing a report. Nothing interrupted it ` +
      `and nothing runs next; it simply left no closing text, so there is nothing here to review. ` +
      `What it did is in its saved session.`
    );
  }
  return `@${args.notify} — **${args.agent}** task completed. No agent runs next; review the results or say what to do.`;
}

/**
 * What can be done about an interrupted run, given what became of the node it ran on.
 *
 * `resume` is the caller's sentence for the common case, and it is passed in rather than
 * written here because it is the wording this comment has always had and nothing about
 * the states below should be able to change it.
 *
 * A merged pull request gets its own sentence, and no `/resume`: the work is in, the pull
 * request cannot be reopened, and a resume there would produce something that is not the
 * work it was for. What is left is the thread the follow-up belongs on.
 *
 * Any other ending — a closed issue, a pull request closed without merging — is a state a
 * person can undo, so the advice names the undo rather than offering a resume that cannot
 * run. `known: false` keeps the resume sentence: an unread state is not evidence that the
 * thread is closed, and the resume is what the person can act on once it is read.
 */
function continuation(
  args: { target?: TargetState; parentIssue?: number },
  resume: string,
): string {
  if (args.target === undefined) return resume;
  if (isMerged(args.target)) {
    const elsewhere =
      args.parentIssue !== undefined && args.parentIssue > 0
        ? `Continue on #${args.parentIssue}, the issue this pull request delivered.`
        : "Continue on the issue this pull request delivered.";
    return `The work this pull request carried is merged already, so there is nothing here to resume. ${elsewhere}`;
  }
  if (args.target.known && args.target.state !== "open") {
    return "That thread is closed, so there is nothing left to resume here — reopen it to continue, or say what to do instead.";
  }
  return resume;
}

/**
 * How this turn ended, as far as this comment can know.
 *
 * Exported for the one caller that needs the ending beside the mention decision:
 * the shared handover judgment (#998) is passed before the comment posts, and what
 * it gates on — the machinery's sentence to a person, and the `awaiting-checks`
 * park — is read off this ending rather than re-derived from the signals again.
 *
 * `succeeded` is true by construction: the workflow only runs this step when the
 * agent step succeeded. That is not the same as the run succeeding — a run the core
 * filed `failed` arrives here with the step green, which is the whole shape of #441 —
 * so `--ended-because` is what decides, and it carries `failed` like any other word.
 *
 * `loopLimitReached` is NOT known yet, and cannot be. The chain's own limit is
 * counted from the thread by `manage-dispatch-loop.ts`, which runs after this
 * because the tally includes the comment this is writing. Passing `false` is
 * therefore not a guess:
 *
 *   - it can only turn a `chain-over` into a `handed-off`, and
 *   - both carry the same `next`, which is the only thing read here.
 *
 * So the one signal this cannot see is the one that does not change the answer HERE.
 * It changes the answer elsewhere, and the machinery says so on the thread rather
 * than letting this guess: the limit's notice withdraws the hand-off this comment
 * promised (`atomaton:ended=refused`, #194), and withholds its "post /X to resume"
 * when work is open under the node the refused hand-off was written on (#1118).
 * Deriving the ending here rather than re-deriving the parts is what removes the
 * two copies this file used to hold — one for the mention, one for the tag.
 */
export function endingHere(args: {
  directive?: Addressee;
  chainContinues?: string;
  /** Whether the dispatch check could not be made — see `TurnSignals`. */
  chainContinuesUnread?: boolean;
  endedBecause?: string;
  reported?: boolean;
  readinessBlockers?: readonly string[];
  readinessUnread?: boolean;
  merged?: boolean;
  /**
   * How much work is open under this node, and whether that could be read (#1118) —
   * the park this comment's tag has to say `waiting` for.
   *
   * The same two signals `decide-turn-ending.ts` is handed, from the same one step
   * that read them (`read-open-under.ts`). They were read separately once — the
   * runner from the ops log, this file not at all — and the run they disagreed about
   * put `handoff` on a thread whose dispatch had been dropped (#1105).
   */
  openUnder?: number;
  openUnderUnread?: boolean;
}): TurnEnding {
  return endingOf({
    succeeded: true,
    endedBecause: args.endedBecause ?? "",
    loopLimitReached: false,
    chainContinues: isTrue(args.chainContinues),
    chainContinuesUnread: args.chainContinuesUnread === true,
    directive: args.directive,
    reported: args.reported === true,
    readinessBlockers: args.readinessBlockers,
    readinessUnread: args.readinessUnread === true,
    merged: args.merged === true,
    openUnder: args.openUnder,
    openUnderUnread: args.openUnderUnread === true,
  });
}

/**
 * Whether this comment names the person nothing else will reach.
 *
 * One function because two places ask it: the comment's own mention, and the
 * runner's decision whether the separate "the run reached its limit" notice has
 * anything left to say. The limit notice used to repeat this sentence and the same
 * `@login` immediately after the comment that already contained it — two
 * notifications for one event.
 */
export function makesCompletionMention(signals: {
  notify?: string;
  directive?: Addressee;
  chainContinues?: string;
  chainContinuesUnread?: boolean;
  endedBecause?: string;
  reported?: boolean;
  readinessBlockers?: readonly string[];
  readinessUnread?: boolean;
  merged?: boolean;
  /** The park's two signals — see `endingHere`. */
  openUnder?: number;
  openUnderUnread?: boolean;
  agentCalledHuman?: boolean;
  isSubIssue?: boolean;
  issueClosed?: boolean;
}): boolean {
  return shouldMentionOnCompletion({
    ending: endingHere(signals),
    chainContinues: isTrue(signals.chainContinues),
    notify: signals.notify,
    agentCalledHuman: signals.agentCalledHuman === true,
    isSubIssue: signals.isSubIssue ?? false,
    issueClosed: signals.issueClosed ?? false,
  });
}

export function buildCommentBody(args: {
  agent: string;
  notify?: string;
  directive?: Addressee;
  chainContinues?: string;
  endedBecause?: string;
  /**
   * Whether the run left a report — its last assistant message had words in it.
   *
   * Absent means it did not, which is the direction that speaks up: an unobserved run
   * is treated as one that said nothing, and the cost of being wrong is one mention
   * too many rather than a silent run filed as a success.
   */
  reported?: boolean;
  /**
   * What the run's own merge-readiness answer said it was waiting for, whether the read
   * itself failed, and whether the run merged anyway — how the ending knows this turn is
   * `awaiting-checks` (#937, #947). Read from the ops log; see `domain/work/turn.ts`.
   */
  readinessBlockers?: readonly string[];
  readinessUnread?: boolean;
  merged?: boolean;
  /**
   * How much work is open under this node, and whether that could be read (#1118).
   *
   * The park, read from the thread by `read-open-under.ts` and passed down because
   * the tag this comment writes is the ending: a node with work open under it reads
   * `waiting`, exactly as the runner's own decision reads it, because both were
   * handed the same read.
   */
  openUnder?: number;
  openUnderUnread?: boolean;
  runUrl: string;
  /**
   * The ask this run claimed and its own run id (#285), written onto the ending tag.
   * Absent or `0` is "claimed no ask", which matches no real comment id.
   */
  ask?: string | number;
  "run-id"?: string | number;
  /** `owner/name`, for linking to the metrics report. Absent when unknown. */
  repo?: string;
  output: string;
  /** The token line, as the run's log gave it up. Absent when the log carried no usage. */
  tokenLine?: string;
  isSubIssue?: boolean;
  issueClosed?: boolean;
  /**
   * What became of the node this run worked on, for the mention's advice (#455).
   *
   * Absent is "nobody asked", and the resume sentence — the wording this comment carried
   * before the state was read — is what an absent state keeps.
   */
  target?: TargetState;
  /**
   * The issue a merged pull request delivered, so the mention can point at it.
   *
   * Read from the pull request's `atomaton:parent-issue` tag, the one record of that edge
   * that survives here — see `adapters/github/tags.ts`.
   */
  parentIssue?: number;
  /**
   * The parent parked on the work this run was doing, when there is one.
   *
   * Read by the caller for an interrupted issue run only, and read rather than derived
   * (`adapters/github/parked-parent.ts`): the sentence it adds (`parked-parent.ts`) is
   * what tells a person their run's death is also the reason the node above is stuck.
   */
  parentWait?: ParentWait;
  /** Logins the agent wrote as mentions that were escaped instead. */
  escapedMentions?: readonly string[];
  /**
   * Why those mentions were escaped. Passed through to `escapedMentionNotice`, which
   * says a different thing when the text was not a call than when an account could
   * not be confirmed.
   */
  escapedMentionsReason?: "unknown" | "not-a-call";
  /**
   * Whether the closing message called more than one thing, and was posted anyway
   * with its calls left as text. See `PostResultCommentArgs["ending-invalid"]`.
   */
  endingInvalid?: boolean;
  /**
   * Whether the closing message called a person, which is what silences the
   * machinery's own mention: somebody has already been handed the turn.
   */
  agentCalledHuman?: boolean;
  /**
   * Whether `output` is the agent's last message rather than its report.
   *
   * Said in the comment, because presenting a sentence from the middle of the work
   * as a conclusion is worse than posting nothing: a reader would act on it.
   */
  salvaged?: boolean;
  /**
   * Whether the run was cut short having said nothing at all, so `output` is this
   * file's own sentence rather than anything the agent produced.
   *
   * The common shape rather than the odd one: a stop lands at the next turn
   * boundary, so a run in the middle of reading files when it arrives has no text
   * and nothing to salvage either.
   */
  wroteNothing?: boolean;
  /**
   * Whether this run pushed a commit, opened a pull request or merged one.
   *
   * Written into the comment because that is where the next run can read it.
   * `domain/work/progress.ts` counts consecutive runs that changed nothing, and it
   * counts them from the thread rather than from a counter -- so the thread has to
   * carry the fact.
   */
  changed?: boolean;
  /**
   * What the tools did to this run, counted from its session by `tool-trouble.ts`.
   *
   * Measured over 396 sessions (#940): 30 runs carried a problem a server reported
   * about itself and 3 said so; 107 carried a refused or errored call and 33 said so.
   * The prompt asks for all of it by name, so what is left is to stop asking and
   * count -- and the count belongs in the footer, where every other thing the machine
   * knows about the run already is, rather than in the agent's text where a reader
   * would take it for something the agent chose to say.
   *
   * Absent when there was none, which is the ordinary run.
   */
  toolTrouble?: string;
  /**
   * What the run spent its budget on, for a run that stopped itself at a limit.
   *
   * A person reading a cut-short comment has to decide whether to retry or to re-scope,
   * and the tally is what tells them apart; it used to live in a second comment
   * posted right after this one, which repeated this comment's mention to the same
   * person. It is the footer's now, where every other fact about the run already is.
   */
  spentOn?: string;
  /**
   * The lines of the run's log that might say what went wrong, for a failed run.
   *
   * Only `failed` reads it. The failure notice (`lib/failure-notice.ts`) is the one
   * spelling of what a person is told about a failure, and its excerpt is usually
   * about the infrastructure rather than the work — kept because occasionally it is
   * the answer. Absent is a run whose log said nothing, which is not a reason to
   * withhold the notice.
   */
  excerpt?: string;
  /**
   * What the loop guard recorded when it stopped this run.
   *
   * The run's log names the call it was repeating, and a person reading a "did not
   * finish" comment should not have to open the log to learn which one: the verdict
   * is structured in the session, and `domain/work/loop-continuation.ts` words it.
   *
   * Absent when the session's last run entry carries no verdict — an ordinary
   * ending, or a session written by a binary older than v0.6.0, which is the same
   * silence this comment had before. The ending word does not decide it: atoma
   * records this abort as `failed`, so a check on the word would hide the section on
   * every run it is for.
   */
  loopAbort?: LoopAbort;
}): string {
  // Once, and asked twice below. It was derived twice, which is one derivation more
  // than there are facts.
  const ending = endingHere(args);
  // A failed run is the one ending whose body is not the agent's text: the failure
  // notice is (see `lib/failure-notice.ts`), because a run that died mid-work has no
  // closing judgement to publish. #441 is the case — the step succeeded, so the
  // workflow's own failure notice never ran, and the thread got nothing at all.
  const failed = args.endedBecause === "failed";

  // This comment is the agent's own report, not a turn comment of the kind
  // `turn-comment.ts` wraps: it carries `AGENT_TAG` and `CHANGED_TAG` as bookkeeping
  // (which `withoutBookkeeping` strips on the way back in) and it is deliberately NOT
  // `llm-context`-tagged, because it is the thing the next run is supposed to read. The
  // one thing it shares with every other turn-ending comment is the ending, so that is
  // what it has in common with them and nothing else.
  const lines = [
    AGENT_TAG.write(args.agent),
    CHANGED_TAG.write(args.changed === true ? "yes" : "no"),
    // How this run ended, so the thread can be asked later. `/resume` over a work tree
    // needs to know which nodes under the one it was given were interrupted, and the
    // alternative -- "has a saved session" -- is true of every node that ever ran.
    //
    // Three wire values rather than the domain's seven, because this tag answers one
    // question and `/resume` is its only reader. A projection, taken from the ending
    // rather than re-derived from the signals beside it -- which is what it was, in
    // this same file, twelve lines from the other copy.
    //
    // `answers` and `run` are the turn's identity closing (#285): what this comment
    // answers, and which run answered it. The runner passes the ask it claimed and its
    // own run id; `0` on either is "claimed nothing", which matches no real id.
    ENDED_TAG.write({
      verb: endedTag(ending),
      answers: Number(args.ask ?? 0) || 0,
      run: Number(args["run-id"] ?? 0) || 0,
    }),
  ];
  if (failed) {
    lines.push(...failureLines({ agent: args.agent, excerpt: args.excerpt ?? "" }), "");
  }
  // Above the agent's text, where the other warnings are: a run the loop guard
  // stopped did not write this comment's body as a conclusion, and the reader needs
  // to know what repeated before reading whatever it left.
  if (args.loopAbort !== undefined) {
    lines.push(...loopAbortLines(args.loopAbort).map((line) => redact(line)), "");
  }

  if (args.endingInvalid === true) {
    lines.push(
      "> [!WARNING]",
      "> This run's closing message called more than one thing, so none of its calls",
      "> was made and nothing it named was started or notified. Below is what it wrote.",
      "",
    );
  } else if (args.salvaged === true) {
    lines.push(
      "> [!WARNING]",
      "> This run ended before it wrote a report. Below is the last thing it said,",
      "> from the middle of the work — not a conclusion.",
      "",
    );
  } else if (args.wroteNothing === true) {
    // The run said nothing at all, so there is not even a middle to show. Said
    // outright, because a comment with no report in it otherwise reads as a run that
    // finished and had nothing to say.
    lines.push(
      "> [!WARNING]",
      "> This run ended before it said anything at all, so there is no report below;",
      "> what it had done is in its saved session.",
      "",
    );
  }
  // Nothing rather than an empty string when there is nothing to show -- a failed run
  // that said nothing gets its body from the notice above, and a blank line in its
  // place would be spacing pretending to be content.
  //
  // The agent's report is the one part of this comment the machinery did not write, so
  // its tags are stripped (#972): a report that quotes a marker — PR #969's ending
  // quoted the `took` form while describing a fixture — otherwise puts it on the thread
  // in prose, where the guard reads it as a claim, and the node then reads as an
  // agent's for as long as the thread lasts. A fenced sample survives, so a report that
  // shows the format still shows it.
  if (args.output.trim() !== "") lines.push(withoutTags(args.output), "");

  // Directly under what the agent wrote, because that is what it is about, and
  // above the run footer, which nobody reads for this.
  const escapedNotice = escapedMentionNotice(args.escapedMentions ?? [], args.escapedMentionsReason ?? "unknown");
  if (escapedNotice !== undefined) lines.push("", escapedNotice, "");

  if (makesCompletionMention(args)) {
    lines.push(mentionLine(ending, args), "");
  }

  // One footer, one function — the same one `appendFooter` puts on the comment a
  // session-ending tool posted. Everything below it is the machinery's: tokens,
  // run link, metrics, tool trouble, and the cut-short notices.
  lines.push(buildFooter({
    agent: args.agent,
    runUrl: args.runUrl,
    repo: args.repo,
    tokenLine: args.tokenLine,
    toolTrouble: args.toolTrouble,
    endedBecause: args.endedBecause,
    target: args.target,
    spentOn: args.spentOn,
  }));

  return lines.join("\n");
}
