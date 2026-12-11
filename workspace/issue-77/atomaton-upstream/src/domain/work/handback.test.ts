/**
 * handback.test.ts — the one judgment every person-ward handover passes (#998).
 *
 * The expiry's own timeline is pinned in `expire-checks-wait.test.ts` through the
 * script; this file pins the judgment's rules at the fold, including the ones the
 * pre-#998 local rules could not make: a newer claim, read in each of the three
 * shapes a claim is written in. Each case states the thread in the order the listing
 * returns it, oldest first, and asserts the handover's fate — the same
 * event-order-and-stand-down shape the #961 timeline tests use.
 */
import { describe, expect, test } from "bun:test";
import { handbackStands, type ChecksScope, type HandbackState, type HandoverAnchor } from "./handback.ts";
import { readThreadStanding, type CheckStanding } from "./thread-standing.ts";
import type { IdentifiedComment, TurnReaders } from "./thread.ts";

/**
 * The readers, stubbed. The real ones live in `adapters/github/thread.ts`; what this
 * module owns is the fold over their answers, so the tests hand it the answers
 * directly — the same stub vocabulary `thread.test.ts` reads.
 */
const readers: TurnReaders = {
  ending: (body) => {
    if (body.startsWith("WAITING")) return "waiting";
    if (body.startsWith("HANDOFF")) return "handed-off";
    if (body.startsWith("RETURNED")) return "returned";
    return "";
  },
  // The parser behind the real reader accepts both the slash form a person types and
  // the dispatch marker the machinery writes, so the stub does too — a marker is a
  // request, which is what makes it an `asked` event.
  requestedAgent: (body) => {
    if (body.startsWith("/")) return body.slice(1).split(/\s/)[0]!;
    if (body.startsWith("DISPATCH")) return body.split(/\s/)[1] ?? "";
    return "";
  },
  isDispatchMarker: (body) => body.startsWith("DISPATCH"),
  claim: (body) => {
    const m = /^CLAIM (\d+) RUN (\d+)/m.exec(body);
    return m ? { ask: Number(m[1]), run: Number(m[2]) } : undefined;
  },
  answeredAsk: (body) => {
    const m = /ANSWERS (\d+)/.exec(body);
    return m ? Number(m[1]) : undefined;
  },
  supersededAsk: (body) => {
    const m = /SUPERSEDE (\d+)/.exec(body);
    return m ? Number(m[1]) : undefined;
  },
  endingAgent: (body) => /BY (\S+)/.exec(body)?.[1] ?? "",
  wrappedUp: (body) => body.startsWith("WRAPPED"),
  isMachineryHold: (body) => body.startsWith("HOLD"),
};

const entry = (id: number, body: string, isHuman = false): IdentifiedComment => ({ id, body, isHuman });

/** A verdict of one standing, for the concluded-checks rule — the one field it reads. */
const verdict = (standing: CheckStanding["standing"]): CheckStanding => ({ standing });

/**
 * The state a handover passes: the thread read at the judgment through the canonical
 * read, and the caller's own identity beside it.
 *
 * The tests build the standing through `readThreadStanding` rather than by hand, so each
 * case exercises the read and the judgment together — which is what the call sites do.
 * `thread: undefined` is the failed read; `nodeClosed` and `checks` are read only when
 * the case supplies them, the way a path declares them.
 */
const state = (over: {
  thread?: readonly IdentifiedComment[];
  nodeClosed?: boolean;
  checks?: readonly CheckStanding[];
  checksScope?: ChecksScope;
  anchor?: HandoverAnchor;
}): HandbackState => ({
  standing: readThreadStanding({
    thread: () => over.thread,
    readers,
    nodeClosed: () => over.nodeClosed ?? false,
    ...(over.checks !== undefined ? { checks: () => over.checks } : {}),
  }),
  checksScope: over.checksScope ?? "none",
  anchor: over.anchor ?? {},
});

