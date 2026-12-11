/**
 * thread.ts — read a node's thread and answer what it says about the turn.
 *
 * The I/O half of `domain/work/thread.ts`. That module folds a list of events into
 * an answer; this one reads the events out of GitHub — the node's own body and its
 * comments — and hands them over.
 *
 * ## Every reader sees the SHAPED thread
 *
 * The guard deletes a person's comment made while the ball is with an agent, and the
 * deletion is not instant. So every question here is asked of `shapedThread`'s output,
 * never of the raw comments: a comment on its way out must not be able to answer any of
 * them. That is one rule in one place, and it is why the functions below are thin —
 * each reads the thread, shapes it, and asks the domain one question.
 *
 * ## Why the body is read too
 *
 * A node is handed to an agent in three ways, and only two of them are comments: a
 * person's `/agent` comment, an agent's hand-off result comment, and a pull request
 * body naming a reviewer. The third is written by `create_pr` before any comment
 * exists, so a reader that looked only at comments would see a pull request with a
 * reviewer named and no agent working on it.
 *
 * The body is the node's OPENING statement, not a comment: it cannot race a run, so it
 * is never removed by the shaping, and it is the fallback when no comment asks for an
 * agent. See `latestRequest`.
 *
 * ## Why it lives here rather than in `entrypoints/`
 *
 * Two callers need it and they are in different trees: the guard
 * (`entrypoints/machinery/guard-comment-during-run.ts`) and the sub-agent dispatch
 * (`entrypoints/tools/lib/dispatch-sub-agent.ts`). A script may not import another
 * script's `ref`, and the machinery scripts are bundled one per file — so the shared
 * reader belongs beside the other modules that read a thread, not in either caller.
 */
import { gh, ghRead, mustSucceed, splitConcatenatedJson } from "./gh.ts";
import { AGENT_TAG, DISPATCH_TAG, ENDED_TAG, HANDOVER_TAG, HOLD_TAG, isQuotation, isResultComment, proseOnly, QUOTES_TAG, STOP_TAG, SUPERSEDE_TAG, TOOK_TAG, withoutTags } from "./tags.ts";
import { readRunStatus } from "./run-status.ts";
import { openUnderOf } from "./issue-links.ts";
import { addresseeName, addresseeOf, type Addressee, type AddresseeResolver } from "../../domain/work/addressee.ts";
import { lockVerdict } from "../../domain/work/stale-lock.ts";
import { parseCommentCommand } from "../../domain/work/comment-command.ts";
import { actorOfUserType } from "./actor.ts";
import { isMemberAssociation } from "../../domain/work/author-membership.ts";
import {
  askSuperseded,
  latestRequest,
  newestEventEntry,
  requestOutstanding,
  shapedThread,
  threadHold,
  wasLaunched,
  whoseTurn,
  type IdentifiedComment,
  type LatestRequest,
  type ResolvedRequest,
  type ShapedThread,
  type ThreadEntry,
  type ThreadHold,
  type ThreadHolder,
  type TurnEvent,
  type TurnHolder,
  type TurnReaders,
} from "../../domain/work/thread.ts";
import type { DatedComment, EndingWalkReaders, WatchComment } from "../../domain/work/run-report.ts";
import type { ClaimLock } from "../../domain/work/stale-lock.ts";

/**
 * The claim a body carries, or nothing when that body is an ending (#972).
 *
 * The machinery gives a claim and an ending to DIFFERENT comments: the claim step
 * writes a `took` tag and nothing else (`claim-turn.ts`), and every body that ends a
 * turn writes an `ended` tag and nothing else of the turn's (`turn-comment.ts`, the
 * result comment). No writer produces both, so a `took` tag under an ending is a
 * QUOTATION — an agent's report naming the marker it was just reading, or a person
 * explaining the format — and reading it as a claim opens one nothing will ever close:
 * the ending's `answers` name the real ask, the fake claim sits open, `holder` stays
 * the agent's, and the guard removes every person's comment from then on.
 *
 * PR #969 is the measured case: a result comment whose report quoted the `took` form
 * while describing a test fixture, beside the ending it legitimately wrote, left the
 * thread reading as an agent's for hours and had two of a person's commands taken down.
 *
 * The ending is read first and wins. Both walks that read a claim — `readers` below and
 * `endingWalkReaders` — go through here, so the shaping and the run watch cannot come
 * to different conclusions about the same body.
 */
function claimOf(body: string): { ask: number; run: number } | undefined {
  if (ENDED_TAG.readProse(body) !== undefined) return undefined;
  return TOOK_TAG.readProse(body);
}

/**
 * The readers, from the modules that own each format.
 *
 * `requestedAgent` is `parseCommentCommand` rather than a regex written here: a command
 * is a command wherever it is read, and the parser already accepts both the slash form
 * a person types and the dispatch marker the machinery writes.
 *
 * Every reader here reads a GitHub body or comment, so every one of them reads PROSE:
 * tags through `readProse`/`hasProse`, and the commands through `proseOnly` first — the
 * parser's dispatch-marker half is a tag, and a raw parse beside a prose-only
 * `isDispatchMarker` would make the same comment a dispatch to one reader and not the
 * other (#304). A command a person quoted inside a fence is documentation, not a
 * request; the machinery writes every command and tag in prose, so nothing it wrote is
 * lost.
 */
