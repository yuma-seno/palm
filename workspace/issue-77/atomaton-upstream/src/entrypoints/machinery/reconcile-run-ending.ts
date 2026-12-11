#!/usr/bin/env bun
/**
 * reconcile-run-ending.ts — the run watch's reconciliation: notice the run that
 * never wrote its ending, from OUTSIDE the run, and hand the node back.
 *
 * ## Why outside
 *
 * Everything that reports a run's ending is a step INSIDE the run. A run whose
 * runner vanished, that GitHub cancelled or timed out, or that the machinery
 * skipped whole (the `new_event_count == 0` path ends green with every agent step
 * skipped) reaches no step that could write one. The thread's last turn event
 * stays the `asked` that started the run, and the guard — which reads the thread,
 * never the label — keeps deleting what a person writes next, forever, because no
 * run will ever arrive to heal it. Removing the label does not help; the thread is
 * the answer and it still says "an agent holds the turn". That is #252.
 *
 * This script runs in `Atomaton Run Watch`, triggered by `workflow_run: completed`
 * of the three workflows that can take a node's turn: `Atomaton Runner` itself, and
 * the two entry workflows whose runs START a chain. The distinction matters, because
 * GitHub records no run for a CALLED workflow: `Atomaton Entry` and `Atomaton
 * Manual Comment` execute the runner as a reusable workflow, so the first run of
 * every chain — the one a person's command or a new issue starts — exists only as
 * its CALLER's run. Without the callers in the trigger list, a first run that was
 * cancelled or timed out would jam its thread with no watch on it at all — the
 * commonest path a person walks, invisible. The runner's completion, meanwhile,
 * fires only after all of its own steps have finished, so:
 *
 *   - a run that reported (its own result comment, or its failure notice) has the
 *     ending on the thread ALREADY, timestamped at or after the run's start — and
 *     this script reads it and stays silent. That is why the two cannot double-post:
 *     the inside report, when it lands at all, always lands first, and the watch is
 *     the second line of defence for the run whose report never landed — insurance,
 *     not a replacement. The run's colour still belongs to the inside report alone:
 *     it is decided at completion, before any outside step could speak.
 *   - a run that never posted one has the thread stuck at its `asked`, and this
 *     script posts the notice that ends the turn — the same `done` ending the
 *     failure notice uses — and releases the `atomaton/in-progress` label the dead
 *     run left behind.
 *
 * ## The gate
 *
 * One gate for every kind of watched run now (#285): the thread itself says who took
 * the turn and who reported. The watched run's id arrives as `--run-id` — the same
 * value the runner wrote into its claim at start — and the question is the pair:
 *
 *   - a claim with this run's id on it (`atomaton:took`) — this run took a turn;
 *   - an ending with this run's id on it (`atomaton:ended`) — this run reported,
 *     its own result comment or its failure notice, and the thread already holds
 *     the answer. The inside report, when it lands at all, always lands first — the
 *     watch is the second line of defence for the run whose report never landed —
 *     insurance, not a replacement. The run's colour still belongs to the inside
 *     report alone: it is decided at completion, before any outside step could
 *     speak.
 *
 * The notice waits for both halves: claimed and unreported. A run that never
 * claimed took no turn the thread can name — that is the estimate-erasing half of
 * #285: the three-condition guess at "was this MY turn" is gone, because the thread
 * now answers it by comparison. Every run that works a node claims one, including a
 * body-started run, which mints its own ask at claim time (#636) — so the
 * adjudication reads out of an entry run's thread the same way it reads out of a
 * command's.
 *
 * The notice itself closes what it reports: it is an ending carrying
 * `answers=<ask> run=<this watch's id>`, so the ask the dead run claimed reads as
 * answered after it, and no later watch — this run's own re-run, or any other —
 * posts the same notice again. Once per ask, which is the whole of #252's residue.
 *
 * Before the notice and before the label move, the shared handover judgment runs
 * (`domain/work/handback.ts`, #998) — the one gate every person-ward handover
 * passes. Its anchor is the inner writer's: the ending is not on the thread yet,
 * so the claim's ask is its word. A newer ask, a newer dispatch, or a newer claim
 * stands the notice down — the same shape #961/#998 fixed on every other path:
 * the run that will work the new word is coming, and a notice that handed the
 * node to a person over it would say the ball is nobody's when it is not.
 *
 * ## The other death: a handover nobody took (#848)
 *
 * "Claimed nothing" used to be silence whatever happened to the run. It is not one
 * shape. A run that dies BEFORE the claim leaves the ask it was started for at the end
 * of the thread and the label saying a successor is working, and the inside writer
 * (`report-pre-claim-failure.ts`) reaches it only when a step of its own still runs —
 * never for a runner that vanished, and never for an entry run that died before the
 * runner was called. So the watch asks the thread a second question for that shape, and
 * writes the SAME record the inside writer writes (`handoverRecordBody` +
 * `handoverFailureNotice`, `atomaton:handover=wrapped-up ask=<ask> run=<run>`), because
 * one death settled by two vocabularies is what #847 ended.
 *
 * It is not a guess at "was this MY turn" back by another road. Three comparisons
 * decide it, and a run that claimed nothing because it had NOTHING TO DO — the
 * `new_event_count == 0` path that ends green with every agent step skipped — fails
 * the first of them:
 *
 *   - the run failed to work: a death — `failure`, `cancelled`, `timed_out`,
 *     `startup_failure`, `stale` — or `skipped`, the caller's condition never starting
 *     it, which leaves the same thread with no word on it (#1037). A run that ended
 *     GREEN having claimed nothing did what it was for, and so does a conclusion this
 *     file has not seen.
 *   - the request it was to take was placed before it started.
 *   - the settlement is not on the thread already, and the request is the thread's own
 *     newest word: no ending and no record carrying this run's id, no claim on the ask,
 *     no ending answering it, no request placed after it (#1048).
 *   - the node is still open: a closed node has nobody to resume, and the record's two
 *     ways forward would address a person about work that is over (#1049).
 *
 * A machinery marker is one more step in the same comparison. Its dispatch started a run
 * of its own — the runner's, whose title names its agent — so only THAT run's completion
 * can settle it; an entry run over the same marker is the caller, and the dispatched run
 * may still be queued (#848's asymmetry, kept).
 *
 * What it still cannot see, and says so in the docs: a run whose ask is minted at
 * claim (#636, a node's body) never names an ask before it claims, and a runner run
 * the machinery dispatched fires no `workflow_run` at all. Both are the inside
 * writer's ground alone.
 *
 * ## What it deliberately does not do
 *
 * It does not ask WHY the run went silent (that is #12/#11's ground), does not
 * re-dispatch anything, does not close the issue, and does not change the guard's
 * rule. It posts one notice and moves the labels.
 *
 * ## The title
 *
 * A `workflow_run` event carries no inputs, so the node is read out of the
 * watched run's display title. Two shapes arrive — the runner's "`agent` on `#N`"
 * and the entry workflows' "`#N`" — and anything else (old-format titles, runs of
 * unrelated workflows) exits 0 and does nothing: silence on what cannot be read is
 * the safe direction here, because a guessed node would post a notice onto a
 * thread whose run may be fine. An entry run's agent, when the notice needs one,
 * is read off the thread (`mostRecentAgentOn` — the person's command, or the
 * dispatch marker), falling back to `atomaton`, whose command is the one path that
 * always resumes a node.
 *
 * Conclusion `skipped` is not a run that worked, so it goes through the thread check
 * like the deaths: the calling job's condition never started the runner, and whether
 * that left a request unanswered is the thread's answer, not the conclusion's
 * (#1037). Every other conclusion — success included, which is the green run that
 * finished without reporting — goes through the same check.
 *
 * ## The exit code
 *
 * This run's colour is its own verdict on ITS OWN work, never a re-statement of
 * the watched run's: the watched run already has its colour, and a red beside a
 * notice that landed would only repeat the news in Notifications. So: silent
 * paths exit 0, a notice that posted exits 0, and the only non-zero exits are the
 * reads and writes this reconciliation could not complete — a thread that cannot
 * be read, a comment GitHub refuses. There the red run is the signal, and the
 * re-run is the recovery, the same as for the watched run itself.
 *
 * The label release is verified like every label write (#1125, `lib/turn-labels.ts`):
 * an edit GitHub refuses, or a read-back that does not show the phase's labels, fails
 * this run. The notice is posted first, so the thread — what the guard reads — is healed
 * whatever the labels do; the red run then says the cache did not follow it.
 *
 * Usage:
 *   reconcile-run-ending.ts --display-title "agent on #N" | "#N"
 *     [--run-id ID] [--run-url URL] [--conclusion WORD] [--started-at ISO]
 *
 * Requires GITHUB_REPOSITORY (owner/repo) in the environment.
 */