describe("handbackStands", () => {
  test("a thread that could not be read stands the handover down", () => {
    const answer = handbackStands(state({ thread: undefined }));
    expect(answer.stands).toBe(false);
    expect(!answer.stands && answer.why).toContain("could not be read");
  });

  test("a closed node stands the handover down", () => {
    const answer = handbackStands(state({ thread: [entry(1, "WAITING ANSWERS 0")], nodeClosed: true }));
    expect(answer.stands).toBe(false);
    expect(!answer.stands && answer.why).toContain("closed");
  });

  describe("the checks rule, on the scope the caller declared", () => {
    // A standing thread, so the tests below reach (or pass) the checks rule rather
    // than the unreadable-thread one: the anchor word is the thread's newest event.
    const standing = {
      thread: [entry(1, "WAITING ANSWERS 0")],
      anchor: { newest: 1 },
    };
    const checks = (standing_: CheckStanding["standing"]) => [verdict(standing_)];

    test("a scope that owns the hand-off stands the handover down over a passing check", () => {
      for (const scope of ["passing", "concluded"] as const) {
        const answer = handbackStands(state({ ...standing, checks: checks("passing"), checksScope: scope }));
        expect(answer.stands, scope).toBe(false);
      }
    });

    /** The expiry's pinned scoping (#961): its own verdict wrote the failing mirror, so only green stands it down. */
    test("the passing scope leaves a failing check standing", () => {
      expect(handbackStands(state({ ...standing, checks: checks("failing"), checksScope: "passing" })).stands).toBe(true);
    });

    /** A run parking the turn on the checks: a failing conclusion also owns the hand-off. */
    test("the concluded scope stands down over a failing check too", () => {
      const answer = handbackStands(state({ ...standing, checks: checks("failing"), checksScope: "concluded" }));
      expect(answer.stands).toBe(false);
      expect(!answer.stands && answer.why).toContain("conclusion");
    });

    test("a scope of none, and an unreadable check list, leave the handover standing", () => {
      expect(handbackStands(state({ ...standing, checks: checks("passing"), checksScope: "none" })).stands).toBe(true);
      expect(handbackStands(state({ ...standing, checks: undefined, checksScope: "concluded" })).stands).toBe(true);
    });
  });

  describe("the anchor", () => {
    test("an anchor that names nothing stands down", () => {
      // There is no self-testimony to get past this any more (#1066): a path that was not
      // told its word's id reads it off the standing (see the expiry's `waitAnchor`)
      // instead of vouching for what it just wrote.
      const answer = handbackStands(state({ thread: [entry(1, "WAITING ANSWERS 0")], anchor: {} }));
      expect(answer.stands).toBe(false);
      expect(!answer.stands && answer.why).toContain("anchor");
    });

    test("an anchor named but absent from the listing stands — read lag, not movement", () => {
      const answer = handbackStands(state({
        thread: [entry(10, "WAITING ANSWERS 9")],
        anchor: { newest: 900 },
      }));
      expect(answer.stands).toBe(true);
    });
  });

  describe("the newest-event rule", () => {
    /**
     * An ALIEN dispatch (#998's newer dispatch): the run's ending does not exist yet, so
     * its claim's ask is the word that must still be the newest event, and a dispatch
     * marker newer than it — with no claim of this run on or after it — means a run is on
     * its way for the newer ask. The handover stands down rather than parking the turn
     * over it. The marker that started THIS run reads differently: see the hand-off case
     * below, where the run's own claim sits after the marker.
     */
    test("a newer dispatch after the run's ask stands the handover down", () => {
      const answer = handbackStands(state({
        thread: [entry(800, "/reviewer", true), entry(901, "DISPATCH reviewer")],
        anchor: { newest: 800, ask: 800, run: 42 },
      }));
      expect(answer.stands).toBe(false);
      expect(!answer.stands && answer.why).toContain("newer");
    });

    /**
     * A hand-off's real order (#1139): the ending that asks (A), the dispatch marker the
     * hand-off posts beside it (M), and the claim — a SECOND comment, naming the ending
     * as its ask. So the newest turn event is the marker that started the very run now
     * ending, and rule 6 read the run's own beginning as the thread moving: a failed
     * run's notice was never posted and its node wore `in-progress` for ten hours.
     */
    test("the dispatch marker that started the run is not the thread having moved", () => {
      const answer = handbackStands(state({
        thread: [
          entry(800, "HANDOFF ANSWERS 700 BY atomaton /engineer"),
          entry(901, "DISPATCH engineer"),
          entry(902, "CLAIM 800 RUN 42"),
        ],
        anchor: { newest: 800, ask: 800, run: 42 },
      }));
      expect(answer.stands).toBe(true);
    });

    /** The same start, with the claim written on the marker in place of a comment beside it. */
    test("a marker carrying this run's own claim is this run's start too", () => {
      const answer = handbackStands(state({
        thread: [entry(800, "HANDOFF ANSWERS 700 BY atomaton /engineer"), entry(901, "DISPATCH engineer\nCLAIM 800 RUN 42")],
        anchor: { newest: 800, ask: 800, run: 42 },
      }));
      expect(answer.stands).toBe(true);
    });

    /** Another run's claim on the marker: that marker started somebody else, so the thread moved. */
    test("a marker whose claim names another run is not this run's start", () => {
      const answer = handbackStands(state({
        thread: [entry(800, "/engineer", true), entry(901, "DISPATCH engineer\nCLAIM 800 RUN 99")],
        anchor: { newest: 800, ask: 800, run: 42 },
      }));
      expect(answer.stands).toBe(false);
    });

    /** This run's start, and then a newer dispatch: the newer run is on its way. */
    test("a second dispatch marker after this run's start stands the handover down", () => {
      const answer = handbackStands(state({
        thread: [
          entry(800, "/engineer", true),
          entry(901, "DISPATCH engineer"),
          entry(902, "CLAIM 800 RUN 42"),
          entry(950, "DISPATCH reviewer"),
        ],
        anchor: { newest: 800, ask: 800, run: 42 },
      }));
      expect(answer.stands).toBe(false);
      expect(!answer.stands && answer.why).toContain("newer");
    });

    /**
     * The anchor's own word is not a turn event at all, and nothing newer is on the
     * thread — which is `open_base_edit_pr`'s shape: its ask is a plain comment
     * (`withLLMContext("exclude", …)`, no machinery hold and no `/agent` line), so `eventOf`
     * never reads it as one. Asking "is the anchor the newest turn event" answered "no" on
     * a thread that had not moved, and the handover stood down saying it had.
     */
    test("an ask that is no turn event is not read as the thread having moved", () => {
      const answer = handbackStands(state({
        thread: [
          entry(600, "/engineer", true),
          entry(700, "Atomaton: opened this pull request from a branch. Running CI; the result routes what happens next."),
        ],
        anchor: { newest: 700, ask: 700 },
      }));
      expect(answer.stands).toBe(true);
    });

    /** And a turn event after the same ask is still movement. */
    test("a turn event after an ask that is no event stands the handover down", () => {
      const answer = handbackStands(state({
        thread: [
          entry(700, "Atomaton: opened this pull request from a branch. Running CI."),
          entry(800, "/reviewer", true),
        ],
        anchor: { newest: 700, ask: 700 },
      }));
      expect(answer.stands).toBe(false);
      expect(!answer.stands && answer.why).toContain("newer");
    });

    test("the anchor still being the newest event stands the handover", () => {
      expect(handbackStands(state({
        thread: [entry(800, "/reviewer", true), entry(901, "CLAIM 800 RUN 42")],
        anchor: { newest: 800, ask: 800, run: 42 },
      })).stands).toBe(true);
    });
  });

  describe("the newer-claim rule, in each shape a claim is written in", () => {
    /**
     * In place on the marker: a marker holds one took line, so a takeover is read off
     * the ask comment's body. The wait's ending is still the newest event — the claim
     * is not one — so only this reading can see the run that took the parked ask.
     */
    test("a marker claim naming another run stands the handover down", () => {
      const answer = handbackStands(state({
        thread: [
          entry(800, "DISPATCH atomaton\nCLAIM 800 RUN 99"),
          entry(900, "WAITING ANSWERS 800 BY r"),
        ],
        anchor: { newest: 900, ask: 800, run: 42 },
      }));
      expect(answer.stands).toBe(false);
      expect(!answer.stands && answer.why).toContain("newer claim");
    });

    /**
     * Beside a person's ask: the sweep's supersede record (#827) rides on a quotation,
     * and is read before the quotation skip — the newest event is still the anchor's
     * ending, and the record is what names the takeover.
     */
    test("a supersede record naming the ask stands the handover down", () => {
      const answer = handbackStands(state({
        thread: [
          entry(800, "/reviewer", true),
          entry(900, "WAITING ANSWERS 800 BY r"),
          entry(950, "SUPERSEDE 800"),
        ],
        anchor: { newest: 900, ask: 800, run: 42 },
      }));
      expect(answer.stands).toBe(false);
      expect(!answer.stands && answer.why).toContain("newer claim");
    });

    /**
     * A separate claim comment after the anchor's word: a claim is not an event, so
     * the newest-event rule cannot see it, and position is what orders it.
     */
    test("a claim comment after the anchor's word naming another run stands the handover down", () => {
      const answer = handbackStands(state({
        thread: [
          entry(800, "/engineer", true),
          entry(900, "WAITING ANSWERS 800 BY r"),
          entry(950, "CLAIM 750 RUN 99"),
        ],
        anchor: { newest: 900, ask: 800, run: 42 },
      }));
      expect(answer.stands).toBe(false);
      expect(!answer.stands && answer.why).toContain("newer claim");
    });

    /**
     * The run comparison is what keeps a handover from standing down on its own
     * identity: a separate claim on a person's ask is how a run records taking it, and
     * it sits after the ask by construction.
     */
    test("the anchor run's own claim after its ask does not stand the handover down", () => {
      const answer = handbackStands(state({
        thread: [entry(800, "/engineer", true), entry(901, "CLAIM 800 RUN 42")],
        anchor: { newest: 800, ask: 800, run: 42 },
      }));
      expect(answer.stands).toBe(true);
    });

    /** A takeover read through the anchor word only — no ask named, any newer claim stands down. */
    test("a claim after the anchor word stands the handover down when no run is named", () => {
      const answer = handbackStands(state({
        thread: [entry(900, "WAITING ANSWERS 800 BY r"), entry(950, "CLAIM 800 RUN 99")],
        anchor: { newest: 900 },
      }));
      expect(answer.stands).toBe(false);
    });
  });
});
