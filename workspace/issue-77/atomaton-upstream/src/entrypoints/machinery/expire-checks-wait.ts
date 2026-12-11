#!/usr/bin/env bun
/**
 * expire-checks-wait.ts — hand a node back to a person when the wait a turn armed for
 * its required checks did not conclude (#937).
 *
 * ## What this ends
 *
 * A reviewer told by `check_merge_readiness` that a required check had not landed
 * reports that and ends `awaiting-checks`: the guard is held, the node is not a
 * person's, and one Validate PR was dispatched for the pull request. That run is where
 * the waiting happens — and it can end without ever handing the node back:
 *
 *   - `not-armed` — the dispatch itself failed (`dispatch-pr-validation.ts` exits 1),
 *     so no run is coming and nothing will ever conclude the wait.
 *   - `no-conclusion` — the validation ran and CI produced no conclusion for the head
 *     (a run queued when the wait's own ceiling arrived, one still running, or none found
 *     at all — the notice says which, see below). `decideValidationOutcome` dispatches
 *     nobody for it, by design: there is no defect for an agent to fix.
 *
 * Either way the state left behind is the same one the ending exists to prevent: a node
 * held by `atomaton/in-progress`, written `waiting` on the thread, with nothing running
 * and nobody named. #937's decision says a wait that cannot conclude expires and the
 * turn is a person's, and this is that expiry.
 *
 * ## What it re-reads before it says so (#961, shared with every handover path as #998)
 *
 * The expiry fires when a wait's ceiling arrives, and a wait can go stale before that:
 * a newer dispatch, a newer claim, a newer turn that also ended `awaiting-checks`, a
 * wait whose required checks have since concluded, or a wait expiring behind an expiry
 * notice the person has already read. Handing the node to a person with "nothing is
 * running now and nothing is queued to start" over any of those is the false hand-back
 * the whole turn model exists to prevent — observed three times on one pull request,
 * the last of them with the required checks already green, and five times on another,
 * two of them 28 seconds apart, each one the reason a person's `/reviewer` command was
 * taken down. So before it writes anything, the expiry re-reads the node through the
 * shared handover judgment (`domain/work/handback.ts`, #998) and stands down when the
 * wait is no longer the thread's outstanding business. What it maps into the judgment:
 *
 *   - the anchor is the wait's own ending: `--ask` is the comment id that must still
 *     be the thread's newest turn event, and the ask/run pair is read off that
 *     comment's ending tag — the turn this wait ends is the run that wrote the park;
 *   - the checks are scoped `passing` on the `no-conclusion` path only (`not-armed`
 *     scopes `none`): that verdict writes one failing mirror per required context, so
 *     passing mirrors were written by a later verdict's flow, which owns the hand-off.
 *     A `not-armed` expiry belongs to a wait no validation ever ran for, so nothing
 *     machinery-side stands behind a passing check — CI concluded on its own in the
 *     window between the readiness read and the expiry, which is the rest of that run,
 *     not a seconds-wide race — and the hand-back is the state #937 exists to produce,
 *     not a state to strand. The notice it posts is true there: nothing is running,
 *     and the checks the person is told to look at have their answer;
 *   - a `not-armed` expiry reaches here with no `--ask` only when the result comment was
 *     never posted: the runner's arm step exits 1 on an empty `ASK`, and that failure is
 *     what runs this expiry (`src/workflows/runner/loop.ts`). So no id names this wait's
 *     own word anywhere — not late, absent. The arm names the thread's newest turn event
 *     as its anchor, and that is a WAIVER, not a judgment: with no id of its own, the
 *     newest-event rule compares the read's answer with itself, and the in-place and
 *     supersede claim readings have no ask to look at — only a separate claim written
 *     after that event can stand it down. It used to be waived by the caller's word
 *     (`justWritten`); it is now waived by the thread's own newest event, which at least
 *     lets a separate claim stand it down (#1066). #937's hand-back is kept rather than
 *     withdrawn while there is no identity to judge it on. A `no-conclusion` expiry
 *     without an ask is a different corner: the validation it belongs to carried none,
 *     and nothing on the node says that wait is the outstanding one, so it names nothing
 *     and stands down;
 *   - a closed node stands the expiry down through the judgment (#352), and the strip
 *     of the turn labels is the expiry's write;
 *   - the newer-claim readings the judgment makes over the ask/run pair stand down
 *     where the pre-#998 local rules could not: a run that claimed the parked ask
 *     again after the wait's ending, or took it over, is a turn in flight, not one
 *     nothing is running for.
 *
 * ## What the notice says about CI (#1158)
 *
 * A `no-conclusion` notice is written seconds after the verdict that gave up waiting, and
 * those are not the same moment: in the gap the run can start, finish, or stay stuck in
 * the queue. So the notice reads that run itself, once, as it writes — `--ci-run` is the
 * id the validation reported — and says what that read answered: still queued and never
 * started, still going, finished since with a conclusion, or unreadable. A read that did
 * not answer is called that, not an absent run.
 *
 * The sentence this replaces asserted two states at once ("a run that was still going when
 * the wait ran out, or one that never reported"), so it was wrong about whichever had
 * happened, and on a queued run it said "still going" and then "nothing is queued to
 * start". The notice also says what closed the check, because the machinery's verdict —
 * not CI — is what wrote the failure standing on the head. Only the notice's facts change:
 * the hand-back decision below is untouched.
 *
 * ## Why the hand-off check is skipped
 *
 * `applyTurnLabels("with-person")` runs `ensureMergeableAtHandoff` (#632), which
 * dispatches a validation for a head whose required check is not passing. On the
 * `no-conclusion` path this validation has JUST written that check as failing (a verdict
 * that is not `passed` writes one failing run per required context), so the check would
 * dispatch a validation of the same wait, whose verdict would hand back again — a loop
 * with no stop in it. `handoffCheck: false` says so explicitly rather than inferring it;
 * see `lib/turn-labels.ts`.
 *
 * ## What it writes
 *
 * One of two records, both closing the turn the same way on the thread, both moving the
 * labels together (`in-progress` off, `waiting-for-person` on), both carrying `ended=done`
 * and no `atomaton:agent` tag — the shape `reconcile-run-ending.ts`'s settlement uses for
 * the same reason: the machinery closing a turn nobody is going to report, not an
 * agent's result.
 *
 * The first expiry for a head posts the notice, addressed to a person and tagged out of
 * the model's context like every other notice a person reads. Every later expiry for
 * the SAME head posts the return record: the tags and one sentence, none of the notice's
 * prose repeated. The person was told by the first one; what a repeat exists for is the
 * hand-back itself — the thread's newest word must stop being a `waiting` ending nothing
 * will answer, or the guard reads the node as the machinery's and takes a person's next
 * comment down while nothing runs.
 *
 * Usage:
 *   expire-checks-wait.ts --repo OWNER/REPO --number N --why not-armed|no-conclusion
 *     [--ask COMMENT_ID]
 */