import { parseArgs } from "node:util";
import { commentOnDetailed } from "../../adapters/github/comments.ts";
import { mostRecentAgentOn } from "../../adapters/github/agent-on-issue.ts";
import { handoverRecordBody } from "../../adapters/github/handover-record.ts";
import { resolveNotify } from "../../adapters/github/notify.ts";
import { parkedParentOf } from "../../adapters/github/parked-parent.ts";
import { endingWalkReaders, readers } from "../../adapters/github/thread.ts";
import { turnHeader } from "../../adapters/github/turn-comment.ts";
import { recoveryLines } from "../../domain/work/comment-command.ts";
import { handoverFailureNotice, wrapUpHandover } from "../../domain/work/handover.ts";
import { handbackStands } from "../../domain/work/handback.ts";
import { mentionPrefix } from "../../domain/work/mention.ts";
import { parkedParentLine, type ParentWait } from "../../domain/work/parked-parent.ts";
import { askStanding } from "../../domain/work/thread.ts";
import type { ReadableStanding } from "../../domain/work/thread-standing.ts";
import { applyTurnLabels } from "./lib/turn-labels.ts";
import {
  askAwaitingRun,
  askUnanswered,
  endingLeftBy,
  lastEndingComment,
  parseRunTitle,
  releasesLabel,
  runDied,
  turnClaimedBy,
} from "../../domain/work/run-report.ts";
import { defineScript } from "./lib/script-ref.ts";
import { threadStandingOn } from "./lib/thread-standing.ts";