export const readers: TurnReaders = {
  // The ending is the tag that means "how this run ended". `handoff` and `waiting` are
  // the two that leave the ball somewhere other than a person; `stopped`/`limit`/`done`
  // all give the node back, and end the turn the same way. `refused` gives it back too
  // (#194): the hand-off a run promised was refused, so the promise is withdrawn and
  // the node is nobody's agent's. See `TurnReaders`.
  ending: (body) => {
    const ended = ENDED_TAG.readProse(body)?.verb;
    if (ended === "handoff") return "handed-off";
    if (ended === "waiting") return "waiting";
    if (ended === "stopped" || ended === "limit" || ended === "done" || ended === "refused") return "returned";
    return "";
  },
  requestedAgent: (body) => parseCommentCommand(proseOnly(body)).agent,
  isDispatchMarker: (body) => DISPATCH_TAG.hasProse(body),
  // The turn's identity (#285): the claim a took tag carries, the ask an ending
  // answers, and the agent an ending's result tag names. `answers=0` is an ending
  // that answers no comment — written outside a run, or by a run whose claim
  // backed off — and reads as undefined, which is the honest "answers nothing"
  // rather than a matchable id. A body-started run answers the marker it minted
  // (#636), so a real run's ending always names a real ask.
  claim: claimOf,
  answeredAsk: (body) => {
    const answers = ENDED_TAG.readProse(body)?.answers;
    return answers !== undefined && answers > 0 ? answers : undefined;
  },
  // The third record an ask's life leaves (#827): the take-down notice that closed it
  // because a newer claim replaced it. Prose-only, like every other tag read here, so
  // the removed command preserved inside the notice cannot be taken for a record.
  supersededAsk: (body) => SUPERSEDE_TAG.readProse(body)?.supersede,
  endingAgent: (body) => AGENT_TAG.readProse(body) ?? "",
  // A handover that never completed (#847). Not an ending — see `TurnReaders.wrappedUp`
  // — so it is asked here rather than folded into `ending`: the turn vocabulary stays
  // the turn's, and the fold gets its own event from this.
  wrappedUp: (body) => HANDOVER_TAG.readProse(body) !== undefined,
  // The machinery's own hold on the turn (#965): a validation is running on this node
  // and its verdict decides what happens next. Prose-only, like every read here, and
  // deliberately its own reader — see `TurnReaders.isMachineryHold` for why it is not
  // folded into the two questions a dispatch asks.
  isMachineryHold: (body) => HOLD_TAG.hasProse(body),
};

/**
 * The walk readers for counting endings over a whole thread — the turn's ending
 * reader, and the quotation skip beside it.
 *
 * The skip is load-bearing on its own: the guard's notice preserving a removed
 * comment carries that comment's text verbatim, so an `atomaton:ended` tag inside
 * it is the DELETED author's words, and a walk that read it would take the
 * quotation for the thread's own ending. `lastEnding` (work-tree.ts) applies the
 * same skip by hand; this is the shared form, so a walk written tomorrow reaches
 * for one definition instead of a third copy. See `run-report.ts`, which folds on
 * exactly these two readers.
 */
export const endingWalkReaders: EndingWalkReaders = {
  ending: readers.ending,
  quoted: isQuotation,
  // The turn's identity (#285): the claim and the ending record, read from the same
  // tags the shaping's readers read — one wire format, one parse, and the same
  // prose-only read (`readers`' comment). The claim goes through `claimOf` for the
  // same reason the shaping does: a `took` on a body that ends a turn is a quotation
  // the watch must not read as "this run took the turn" (#972).
  claim: claimOf,
  ended: (body) => ENDED_TAG.readProse(body),
  // The handover record (#847): a settlement as well as an ending's substitute, so the
  // walks that ask "has this run already said its piece" see the one inside writer and
  // the one outside writer as one fact.
  handover: (body) => HANDOVER_TAG.readProse(body),
};

/**
 * A comment as this needs it: an id to exclude by, a body to read, who wrote it, and
 * when.
 *
 * The shape `listComments` hands back, and the reason it reads whole comment objects
 * rather than a projected body list: the readers here need the id (to exclude a
 * comment), `user.type` (to tell a person from the machinery) and `created_at` (to
 * order an ask against an event outside the thread).
 */
export interface Comment {
  id: number;
  body?: string;
  /** When the comment was written, as GitHub reports it. Present on every comment the API returns. */
  created_at?: string;
  user?: { login?: string; type?: string };
  /**
   * Who this comment's author is to the repository: `OWNER`, `MEMBER`, `COLLABORATOR` for
   * somebody with write access, and the outside-contributor words otherwise.
   *
   * Present on every comment the REST API returns; read here because a caller deciding
   * whether a comment may start a run needs it (`domain/work/author-membership.ts`), and
   * a second read of one comment to get it would be a second answer.
   */
  author_association?: string;
}

/** A thread entry that also carries when it happened, for asks ordered against events outside the thread. */
interface DatedEntry extends ThreadEntry {
  /** The comment's GitHub id — the identity a request's claim names (#1230). */
  id: number;
  /** When the comment was written, or absent when the read did not have it. */
  at?: string;
}

/** Whether a comment was written by a person rather than the machinery. */
function isHumanComment(comment: Comment): boolean {
  return actorOfUserType(comment.user?.type) === "person";
}

/**
 * A comment as the shaping needs it, including whether it is a quotation.
 *
 * The ONE place `quoted` is read, and the one place a person's tags are dropped. A
 * quotation is the machinery's notice that preserves a removed person's comment
 * (`atomaton:quotes`, see `guard-comment-during-run.ts`), and the words inside it are
 * the removed author's -- so the readers must not take them for the machinery speaking,
 * which is the `quoted` the domain folds on. Read from the tag, and only on a NON-human
 * comment: a person writing the same tag in their own text is prose about the machinery,
 * and their commands stay theirs.
 *
 * A person's body is handed on with its tags removed (#972), for the reason the `quoted`
 * decision already gives: a tag is only a record where the machinery wrote it.
 */
function entryOf(comment: Comment): ThreadEntry & { at?: string } {
  const isHuman = isHumanComment(comment);
  const body = comment.body ?? "";
  return {
    // Every writer of a turn tag is the machinery, so a tag in a person's comment is a
    // quotation of the format — this repository's threads quote it constantly — and it
    // must not be read as the machinery speaking (#972). `withoutTags` steps over
    // fenced blocks, which is where a person's sample of the format usually is.
    body: isHuman ? withoutTags(body) : body,
    isHuman,
    // Read from the body as posted: a machinery comment's tags are its own, and a
    // person's comment is never one of these notices.
    quoted: !isHuman && QUOTES_TAG.has(body),
    authorIsMember: isMemberAssociation(comment.author_association),
    at: comment.created_at,
  };
}

/** What the run watch asks of a node's thread, from one read of it. */
export interface RunWatchThread {
  /** The comments oldest first, as `needsEnding` and `lastEndingComment` fold them. */
  dated: DatedComment[];
  /** The same comments as thread entries, carrying who wrote them and when. */
  entries: WatchComment[];
  /** The shaped thread's turn events, oldest first — `requestOutstanding`'s input. */
  events: TurnEvent[];
}