import { parseArgs } from "node:util";
import { commentOnDetailed } from "../../adapters/github/comments.ts";
import { resolveNotify } from "../../adapters/github/notify.ts";
import { turnHeader } from "../../adapters/github/turn-comment.ts";
import { takeDownDuringPark, type UnaddressedTakeDown } from "../../adapters/github/removed-comment.ts";
import { readPullRequest } from "../../adapters/github/pull-request.ts";
import { handbackStands, type HandoverAnchor } from "../../domain/work/handback.ts";
import { standingComments, type ThreadStanding } from "../../domain/work/thread-standing.ts";
import { EXPIRY_HEAD_TAG, ENDED_TAG } from "../../adapters/github/tags.ts";
import { readRunState, runFinished, type RunStateRead } from "../../adapters/github/run-status.ts";
import { runNeverStarted } from "../../domain/work/pr-validation.ts";
import { applyTurnLabels } from "./lib/turn-labels.ts";
import { defineScript } from "./lib/script-ref.ts";
import { threadStandingOn } from "./lib/thread-standing.ts";

/** What the wait was for, and why it will never finish. */
export type ExpiryReason = "not-armed" | "no-conclusion";

export interface ExpireChecksWaitArgs {
  repo: string;
  number: string | number;
  why: ExpiryReason;
  /**
   * The comment this wait's `waiting` ending was written on — the ask the validation
   * this wait armed claims. It is what makes the wait identifiable on the thread, and
   * what the staleness rule (#961) is judged against.
   */
  ask?: string;
  /**
   * The run the validation was waiting on, as `validate-pull-request.ts` reported it.
   *
   * Read by this script at the moment it writes, not carried from the verdict: what the
   * notice may say about CI depends on what that run is doing NOW, and the verdict's own
   * read is already seconds old. Absent when the validation named no run.
   */
  "ci-run"?: string;
}

