/**
 * handover.ts — the ask→claim handover: the machinery puts a request down, and only a
 * claim completes it.
 *
 * ## What a handover is
 *
 * The machinery hands a node's turn to a run by putting an ask on the thread — the
 * person's command it dispatches for, or the marker it posts itself. That ask is a ball
 * in somebody's hands, and the handover completes only when a run CLAIMS it
 * (`atomaton:took=<ask> run=<run>`, written by the runner at start). Until then the
 * MACHINERY holds it: a run may still arrive, and nothing has yet happened to the
 * request.
 *
 * "Nobody holds the ball" was meant to be impossible from the start, and it was held by
 * practice rather than by a name — each writer and each reader spelled out its own part
 * of it. The states are named here, one object, so the readers that must agree about
 * them have something to agree on:
 *
 *   - `unclaimed` — the machinery holds it. An ask is on the thread, no run has claimed
 *     it, and nothing has been given up. The ball is `machine`'s.
 *   - `claimed` — it completed: a run took the ask. The ball is `agent`'s until that
 *     run's ending answers it.
 *   - `wrapped-up` — it never completed. The run that was to take the ask is over and
 *     claimed nothing, and this is the record of that. The ball is `person`'s — back to
 *     whoever asked.
 *
 * `HandoverHolder` has no fourth value and `holderOf` is total over the three states, so
 * a settlement cannot say "nobody holds it". That is the invariant, put where it cannot
 * be forgotten instead of restated at each reader.
 *
 * ## The unclaimed window is the machinery's turn (#965)
 *
 * `unclaimed` used to reach the guard as a person's turn: a request of the machinery's
 * that no run had claimed was read as an ordinary person's window, and a comment there
 * was kept. #965 corrected that — a run has been asked for and has not started, so the
 * turn is the machinery's and a comment races it. `shapedThread.holder` carries that
 * answer and `guard-comment-during-run.ts` acts on it; `whoseTurn` still folds the
 * machinery into the agent for the questions that ask "is a run working or coming".
 *
 * ## Why a failed handover is not the turn's ending
 *
 * A claim that never happened leaves no turn to end. The record used to be written in
 * the turn's vocabulary anyway — `atomaton:ended=done` with no `answers` — which said a
 * turn had ended under a run that took none, and made two writers (the dying run from
 * inside, the run watch from outside) spell one fact two ways. The readers then agreed
 * by accident with a lie: `whoseTurn`, `requestOutstanding`, `shapedThread.holder` and
 * the label each read that ending as a turn somebody finished.
 *
 * So a handover that did not complete has its own record — `atomaton:handover=wrapped-up
 * ask=<n> run=<n>` — and the readers were taught what it means, one at a time:
 * `TurnReaders.wrappedUp` folds it into the thread's events, and the turn vocabulary
 * keeps meaning what it always meant, how a TURN ended. This is not one.
 *
 * ## Run facts decide, and an unreadable one decides nothing
 *
 * Whether a taker is gone is a fact about the RUN, and it arrives as `stale-lock.ts`'s
 * `RunStatusRead` — the same shape, for the same reason: `finished` rather than a status
 * word, with a thrown read as its own third answer. An unreadable run is not a finished
 * one, so the answer is `unreadable` and the writer stands down: a record beside a run
 * that may still claim the ask is a handover declared failed while somebody is picking
 * it up.
 *
 * The caller supplies the read, because it is the caller that knows how to make it. From
 * inside the dying run the fact is the job coming down (`report-pre-claim-failure.ts`
 * runs only after the claim step did not succeed, so this run will never claim); from
 * outside it is what GitHub says about the run (`adapters/github/run-status.ts`).
 *
 * ## What it deliberately leaves alone
 *
 * `thread.ts`'s `askStanding` still reads an ask whose handover failed as the newest
 * live request. Nothing took it, nothing answered it, and the person's request is still
 * theirs to reissue — the record moved the ball, not the ask.
 *
 * Pure: bodies and facts in, a settlement out. The wire formats are
 * `adapters/github/tags.ts`'s and reach here as `HandoverReaders`.
 */
import { recoveryLines } from "./comment-command.ts";
import { mentionPrefix } from "./mention.ts";
import { parkedParentLine, type ParentWait } from "./parked-parent.ts";
import type { RunStatusRead } from "./stale-lock.ts";

/** The three states a handover can stand in. There is no fourth, and none of them is "nobody". */
export type HandoverState = "unclaimed" | "claimed" | "wrapped-up";

/** Whose the ball is while a handover stands in a state. */
export type HandoverHolder = "machine" | "agent" | "person";