/**
 * Read a node's thread once and return every view the run watch asks from it.
 *
 * The watch asks three questions of the same listing — whether an ending is
 * missing (`needsEnding`, over the dated bodies), whether the thread is stuck at
 * an ask (`requestOutstanding`, over the shaped events), and whether the watched
 * run took the turn (`tookTurn`, over the shaped entries). Reading the thread once
 * per question would triple a watch's API calls and let the answers disagree as
 * the thread moves; one read returns all three views, shaped once.
 *
 * `listComments`, not a read of its own: past one page `gh --paginate` writes
 * back-to-back arrays, which a whole-output `JSON.parse` throws on, and the split of
 * those pages is one rule for the whole repository (see `listComments`). It is also
 * the retrying read — a watch that gave up on a transient failure would fail every
 * notice on a long thread. Throws when the read fails, like every other reader here:
 * a watch deciding whether to post must not read a failed read as "no ending".
 */
export function readRunWatchThread(repo: string, number: string | number): RunWatchThread {
  const listed = listComments(repo, number);
  const entries: WatchComment[] = listed.map((comment) => ({
    ...entryOf(comment),
    createdAt: comment.created_at ?? "",
    id: comment.id,
  }));
  return {
    dated: entries.map((entry) => ({ body: entry.body, createdAt: entry.createdAt })),
    entries,
    events: shapedThread(entries, readers).events,
  };
}

/**
 * Which of a list of comments survive the guard's shaping, by id.
 *
 * For a caller that has already fetched the comments and wants to drop the ones the
 * guard is removing — `fetch-events.ts`, which builds the model's context from a
 * comment list it read itself. It does not re-read the thread; it shapes what it has,
 * with the same rule every other reader uses.
 *
 * The comments must be oldest first, which is the order the API returns them in.
 */
export function keptCommentIds(comments: readonly Comment[]): Set<number> {
  const entries = comments.map((comment) => ({ id: comment.id, ...entryOf(comment) }));
  return new Set(shapedThread(entries, readers).comments.map((entry) => entry.id));
}

/**
 * A node's comments, oldest first, as one read.
 *
 * The ONE read of "every comment on this node". It was nine implementations with four
 * page strategies before: some parsed the whole stdout as one document (which throws
 * from the second page on), one split the pages by hand, one asked `--jq "[.[].body]"`
 * and lost the ids two callers need, and one read line-per-comment. Every question
 * about a thread starts from this list, so the page strategy — `--paginate` with the
 * retrying `ghRead`, pages flattened by `splitConcatenatedJson` — is decided here and
 * nowhere else.
 *
 * Whole comment objects rather than a projection: `entryOf` needs `user.type`,
 * `readRunWatchThread` needs `created_at`, `claim-turn` needs `id`, and a projection
 * that satisfies one reader is a read the others have to re-make. A caller that wants
 * only the bodies asks `commentBodies`.
 *
 * Throws when the read fails. The failure POLICY is the caller's and stays there —
 * `aggregation.ts` answers `undetermined`, `lastEnding` answers `readable: false`,
 * validation lets it crash — but a shared reader cannot choose between them.
 */
export function listComments(repo: string, number: string | number): Comment[] {
  const listed = ghRead("api", `repos/${repo}/issues/${number}/comments`, "--paginate");
  mustSucceed(listed, `read comments on #${number}`);
  // `--paginate` writes one JSON array per page back to back, so from the second page
  // on the stream is not one JSON document and `JSON.parse` throws on it — a node with
  // more than one page of comments read as an unreadable thread, and every reader here
  // answers an unreadable thread by standing down. Split the pages and flatten, the
  // way `ghPaginated` does; this read keeps `ghRead` rather than `ghPaginated` because
  // it is the retrying kind (see `splitConcatenatedJson` for the split of labour).
  const pages = splitConcatenatedJson(listed.stdout);
  const flat: Comment[] = [];
  for (const page of pages) {
    if (Array.isArray(page)) flat.push(...(page as Comment[]));
  }
  return flat;
}

/**
 * The same read, reduced to the bodies — for the readers that ask a question of the
 * text alone (`mostRecentAgent`, `lastEnding`, the aggregation marker, the CI-retry
 * count).
 *
 * Still throws on a failed read: dropping to `[]` here would be the `catch → 0` this
 * read exists to remove, one layer down where no caller could see it.
 */
export function commentBodies(repo: string, number: string | number): string[] {
  return listComments(repo, number).map((comment) => comment.body ?? "");
}

/**
 * A node's shaped comments, read from GitHub.
 *
 * The comments alone, without the body. `runInFlight` needs only these, and it is
 * called once per node in a tree walk — so reading the body too would double the
 * requests for an answer the body cannot change. The body is not a comment and cannot
 * move the turn; see `domain/work/thread.ts`.
 *
 * Throws when the read fails, for the same reason `readThread` does.
 */
function readComments(repo: string, number: string | number, excludeCommentId?: string | number): ShapedThread<DatedEntry> {
  const excluded = String(excludeCommentId ?? "").trim();
  const comments: DatedEntry[] = listComments(repo, number)
    .filter((comment) => String(comment.id) !== excluded)
    .map((comment) => ({ id: comment.id, ...entryOf(comment) }));

  return shapedThread(comments, readers);
}

/**
 * A node's body and its shaped comments, read from GitHub.
 *
 * The one read every question below starts from. `excludeCommentId` drops a comment
 * from the read — `requestOutstandingOn` uses it so a dispatch does not count its own
 * marker's request as the one it would be refusing.
 *
 * Throws when either read fails. Every caller is deciding whether to keep a comment out
 * of a race or whether to start a run, so an answer nobody could determine must not be
 * the one that lets work through.
 */
function readThread(repo: string, number: string | number, excludeCommentId?: string | number): { body: string; shaped: ShapedThread<DatedEntry> } {
  const issue = ghRead("api", `repos/${repo}/issues/${number}`, "--jq", ".body");
  mustSucceed(issue, `read #${number}`);

  return { body: issue.stdout ?? "", shaped: readComments(repo, number, excludeCommentId) };
}

/**
 * Whether the guard's shaping removes a comment — the question the guard itself asks.
 *
 * The rule is `shapedThread`'s, applied to the whole thread in order: a person's comment
 * is removed when the turn was NOT a person's WHEN IT ARRIVED — a claim open, or the
 * event rule naming a run working or coming (#965). The comment is judged at its own
 * position in that walk, not by removing it and asking whose turn the
 * rest leaves. Judged by exclusion, a `/agent` command posted seconds AFTER the comment
 * being judged moved the turn first, and an ordinary comment written on a person's turn
 * was deleted for racing a run that started after it was written (#206).
 *
 * When the comment is in the listing, the answer is whether the shaping keeps it — the
 * same walk `keptCommentIds` gives the context builder, so the guard and the run's own
 * context cannot disagree about a comment that is on the page.
 *
 * When it is NOT, GitHub's read has not caught up with the write: the comment being
 * judged is newer than everything the listing shows (read-after-write is not
 * guaranteed; `MarkerCheck` has the same fact from the dispatch side). Taking "absent"
 * as "kept" would open the very window this guard exists to close, so the fallback
 * judges it as the latest arrival — whose turn the whole listed thread leaves.
 *
 * COMMENTS ONLY, never the body. A pull request body naming a reviewer is a request the
 * validation dispatch is already handling, and counting it would delete a person's
 * comment on the strength of a request their comment was not racing.
 */