export const ref = defineScript<ExpireChecksWaitArgs>(import.meta.url);

const WHY: Record<ExpiryReason, string> = {
  "not-armed":
    "the validation that would have waited on them could not be started. The run's own log says why it failed",
  // Deliberately no "a run that was still going, or one that never reported": the two are
  // different events, and the notice below says which one happened from a read of that run
  // taken as the notice is written. See `noConclusionLines`.
  "no-conclusion": "the validation that waited on them came back without a conclusion from CI",
};

/**
 * What the run the validation was waiting on was doing when this notice was written.
 *
 * The expiry is posted seconds after the verdict that armed it, and that verdict's read
 * is already old by then: in the gap the run can start, finish, or sit in the queue. So
 * the expiry reads the run once, itself, and says what it read — a notice describing what
 * waits usually do was wrong about the hisho PR #116 shape, where it called a queued run
 * "still going" and denied that anything was queued in the same breath (#1158).
 *
 * `read` false is not "no run": GitHub's answer did not arrive, and `why` says what came
 * back instead. `id` empty is the arm where the validation named no run at all.
 */
export interface CiRunState extends RunStateRead {
  /** The run's id, as the validation that armed the wait named it. */
  id: string;
}

/**
 * The notice a person reads — the first expiry for a head. Pure, so the wording is
 * testable apart from the writes.
 *
 * Addressed to whoever the node belongs to when that is known, and written without a
 * mention when it is not: a body with no `@` still says the turn is theirs, and inventing
 * a login to address would notify somebody who never asked.
 */
export function checksWaitExpiredNotice(input: {
  notify: string;
  why: ExpiryReason;
  number: string | number;
  /** The repository, for the one URL a `no-conclusion` notice carries. */
  repo: string;
  head?: string;
  takenDown?: UnaddressedTakeDown;
  /** The run the validation waited on, as read at the moment of this notice. */
  ciRun?: CiRunState;
}): string {
  const { notify, why, number, repo, head = "", takenDown, ciRun } = input;
  const who = notify === "" ? "" : `@${notify} — `;
  const lines = [
    // The one identity the notice carries (#961): the head it was posted for, so a
    // later expiry of a different wait on the same head can see the person was
    // already told and hand back with the return record instead of this prose.
    ...(head ? [EXPIRY_HEAD_TAG.write(head)] : []),
    ...turnHeader({ ended: "done", audience: "person" }),
    `${who}a turn on #${number} ended waiting for a required check before it could decide the merge, and that wait did not finish: ${WHY[why]}.`,
    "",
    ...(why === "no-conclusion" ? noConclusionLines(repo, ciRun) : []),
    why === "no-conclusion"
      ? // Scoped to the runs a person is waiting on: a CI run can still be sitting in
        // Actions' queue while this is written, and "nothing is queued to start" over one
        // is the contradiction #1158 is about. What is true on every arm is that no agent
        // run is going or queued, which is what the expiry's own judgment read.
        "Nothing here is waiting on CI any more, and no agent run is going or queued to start, so the turn is yours."
      : "Nothing is running now and nothing is queued to start, so the turn is yours.",
    ...nextStepLines(why),
    ...(takenDown === undefined ? [] : ["", takenDownDuringParkLine(notify, takenDown)]),
  ];
  return lines.join("\n");
}