export interface ReconcileRunEndingArgs {
  /** The triggering run's display title — the runner's "`agent` on `#N`", or an entry run's "`#N`". */
  "display-title": string;
  /**
   * The watched run's id — `github.event.workflow_run.id` — the value the runner
   * wrote into its claim and its ending (#285). Both gates are comparisons against
   * it; an absent or unreadable one lands on silence, the direction every
   * unreadable input here takes.
   */
  "run-id"?: string;
  /** The watched run's URL, for the notice. */
  "run-url"?: string;
  /** The watched run's conclusion; `skipped` means no run happened to reconcile. */
  conclusion?: string;
  /**
   * When the watched run started — `github.event.workflow_run.run_started_at`.
   *
   * The second end of "was this ask placed before the run it is settled against": an
   * ask that arrived while the run was dying belongs to a later turn, whose own run is
   * queued. Unreadable lands on silence, like every unreadable input here.
   */
  "started-at"?: string;
}

export const ref = defineScript<ReconcileRunEndingArgs>(import.meta.url);

/**
 * Who to tell, resolved the same way both notices resolve it.
 *
 * Best effort, always: a thread that cannot be read costs the mention, never the
 * notice. `resolveNotify` already answers the repository owner rather than nobody when
 * no requester can be found, so an empty string here is a read that threw.
 */