export interface WouldBeRemoved {
  removed: boolean;
  /**
   * Whether the hold this comment hit is a PARK — the newest turn event is a
   * `waiting` ending from a session-ending tool, so the node's agent is not running but is
   * parked on the agents working under it (#208). The guard's notice says so: "wait for the
   * subtree" reads differently from "a run is going right now", and the person who wrote
   * during a park needs the resume moment, not the run, named.
   *
   * False for the same `waiting` shape written by `post-result-comment` — the node is held
   * for a validation's checks, not for a subtree, and `awaitingChecks` is that one.
   */
  parked: boolean;
  /**
   * Whether the hold is a validation waiting on its checks (#937, #965).
   *
   * The same shape as a park and a different wait: nothing is running under the node, and
   * the verdict that ends the wait is a check's. Telling a person "the parent resumes when
   * the children finish" would name a resume that is not coming.
   */
  awaitingChecks: boolean;
  /**
   * Who holds the turn, so the notice can name it (#965).
   *
   * The guard's notice says whose ball the comment hit. `agent` and `machine` are
   * different waits — a run that has claimed the turn, and a run that has been asked for
   * and has not taken it up — and telling a person to wait for the second as though it
   * were the first is the message this field exists to correct.
   */
  holder: ThreadHolder;
  /**
   * The lock this answer rests on: which run took the turn, and whether a park holds it.
   *
   * Carried rather than folded away (#462) because "the ball is with an agent" and "an
   * agent is still there" are different facts, and this read has only ever answered the
   * first. The claim names the run; whether that run has FINISHED is a second read, and
   * the caller makes it — `stale-lock.ts` decides what the pair means. Handing the
   * identity over here rather than re-reading the thread there keeps one listing per
   * question.
   */
  lock: ThreadLock;
}

/**
 * The lock a node's thread holds — the claim, and whether a park is holding it.
 *
 * `claim.at` is the claim COMMENT's `created_at`, which is the marker's creation time when
 * the claim was appended to a dispatch marker (`claim-turn.ts`'s in-place path). That is
 * earlier than the claim itself, so a claim like that reads older than it is: only the
 * run-less fallback uses the time at all, and being early there means being conservative
 * about calling a lock dead, which is the safe direction. The same holds for `park.at`,
 * which is the `waiting` ending's own comment.
 */
export interface ThreadLock {
  /** The claim the walk leaves open, with when its comment was written. */
  claim?: ClaimLock;
  /**
   * The park holding the turn (#208), when the newest event is a `waiting` ending.
   *
   * Absent is the ordinary case: a live run's thread has an `asked` or nothing newest, and
   * a returned ending hands the turn to a person. Present with `at` unreadable is the one
   * shape a caller must not read as "parked a long time ago".
   *
   * `answers` is the ask the parked ending holds open: the claim can be gone (a person
   * taking it away by hand was, before this, the only way out of a stuck one) and the park
   * still names what an ending that finishes it has to answer.
   *
   * `awaitingChecks` says the wait is a VALIDATION's rather than an aggregation's (#937,
   * #965): the ending is the result comment `post-result-comment` writes for a turn that
   * ended holding the node for its merge's checks, told apart from a park by
   * `atomaton:changed` (`isResultComment`). The two waits have different lengths, so
   * `stale-lock.ts` gives this one a grace of its own.
   */
  park?: { readonly at: string; readonly answers: number; readonly awaitingChecks: boolean };
}

/**
 * The lock `shaped` leaves behind, read off the entries it was shaped from.
 *
 * The entries must be the ones handed to `shapedThread`, in order: the claim is matched
 * back to the entry that carries it so the time comes from the same read, and the newest
 * `waiting` ending is what says a park holds the turn. Walking backwards and skipping
 * quotations, the rule every walk in this file applies — a quotation carries the removed
 * author's tags verbatim.
 *
 * The claim is matched on ask AND run: a re-invoked parent claims the parked ask under its
 * own run id, so two claims on one ask exist during a park's collection and only the later
 * one is the lock.
 */
function lockOf<T extends DatedEntry>(entries: readonly T[], shaped: ShapedThread<T>): ThreadLock {
  const park = shaped.events[shaped.events.length - 1] === "waiting" ? newestWaiting(entries) : undefined;
  const open = shaped.openClaim;
  const lock: ThreadLock = park === undefined ? {} : { park };
  if (open === undefined) return lock;
  const at = newestWith(entries, (body) => {
    const claim = readers.claim(body);
    return claim !== undefined && claim.ask === open.ask && claim.run === open.run;
  });
  // An empty time means the two folds disagreed, which they cannot: both read the same
  // entries and skip the same quotations. Reported as an untimed claim rather than as no
  // claim, so a future divergence lands on "cannot tell how old" instead of on "nothing
  // holds this node".
  return { ...lock, claim: { ...open, at } };
}

/** When the newest entry matching `which` was written, or "" when nothing matches. */
function newestWith<T extends DatedEntry>(entries: readonly T[], which: (body: string) => boolean): string {
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index]!;
    if (entry.quoted) continue;
    if (which(entry.body)) return entry.at ?? "";
  }
  return "";
}

/** The newest `waiting` ending's time and the ask it holds open — a park's own record. */
function newestWaiting<T extends DatedEntry>(
  entries: readonly T[],
): { at: string; answers: number; awaitingChecks: boolean } | undefined {
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index]!;
    if (entry.quoted) continue;
    const ended = ENDED_TAG.readProse(entry.body);
    // `awaitingChecks` is read from the writer, not the word (#937, #965): the same
    // `waiting` verb is a park when a session-ending tool wrote it and a validation's
    // hold when `post-result-comment` wrote it, and only the latter carries
    // `atomaton:changed` beside the agent tag.
    if (ended?.verb === "waiting") return { at: entry.at ?? "", answers: ended.answers, awaitingChecks: isResultComment(entry.body) };
  }
  return undefined;
}