/**
 * What a person does next, in the terms of the wait that just failed.
 *
 * A `no-conclusion` wait leaves a check on the head that will not lift itself: the run
 * that never concluded is read by nobody now, and the way to have the check written again
 * is a new validation. Saying that is the point of the arm — "the turn is yours" alone
 * told a person the ball was theirs while the one action that clears the failure went
 * unnamed.
 */
function nextStepLines(why: ExpiryReason): string[] {
  return why === "no-conclusion"
    ? [
        "The head commit's required checks are what to look at, and `/<agent>` is how to have",
        "them written again: a new validation runs CI and records its result. Nothing here",
        "reads a run's late conclusion on its own.",
      ]
    : [
        "The head commit's required checks are what to look at; `/<agent>` asks for the next",
        "run once you have decided what it should be.",
      ];
}

/**
 * What a `no-conclusion` notice says happened, and what it read about the run.
 *
 * Three facts, in the order a person needs them: the machinery closed the check (not CI,
 * which never spoke), the run's state as of this write, and — in the closing sentence of
 * the notice — what to do about it. The check sentence is the one the old text left out
 * entirely, so a reader was told "no conclusion" with a failure already standing on the
 * head and nothing saying who wrote it.
 */
function noConclusionLines(repo: string, ciRun: CiRunState | undefined): string[] {
  const closing =
    "The wait's own verdict wrote a failing check on the head commit, and nothing lifts that but a verdict that passes.";
  return [closing, "", runStateLine(repo, ciRun), ""];
}

/**
 * The run's state, in the words of the read taken as the notice was written.
 *
 * Every arm names what was READ, and none of them generalises past it: a queued run is
 * called queued, a read that failed is called a failed read rather than an absent run,
 * and a run that finished in the gap is reported with its conclusion.
 */
