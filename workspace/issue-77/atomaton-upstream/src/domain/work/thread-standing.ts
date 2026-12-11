/**
 * thread-standing.ts — the thread as it stands at the moment of the act (#1066).
 *
 * ## The question
 *
 * Every person-ward handover — an expiry, a run's own ending, a refusal's label move,
 * a stop's stranded ask — tells a person "this node's turn is yours now, and nothing is
 * running or queued". That sentence is true only of the thread as it reads at the
 * moment the handover writes, and the reads each path made on the way there are
 * seconds old by then: a snapshot taken at the top of the script, a read the caller
 * folded into its own shape, or the caller's word about what it had just written.
 *
 * So one entry reads what the judgment needs, when the judgment is asked, and folds it
 * once — `readThreadStanding`. The reads are injected (`ThreadStandingReads`) because
 * this layer is pure and the adapters own the wire, but the entry MAKES them, so a read
 * happens at the call and not at whatever moment the caller first looked.
 *
 * ## What it says
 *
 * "What the thread says now" is the shaping's own vocabulary (`thread.ts`), read once:
 *
 *   - `holder` — whose the ball is: an agent's, the machinery's, or a person's;
 *   - `openClaim` — the ask no ending has answered yet, and the run that took it;
 *   - `newestTurnEvent` — the newest comment that is a turn event, and which event;
 *   - `machineryHold` — the newest comment carrying the machinery's own hold;
 *   - `nodeClosed` — whether the node closed, read only where closure is the
 *     handover's stand-down (a path whose closed case is its own label bend, #352,
 *     asks nothing and reads `false`);
 *   - `checks` — the head's required checks, read only where a verdict flow stands
 *     behind the hand-off, and `undefined` when they could not be read.
 *
 * ## What a failed read is
 *
 * A fact, not an exception: `thread` answers `undefined`, the entry returns
 * `readable: false`, and the judgment stands down on it — nobody can tell whether the
 * handover is still the thread's newest word. The node's closure and the checks travel
 * beside it, because a failed thread read does not un-close a node.
 */
import {
  eventOf,
  shapedThread,
  type IdentifiedComment,
  type ThreadHolder,
  type TurnEvent,
  type TurnReaders,
} from "./thread.ts";

/**
 * What the judgment reads of one required check — `delivery`'s `StandingVerdict` is a
 * superset of it. A separate shape rather than an import, because the layering this
 * repository declares runs `work → work` only: `delivery` depends on `work`, so the
 * arrow cannot turn back here, and the rule below reads one field anyway.
 */
export interface CheckStanding {
  readonly standing: "pending" | "passing" | "failing" | "absent";
}

/**
 * How the canonical read gets its facts.
 *
 * The entry makes these reads when it is called, not when the caller happened to look
 * first: a caller that read at the top of its script and handed the snapshot over is
 * how a judgment came to answer about a thread that had already moved (#998's residue).
 */
export interface ThreadStandingReads {
  /**
   * The node's comments, oldest first, as `readRunWatchThread`'s entries — or
   * `undefined` when the read failed. A thread nobody can read is not a thread whose
   * newest word is the handover.
   */
  readonly thread: () => readonly IdentifiedComment[] | undefined;
  /** The vocabulary the thread is read through; `adapters/github/thread.ts` exports one. */
  readonly readers: TurnReaders;
  /**
   * Whether the node closed. Left out by a path whose closed case is its own label
   * bend: `applyTurnLabels` strips both labels off a closed target (#352), so standing
   * that path's handover down over closure would leave the guard on a node nobody will
   * ever work. An unreadable state is not a closed one.
   */
  readonly nodeClosed?: () => boolean;
  /**
   * The head's required checks, or `undefined` when they could not be read. Left out
   * by a path with nothing machinery-side standing behind them: a verdict flow owns no
   * hand-off there, so the reads would be ones the judgment cannot use.
   */
  readonly checks?: () => readonly CheckStanding[] | undefined;
}

/** The thread's own facts, from the one walk the shaping takes. */
export interface ThreadFacts {
  /** The comments that survive the guard's shaping, oldest first. */
  readonly comments: readonly IdentifiedComment[];
  /** The vocabulary the comments are read through. */
  readonly readers: TurnReaders;
  /** Whose the ball is, from the shaping's three answers. */
  readonly holder: ThreadHolder;
  /** The claim the walk leaves open: the unanswered ask and the run that holds it. */
  readonly openClaim?: { readonly ask: number; readonly run: number };
  /** The newest comment that is a turn event, and which event it is. */
  readonly newestTurnEvent?: { readonly id: number; readonly event: TurnEvent };
  /** The newest comment carrying the machinery's own hold, when one does. */
  readonly machineryHold?: number;
}

/**
 * The thread as it stands, read once at the moment the judgment is asked.
 *
 * A union rather than a flat shape with defaults: a thread nobody could read has no
 * holder, no newest word and no comments, and saying `person` there would be an answer
 * nothing measured. Every driver checks `readable` first, which is the judgment's rule 1.
 */
export type ThreadStanding =
  | ({
      readonly readable: true;
      /** Whether the node closed; `false` when it is open or closure was not asked. */
      readonly nodeClosed: boolean;
      /** The head's required checks; `undefined` when unread, not asked, or not read. */
      readonly checks: readonly CheckStanding[] | undefined;
    } & ThreadFacts)
  | {
      readonly readable: false;
      /** Read even when the thread could not be: a failed thread read does not un-close a node. */
      readonly nodeClosed: boolean;
      readonly checks: readonly CheckStanding[] | undefined;
    };