/**
 * The lock a node's thread holds, and whether a comment on it would be removed.
 *
 * Both fold the SAME listing once and answer from the walk already made; the lock's
 * own shape is `lockOf`'s.
 *
 * `commentWouldBeRemoved` throws when the thread cannot be read, like every other
 * reader here: a caller deciding whether to remove a person's comment must not read a
 * failed read as "keep everything".
 */
export function commentWouldBeRemoved(repo: string, number: string | number, commentId: string | number): WouldBeRemoved {
  const entries = listComments(repo, number).map((comment) => ({ id: comment.id, ...entryOf(comment) }));
  const shaped = shapedThread(entries, readers);
  const lock = lockOf(entries, shaped);
  const listed = entries.find((entry) => String(entry.id) === String(commentId));
  // The `waiting` ending's two shapes are two different waits (#965): a park on the agents
  // working under this node, and a validation holding the node for its checks. The notice
  // names the resume the person is actually waiting for, so they are answered separately.
  const awaitingChecks = lock.park?.awaitingChecks === true;
  const parked = lock.park !== undefined && !awaitingChecks;
  // The guard's rule is the holder, and the holder is the union (#965): the agent while a
  // claim is open, the machinery while a request of its own stands unclaimed, and a person
  // otherwise. Only `person` keeps the comment — every other holder is a turn its author
  // would race. Before #965 this was `holder === "agent" || whoseTurn`, where the shaping's
  // holder answered for the claim and the event rule for the rest; the shaping now answers
  // both, from the one walk, so there is nothing left for a second rule to disagree with.
  //
  // Read-after-write lag: the comment being judged is newer than the listing, so it has no
  // position of its own. Judge it as the latest arrival — whose turn the whole listed
  // thread leaves. The same rule as `keptCommentIds`, over the walk already made.
  if (listed === undefined)
    return { removed: shaped.holder !== "person", parked, awaitingChecks, holder: shaped.holder, lock };
  return { removed: !shaped.comments.includes(listed), parked, awaitingChecks, holder: shaped.holder, lock };
}

/**
 * The park a node's thread leaves standing, and the claim that took it back up — read by
 * POSITION, not by what happens to be newest.
 *
 * A park is the `waiting` ending a child-starting tool writes when it ends its run
 * (`turn.ts`), and it is collected by the aggregation that runs when the last child
 * closes. The SAME verb written by `post-result-comment` is a validation's hold on its
 * checks (`awaitingChecks`, #937/#965), and a node held for its checks is not waiting for
 * a child — the two are told apart by the writer, exactly as `commentWouldBeRemoved`
 * tells them apart.
 *
 * A park somebody RE-TOOK is not one either: a re-invoked parent claims the parked ask
 * without writing a turn event, so the `waiting` ending stays the newest EVENT while its
 * run works under it. And a claim is not an event, so the machinery's notices that
 * follow the claim are not events either: the take-down of a command the parent wrote
 * while parked (#1210) lands as the newest COMMENT, and "the newest comment is a claim"
 * reads that as no run at all. So the answer is a comparison of positions — is there a
 * claim written after the park's ending — which no later notice can move.
 *
 * Both halves come out of one comparison, so the two callers that ask it cannot answer
 * differently — and the one fact they DO read differently is carried here rather than
 * decided:
 *
 *   - `parked` — the newest event is a `waiting` ending and no claim was written after it.
 *   - `claimed` — a claim written after that ending: the claim that took the park up.
 *   - `awaitingChecks` — that ending is `post-result-comment`'s hold on its checks, not a
 *     park on children (#937, #965). `parkedOn` speaks about a subtree and excludes it; a
 *     person's `/stop` returns the turn from either wait, so `openClaimOn` counts it.
 */
interface ParkReading {
  parked: boolean;
  claimed: boolean;
  awaitingChecks: boolean;
}

function parkReading<T extends DatedEntry>(shaped: ShapedThread<T>): ParkReading {
  const neither: ParkReading = { parked: false, claimed: false, awaitingChecks: false };
  if (shaped.events[shaped.events.length - 1] !== "waiting") return neither;
  // The ending the newest event came from: `eventOf` folds the same verb, so the entry
  // that produced it is the newest one carrying it.
  const comments = shaped.comments;
  let ending = comments.length - 1;
  for (; ending >= 0; ending -= 1) {
    const entry = comments[ending]!;
    if (entry.quoted) continue;
    if (ENDED_TAG.readProse(entry.body)?.verb === "waiting") break;
  }
  const park = comments[ending];
  if (park === undefined) return neither;
  const awaitingChecks = isResultComment(park.body);
  for (let index = ending + 1; index < comments.length; index += 1) {
    const entry = comments[index]!;
    if (entry.quoted) continue;
    if (readers.claim(entry.body) !== undefined) return { parked: false, claimed: true, awaitingChecks };
  }
  return { parked: true, claimed: false, awaitingChecks };
}

/**
 * Whether this node's newest turn event is a park on the agents working under it, with
 * no run of its own on top of it.
 *
 * The question a child's death notice asks of its parent (`adapters/github/parked-
 * parent.ts`), and it is about a SUBTREE: a validation's hold on its checks is the same
 * `waiting` verb and a different wait, so `awaitingChecks` is excluded here.
 *
 * What it must not say "yes" to either is the ordinary shape where the park's turn has
 * been RE-TAKEN: a re-invoked parent claims the parked ask without writing a turn event,
 * so the `waiting` ending stays newest while its run works. `parkReading` answers that by
 * position, so a notice the resumed run's own turn drew afterwards — a take-down, for one
 * — does not read the node as parked again.
 *
 * Throws when the thread cannot be read, like every other reader here. Its one caller
 * (`parked-parent.ts`) answers that by leaving its sentence out, which is the notice's
 * rule rather than this reader's: an addition to a dead run's notice may not be
 * invented about a parent nobody could read, and it may not be dropped as though the
 * read had said "no" either. Both leave the sentence unsaid; neither is this function
 * guessing.
 */
export function parkedOn(repo: string, number: string | number): boolean {
  const reading = parkReading(readComments(repo, number));
  return reading.parked && !reading.awaitingChecks;
}

