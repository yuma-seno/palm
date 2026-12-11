import { describe, expect, test } from "bun:test";
import {
  ASK_RUN_GRACE_MINUTES,
  AWAITING_CHECKS_GRACE_MINUTES,
  CLAIM_WITHOUT_RUN_MINUTES,
  PARK_COLLECTION_MINUTES,
  claimFreshness,
  lockVerdict,
  parkOverdue,
  type ClaimLock,
  type RunPresenceRead,
  type RunStatusRead,
  type StandingAsk,
} from "./stale-lock.ts";

/**
 * The one judgement the dispatch hold, the claim path and the guard share, asked of
 * strings and instants alone.
 *
 * All of them act on this answer — one writes an ending, one ignores a dead claim, one
 * stops deleting — so the cases here are the states the whole issue is about: a run that
 * finished and left its claim, a run still going, a park whose collection never came, and
 * every shape where the question cannot be answered. The unanswerable ones matter most: an
 * unreadable run must never come back as `stale`, because that is a live run's comments
 * deleted and a live run's node handed to a person mid-work.
 */

const NOW = Date.parse("2026-11-01T12:00:00Z");

/** A time `minutes` before NOW, as GitHub would print it. */
function ago(minutes: number): string {
  return new Date(NOW - minutes * 60_000).toISOString();
}

const UNREAD: RunStatusRead = { read: false, why: "HTTP 502" };
const LIVE: RunStatusRead = { read: true, finished: false };
const OVER: RunStatusRead = { read: true, finished: true };

function claim(run: number, at = ago(1)): ClaimLock {
  return { ask: 55, run, at };
}

describe("claimFreshness", () => {
  test("a run still going is fresh, whatever the clock says", () => {
    // Three days old, and still the answer: the run is what decides, not the age. A claim
    // whose run is queued behind a busy runner is not stale merely because it has waited.
    //
    // No status word reaches this. `finished` is the answer, so a word GitHub adds — or
    // one somebody spells `COMPLETED` — cannot arrive here as "over"; which word means
    // over is `adapters/github/run-status.ts`'s to translate, and `run-status.test.ts`
    // pins it.
    expect(claimFreshness(claim(7, ago(3 * 24 * 60)), LIVE, NOW)).toBe("fresh");
  });

  test("a finished run with its claim still standing is stale", () => {
    expect(claimFreshness(claim(7), OVER, NOW)).toBe("stale");
    // Ten seconds ago is as dead as ten days ago: no grace, because the run's own
    // completion is the evidence, not the passage of time.
    expect(claimFreshness(claim(7, ago(0.1)), OVER, NOW)).toBe("stale");
  });

  test("a run that could not be read is unknown, not fresh and not stale", () => {
    expect(claimFreshness(claim(7), UNREAD, NOW)).toBe("unknown");
  });

  test("a claim naming no run falls back to the timer, and only there", () => {
    const runless = (at: string): ClaimLock => ({ ask: 55, run: 0, at });
    // Under the fallback's bound: still trusted. The fallback exists for claims nothing can
    // be asked about, so it may only fire where a run could not still be alive.
    expect(claimFreshness(runless(ago(CLAIM_WITHOUT_RUN_MINUTES - 1)), UNREAD, NOW)).toBe("fresh");
    expect(claimFreshness(runless(ago(CLAIM_WITHOUT_RUN_MINUTES)), UNREAD, NOW)).toBe("stale");
    // And the run read is not consulted at all: it was never made.
    expect(claimFreshness(runless(ago(CLAIM_WITHOUT_RUN_MINUTES + 600)), LIVE, NOW)).toBe("stale");
  });

  test("a claim whose time cannot be read is unknown, never stale", () => {
    for (const at of ["", "yesterday", "2026-13-45T99:99:99Z"]) {
      expect(claimFreshness({ ask: 55, run: 0, at }, UNREAD, NOW), at).toBe("unknown");
    }
  });
});

describe("parkOverdue", () => {
  test("a park is overdue only after the grace the aggregation is given", () => {
    expect(parkOverdue(ago(PARK_COLLECTION_MINUTES - 1), NOW)).toBe(false);
    expect(parkOverdue(ago(PARK_COLLECTION_MINUTES), NOW)).toBe(true);
    // Unreadable is not overdue: the park may be a second old, and releasing it early
    // writes "nothing was decided" beside a parent that then decides something.
    expect(parkOverdue("", NOW)).toBe(false);
  });
});