/**
 * How one ask's handover stands, as the thread reads it.
 *
 * `ask` and `run` are ids on purpose: every question about a handover is a comparison
 * against the thread, never a guess from prose or times.
 */
export interface HandoverSettlement {
  readonly state: HandoverState;
  /** The ask the machinery put down, or `0` when there was none it could name. */
  readonly ask: number;
  /**
   * The run that took the ask (`claimed`), or the run that never did (`wrapped-up`).
   * `0` for `unclaimed`, which names no run because none has come.
   */
  readonly run: number;
}

/**
 * The record of a handover that did not complete: the settlement in its `wrapped-up`
 * state, which is also exactly what the `atomaton:handover` tag carries.
 *
 * `ask` is `0` for a run that had no ask it could name — a run started by a new issue's
 * body mints one only at claim (#636), and this run never got there. A record with no
 * ask is the honest answer; inventing an id would name a comment that does not exist,
 * and every reader here compares ids.
 */
export type WrappedUpHandover = HandoverSettlement & { readonly state: "wrapped-up" };

/** Who holds the ball in a state. Total over the three, which is the invariant. */
export function holderOf(state: HandoverState): HandoverHolder {
  if (state === "claimed") return "agent";
  if (state === "wrapped-up") return "person";
  return "machine";
}

/** How a body is read for this module's questions. */
export interface HandoverReaders {
  /** The claim a body carries — `atomaton:took`, ask and run together. */
  readonly claim: (body: string) => { readonly ask: number; readonly run: number } | undefined;
  /** The ending a body carries — `atomaton:ended`, verb, answers and run together. */
  readonly ended: (
    body: string,
  ) => { readonly verb: string; readonly answers: number; readonly run: number } | undefined;
  /** The handover record a body carries — `atomaton:handover`. */
  readonly handover: (body: string) => WrappedUpHandover | undefined;
  /** Whether a body quotes somebody else's words — see `ThreadEntry.quoted`. */
  readonly quoted: (body: string) => boolean;
}

/**
 * How the handover of `ask` stands, from the thread as it reads now.
 *
 * Newest fact wins, which only matters when a thread carries a claim and a record for
 * one ask — a state no writer produces (`wrapUpHandover` refuses to record an ask a run
 * has claimed) and which is therefore read rather than resolved.
 *
 * `ask` of `0` names no handover on the thread: the machinery put no identifiable request
 * down, so there is nothing for a claim or a record to name. A record posted in that shape
 * is not this function's to read — `unclaimed` would say the machinery still holds a ball
 * the record says is a person's — and it is read by its run id instead: `handoverOfRun`.
 */
export function handoverOf(bodies: readonly string[], readers: HandoverReaders, ask: number): HandoverSettlement {
  if (ask <= 0) return { state: "unclaimed", ask: 0, run: 0 };
  let settled: HandoverSettlement = { state: "unclaimed", ask, run: 0 };
  for (const body of bodies) {
    if (readers.quoted(body)) continue;
    const claim = readers.claim(body);
    if (claim !== undefined && claim.ask === ask) {
      settled = { state: "claimed", ask, run: claim.run };
      continue;
    }
    const record = readers.handover(body);
    if (record !== undefined && record.ask === ask) {
      settled = { state: "wrapped-up", ask, run: record.run };
    }
  }
  return settled;
}

/**
 * A handover that never completed, read back by the run that recorded it — the read for
 * the run that could name no ask.
 *
 * A run started by a node's body mints its ask only at the claim it never wrote (#636), so
 * its record carries `ask=0` and the run id alone. `handoverOf` reads by ask and cannot see
 * that record: an ask of `0` names no handover there, and `unclaimed` — the machinery still
 * holding the ball — is the one answer that is wrong about a record saying the run is over.
 * The run id is the key the record does carry, and the one every writer already compares
 * when it asks "has this run said its piece" (`wrapUpHandover`, `endingLeftBy`).
 *
 * `undefined` when this run left no record. That is not a settlement: whether one is owed
 * is `wrapUpHandover`'s question, and a run that settled nothing is one it may still settle.
 */
export function handoverOfRun(
  bodies: readonly string[],
  readers: HandoverReaders,
  run: number,
): WrappedUpHandover | undefined {
  if (run <= 0) return undefined;
  let settled: WrappedUpHandover | undefined;
  for (const body of bodies) {
    if (readers.quoted(body)) continue;
    const record = readers.handover(body);
    if (record !== undefined && record.run === run) settled = record;
  }
  return settled;
}