/**
 * The claim a node's thread leaves open, when one is, and what kind of hold it is
 * (#208).
 *
 * The stop receipt reads this to end a park: a `waiting` ending holds the claim
 * open with no run left to answer it, and the person's `/stop` is what returns the
 * turn. Whether a stop MAY end it is `parkReading`'s answer — `parked` is the `waiting`
 * ending still standing, `claimed` the claim that took it back up — and both are read by
 * position, so neither depends on which comment happens to be newest (#1210).
 *
 * Both waits are ended here. A validation's hold on its checks and a park on a subtree
 * write the same ending and leave the same claim open with no run behind it, and the
 * person who stops a node means the turn, not one of the two words for why it is waiting
 * — which is why `awaitingChecks` is `parkedOn`'s distinction and not this one's.
 *
 * Throws when the thread cannot be read, like every other reader here: a caller
 * deciding whether to end a park must not read a failed read as "nothing to end".
 */
export function openClaimOn(
  repo: string,
  number: string | number,
): { ask: number; run: number; parked: boolean; claimed: boolean } | undefined {
  const shaped = readComments(repo, number);
  if (shaped.openClaim === undefined) return undefined;
  const { parked, claimed } = parkReading(shaped);
  return { ...shaped.openClaim, parked, claimed };
}

/**
 * What a stop aimed at an in-flight run on this node has to know before writing: whether
 * a run holds the turn, and whether a stop is already on the thread that this run would
 * see.
 *
 * ## Why the claim, and not `runInFlight`
 *
 * `runInFlight` answers "should you expect a run here", and for a merged pull request it
 * deliberately drops half the answer (#449): nothing can be started on one, so "a request
 * is the newest word" stops being evidence of anything. This asks the other question —
 * "is a run watching this thread right now" — and a merge says nothing about it. The run
 * that merges a pull request is the ordinary reviewer case: it holds the claim it wrote
 * at start and keeps watching until it ends. Asked through `runInFlight(..., { merged:
 * true })` that run answers "no run", which is exactly the run a merge-derived stop
 * exists to reach.
 *
 * So the answer is the open claim alone: an `atomaton:took` with no ending answering it.
 *
 * ## Why a stop older than the claim does not count
 *
 * The watcher honours only a stop written after the run began watching
 * (`watch-for-stop.ts` asks for every comment written since its own start, and the cutoff
 * is `created_at`), so a stop left by an earlier run on this node is invisible to this
 * one. Counting it would suppress the request and leave a run nobody can stop. The
 * comparison is positional — the listing arrives oldest first — so it needs no timestamps
 * and cannot disagree with the order the readers fold.
 *
 * A quotation is skipped: it carries the removed author's words, so a stop tag inside one
 * is not the machinery asking.
 *
 * Throws when the thread cannot be read, like every other reader here: a caller deciding
 * whether to post a stop must not read a failed read as "nobody is running".
 */
export function openClaimStopState(
  repo: string,
  number: string | number,
): { claimed: boolean; requested: boolean } {
  const entries = listComments(repo, number).map(entryOf);
  if (shapedThread(entries, readers).openClaim === undefined) return { claimed: false, requested: false };

  let claimAt = -1;
  let stopAt = -1;
  entries.forEach((entry, index) => {
    if (entry.quoted === true) return;
    if (readers.claim(entry.body) !== undefined) claimAt = index;
    if (STOP_TAG.hasProse(entry.body)) stopAt = index;
  });
  return { claimed: true, requested: stopAt > claimAt };
}

/**
 * Whether a run is in flight on a node, read from its thread.
 *
 * The `atomaton/in-progress` label is a cache of this answer, written late: the runner
 * sets it after the job starts and clears it when the job ends, so between a person's
 * command and the runner starting it is absent, and a run that died leaves it set. The
 * thread is the answer itself, written when the turn changes -- the same argument
 * `guard-comment-during-run.ts` makes for reading the thread rather than the label.
 *
 * Two facts answer it, and either is enough (#285): an open claim — `atomaton:took`,
 * a run saying it took the turn and has not answered yet — or the event rule's "a
 * request or a hand-off is the newest word". The second is what keeps a request
 * nobody has claimed yet counting as in flight: a run is coming (the dispatch went
 * out, the runner is starting), and a stop should reach it and a resume should not
 * start a second one. The guard's answer reaches the same two facts through one field
 * since #965 (`ShapedThread.holder`, which is a run's whenever either clause says so),
 * so its rule and this one cannot drift apart; the two clauses are spelled out here
 * because the `merged` narrowing below drops one of them, and it drops exactly the
 * event rule's.
 *
 * Throws when the thread cannot be read. A caller deciding whether to stop or resume
 * work must not read a failed read as "nothing is running".
 *
 * ## A merged pull request cannot have a run coming (#449)
 *
 * `merged` says the node is a pull request that landed. Nothing can be started on one —
 * a merge is final, and a hand-off aimed at it is refused — so the event rule's "a
 * request or a hand-off is the newest word" stops being evidence of anything there: it
 * is a promise nobody can keep. And one was made, systematically: a merged pull request
 * re-invokes the issue it delivers, and until #449 that dispatch was written onto the
 * pull request as `ended=handoff`. Every such pull request has read as "a run is working
 * or coming" ever since, which is what made a close report stopping runs that did not
 * exist (#443).
 *
 * The claim still answers, and only the claim: `atomaton:took` is written by a run that
 * has actually started, so the run that performs the merge — the ordinary reviewer case,
 * which merges its own pull request and then reports — is still in flight while it
 * finishes, and a stop still reaches it. What is dropped is exactly the "coming" half,
 * which is the half a merged pull request cannot have.
 *
 * Deliberately NOT `closed`. An issue closed by the run working it is still holding that
 * run (closing is how a run finishes), and a pull request closed unmerged can in
 * principle be reopened and dispatched. Only the merge is final enough to say "no run
 * will ever start here" — and only the merge is what #449's bad data is made of.
 */
export function runInFlight(
  repo: string,
  number: string | number,
  options: {
    /**
     * The node is a merged pull request. Default false: a caller that does not know the
     * node's outcome keeps the wider answer, which is the safe direction for a stop.
     */
    merged?: boolean;
  } = {},
): boolean {
  const shaped = readComments(repo, number);
  if (options.merged === true) return shaped.holder === "agent";
  return shaped.holder === "agent" || whoseTurn(shaped.events) === "agent";
}