/**
 * The thread as it stands where the read succeeded — what a caller holds after it has
 * narrowed `readable`, and what a helper asked about one fact (a hold, a comment's
 * position) can be typed on.
 */
export type ReadableStanding = Extract<ThreadStanding, { readonly readable: true }>;

/**
 * The thread as it stands, with every read made now.
 *
 * The order is the reads' own: the thread first (it decides whether anything else can be
 * judged), then the node's closure, then the checks. A failed thread read is carried as
 * a fact rather than thrown, so a caller that needs the closure for a write of its own
 * still gets it.
 */
export function readThreadStanding(reads: ThreadStandingReads): ThreadStanding {
  const thread = reads.thread();
  const nodeClosed = readOrFalse(reads.nodeClosed);
  const checks = readOrUndefined(reads.checks);
  if (thread === undefined) return { readable: false, nodeClosed, checks };
  const shaped = shapedThread(thread, reads.readers);
  const hold = newestHold(shaped.comments, reads.readers);
  const newest = newestTurnEvent(shaped.comments, reads.readers);
  return {
    readable: true,
    comments: shaped.comments,
    readers: reads.readers,
    holder: shaped.holder,
    nodeClosed,
    checks,
    ...(shaped.openClaim !== undefined ? { openClaim: shaped.openClaim } : {}),
    ...(newest !== undefined ? { newestTurnEvent: newest } : {}),
    ...(hold !== undefined ? { machineryHold: hold } : {}),
  };
}

/** The newest comment that is a turn event, and which event it is — one backward walk. */
function newestTurnEvent(
  comments: readonly IdentifiedComment[],
  readers: TurnReaders,
): { readonly id: number; readonly event: TurnEvent } | undefined {
  for (let index = comments.length - 1; index >= 0; index -= 1) {
    const entry = comments[index]!;
    const event = eventOf(entry, readers);
    if (event !== undefined) return { id: entry.id, event };
  }
  return undefined;
}

/** The newest comment carrying the machinery's hold, quotations stepped over. */
function newestHold(comments: readonly IdentifiedComment[], readers: TurnReaders): number | undefined {
  for (let index = comments.length - 1; index >= 0; index -= 1) {
    const entry = comments[index]!;
    if (entry.quoted) continue;
    if (readers.isMachineryHold(entry.body)) return entry.id;
  }
  return undefined;
}

/** A read whose failure is the caller's declared default, not an exception. */
function readOrFalse(read: (() => boolean) | undefined): boolean {
  if (read === undefined) return false;
  try {
    return read();
  } catch {
    return false;
  }
}

/** A read whose failure is "could not be read", which the judgment treats as not concluded. */
function readOrUndefined(read: (() => readonly CheckStanding[] | undefined) | undefined): readonly CheckStanding[] | undefined {
  if (read === undefined) return undefined;
  try {
    return read();
  } catch {
    return undefined;
  }
}

/**
 * The shaped comments, or none when the thread could not be read.
 *
 * For a path that reads one body off the standing — an ending's own tag, a take-down
 * notice — without first narrowing `readable`: an unreadable thread has no comments, and
 * the judgment asked beside it stands down on that fact rather than on this answer.
 */
export function standingComments(standing: ThreadStanding): readonly IdentifiedComment[] {
  return standing.readable ? standing.comments : [];
}

/**
 * The machinery hold this caller itself armed, or `undefined` (#1046).
 *
 * A park's ending anchors on the hold its own tool wrote rather than on the ask: the
 * hold is newer than the ask by construction, and it did not move the turn — the
 * machinery is holding the node for the verdict a tool just dispatched, and the park's
 * sentence ("nothing runs here until that verdict speaks") is true of it.
 *
 * `standing.machineryHold` is the NEWEST hold on the thread, which is a different
 * question. A turn that resumed after this run — a person's stop ended the park, a newer
 * ask was claimed, that run armed a validation of its own — leaves ITS hold newest, and
 * a park that adopted it would be anchoring on a word it did not write. The judgment
 * would then find the thread's newest event to be "this run's own" hold and post
 * "nothing is running on this node" over a run that has just started.
 *
 * So a hold counts only while nothing between the ask this run claimed and it moved the
 * turn: no request, no ending, no claim but this run's own.
 */
export function ownHold(standing: ThreadStanding, ask: number, run: number): number | undefined {
  if (!standing.readable) return undefined;
  const hold = standing.machineryHold;
  if (hold === undefined) return undefined;
  const { comments, readers } = standing;
  const from = comments.findIndex((entry) => entry.id === ask);
  const to = comments.findIndex((entry) => entry.id === hold);
  if (from < 0 || to <= from) return undefined;
  for (const entry of comments.slice(from + 1, to)) {
    if (entry.quoted) continue;
    const claim = readers.claim(entry.body);
    if (claim !== undefined) {
      if (claim.run !== run) return undefined;
      continue;
    }
    // A request or an ending is another turn's word. A hold is not: it is the machinery
    // holding the node, which is the same state this caller is in — and a run that armed
    // one hold and then another still writes both under its own ask.
    if (eventOf(entry, readers) !== undefined && !readers.isMachineryHold(entry.body)) return undefined;
  }
  return hold;
}