describe("lockVerdict, an unparked node", () => {
  const verdictOf = (c: ClaimLock | undefined, run: RunStatusRead): string =>
    lockVerdict({ claim: c, parked: false, parkedSince: "", openUnder: 0, run, nowMs: NOW });

  test("a finished run with its claim standing is released", () => {
    expect(verdictOf(claim(7), OVER)).toBe("release");
  });

  test("a live run holds, and so does a claim nobody could ask about", () => {
    expect(verdictOf(claim(7), LIVE)).toBe("hold");
    expect(verdictOf(claim(7), UNREAD)).toBe("undetermined");
  });

  test("no claim holds — nothing claims the turn, so there is no lock to release", () => {
    // Both readings are the same edge: with nothing claiming the turn, `shapedThread`
    // already says the ball is with a person, so there is no lock to break.
    expect(verdictOf(undefined, UNREAD)).toBe("hold");
    expect(verdictOf(undefined, OVER)).toBe("hold");
  });
});

describe("lockVerdict, a parked node", () => {
  const verdictOf = (args: {
    claim?: ClaimLock;
    openUnder: number | undefined;
    parkedSince?: string;
    run?: RunStatusRead;
  }): string =>
    lockVerdict({
      claim: args.claim,
      parked: true,
      parkedSince: args.parkedSince ?? ago(PARK_COLLECTION_MINUTES + 1),
      openUnder: args.openUnder,
      run: args.run ?? OVER,
      nowMs: NOW,
    });

  test("a park with anything still open holds, however overdue", () => {
    // "Anything" is sub-issues AND pull requests: `create_pr` parks on the pull request it
    // opened, and a leaf issue has no sub-issues at all — see the adapter's `openUnderOf`.
    expect(verdictOf({ claim: claim(7), openUnder: 2, parkedSince: ago(60 * 24) })).toBe("hold");
    expect(verdictOf({ claim: claim(7), openUnder: 1, parkedSince: ago(60 * 24) })).toBe("hold");
  });

  test("a park inside its grace holds — the aggregation is still coming", () => {
    expect(verdictOf({ claim: claim(7), openUnder: 0, parkedSince: ago(PARK_COLLECTION_MINUTES - 1) })).toBe("hold");
  });

  test("an overdue park with nothing open is released", () => {
    expect(verdictOf({ claim: claim(7), openUnder: 0 })).toBe("release");
    // Including the case with no claim: a person took the claim away by hand to get out of
    // a stuck lock, and the park is what is left holding the node.
    expect(verdictOf({ openUnder: 0 })).toBe("release");
  });

  test("a park on a pull request is held by the pull request, not released as a leaf", () => {
    // `create_pr` parks on the pull request it opened, and a leaf issue has no sub-issues.
    // `openUnder` counts both, so one open PR is what keeps this from reading "nothing is
    // open" while a reviewer is working — the adapter that computes it folds the two lists
    // together, and this pins the judgement's side of that.
    expect(verdictOf({ claim: claim(7), openUnder: 1, parkedSince: ago(60 * 24) })).toBe("hold");
  });

  test("children that could not be read are undetermined, never \"nothing is open\"", () => {
    // The whole arm rests on there being nothing left under the node. `issueLinks` reports
    // a failed read as `unavailable`, and folding that into `0` would release a parent
    // whose work is still going.
    expect(verdictOf({ claim: claim(7), openUnder: undefined })).toBe("undetermined");
    expect(verdictOf({ openUnder: undefined })).toBe("undetermined");
  });

  test("a parked ask a run has claimed since is held by that run", () => {
    // The resume that collects a park claims the parked ask with its OWN run id. A claim
    // made after the park is therefore a live collection, and releasing it would post
    // "nothing was decided" over a parent that is deciding something.
    expect(verdictOf({ claim: claim(9, ago(0.5)), openUnder: 0, run: LIVE })).toBe("hold");
    // And once that run is over too, the park is stale again — by the same rule.
    expect(verdictOf({ claim: claim(9, ago(0.5)), openUnder: 0, run: OVER })).toBe("release");
    // An unanswerable run on an overdue park is undetermined, like everywhere else.
    expect(verdictOf({ claim: claim(9), openUnder: 0, run: UNREAD })).toBe("undetermined");
  });
});