/**
 * Whether an agent was ever dispatched onto a node, read from its thread.
 *
 * The `atomaton/launched` label used to answer this, and it was written before the
 * dispatch was attempted -- so a refused dispatch left it saying "launched" while
 * nothing had been. The dispatch marker is written by `dispatchRunner` only when it is
 * about to start a run, so the thread is the accurate record. See `wasLaunched`.
 *
 * Throws when the thread cannot be read, like every other reader here: a caller
 * deciding whether a sub-issue has been started must not read a failed read as "no".
 */
export function wasLaunchedOn(repo: string, number: string | number): boolean {
  return wasLaunched(readComments(repo, number).comments, readers);
}

/**
 * Whether a request for an agent is outstanding on a node, read from its comments.
 *
 * The node's BODY is deliberately not read, unlike `latestRequestOn`. A pull
 * request body naming a reviewer is the request the validation dispatch exists to
 * fulfil, so counting it would refuse the one dispatch that should happen. What this
 * answers is "has somebody asked, in the thread, and nobody taken it up" — and a body
 * is not a comment.
 *
 * Read from the SHAPED thread, so a comment the guard is removing cannot be the request
 * this refuses a dispatch over: it is on its way out, and the guard's own notice tells
 * its author it will not be acted on.
 */
export function requestOutstandingOn(repo: string, number: string | number, excludeCommentId?: string | number): boolean {
  return requestOutstanding(readThread(repo, number, excludeCommentId).shaped.events);
}

/** What a dispatch learns from one read of the thread after posting its marker. */
export interface MarkerCheck {
  /**
   * Whether the marker this dispatch just posted is visible in the thread yet.
   *
   * GitHub does not guarantee read-after-write: a comment can be missing from the
   * listing for a moment after it is created. This is the freshness probe -- if the
   * dispatch's OWN write is visible, the read has caught up at least that far, and a
   * write that happened before it is very likely visible too.
   */
  markerVisible: boolean;
  /** Whether a request for an agent was outstanding BEFORE that marker. */
  outstanding: boolean;
}

/**
 * Read the thread once and answer both questions a dispatch has after posting its marker.
 *
 * One read, not two, because the two answers come from the same listing: whether the
 * marker is visible, and whether a request preceded it. Asking them separately would
 * double the API calls for a dispatch, and the API has a rate limit.
 *
 * The marker is excluded from the outstanding check -- it is this dispatch's own
 * request, and counting it would refuse the very dispatch that posted it. That is the
 * same exclusion `requestOutstandingOn` takes as an argument, folded in here so the
 * caller gets both answers from one call.
 *
 * Throws when the read fails, like every other reader here.
 */
export function checkDispatchMarker(
  repo: string,
  number: string | number,
  markerId: string | number,
): MarkerCheck {
  const comments = listComments(repo, number);

  const marker = String(markerId);
  const markerVisible = comments.some((comment) => String(comment.id) === marker);
  const entries: ThreadEntry[] = comments
    .filter((comment) => String(comment.id) !== marker)
    .map(entryOf);

  return { markerVisible, outstanding: requestOutstanding(shapedThread(entries, readers).events) };
}

/** What an answers-request dispatch learns from one read of the thread. */
export interface AskStateRead {
  /**
   * Whether the comment the caller named as its freshness probe is in the listing yet,
   * or `undefined` when it named none. The same instrument the dispatch marker is for
   * `MarkerCheck`: while the caller's own recent write is not visible, the read has not
   * caught up, and an answer judged on it is an answer about an older thread.
   */
  probeVisible: boolean | undefined;
  /**
   * The thread's shaped comments, each with its GitHub id — `askSuperseded`'s input.
   *
   * Shaped like every other read, so a comment the guard is removing cannot be the
   * answer's basis: it is on its way out, and a claim or an ask read off it would be
   * read off a comment that no longer exists.
   */
  comments: AskComment[];
}

/**
 * A comment as the ask reads need it: an id to match records by, a body to read, and when
 * it was written.
 *
 * The time is here because one ask question is the clock's — how long an unclaimed ask has
 * stood (#985) — and it is the `created_at` of the comment itself, which is the write that
 * started the wait.
 */
export interface AskComment extends IdentifiedComment {
  /** When the comment was written, as GitHub's `created_at`; "" when the read had none. */
  readonly createdAt: string;
}

/**
 * Read a node's thread once for an answers-request dispatch to judge (#285).
 *
 * The dispatch quotes the ask it fulfils, and the judgement — is that ask still
 * waiting for what this dispatch delivers — is `domain/work/thread.ts`'s
 * `askSuperseded`, over what this returns. The probe is the caller's just-written
 * comment, when it has one (`reload_environment`'s handoff comment): until the
 * listing shows it, the read may predate the write the answer rests on, and judging
 * then would judge the thread as it stood before the caller spoke. Throws when the
 * read fails, like every other reader here: a dispatch that cannot read the thread
 * must not read that as "the ask is still waiting".
 */
export function readAskState(
  repo: string,
  number: string | number,
  probeId?: string | number,
): AskStateRead {
  const comments = listComments(repo, number);
  const probe = probeId === undefined ? undefined : String(probeId);
  const entries: AskComment[] = comments.map((comment) => ({
    id: comment.id,
    createdAt: comment.created_at ?? "",
    ...entryOf(comment),
  }));
  return {
    probeVisible: probe === undefined ? undefined : comments.some((comment) => String(comment.id) === probe),
    comments: shapedThread(entries, readers).comments,
  };
}

/** Whether the ask an answers-request dispatch quotes has been answered or superseded. */
export function isAskSuperseded(
  repo: string,
  number: string | number,
  args: { askId: number; agent: string; verdictPassed?: boolean; probeId?: string | number },
): { superseded: ReturnType<typeof askSuperseded>; probeVisible: boolean | undefined } {
  const read = readAskState(repo, number, args.probeId);
  return {
    superseded: askSuperseded(read.comments, readers, args.askId, args.agent, args.verdictPassed),
    probeVisible: read.probeVisible,
  };
}

/**
 * The two answers the validation routing asks of one thread.
 *
 * The body is read for both, because a pull request's body IS a request — the
 * `/<agent>` line `create_pr` writes. It is the oldest entry, so a person's later
 * comment wins over it, which is the point: the body is what the node was opened
 * asking for, and a comment is what somebody is asking for now.
 */