function notifyOn(repo: string, number: number): string {
  try {
    return resolveNotify(repo, number);
  } catch (error) {
    console.error(`::warning::could not resolve who to notify: ${(error as Error).message}`);
    return "";
  }
}

/**
 * The notice a run that never reported leaves behind, addressed to a person.
 *
 * It says what happened, that nothing was decided, and the two ways forward —
 * and it does NOT say the session was saved, because for the deaths this covers
 * that would be a claim nobody made: the report step that would know is the step
 * that never ran. What the run reached is described only as "whatever reached
 * GitHub", which is true of every way a run can stop short.
 *
 * The header tags are the whole of the turn mechanics here: `ended: done` is what
 * changes the thread's last turn event from the dead run's `asked` to a returned
 * turn, which is the unjamming itself — the guard reads this comment, not this
 * script. No `atomaton:agent` tag: like the failure notice, this is not the
 * agent's result comment, and tagging it as one would file it with the runs that
 * reported.
 *
 * It mentions the person it is for. It used to mention nobody, and a run that claimed
 * the turn and then vanished is the shape where the whole point is that no run is
 * coming: `resolveNotify` is the same resolution both handover writers use, so a
 * notice nobody is told about does not exist.
 *
 * `parentWait`, like the handover notice's, says when the node's parent is parked on
 * the work under it (`domain/work/parked-parent.ts`): the run that would have closed
 * this issue is the one that died.
 */
export function missingEndingNotice(
  agent: string,
  runUrl: string,
  identity: { ask: number; watchRunId: number },
  notify = "",
  parentWait?: ParentWait,
): string {
  const parent = parkedParentLine(parentWait);
  const who = mentionPrefix(notify).trim();
  const lines = [
    ...turnHeader({ ended: "done", audience: "person", answers: identity.ask, run: identity.watchRunId }),
    // The subject is the ASK, not the run (#285): what the reader needs to know is
    // that this request went unanswered — the run that took it up is the how, and
    // the older wording ("the run ended without posting its result") put the run
    // first and read as blame aimed at whatever completed, which the two false
    // notices this replaced had already shown the cost of.
    `${who === "" ? "" : `${who} — `}Atomaton: this request was taken up, but no answer was posted for it. The run that claimed it was cancelled, lost its runner, timed out, or finished without writing one.`,
    "",
    "Nothing was decided by that run: whatever it reached — commits, pull requests,",
    "saved history — is whatever reached GitHub before it stopped. Its log:",
    runUrl,
    ...(parent === undefined ? [] : ["", parent]),
    "",
    ...recoveryLines(agent),
  ];
  return lines.join("\n");
}