describe("a validation's hold is given its own grace (#937, #965)", () => {
  const awaiting = (sinceMinutes: number): string =>
    lockVerdict({
      claim: claim(7),
      parked: true,
      parkedSince: ago(sinceMinutes),
      awaitingChecks: true,
      openUnder: 0,
      run: OVER,
      nowMs: NOW,
    });

  test("the grace covers the validation's own wait, not the aggregation's", () => {
    // Forty minutes in: past PARK_COLLECTION_MINUTES, and still inside the validation's
    // 2400s CI wait under a 45-minute job. Releasing here lets a person's comment through
    // a turn a verdict is about to act on, which is the interruption the guard exists to
    // close — measured live on PR #964.
    expect(awaiting(PARK_COLLECTION_MINUTES + 10)).toBe("hold");
    expect(awaiting(AWAITING_CHECKS_GRACE_MINUTES - 1)).toBe("hold");
  });

  test("past it, a validation that really died recovers", () => {
    // Nothing else releases a hold whose job was killed before it could conclude, so the
    // grace is also the recovery: past it the comment is kept and reaches the thread.
    expect(awaiting(AWAITING_CHECKS_GRACE_MINUTES)).toBe("release");
  });

  test("a park keeps the shorter grace: the same shape, a different wait", () => {
    // The two are one lock and two waits, and the flag is the only difference.
    const park = lockVerdict({
      claim: claim(7),
      parked: true,
      parkedSince: ago(PARK_COLLECTION_MINUTES + 10),
      openUnder: 0,
      run: OVER,
      nowMs: NOW,
    });
    expect(park).toBe("release");
  });
});

describe("the verdict the guard reads, `lockVerdict === 'release'`", () => {
  // `lockAbandoned` in adapters/github/node-lock.ts IS this comparison by name — the
  // guard keeps a person's comment exactly when the verdict below says release. The
  // park cases here are the guard's too, since the outside sweep that used to be the
  // only park releaser is gone and the read is where a missed park recovers. The
  // detailed park matrix lives in the describes above; these pin the shapes the guard
  // acts on.
  const unparked = (c: ClaimLock | undefined, run: RunStatusRead): string =>
    lockVerdict({ claim: c, parked: false, parkedSince: "", openUnder: 0, run, nowMs: NOW });
  const parked = (args: { claim?: ClaimLock; openUnder: number; run?: RunStatusRead }): string =>
    lockVerdict({
      claim: args.claim,
      parked: true,
      parkedSince: ago(PARK_COLLECTION_MINUTES + 1),
      openUnder: args.openUnder,
      run: args.run ?? OVER,
      nowMs: NOW,
    });

  test("a finished run's standing claim is released, so the guard keeps the comment", () => {
    expect(unparked(claim(7), OVER)).toBe("release");
  });

  test("a live run's claim is held, and so is one nobody could ask about", () => {
    // The guard's whole safety margin: the two answers it must never delete on.
    expect(unparked(claim(7), LIVE)).toBe("hold");
    expect(unparked(claim(7), UNREAD)).toBe("undetermined");
  });

  test("a park past its grace with nothing open under it is released", () => {
    // No aggregation is coming, so keeping the person's comment is the safe side: it
    // reaches a node whose turn nothing holds.
    expect(parked({ claim: claim(7, ago(PARK_COLLECTION_MINUTES + 1)), openUnder: 0 })).toBe("release");
    expect(parked({ openUnder: 0 })).toBe("release");
  });
});

/**
 * The third lock (#985): a request the machinery put down that no run has taken up.
 *
 * There is no claim to ask a run about, so the evidence is the thread's own records plus
 * one outside read — is a run for this node queued or running. Every case below is one of
 * those facts, and the ones that matter most are the two that must never release: a run
 * that exists and a read that failed. #984's node was stuck for over an hour because
 * nothing could say "no run is coming", and every reader acted on the thread's word.
 */