export interface ThreadRequest {
  /**
   * The thread's newest request — the agent it names, a dispatch marker included, with
   * the body's own `/<agent>` line as the fallback — and what carries it (#1230). This
   * is the routing default: who works next when nothing has answered the request yet,
   * and which ask the run that starts for it claims. Absent when the thread names
   * nobody the roster can resolve, which is the same answer as naming nobody.
   */
  newestRequest?: ResolvedRequest;
  /**
   * Where the ball sits when the verdict lands — `threadHold`, from the same walk.
   * This is what decides whether the verdict's dispatch may start at all: a call
   * waiting for it (`free`, or the park that promised the machinery would collect)
   * may be fulfilled; a run in flight, a chain already started, or a turn handed to
   * a person starts nothing.
   */
  hold: ThreadHold;
}

/** What one read of a node's thread says about the request it carries and the turn's hold. */
export interface ThreadRequestRead {
  /** The newest request, unresolved: a name as the thread carries it, and the ask behind it. */
  newest?: LatestRequest;
  /** The turn's hold, from the same walk — see `ThreadRequest.hold`. */
  hold: ThreadHold;
}

/**
 * Read a node's thread once and answer what request it carries and where the ball sits.
 *
 * The unresolved half of `latestRequestOn`, for a caller that has no roster to route
 * by: the dispatch that verifies the request it is about to fulfil compares the name
 * the thread still carries with the one it was told to start, and a name it cannot
 * find in the roster is exactly the fact it needs to see rather than skip.
 *
 * Throws when the read fails, like every other reader here.
 */
export function readThreadRequest(repo: string, number: string | number): ThreadRequestRead {
  return requestRead(repo, number, readers);
}

/** One read, one walk: the two answers `latestRequestOn` and `readThreadRequest` return. */
function requestRead(repo: string, number: string | number, forAgent: TurnReaders): ThreadRequestRead {
  const { body, shaped } = readThread(repo, number);
  return { newest: latestRequest(body, shaped.comments, forAgent), hold: holdHealed(repo, number, shaped) };
}

/**
 * Read a node's thread once and answer both request questions the routing asks of it.
 *
 * One read, not two, because both answers come from the same listing — the same
 * argument `checkDispatchMarker` makes, and for the same reason: the API has a rate
 * limit, and a validation runs on every push to every agent pull request.
 *
 * `resolve` is the roster, and it filters the name each answer routes by: a name with
 * no definition is skipped rather than returned, so a typo falls back to the next
 * request instead of dispatching nobody. What comes back is the destination itself, so
 * the caller's routing has no name left to check. The claim of the request that WON
 * that filtering comes back with it: the ask a run started for this request must
 * claim is the comment that actually named the agent being started (#1230).
 */
export function latestRequestOn(
  repo: string,
  number: string | number,
  resolve: AddresseeResolver,
): ThreadRequest {
  // A name with no definition cannot be dispatched, so each answer routes by the
  // nearest name that can.
  const known = (name: string): string => {
    const agent = addresseeOf(resolve(name));
    return agent === undefined ? "" : addresseeName(agent);
  };
  // The standing request keeps the strict read: it is what a dispatch will act on, and
  // one name for it means the dispatch acts on what was actually asked.
  const read = requestRead(repo, number, {
    ...readers,
    requestedAgent: (text) => known(readers.requestedAgent(text)),
  });
  const newest = read.newest;
  const agent = newest === undefined ? undefined : addresseeOf(resolve(newest.agent));
  const request: ResolvedRequest | undefined =
    agent === undefined || newest === undefined ? undefined : { agent, claim: newest.claim };
  return { ...(request === undefined ? {} : { newestRequest: request }), hold: read.hold };
}

/**
 * The hold the thread reports, downgraded where the lock behind it is already dead.
 *
 * ## Why the thread's answer is not the last word
 *
 * `threadHold` reads "a run holds an open claim" off the thread, and that is the
 * truth about who TOOK the turn and nothing about who is still there. A run killed
 * by its job — cancelled, the runner lost, a timeout — leaves the claim standing,
 * and the claim then reads as "in flight" forever: the guard heals itself (it asks
 * the same run question, `lockAbandoned`) but a validation's verdict landed here and
 * refused to dispatch, so a person's next command went nowhere and nothing was ever
 * coming. The outside sweep that released exactly this state is gone; what replaced
 * it is the read healing itself, at the moment somebody asks.
 *
 * So a hold that would start nothing is judged by the lock it stands on — the ONE
 * judgement `domain/work/stale-lock.ts` makes, the same `lockVerdict` the guard
 * reads and the claim path (claim-turn's dead-claim exception) applies:
 *
 *   - `in-flight` asks about the claim's RUN: finished and unanswered is dead, and
 *     the hold becomes `free` — the dispatch a person's command was waiting for
 *     simply goes, and the run that starts claims the ask under the same exception.
 *   - `parked` asks the park's own rule: nothing left open under the node, the
 *     grace passed, no live claim re-taken — the aggregation the park waited for is
 *     not coming, and the standing request is free again.
 *
 * Every other answer keeps the thread's word: a live run, an unreadable run, a park
 * whose collection may still be on its way, work still open under the node. The
 * outside reads (run status, the links) happen only on this path — the common
 * `free` and `with-person` holds pay nothing. (The outside sweep that used to do
 * this job from a schedule is gone; the run watch's module comment records the
 * trade.)
 */
function holdHealed(
  repo: string,
  number: string | number,
  shaped: ShapedThread<DatedEntry>,
): ThreadHold {
  const hold = threadHold(shaped.events, shaped.openClaim);
  if (hold.kind !== "in-flight" && hold.kind !== "parked") return hold;

  // The lock facts from the SAME read — `lockOf` folds what `shapedThread` already
  // walked — plus the two outside reads the verdict needs. A claim without a run id
  // passes `{read:false}` and lands on the claim's own clock
  // (`CLAIM_WITHOUT_RUN_MINUTES`), the fallback the judgement states.
  const lock = lockOf(shaped.comments, shaped);
  const verdict = lockVerdict({
    claim: lock.claim,
    parked: lock.park !== undefined,
    parkedSince: lock.park?.at ?? "",
    awaitingChecks: lock.park?.awaitingChecks === true,
    openUnder: lock.park !== undefined ? openUnderOf(repo, number) : 0,
    run:
      lock.claim !== undefined && lock.claim.run > 0
        ? readRunStatus(repo, lock.claim.run)
        : { read: false, why: "the claim names no run" },
    nowMs: Date.now(),
  });
  // `undetermined` is not an answer, and the side that starts nothing stays.
  return verdict === "release" ? { kind: "free" } : hold;
}