/**
 * The settlement of a handover nobody took, written from OUTSIDE the run (#848).
 *
 * `report-pre-claim-failure.ts` settles this same fact from inside — and it is a step,
 * so it speaks only for a job that gets to run it. Three deaths reach nothing there: the
 * job killed before that `always()` step could run (a cancel that takes its runner away
 * first), the job whose runner vanished (no step of it runs at all), and, the shape an
 * ENTRY run is, the run that died before the runner was ever called — in which no inside
 * writer was deployed at all. Every one of them leaves the ask the run was started for
 * at the end of the thread, `atomaton/in-progress` saying a successor is working, and
 * nothing coming to answer either. That is #791's shape, and the watched run's
 * completion is the only signal anything is wrong.
 *
 * What it must NOT settle is a run that claimed nothing because it had nothing to do.
 * The `new_event_count == 0` path ends green with the claim, the agent and the ending
 * all skipped by design — a notice for it would declare a handover dead that nobody
 * had placed. The comparisons below are what keep it out, and each is a comparison the
 * thread or the event already answers, never an estimate:
 *
 *   - the run FAILED TO WORK: it DIED (`runDied`), or GitHub recorded `skipped` — the
 *     caller's own condition never started the runner, so no step of it ran. That word
 *     is not in `runDied`'s own set (nothing of the run failed); this gate adds it,
 *     because a skipped run did no work and may still have left a request unanswered
 *     (#1037). A green run that claimed nothing is the no-op.
 *   - the ask was PLACED before this run started (`askAwaitingRun`): a request placed
 *     while the run was already dying is a later turn's, and settling it would hand a
 *     person a turn that has its own run.
 *   - the request is the thread's NEWEST word (`askStanding`): anything standing after
 *     it — a newer request, a claim on another ask, an ending, the take-down notice
 *     recording a newer claim — is a run that is coming, and "no further run is coming"
 *     would be false (#1048).
 *   - a machinery MARKER is settled only from the run its dispatch started: the runner's,
 *     whose title names its agent. An entry run over the same marker is the caller, and
 *     the dispatched run may still be queued.
 *   - the node is still OPEN: a closed node has nobody to resume, and the record's two
 *     ways forward would address a person about work that is over (#1049).
 *   - the settlement is not already on the thread (`endingLeftBy`, then
 *     `wrapUpHandover`): a record naming this ask or this run, a claim on the ask, an
 *     ending answering it — all of them mean one death, one post, whichever writer
 *     reached it first.
 *
 * Silence is the answer to every one of those, and it is spoken in the log: a watch
 * that says why it did nothing is the only way the shape it skipped can be read later.
 *
 * One residual is left, and it is not removable from here: the event carries no id of
 * the comment a run was started for, so "the request this run was to take" is the newest
 * request the thread placed before the run began. A node whose per-node concurrency has
 * a request's own run still QUEUED can therefore have that request settled for a
 * different run that died in front of it — one comment that is wrong, and the real run's
 * own ending closes the ask afterwards. Requiring the conclusion to be a death or a
 * skip keeps it to runs that never worked; the alternative, settling nothing that cannot
 * name its own ask, is the silence this branch exists to end.
 */