/** Why a handover is not being wrapped up — the caller's log line, and its silence. */
export type WrapUpRefusal =
  /** The record is already on the thread, from either writer. One settlement, one post. */
  | "already-recorded"
  /** A run claimed the ask: the handover completed, and the ball is that run's. */
  | "taken"
  /** An ending answers the ask: a run took it and reported, so nothing is owed. */
  | "answered"
  /** The taker may still be working. The question is the run's, and it has not said so. */
  | "taker-still-live"
  /** The taker could not be read. Not an answer, so nothing is declared. */
  | "unreadable";

/** What a writer owes the thread for a handover that did not complete. */
export type WrapUp =
  | { readonly write: true; readonly record: WrappedUpHandover }
  | { readonly write: false; readonly why: WrapUpRefusal };

/**
 * Whether the thread owes a wrapped-up record for `run`'s failed handover of `ask`.
 *
 * This is the decision both writers ask — the dying run from inside, the run watch from
 * outside — so the two cannot disagree about when a settlement is written or post it
 * twice:
 *
 *   - a record already naming this ask, or this run, is the settlement that exists.
 *     A re-run keeps its `github.run_id`, so the run id is what silences a second post
 *     from the same failed run; the ask is what silences one aimed at the same handover.
 *   - a claim on the ask is a COMPLETED handover, whoever holds it. This is the race the
 *     claim path backs off in: an ask another run took is not a handover to declare
 *     failed, and disposing of it here would be the duplicate close this rule exists to
 *     prevent.
 *   - an ending answering the ask means a run took it and reported; the handover did not
 *     fail at all.
 *   - and only then, the run: over is a handover nobody can complete, still running is
 *     one that may yet be, and unreadable is one nobody may declare either way.
 *
 * The one thing it never answers is "nobody has the ball": `write: false` means the
 * thread's own records already say whose it is, and `write: true` hands it to a person.
 *
 * The read is the two domain folds, not a third walk of its own — `handoverOf` by the ask,
 * `handoverOfRun` by the run for the record that could name no ask — so a writer cannot
 * come to a different conclusion about a thread than the readers that will act on it.
 */
export function wrapUpHandover(args: {
  /** The thread's comment bodies, oldest first — the same list `turnEvents` folds. */
  readonly bodies: readonly string[];
  readonly readers: HandoverReaders;
  /** The ask the run was dispatched for, or `0` when it had no comment to name. */
  readonly ask: number;
  /** The run that was to claim it — the one that failed. */
  readonly run: number;
  /** What is known about that run: from inside the dying job, or what GitHub says. */
  readonly taker: RunStatusRead;
}): WrapUp {
  const { ask, run, readers } = args;
  const asked = ask > 0 ? handoverOf(args.bodies, readers, ask) : undefined;
  const recorded = asked?.state === "wrapped-up" || handoverOfRun(args.bodies, readers, run) !== undefined;
  const answered =
    ask > 0 && args.bodies.some((body) => !readers.quoted(body) && readers.ended(body)?.answers === ask);
  if (recorded) return { write: false, why: "already-recorded" };
  if (asked?.state === "claimed") return { write: false, why: "taken" };
  if (answered) return { write: false, why: "answered" };
  if (!args.taker.read) return { write: false, why: "unreadable" };
  if (!args.taker.finished) return { write: false, why: "taker-still-live" };
  return { write: true, record: { state: "wrapped-up", ask, run } };
}

/**
 * The words the record carries, above the tags.
 *
 * One text for both writers, because a person reading the thread should not have to
 * tell which side of the run wrote it: what they need is that no further run is coming,
 * that nothing was decided, and the two ways to resume. `agent` names the one those two
 * ways go through, so the notice is still actionable when the run died before the step
 * that resolves who to mention.
 *
 * It does not say which step failed: a step cannot read the name of the one before it
 * that exited non-zero, and a guessed one would be a fact a person acts on. The log,
 * which the notice links, names it.
 *
 * `parentWait` is the parent that is parked on this node, when there is one. The run
 * this notice reports is the one that would have carried the node to the close that
 * park waits for, so the person reading this is the only one who can either resume the
 * work or close it and let the parent go (`parked-parent.ts`). It is a sentence of the
 * notice and not a part of the record: the tags around it say whose the turn is, and
 * nothing here moves it.
 */
export function handoverFailureNotice(
  agent: string,
  runUrl: string,
  notify = "",
  parentWait?: ParentWait,
): string[] {
  const parent = parkedParentLine(parentWait);
  return [
    `${mentionPrefix(notify)}this run stopped before it took the turn — no further run is coming for it.`,
    "",
    "No agent ran for it, so it decided nothing and nothing of its own was committed or",
    "merged. Its log names what stopped it:",
    runUrl,
    ...(parent === undefined ? [] : ["", parent]),
    "",
    ...recoveryLines(agent),
  ];
}
