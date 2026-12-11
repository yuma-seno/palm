/**
 * handback.ts — the one judgment every person-ward handover passes before it writes
 * (#998).
 *
 * ## The rule
 *
 * A path that is about to move a node's turn to a person — an expiry notice for a wait
 * that never concluded, a run's own `waiting` or `stopped` ending, a refusal's label
 * move, a stop's stranded-ask exit — re-reads the current holder first. The handover
 * was decided on a read that is already seconds old by the time it writes, and the
 * state it hands over ("nothing is running and nothing is queued; the turn is yours")
 * is false the moment something newer took the turn. So the write stands down when the
 * thread as it stands NOW says any of:
 *
 *   - a newer CLAIM holds the turn — a run took up an ask after this handover's word;
 *   - a newer DISPATCH is on the thread — a marker or a person's command newer than
 *     this handover's word, which a run is on its way to claim;
 *   - the head's required CHECKS have their conclusion — the verdict that wrote them
 *     owns the hand-off, and a handover beside a concluded check answers a question
 *     that already has its answer;
 *   - the node is CLOSED — an issue closed, a pull request merged or dropped; a closed
 *     node is nobody's turn to take;
 *   - this handover's own word is no longer the thread's newest turn event — except the
 *     dispatch marker that started this very run (see "The marker that started this run").
 *
 * Any of those: post nothing, move no labels. A held node a later event can still
 * reach costs less than a node handed to a person over a state nobody could read.
 *
 * ## What the caller passes, and what it does not
 *
 * The read is the canonical one (#1066): `domain/work/thread-standing.ts`'s
 * `readThreadStanding` reads the node's thread, its closure and the head's checks at the
 * moment of this judgment, and folds them once. The caller passes that standing — not
 * the reads it made on the way here. A snapshot taken at the top of a script, a read
 * folded into the caller's own shape, and a caller's word about what it just wrote are
 * exactly the stale views this judgment exists to catch, so none of them is an input.
 *
 *   - `standing` — what the thread says now, as `readThreadStanding` answers it. Its
 *     `readable: false` is rule 1; its `nodeClosed`, `checks`, `comments`,
 *     `newestTurnEvent` and `readers` are the facts the rules below are asked of.
 *   - `checksScope` — what a conclusion on the head does to THIS handover: `"none"`
 *     when nothing machinery-side stands behind the checks (an expiry for a wait no
 *     validation ever ran for: CI concluded on its own, and the hand-back is the state
 *     #937 exists to produce), `"passing"` when only a green verdict's flow owns the
 *     hand-off (an expiry whose own verdict wrote the head's failing mirror: the
 *     failing mirror is the state that expiry follows up on, so only passing stands it
 *     down), `"concluded"` when a verdict's flow owns the hand-off whichever way it
 *     concluded (a run parking the turn on the checks, which are the wait itself).
 *   - `anchor` — how the caller names its own words on the thread; see below. The
 *     anchor is the caller's identity, not the thread's state: who is judging is the
 *     caller's, and what the thread says about that identity is the standing's.
 *
 * ## The anchor: how a handover names its own words
 *
 * The vocabulary is #285's: an ask comment id, a run id, and the comment a word was
 * written on. Every path knows some of the three, and each field it knows is a check
 * the judgment can make; a field left out skips its check rather than guessing.
 *
 *   - `newest` — the comment id that must still be the thread's newest turn event:
 *     an ending already on the thread (an expiry's parked `waiting` ending, a refusal
 *     record), or the ask a run claimed when the ending it is ABOUT to write does not
 *     exist yet (an inner writer posting its own ending — its claim's ask is its word,
 *     because the claim keeps the turn and nothing after it may have moved it). The
 *     dispatch marker that started the run is stepped over while the run's own claim
 *     ties it to this handover (see "The marker that started this run").
 *   - `ask` and `run` — the ask whose claim must still name this handover's run: the
 *     turn's identity, `atomaton:took=<ask> run=<run>`. A run that ended the turn is
 *     handing over the turn IT claimed, and the ask it claimed must still be its: a
 *     newer run that took the ask over — in place on the marker, or beside it with the
 *     sweep's supersede record (#827) — is the newer claim the rule stands down for.
 *     An inner writer passes its own #285 identity here (`post-result-comment.ts`'s
 *     `ask` and `run-id` arguments are exactly it); an expiry reads the pair off the
 *     anchor ending's own tag (`ended=... answers=<ask> run=<run>`).
 *
 * ## What a newer claim looks like, and why it takes three readings
 *
 * A claim is not a turn event — `shapedThread` folds claims into the holder, not into
 * the event list — so "a newer claim" cannot be read off the newest event, and it is
 * written three ways, each caught where it is visible:
 *
 *   - in place on the ask's marker, which holds ONE took line: the ask comment's body
 *     now names the run that holds the turn, and a run other than the anchor's is a
 *     takeover;
 *   - beside a person's ask, which keeps its own command and gains the sweep's
 *     supersede record (#827) naming the ask the newer claim replaced;
 *   - as a separate claim comment posted after this handover's word — a claim is not
 *     an event, so the newest-event rule cannot see it, and position is what orders
 *     it: any kept comment after the anchor word carrying a claim names a run that
 *     took the turn after this handover spoke.
 *
 * A claim by the anchor's OWN run is not a takeover — a separate claim on a person's
 * ask is how a run records taking it, and it sits after the ask by construction — so
 * the run comparison is what keeps a handover from standing down on its own identity.
 *
 * ## The marker that started this run
 *
 * A hand-off does not give the next agent the marker: `runner/loop.ts`'s dispatch step
 * passes the ENDING as the ask its successor claims (`ask = <ending id>`), and the
 * dispatcher posts a marker of its own besides. So a run started that way leaves three
 * words on the thread — the ending that asked (the ask it claims), that marker, and the
 * claim — and the MARKER, not the ask, is the newest turn event. Read as the thread
 * having moved, it stood the run's own ending down: a failed run's notice was never
 * posted, the label release stopped on the same judgment, and #1122 wore `in-progress`
 * for ten hours with nothing on the thread saying the run had died.
 *
 * A marker is not movement while the thread can tie it to this run, and the tie is the
 * run's own claim: it names this handover's ask and run, and it sits AFTER the marker, so
 * the marker was posted before this run took the turn it is now giving back. Nothing
 * between the anchor's word and the marker, and nothing after it but that claim, may be
 * another turn's word — a second marker, a request, an ending, a hold, or a claim naming
 * another ask or run all leave the handover standing down exactly as it did. That is the
 * asymmetry below applied to one more case: only a marker the thread ties to this run is
 * stepped over, never an absence and never a guess.
 *
 * ## Read lag, in the one direction the old behaviour went
 *
 * GitHub does not guarantee read-after-write: an anchor written seconds ago may be
 * absent from the listing this read got back. An anchor NAMED but not visible is the
 * read being behind, not the thread having moved, and the handover stands. An anchor
 * that is visible but is not the newest event, or an ask whose claim names another
 * run, is the thread having moved, and it stands down. The asymmetry is deliberate:
 * a seconds-wide window stands a handover down only on EVIDENCE the thread carries,
 * never on an absence this read could have caused.
 *
 * What the caller does with a stand-down is its own: an expiry posts nothing and
 * leaves the labels (or strips them, over a closed node); a writer skips its post; a
 * label move moves nothing. This module answers one question — does the handover
 * still stand — and the writes around it stay with the paths.
 */