function settleHandoverNeverTaken(args: {
  repo: string;
  number: number;
  watchRunId: number;
  agent: string | undefined;
  runUrl: string;
  conclusion: string | undefined;
  startedAt: string | undefined;
  /** What the thread says now — the one read the caller made, for these gates and the judgment alike. */
  standing: ReadableStanding;
}): void {
  const { repo, number, watchRunId, runUrl, standing } = args;

  // Has this run already said its piece? An ending carrying its run id, or the record
  // the inside writer posted before the job came down — #847's point is that these are
  // one fact and not two vocabularies for it.
  if (endingLeftBy(standing.comments, watchRunId, endingWalkReaders)) {
    console.error(`reconcile-run-ending: run ${watchRunId} already settled on #${number}; nothing to do`);
    return;
  }

  // Did this run fail to work? A death is one answer, and `skipped` is the other: the
  // caller's own condition never started it, so it ran no step and wrote nothing. #1037
  // is that shape — a hand-off dispatched its successor and the successor never claimed
  // the turn — and treating it as "a run that is not to be reconciled" is what left the
  // node saying a successor was working, for eighteen hours. A run that ended GREEN
  // having claimed nothing is still the documented no-op, and the thread is what decides
  // for either: the request has to be on it, unclaimed and unanswered, before anything is
  // declared dead.
  if (!runDied(args.conclusion) && (args.conclusion ?? "").trim() !== "skipped") {
    console.error(
      `reconcile-run-ending: run ${watchRunId} claimed no ask on #${number} and did not die ` +
        `("${args.conclusion ?? ""}"); a run with nothing to do is not a failed handover`,
    );
    return;
  }

  const ask = askAwaitingRun(standing.comments, readers, args.startedAt);
  if (ask === undefined) {
    // Nothing was asked for before this run began: a run started by a node's body, whose
    // ask is minted only at the claim that never happened, or a run of a comment that
    // asked for nothing. Neither can be told from a no-op from outside, and both are the
    // inside writer's ground — the asymmetry `docs/work/how-it-works/how-a-run-ends.md`
    // names.
    console.error(
      `reconcile-run-ending: no request was placed on #${number} before run ${watchRunId} started; nothing to settle`,
    );
    return;
  }
  // The ask's own standing, read at this moment (#1067): a run took it, an ending answered
  // it, a request was placed after it, or the thread moved past it — each is a newer word
  // than this one, and the record this watch would write says "no further run is coming"
  // (#1048). It would be false, and it would fold the turn onto a person while a run is on
  // its way. `newest` is the one answer that leaves nothing standing after the request.
  const standingOfAsk = askStanding(standing.comments, standing.readers, ask.id);
  if (standingOfAsk !== "newest") {
    console.error(
      `reconcile-run-ending: ask ${ask.id} on #${number} reads ${standingOfAsk} on the thread; ` +
        `a settlement beside it would speak for a turn a later word owns, so nothing is settled`,
    );
    return;
  }

  // A node that closed has nobody to resume: the record's two ways forward address a
  // person about work that is over, which is the settlement #1049 takes off a closed
  // node. The labels still come off — the dead run's `atomaton/in-progress` is a lie
  // about a node nobody will work, and a closed node gets neither label (#352).
  if (standing.nodeClosed) {
    console.error(
      `reconcile-run-ending: #${number} is closed, so the handover run ${watchRunId} never took is not handed to a person; the labels come off`,
    );
    applyTurnLabels("with-person", repo, String(number));
    return;
  }

  if (ask.marker && args.agent === undefined) {
    // The machinery placed this one, and the dispatch that posted it started the runner
    // directly — a run of its own, whose title names its agent. An ENTRY run over the same
    // marker is the caller and not that run: the dispatched one may still be queued. So
    // the marker is settled only from the run it dispatched (#1037 is that run's own
    // completion, and its title carries the agent).
    console.error(
      `reconcile-run-ending: the request run ${watchRunId} failed beside on #${number} is the machinery's ` +
        `own marker (${ask.id}), and this is an entry run over it; the run dispatched for it owns the claim, ` +
        `so nothing is settled`,
    );
    return;
  }

  // The read before the write, over the same contract the inside writer uses: a claim on
  // the ask is a handover that completed, an ending answering it is a run that reported,
  // a record naming either id is the settlement that exists.
  const decision = wrapUpHandover({
    bodies: standing.comments.map((comment) => comment.body),
    readers: endingWalkReaders,
    ask: ask.id,
    run: watchRunId,
    // This script runs BECAUSE the watched run is over: the completion that fired it is
    // the fact, so the taker is finished and nothing here has to read the run again.
    taker: { read: true, finished: true },
  });
  if (!decision.write) {
    console.error(`reconcile-run-ending: no handover to settle on #${number} (${decision.why}); nothing to do`);
    return;
  }

  // The agent the recovery lines name — the title's when the run was the runner's own,
  // otherwise the thread's (the person's command, or the marker's) — and who to tell,
  // resolved the same way the inside writer resolves it.
  const agent = args.agent ?? (mostRecentAgentOn(repo, number) || "atomaton");
  const notify = notifyOn(repo, number);

  // The inside writer's own two functions: one wording for the one fact, so a person
  // reading the thread cannot tell which side of the run wrote it. `parkedParentOf`
  // adds the parent when it is parked on this node — the run that died is the one that
  // would have carried it to the close that park waits for (`parked-parent.ts`).
  const body = handoverRecordBody(
    decision.record,
    handoverFailureNotice(agent, runUrl, notify, parkedParentOf(repo, number)).join("\n"),
  );
  const posted = commentOnDetailed(repo, number, body);
  if (!posted.ok) {
    console.error(
      `::error::reconcile-run-ending: could not settle the failed handover on #${number}: ${posted.stderr || posted.stdout}`,
    );
    process.exitCode = 1;
    return;
  }
  console.error(`reconcile-run-ending: settled the handover run ${watchRunId} never took on #${number} (ask ${ask.id})`);

  // Unconditionally, and NOT through `releasesLabel`: that rule holds the label for a
  // run whose claim is still open, and a handover nobody took has no claim to hold it.
  // The predecessor's `handoff` ending is precisely the shape that leaves
  // `atomaton/in-progress` on a node nothing is working, and the record just posted is
  // the thread's own statement that the ball is a person's. A node that closed meanwhile
  // gets neither label, which `applyTurnLabels` reads for itself.
  applyTurnLabels("with-person", repo, String(number));
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      "display-title": { type: "string" },
      "run-id": { type: "string" },
      "run-url": { type: "string" },
      conclusion: { type: "string" },
      "started-at": { type: "string" },
    },
  });

  const repo = process.env.GITHUB_REPOSITORY ?? "";

  const title = parseRunTitle(values["display-title"]);
  if (title === undefined) {
    // A run this machinery did not title — the runner's own name before `run-name`
    // existed, or anything else. Silence, said in the log, is the whole action.
    console.error(`reconcile-run-ending: title "${values["display-title"] ?? ""}" names no node; nothing to do`);
    return;
  }

  const { agent: titledAgent, number } = title;
  const watchRunId = Number(values["run-id"]);
  if (!Number.isInteger(watchRunId) || watchRunId <= 0) {
    console.error(
      `reconcile-run-ending: the watched run's id is not readable ("${values["run-id"] ?? ""}"), ` +
        "so whether it took a turn cannot be compared against the thread; nothing to do",
    );
    return;
  }

  // The thread decides, so the thread must be readable — and it is read ONCE, now, by the
  // canonical read (#1066): the gates below and the handover judgment they lead to are one
  // answer about one thread, rather than a listing taken at the top of the script and
  // whatever a second read finds later (#1067: no decision on the path's own snapshot). A
  // failed read is the one thing this script refuses to guess past — "no ending" drawn
  // from an unreadable thread would post a notice beside a run that may have reported fine.
  const standing = threadStandingOn({ repo, number });
  if (!standing.readable) {
    console.error(
      `::error::reconcile-run-ending: could not read the thread on #${number}; the thread decides whether this run owes an ending, so the watch cannot`,
    );
    process.exitCode = 1;
    return;
  }

  // The gate, one rule for every watched run (#285): the thread says who took the
  // turn and who reported, both by run id. Claimed and unreported is the whole
  // notice; anything else is silence.
  const claimedAsk = turnClaimedBy(standing.comments, watchRunId, endingWalkReaders);
  if (claimedAsk === undefined) {
    // No claim: this run took no turn. That used to be silence whatever happened to
    // it — a run the thread cannot name owes the thread nothing — but a handover the
    // machinery placed and nobody took is exactly what a cancel, a timeout or a lost
    // runner leaves behind when it happens before the claim step (#848). The inside
    // writer cannot speak for that death (`failure()` is false for a cancelled job,
    // and a vanished runner reaches no step at all), so the outside one asks the
    // thread whether it owes a settlement.
    settleHandoverNeverTaken({
      repo,
      number,
      watchRunId,
      agent: titledAgent,
      runUrl: values["run-url"] ?? "",
      conclusion: values.conclusion,
      startedAt: values["started-at"],
      standing,
    });
    return;
  }
  if (endingLeftBy(standing.comments, watchRunId, endingWalkReaders)) {
    console.error(`reconcile-run-ending: run ${watchRunId} left its ending on #${number}; nothing to do`);
    return;
  }
  if (!askUnanswered(standing.comments, claimedAsk, endingWalkReaders)) {
    // The claim is open on this run's side, but the ask has an answer — a watch
    // that fired earlier, a notice that healed it while this one queued. Saying it
    // again would be the second notice #252's residue is about; silence is the
    // whole action.
    console.error(
      `reconcile-run-ending: the ask run ${watchRunId} claimed on #${number} is already answered; nothing to do`,
    );
    return;
  }

  // The shared handover judgment (#998), before the notice and before the labels —
  // the one gate every person-ward handover passes. The inner writer's shape: the
  // ending this notice is ABOUT to write does not exist yet, so its claim's ask is
  // its word — the comment id that must still be the thread's newest turn event,
  // and the ask/run pair the ending would carry (`answers=<claimed ask>
  // run=<this watch>`). `askUnanswered` above already refuses an answered ask,
  // which is one of this judgment's own stand-downs; the judgment is passed
  // through anyway, because one judgment for every handover is the rule (#998),
  // not two gates that happen to agree.
  const verdict = handbackStands({
    // The same standing the gates read: one read, so no word can land between the gates
    // that found this run's dead ask and the judgment that decides whether to speak for it.
    // The head's checks are not this path's question — nothing machinery-side stands
    // behind them here (#1020's parent decision: the check stand-down belongs to the
    // expiry whose wait stands behind them) — and the node's closure IS: a closed node has
    // nobody to resume, so the notice's recovery lines would address a person about work
    // that is over (#1049).
    standing,
    checksScope: "none",
    anchor: { newest: claimedAsk, ask: claimedAsk, run: watchRunId },
  });
  if (!verdict.stands) {
    console.error(`reconcile-run-ending: the missing-ending notice on #${number} stands down: ${verdict.why}`);
    // The record is off a closed node, but the label is not: `applyTurnLabels` strips a
    // closed node of both (#352), and the dead run's `atomaton/in-progress` is a lie about
    // a node nobody will work.
    if (standing.nodeClosed) applyTurnLabels("with-person", repo, String(number));
    return;
  }

  // The agent the notice names for its recovery lines: the title's for a runner
  // run; off the thread for an entry run — the person's command, or the marker the
  // machinery posted — and `atomaton` when the thread names nobody, whose command
  // is the one path that always resumes a node.
  const agent = titledAgent ?? (mostRecentAgentOn(repo, number) || "atomaton");

  // The ending the run owed. The notice IS that ending — it carries
  // `answers=<claimed ask> run=<this watch>` — so posting it both tells a person
  // and closes the ask, which is what keeps the notice a once-per-ask event.
  // Posted before the label work, because the comment — not the label — is what
  // the guard reads. The mention and the parent context are resolved here, at the
  // write, because both are read off a thread that may have moved since the gates.
  const body = missingEndingNotice(
    agent,
    values["run-url"] ?? "",
    { ask: claimedAsk, watchRunId },
    notifyOn(repo, number),
    parkedParentOf(repo, number),
  );
  const posted = commentOnDetailed(repo, number, body);
  if (!posted.ok) {
    console.error(`::error::reconcile-run-ending: could not post the notice on #${number}: ${posted.stderr || posted.stdout}`);
    process.exitCode = 1;
    return;
  }
  console.error(`reconcile-run-ending: posted the missing-ending notice on #${number}`);

  // The labels the dead run left, judged by the turn the thread had BEFORE it took
  // the ball — `thread` predates the notice above, so the notice's own ending
  // cannot answer here. The notice gave the node back to a person, so the labels
  // move to `with-person`: the in-progress guard comes off AND the
  // waiting-for-person label goes on (#223) — the crash is the third way a turn
  // reaches a person. Unless the node closed meanwhile, in which case
  // `applyTurnLabels` takes both off and puts neither on (#352): the #223 filter
  // of work stopped here is gone, because a closed node's thread tells that story
  // and the label on it read as a question nobody could answer. The `hasLabel`
  // early return is deliberately gone: a run that fell over before its labels were
  // applied still ends with a person waiting, and the waiting side is what that
  // node is missing. Best-effort: a warning, never a failed step, because the
  // thread is healed and the labels are a cache of an answer the thread now gives.
  if (!releasesLabel(lastEndingComment(standing.comments, endingWalkReaders), endingWalkReaders)) {
    console.error(`reconcile-run-ending: the labels stay on #${number}; the thread's last ending keeps the turn with an agent`);
    return;
  }
  applyTurnLabels("with-person", repo, String(number));
}

if (import.meta.main) main();