function runStateLine(repo: string, ciRun: CiRunState | undefined): string {
  if (ciRun === undefined || ciRun.id === "") {
    return "The validation named no CI run for this commit, so what became of the check cannot be said from here.";
  }
  const url = `https://github.com/${repo}/actions/runs/${ciRun.id}`;
  if (!ciRun.read) {
    return `The CI run the validation waited on could not be read when this notice was written, so its state is not known here — the read said: ${ciRun.why}. It is at ${url}`;
  }
  const status = ciRun.status;
  if (runFinished(status)) {
    // What the read says, not when the run got there: "it finished since the wait ended" is
    // unbacked for a run that had already finished when the validation gave up — a run that
    // ended with no conclusion is exactly that case, and it is the one this arm is for now
    // that the verdict carries the run's own `completed` (#1158). What IS backed is that the
    // wait ended without this answer.
    const answer =
      ciRun.conclusion === ""
        ? "GitHub now reports that run as finished, with no conclusion recorded"
        : `GitHub now reports that run as finished, with \`${ciRun.conclusion}\``;
    return `${answer}, and the wait ended without it — so nothing read that answer. Read it at ${url}`;
  }
  if (runNeverStarted(status)) {
    return `GitHub still had the run as \`${status}\` when this notice was written: it never started, which is a stall in the queue rather than anything about the commit. Read it at ${url}`;
  }
  return `The run the validation waited on was still ${status === "in_progress" ? "going" : `\`${status}\``} when this notice was written. Read it at ${url}`;
}

/**
 * The record every LATER expiry for the same head posts instead of the notice.
 *
 * The person was told by the first notice; what a repeat exists for is the hand-back
 * itself, not the prose — a turn left parked on a `waiting` ending nothing will answer
 * is the state #937 exists to remove, and the guard reads that park for as long as it
 * is the thread's newest word. So the record carries the same tags the notice does —
 * the head, so a third expiry finds it and repeats none of this either; the `ended=done`
 * that lifts the park — and one sentence saying why it says nothing else.
 *
 * A take-down the park between two expiries produced rides on the record when there was
 * one: the first notice's prose was about the earlier wait, so this is not a repetition
 * but the one word about a command this park took down (#967) — and the same head's
 * successive waits are where hisho PR #52 posted the take-downs this feature answers.
 */
export function checksWaitReturnRecord(head: string, takenDown?: UnaddressedTakeDown): string {
  const lines = [
    EXPIRY_HEAD_TAG.write(head),
    ...turnHeader({ ended: "done", audience: "person" }),
    "An expiry notice for this commit is already on the thread above; this wait expired the same way, and the turn stays with a person.",
    "This record repeats none of that notice — it closes this newer wait so nothing is left parked on it.",
    ...(takenDown === undefined ? [] : ["", takenDownDuringParkLine("", takenDown)]),
  ];
  return lines.join("\n");
}

/** Everything the expiry decision (#961) reads. */
export interface ChecksWaitState {
  /**
   * What the thread says now, read at the moment of this decision through the canonical
   * read (#1066) — the thread, the node's closure and, on the `no-conclusion` path, the
   * head's required checks.
   */
  standing: ThreadStanding;
  /** The ask the wait was armed for, or nothing when the caller had none. */
  ask: number | undefined;
  /**
   * The head commit the wait's checks were read on, or nothing when the pull request
   * could not be read. The dedupe rule (#961) is judged against it.
   */
  head: string | undefined;
  why: ExpiryReason;
}

/**
 * What the expiry writes for this wait (#961).
 *
 * `none` is the silent stand-down: the wait is no longer the node's outstanding
 * business, and something newer owns it. `notice` is the full hand-back. `return-record`
 * is the hand-back without the prose — the head has already had its notice, and what a
 * repeat exists for is closing the turn, not telling the person again.
 */
export type ChecksWaitWrite =
  | { write: "none"; why: string }
  | { write: "notice" }
  | { write: "return-record" };

/**
 * What this expiry should write (#961).
 *
 * The stand-down rules are the shared handover judgment's (`domain/work/handback.ts`,
 * #998): this is the expiry's mapping into it, plus the one thing that is the expiry's
 * own — the dedupe, which shapes the WRITE (`notice` or `return-record`) rather than
 * deciding whether the handover proceeds. The rules, as they land here:
 *
 *   - `why` decides the two facts the judgment takes as the caller's: a `no-conclusion`
 *     expiry reads its checks and scopes them `passing` (its own verdict wrote the
 *     head's failing mirror, so only a green one owns the hand-off), and it does not
 *     vouch its ending was just written; a `not-armed` expiry reads none and does.
 *   - the anchor is the wait's ending: `--ask` is the comment id that must still be
 *     the thread's newest turn event, and the ask/run pair is read off that comment's
 *     own ending tag — the turn this wait ends is the run that wrote the park.
 *   - a hand-back that survives the judgment is deduped against the head: the thread
 *     already carrying an expiry notice for this head is the return record, the
 *     hand-back without the prose; one that does not is the full notice. The SHA is
 *     what the rule compares, so a push that changed the head makes the next expiry a
 *     question the person has not been asked about, and a notice for an older head
 *     never stands a newer one down.
 */
export function checksWaitWrite(state: ChecksWaitState): ChecksWaitWrite {
  const verdict = handbackStands({
    standing: state.standing,
    checksScope: state.why === "no-conclusion" ? "passing" : "none",
    anchor: waitAnchor(state.standing, state.ask, state.why),
  });
  if (!verdict.stands) return { write: "none", why: verdict.why };
  const head = (state.head ?? "").trim();
  return head && standingComments(state.standing).some((comment) => EXPIRY_HEAD_TAG.readProse(comment.body) === head)
    ? { write: "return-record" }
    : { write: "notice" };
}

/**
 * The wait's anchor, from the standing the decision read.
 *
 * `--ask` is the comment id that must still be the thread's newest turn event, and the
 * ask/run pair is read off that comment's ending tag, where the run that wrote the park
 * named the ask it was answering. An ending that is not in the listing yet, or that
 * names no ask (answers=0), leaves the pair out — those checks are skipped, not guessed.
 *
 * ## The arm with no ask
 *
 * A `not-armed` expiry with no `--ask` is the one handover here that cannot name its own
 * word, and it cannot because that word does not exist: the runner's arm step exits 1 on
 * an empty `ASK` (`src/workflows/runner/loop.ts`), which is what makes this expiry run,
 * and `ASK` is the result comment's id — empty exactly when that comment was never
 * posted. Nothing on the thread is this wait's own word, so nothing can be checked
 * against the thread.
 *
 * Naming the newest turn event is therefore a WAIVER, not a judgment. Rule 6 compares
 * that id with the field it came from, so it cannot fire on this arm; `anchor.ask` is
 * unset, so the in-place and supersede claim readings are skipped too. What the anchor
 * still buys is rule 5 (read lag) and the separate-claim scan: a claim comment written
 * after the newest turn event stands the arm down. A takeover on this run's marker, a
 * newer dispatch, or a newer ending cannot, because none of them is identifiable as
 * this wait's business without an id — and the hand-back #937 exists for is kept rather
 * than withdrawn while there is no identity to judge it on.
 *
 * Making this arm judged needs an identity from outside the thread read: the runner
 * knows `github.run_id`, the thread carries `atomaton:took=<ask> run=<run>`, and the
 * standing's `openClaim` is that pair — so the claim naming THIS run would be the word
 * to anchor on. That is the runner's step and its arguments, not this read's.
 *
 * A `no-conclusion` expiry without an ask is the other corner: the validation it belongs
 * to carried none, and nothing on the node says that wait is the outstanding one, so it
 * names nothing and the judgment stands it down.
 */
function waitAnchor(standing: ThreadStanding, ask: number | undefined, why: ExpiryReason): HandoverAnchor {
  if (ask === undefined) {
    // The waiver: the newest TURN EVENT, not this wait's word (there is none). See the
    // doc above for exactly what that leaves the judgment unable to check.
    return why === "not-armed" && standing.readable && standing.newestTurnEvent !== undefined
      ? { newest: standing.newestTurnEvent.id }
      : {};
  }
  const ending = standingComments(standing).find((entry) => entry.id === ask);
  const identity = ending === undefined ? undefined : ENDED_TAG.readProse(ending.body);
  return {
    newest: ask,
    ...(identity !== undefined && identity.answers > 0 ? { ask: identity.answers } : {}),
    ...(identity !== undefined && identity.run > 0 ? { run: identity.run } : {}),
  };
}

/**
 * The sentence that says what became of a command written during the wait (#967).
 *
 * The guard took it down while the node was parked, its author was told then, and the
 * re-post is the way to still get the run. The sentence does not promise a moment for
 * it: the expiry's hand-back does not close the parked claim (#208's own question), so
 * inside the hold window the guard refuses a re-post the same way it refused the
 * first — and its refusal notice is what names the moment to come back. Addressed to
 * the removed command's author when the take-down notice named one and it is not the
 * person the node was handed back to, and left to the opening mention when it is the
 * same person or the notice named nobody.
 */
function takenDownDuringParkLine(notify: string, takenDown: UnaddressedTakeDown): string {
  const author = takenDown.author.trim();
  if (author !== "" && author !== notify) {
    return `@${author} — the comment you wrote during the wait was taken down; the take-down notice on the thread preserves what it said. Comment again if you still want that run — and if the guard removes that comment too, the machinery is still holding the node, and its notice says when to comment again.`;
  }
  return "Your comment written during the wait was taken down; the take-down notice on the thread preserves what it said. Comment again if you still want that run — and if the guard removes that comment too, the machinery is still holding the node, and its notice says when to comment again.";
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      repo: { type: "string" },
      number: { type: "string" },
      why: { type: "string" },
      ask: { type: "string" },
      "ci-run": { type: "string" },
    },
  });

  const repo = values.repo ?? "";
  const number = values.number ?? "";
  const why = values.why as ExpiryReason | undefined;
  if (!repo || !number || !why || !(why in WHY)) {
    console.error(
      `usage: expire-checks-wait.ts --repo OWNER/REPO --number N --why ${Object.keys(WHY).join("|")} ` +
        "[--ask COMMENT_ID] [--ci-run RUN_ID]",
    );
    process.exit(2);
  }
  const num = Number(number);

  // The head this notice is about: the dedupe compares it against the notices already on
  // the thread, and a push that moved it makes the next expiry a question the person has
  // not been asked. The judgment's own reads are the canonical one's (#1066) and are made
  // at the decision below — this read is the notice's, not the judgment's.
  let head = "";
  try {
    const pr = readPullRequest<{ headRefOid?: string }>(repo, num, ["headRefOid"]);
    if (pr.known) head = (pr.value.headRefOid ?? "").trim();
  } catch (e) {
    console.error(`::warning::could not read #${num}'s head: ${(e as Error).message}`);
  }

  // The decision's reads, made now (#961, #1066): the thread, the node's closure — so a
  // node closed while the wait ran stands the hand-back down and the labels come off
  // below (#352) — and, on the `no-conclusion` path only, the head's required checks
  // (#961's rule 3: a `not-armed` expiry belongs to a wait no validation ever ran for,
  // so nothing machinery-side stands behind whatever CI wrote).
  const standing = threadStandingOn({ repo, number, checks: why === "no-conclusion" });

  // #967: a person's command taken down while the node was parked is gone from the
  // thread, and a hand-back is the moment to say so — the person reading "the turn is
  // yours" otherwise reads the removed command as queued and waiting. From the SAME
  // listing the judgment reads, not a second listing; an unreadable thread stands the
  // whole expiry down (#964's rule 1), so the sentence adds nothing there. Computed
  // before the decision, because both writes that can follow carry it: the full notice,
  // and the return record a later expiry for the same head posts instead of the prose.
  const takenDown = takeDownDuringPark(standingComments(standing));

  const askValue = (values.ask ?? "").trim();
  const decision = checksWaitWrite({
    standing,
    ask: askValue ? Number(askValue) : undefined,
    head,
    why,
  });
  if (decision.write === "none") {
    console.error(`the expiry on #${num} stands down: ${decision.why}`);
    if (standing.nodeClosed) {
      applyTurnLabels("with-person", repo, number, { handoffCheck: false });
      console.error(`#${num} is closed; the labels came off and the expiry wrote no notice`);
    }
    return;
  }

  if (decision.write === "return-record") {
    // The head already has its notice: the person was told, and repeating the prose is
    // the repetition hisho PR #52 posted five of. What must still happen is the
    // hand-back itself — the turn cannot stay parked on a `waiting` ending nothing
    // will answer, or the guard reads the node as the machinery's and takes a person's
    // next comment down while nothing runs. So the record closes the turn as returned
    // and the labels move, without a word of the notice repeated — unless the park
    // between the two expiries took a person's command down, which is new information
    // the notice never carried (#967).
    const recorded = commentOnDetailed(repo, num, checksWaitReturnRecord(head, takenDown));
    if (!recorded.ok) console.error(`::warning::could not post the hand-back record: ${recorded.stderr || recorded.stdout}`);
    applyTurnLabels("with-person", repo, number, { handoffCheck: false });
    console.error(`the head of #${num} already has its expiry notice; recorded the hand-back without repeating it`);
    return;
  }

  // In this order: the notice is what a person needs, so it goes first and a label
  // failure cannot take it with it — the labels are verified and fail this run after
  // the notice has landed (#1125).
  let notify = "";
  try {
    notify = resolveNotify(repo, num);
  } catch (error) {
    console.error(`::warning::could not resolve who to notify: ${(error as Error).message}`);
  }
  // The run the validation was waiting on, read HERE rather than carried from the
  // verdict: the verdict's read is seconds old by now, and this notice is the one that
  // says what the run is doing as a person reads it (#1158). One read, at the write.
  const namedRun = Number((values["ci-run"] ?? "").trim());
  const ciRun: CiRunState | undefined =
    Number.isInteger(namedRun) && namedRun > 0
      ? { id: String(namedRun), ...readRunState(repo, namedRun) }
      : undefined;
  const posted = commentOnDetailed(
    repo,
    num,
    checksWaitExpiredNotice({ notify, why, number, repo, head, takenDown, ciRun }),
  );
  if (!posted.ok) console.error(`::warning::could not post the expiry notice: ${posted.stderr || posted.stdout}`);

  applyTurnLabels("with-person", repo, number, { handoffCheck: false });
  console.error(`expired an awaiting-checks wait on #${num} (${why}); the turn is a person's`);
}

if (import.meta.main) main();