import { eventOf, type IdentifiedComment, type TurnReaders } from "./thread.ts";
import type { ThreadStanding } from "./thread-standing.ts";

/** What a conclusion on the head's required checks does to the handover. */
export type ChecksScope =
  /** Nothing machinery-side stands behind the checks; a conclusion stands nothing down. */
  | "none"
  /** Only a green verdict's flow owns the hand-off; passing stands it down. */
  | "passing"
  /** A verdict's flow owns the hand-off whichever way it concluded. */
  | "concluded";

/**
 * How the caller names its own words on the thread. Every field known is a check the
 * judgment makes; a field left out skips its check rather than guessing — see the
 * module comment for which check each field buys.
 */
export interface HandoverAnchor {
  /** The comment id that must still be the thread's newest turn event. */
  readonly newest?: number;
  /** The ask whose claim must still name `run`. */
  readonly ask?: number;
  /** The run whose claim on `ask` makes this handover the outstanding one. */
  readonly run?: number;
}

/** Everything the judgment reads: the thread as it stands, and the caller's own identity. */
export interface HandbackState {
  /**
   * What the thread says now, read at the moment of this judgment through the canonical
   * read (`domain/work/thread-standing.ts`'s `readThreadStanding`). A snapshot the caller
   * took earlier is not one: the handover was decided on a read that is already seconds
   * old by the time it writes, and the state it hands over is false the moment something
   * newer took the turn.
   */
  readonly standing: ThreadStanding;
  /** What a conclusion on the head does to this handover. */
  readonly checksScope: ChecksScope;
  /** How this handover names its own words on the thread. */
  readonly anchor: HandoverAnchor;
}