describe("the machinery's standing ask (#985)", () => {
  const NO_RUN: RunPresenceRead = { read: true, live: false };
  const RUN_QUEUED: RunPresenceRead = { read: true, live: true };
  const PRESENCE_UNREAD: RunPresenceRead = { read: false, why: "HTTP 403: Resource not accessible" };

  const standing = (over: Partial<StandingAsk> = {}): StandingAsk => ({
    ask: 60,
    agent: "engineer",
    human: false,
    at: ago(ASK_RUN_GRACE_MINUTES + 1),
    claimed: false,
    answered: false,
    settled: false,
    run: NO_RUN,
    ...over,
  });

  const verdictOf = (ask: StandingAsk | undefined): string =>
    lockVerdict({ claim: undefined, parked: false, parkedSince: "", openUnder: 0, run: UNREAD, standing: ask, nowMs: NOW });

  test("an ask nothing took, nothing closed, and no run is coming for is released", () => {
    // The incident's shape: a hand-off's result comment, no claim on it, no ending
    // answering it, no run for the node — and the guard removing every comment a person
    // wrote for over an hour.
    expect(verdictOf(standing())).toBe("release");
  });

  test("a run for the node holds it, however old the ask is", () => {
    // Queued or running is the answer, and the clock does not get to overrule it: a run
    // waiting behind the node's own earlier run has not failed at anything yet.
    expect(verdictOf(standing({ run: RUN_QUEUED, at: ago(3 * 24 * 60) }))).toBe("hold");
  });

  test("inside the dispatch window, an ask with no run yet is not called dead", () => {
    // What a just-dispatched ask looks like: the comment is there, and the Actions run
    // index has not caught up. Reading this as dead is a live run's node handed away.
    expect(verdictOf(standing({ at: ago(0), run: NO_RUN }))).toBe("hold");
    expect(verdictOf(standing({ at: ago(ASK_RUN_GRACE_MINUTES - 1) }))).toBe("hold");
    // And past it, the same facts are the death: the grace is the whole difference.
    expect(verdictOf(standing({ at: ago(ASK_RUN_GRACE_MINUTES) }))).toBe("release");
  });

  test("something that took the ask, or closed it, is not a stranded ask", () => {
    // Each is a record naming the ask's id, and each means the machinery's ball is not
    // where this question looks: a claim's own judgement decides, an answer already gave
    // the node back (a refused dispatch writes one), a settlement says the run that was
    // to take it is over.
    expect(verdictOf(standing({ claimed: true }))).toBe("hold");
    expect(verdictOf(standing({ answered: true }))).toBe("hold");
    expect(verdictOf(standing({ settled: true }))).toBe("hold");
  });

  test("a run listing that could not be read is undetermined, never released", () => {
    // An unreadable answer is not "no run": `unknown` is not `stale`, the same rule the
    // claim path holds, and the readers act on neither.
    expect(verdictOf(standing({ run: PRESENCE_UNREAD }))).toBe("undetermined");
  });

  test("an ask whose time cannot be read is undetermined", () => {
    // It may be a second old. The direction of every unreadable fact in this file.
    expect(verdictOf(standing({ at: "" }))).toBe("undetermined");
    expect(verdictOf(standing({ at: "yesterday" }))).toBe("undetermined");
  });

  test("with no ask read at all, the node is a person's and nothing is released", () => {
    // The answer every caller had before this existed, and the one a caller that did not
    // read the standing ask still gets: nothing claims the turn, so there is no lock.
    expect(verdictOf(undefined)).toBe("hold");
  });

  test("a claim and a park outrank the ask, which is not holding the node then", () => {
    // One decision, not three: with a claim open the claim's arms answer, and with a park
    // the park's do — the standing ask is only consulted where it is the whole story.
    const claimed = lockVerdict({
      claim: claim(7),
      parked: false,
      parkedSince: "",
      openUnder: 0,
      standing: standing(),
      run: OVER,
      nowMs: NOW,
    });
    expect(claimed).toBe("release");
    const parked = lockVerdict({
      claim: undefined,
      parked: true,
      parkedSince: ago(PARK_COLLECTION_MINUTES + 1),
      openUnder: 0,
      standing: standing(),
      run: OVER,
      nowMs: NOW,
    });
    expect(parked).toBe("release");
  });
});