/**
 * What the judgment says. `stands: true` is the handover proceeding — the caller
 * writes what it came to write. `stands: false` is the stand-down, with the `why` in
 * words a run's log can carry: post nothing, move no labels.
 */
export type Handback =
  | { readonly stands: true }
  | { readonly stands: false; readonly why: string };

/** The ask comment's claim names a run other than the handover's own. */
const NEWER_CLAIM = "a newer claim holds the turn";

/**
 * Whether the handover still stands, from the thread as it reads now (#998).
 *
 * The rules, in the order they are asked — each one a fact the thread carries, so a
 * caller cannot come to a different answer than the readers that act on it:
 *
 *   1. An unreadable thread stands down — the conservative answer when nobody can
 *      tell, the same rule `threadHold`'s `unreadable` arm holds.
 *   2. A closed node stands down — a closed node is nobody's turn to take.
 *   3. Concluded checks stand down, on the scope the caller declared — a verdict flow
 *      owns the hand-off over a check that has its answer.
 *   4. An anchor that names nothing stands down — nothing on the thread is identifiable
 *      as this handover's own word. There is no caller's word accepted in its place: the
 *      one handover that cannot name its own word (an expiry whose result comment was
 *      never posted, so no id exists anywhere) hands back on no identity by design, and
 *      `expire-checks-wait.ts`'s `waitAnchor` records what that leaves unchecked.
 *   5. An anchor named but absent from the listing stands — read lag, not movement.
 *   6. An anchor with a turn event after it stands down — a newer ask, dispatch,
 *      hand-off, return, or a newer turn's own ending. By position, so an ask that is
 *      not a turn event at all is not read as the thread having moved. The dispatch
 *      marker that started this handover's own run is not such an event: the run's claim
 *      after it is what ties it to this handover (`ownStartMarker`).
 *   7. A newer claim stands down, in each of the three shapes it is written in.
 */
export function handbackStands(state: HandbackState): Handback {
  const { standing, anchor } = state;
  if (!standing.readable) {
    return {
      stands: false,
      why: "the thread could not be read, so whether this handover is still the newest word could not be judged",
    };
  }
  if (standing.nodeClosed) {
    return { stands: false, why: "the node is closed, and a closed node is nobody's turn to hand to a person" };
  }
  if (state.checksScope !== "none" && standing.checks !== undefined && standing.checks.length > 0) {
    const owned = standing.checks.every((verdict) =>
      state.checksScope === "concluded"
        ? verdict.standing === "passing" || verdict.standing === "failing"
        : verdict.standing === "passing",
    );
    if (owned) {
      return {
        stands: false,
        why:
          state.checksScope === "passing"
            ? "the head's required checks have concluded passing, so the verdict that wrote them owns the hand-off"
            : "the head's required checks have their conclusion, and the verdict that wrote it owns the hand-off",
      };
    }
  }
  if (anchor.newest === undefined) {
    return {
      stands: false,
      why: "the handover names no anchor on the thread, so it cannot be identified as the thread's newest word",
    };
  }
  const { comments, readers } = standing;
  const anchorIndex = comments.findIndex((entry) => entry.id === anchor.newest);
  if (anchorIndex < 0) {
    // The anchor is named but not in the listing — the read is behind a write made
    // seconds ago, not the thread having moved.
    return { stands: true };
  }
  // Position, not identity: a turn event AFTER this handover's own word is the thread
  // having moved. Asking instead whether the anchor IS the newest turn event reads an ask
  // that is no event at all as movement — `open_base_edit_pr`'s ask is a plain comment
  // (`withLLMContext("exclude", …)`, no machinery hold, no `/agent` line), so `eventOf`
  // never sees it as one, and a thread with nothing newer stood the handover down while
  // saying it had. The decided words then went missing for a reason the thread does not
  // carry.
  const newest = standing.newestTurnEvent;
  const newestAt = newest === undefined ? -1 : comments.findIndex((entry) => entry.id === newest.id);
  // The dispatch marker that started this run is the run's own beginning, not the thread
  // having moved past it (#1139) — see `ownStartMarker`.
  const moved =
    newest !== undefined && newestAt > anchorIndex && ownStartMarker(comments, readers, anchor, anchorIndex) !== newest.id;
  if (moved) {
    return { stands: false, why: "the thread's newest turn event is newer than this handover's own word" };
  }
  if (anchor.ask !== undefined) {
    // In place on the marker: a marker holds one took line, so the ask comment's body
    // names whichever run holds the turn now.
    if (anchor.run !== undefined) {
      const askEntry = comments.find((entry) => entry.id === anchor.ask);
      if (askEntry !== undefined && !askEntry.quoted) {
        const claim = readers.claim(askEntry.body);
        if (claim !== undefined && claim.run !== anchor.run) return { stands: false, why: NEWER_CLAIM };
      }
    }
    // Beside a person's ask: the sweep's supersede record (#827) names the ask the
    // newer claim replaced. Read before any quotation skip, like `askStanding` — the
    // record rides on a body that is also a quotation.
    if (comments.some((entry) => readers.supersededAsk(entry.body) === anchor.ask)) {
      return { stands: false, why: NEWER_CLAIM };
    }
  }
  // A separate claim comment after the handover's word: a claim is not an event, so
  // the newest-event rule cannot see it, and position is what orders it.
  for (const entry of comments.slice(anchorIndex + 1)) {
    if (entry.quoted) continue;
    const claim = readers.claim(entry.body);
    if (claim !== undefined && claim.run !== anchor.run) return { stands: false, why: NEWER_CLAIM };
  }
  return { stands: true };
}

/**
 * The dispatch marker this handover's run started from, when the thread carries proof of
 * it (#1139). See "The marker that started this run" in the module comment.
 *
 * The proof is the run's own claim: it names `anchor.ask` and `anchor.run` and it sits
 * after the marker, so the marker was posted before this run took the turn it is now
 * giving back. Nothing before the marker but the anchor's own word, and nothing after it
 * but that claim, may be another turn's word — a second marker, a request, an ending, a
 * hold, or a claim naming another ask or run all answer `undefined`, which is rule 6
 * standing the handover down exactly as it did: a marker the thread cannot tie to this
 * run is a run on its way, and silence over it is the honest answer.
 */
function ownStartMarker(
  comments: readonly IdentifiedComment[],
  readers: TurnReaders,
  anchor: HandoverAnchor,
  from: number,
): number | undefined {
  // `0` is the sentinel `request-stop.ts` passes for an ask no run took up, and an ask
  // without a run names no identity at all — neither is a run whose start can be tied.
  if (anchor.ask === undefined || anchor.run === undefined || anchor.run <= 0) return undefined;
  let marker: number | undefined;
  let claimed = 0;
  for (let index = from + 1; index < comments.length; index += 1) {
    const entry = comments[index]!;
    if (entry.quoted) continue;
    const claim = readers.claim(entry.body);
    if (claim !== undefined && (claim.ask !== anchor.ask || claim.run !== anchor.run)) return undefined;
    // A hold is another turn's word, read the way `ownHold` reads one between the ask and
    // the hold it adopts: the machinery holding the node for a verdict it dispatched.
    if (readers.isMachineryHold(entry.body)) return undefined;
    if (eventOf(entry, readers) === undefined) {
      if (claim !== undefined && marker !== undefined) claimed += 1;
      continue;
    }
    // One marker, and the first event after the anchor's word: a second dispatch is a
    // newer run coming, and an ask or an ending is a turn that already moved.
    if (marker !== undefined || !readers.isDispatchMarker(entry.body)) return undefined;
    marker = entry.id;
    // A claim on the marker itself is the same evidence as one beside it.
    if (claim !== undefined) claimed += 1;
  }
  return marker !== undefined && claimed > 0 ? marker : undefined;
}
