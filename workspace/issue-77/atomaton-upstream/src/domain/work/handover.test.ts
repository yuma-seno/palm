import { describe, expect, test } from "bun:test";
import {
  handoverFailureNotice,
  handoverOf,
  handoverOfRun,
  holderOf,
  wrapUpHandover,
  type HandoverReaders,
  type HandoverState,
} from "./handover.ts";
import type { RunStatusRead } from "./stale-lock.ts";

/**
 * The readers, stubbed on the wire strings the tags really write. The fold this module
 * owns is over their answers; `adapters/github/tags.test.ts` pins the parse of the tags
 * themselves, and `adapters/github/thread.test.ts` pins the same thread read through the
 * real adapter.
 */
const readers: HandoverReaders = {
  claim: (body) => {
    const m = /atomaton:took=(\d+) run=(\d+)/.exec(body);
    return m ? { ask: Number(m[1]), run: Number(m[2]) } : undefined;
  },
  ended: (body) => {
    const m = /atomaton:ended=(\S+) answers=(\d+) run=(\d+)/.exec(body);
    return m ? { verb: m[1]!, answers: Number(m[2]), run: Number(m[3]) } : undefined;
  },
  handover: (body) => {
    const m = /atomaton:handover=wrapped-up ask=(\d+) run=(\d+)/.exec(body);
    return m ? { state: "wrapped-up" as const, ask: Number(m[1]), run: Number(m[2]) } : undefined;
  },
  quoted: (body) => body.includes("atomaton:quotes="),
};

const claim = (ask: number, run: number) => `<!-- atomaton:took=${ask} run=${run} -->`;
const ending = (verb: string, answers: number, run: number) => `<!-- atomaton:ended=${verb} answers=${answers} run=${run} -->`;
const record = (ask: number, run: number) => `<!-- atomaton:handover=wrapped-up ask=${ask} run=${run} -->`;

/** What the writer's own record reads back as, through the function that reads a thread. */
const readBack = (r: { ask: number; run: number }) => handoverOf([record(r.ask, r.run)], readers, r.ask);

/**
 * Three states, three holders, and no fourth answer.
 *
 * This is the invariant the issue is about, put where it cannot be forgotten: a
 * settlement always says whose the ball is, because `HandoverHolder` has no value
 * meaning "nobody" and every state maps to one of the three.
 */
describe("holderOf", () => {
  test("every state names a holder, and the holder is the state's own", () => {
    const expected: Record<HandoverState, string> = {
      unclaimed: "machine",
      claimed: "agent",
      "wrapped-up": "person",
    };
    for (const state of Object.keys(expected) as HandoverState[]) {
      expect(holderOf(state)).toBe(expected[state] as never);
    }
  });

  test("a handover nobody has taken is still somebody's — the machinery's", () => {
    expect(holderOf("unclaimed")).toBe("machine");
  });

  test("a handover that failed is the person's, not nobody's", () => {
    expect(holderOf("wrapped-up")).toBe("person");
  });
});

/**
 * How one ask's handover stands, from the thread's own records.
 *
 * The point of reading it here rather than at each caller: the guard, the dispatch, the
 * stop poll and the run watch must agree about the state AFTER a settlement, and the
 * agreement is this fold plus the reader each of them already uses.
 */
describe("handoverOf", () => {
  test("an ask nothing has claimed is the machinery's, still waiting", () => {
    expect(handoverOf(["/engineer"], readers, 7)).toEqual({ state: "unclaimed", ask: 7, run: 0 });
  });

  test("a claim completes it, and names the run holding it", () => {
    expect(handoverOf(["/engineer", claim(7, 42)], readers, 7)).toEqual({ state: "claimed", ask: 7, run: 42 });
  });

  test("a record that the handover failed is the person's", () => {
    expect(handoverOf(["/engineer", record(7, 42)], readers, 7)).toEqual({
      state: "wrapped-up",
      ask: 7,
      run: 42,
    });
  });

  test("another ask's claim and another ask's record settle nothing here", () => {
    expect(handoverOf([claim(6, 42), record(8, 43)], readers, 7)).toEqual({ state: "unclaimed", ask: 7, run: 0 });
  });

  /**
   * A quotation carries somebody else's tags verbatim — the guard's notice preserving a
   * removed comment, or a person quoting a record. Taking either for the thread's own
   * would settle a handover on the strength of text that was not the machinery speaking.
   */
  test("a quoted claim or record is not the thread's own", () => {
    const quoted = (body: string) => `<!-- atomaton:quotes=9 -->\n${body}`;
    expect(handoverOf([quoted(claim(7, 42)), quoted(record(7, 42))], readers, 7)).toEqual({
      state: "unclaimed",
      ask: 7,
      run: 0,
    });
  });

  /**
   * A run started by a node's body has no ask until it claims one (#636). With no ask
   * there is no handover this fold can name, so it says exactly that rather than
   * borrowing somebody else's claim — and a RECORD posted in that shape is not read here
   * either, because `unclaimed` would say the machinery still holds a ball the record
   * says is a person's. That record is read by its run id, in `handoverOfRun`.
   */
  test("no identifiable ask is not a claim on somebody else's, nor a record to read", () => {
    expect(handoverOf([claim(7, 42)], readers, 0)).toEqual({ state: "unclaimed", ask: 0, run: 0 });
    expect(handoverOf([record(0, 42)], readers, 0)).toEqual({ state: "unclaimed", ask: 0, run: 0 });
  });
});

/**
 * The read for the run that could name no ask.
 *
 * A run started by a node's body mints an ask only at the claim (#636) — the step that
 * never ran — so its record carries `ask=0` and the run id alone. Reading that record by
 * ask would answer "the machinery is still holding it", which is the jam #829 is about in
 * another spelling: the record says the run is over and the ball is a person's. The run id
 * is the key the record does carry, and the one both writers already compare.
 */
describe("handoverOfRun", () => {
  test("a record that named no ask reads back by the run that posted it, with a person holding the ball", () => {
    const settled = handoverOfRun([record(0, 42)], readers, 42);
    expect(settled).toEqual({ state: "wrapped-up", ask: 0, run: 42 });
    expect(holderOf(settled!.state)).toBe("person");
  });

  test("a record naming an ask is read the same way, by the same key", () => {
    expect(handoverOfRun(["/engineer", record(7, 42)], readers, 42)).toEqual({ state: "wrapped-up", ask: 7, run: 42 });
  });

  test("another run's record is not this run's settlement", () => {
    expect(handoverOfRun([record(0, 41)], readers, 42)).toBeUndefined();
  });

  test("a quotation is not the machinery speaking, and a run id that names nothing is no key", () => {
    expect(handoverOfRun([`<!-- atomaton:quotes=9 -->\n${record(0, 42)}`], readers, 42)).toBeUndefined();
    expect(handoverOfRun([record(0, 42)], readers, 0)).toBeUndefined();
  });
});

/**
 * Whether a settlement is owed, and what it says.
 *
 * Both writers ask this — the dying run from inside, the run watch from outside — so
 * the refusals are where the double write and the duplicate dispose are ruled out, one
 * shape each.
 */
describe("wrapUpHandover", () => {
  const over: RunStatusRead = { read: true, finished: true };
  const running: RunStatusRead = { read: true, finished: false };
  const unreadable: RunStatusRead = { read: false, why: "500 from the runs API" };

  const wrap = (bodies: string[], args: { ask?: number; run?: number; taker?: RunStatusRead } = {}) =>
    wrapUpHandover({
      bodies,
      readers,
      ask: args.ask ?? 7,
      run: args.run ?? 42,
      taker: args.taker ?? over,
    });

  test("a run that claimed nothing settles the ask it was dispatched for", () => {
    expect(wrap(["/engineer", `<!-- atomaton:dispatch=engineer -->`])).toEqual({
      write: true,
      record: { state: "wrapped-up", ask: 7, run: 42 },
    });
  });

  /**
   * The invariant, as a round trip: what the writer would post is what the reader of the
   * thread answers, and it answers "a person has it". A record that did not read back
   * would leave the next run's readers believing a run is still coming.
   */
  test("the record it writes reads back as wrapped up, with a person holding the ball", () => {
    const decision = wrap(["/engineer"]);
    expect(decision.write).toBe(true);
    if (!decision.write) return;
    const settled = readBack(decision.record);
    expect(settled.state).toBe("wrapped-up");
    expect(holderOf(settled.state)).toBe("person");
  });

  /** A run started by the node's body: no ask to name, and none invented. */
  test("a run with no ask records that it had none", () => {
    expect(wrap([], { ask: 0 })).toEqual({
      write: true,
      record: { state: "wrapped-up", ask: 0, run: 42 },
    });
  });

  /**
   * The row that must stay silent: another run took the ask. The ball is that run's, and
   * a settlement here would close a handover that completed — the duplicate dispose the
   * claim path's back-off exists to prevent.
   */
  test("an ask another run claimed is not a handover to declare failed", () => {
    expect(wrap(["/engineer", claim(7, 41)])).toEqual({ write: false, why: "taken" });
  });

  test("an ask an ending already answers is answered, not failed", () => {
    expect(wrap(["/engineer", ending("done", 7, 41)])).toEqual({ write: false, why: "answered" });
  });

  /**
   * One settlement, one post. A re-run of a failed run keeps its `github.run_id`, so the
   * run id is what silences the second attempt; the ask id is what silences a second
   * writer aimed at the same handover.
   */
  test("a settlement already on the thread is not written twice", () => {
    expect(wrap([record(7, 40)])).toEqual({ write: false, why: "already-recorded" });
    expect(wrap([record(0, 42)])).toEqual({ write: false, why: "already-recorded" });
  });

  /** A taker that may still claim is a handover that may still complete. */
  test("a run that has not finished yet is a handover still in progress", () => {
    expect(wrap(["/engineer"], { taker: running })).toEqual({ write: false, why: "taker-still-live" });
  });

  /** An unreadable run is not a finished one: the writer stands down rather than guess. */
  test("a run that could not be read settles nothing", () => {
    expect(wrap(["/engineer"], { taker: unreadable })).toEqual({ write: false, why: "unreadable" });
  });

  test("a quoted settlement is not one the machinery wrote", () => {
    expect(wrap([`<!-- atomaton:quotes=9 -->\n${record(7, 42)}`])).toEqual({
      write: true,
      record: { state: "wrapped-up", ask: 7, run: 42 },
    });
  });
});

/**
 * The words above the record. They are one text for both writers, because a person
 * reading the thread should not have to tell which side of the run wrote it, and they
 * have to leave a way back in for the next person to pick the work up.
 */
describe("handoverFailureNotice", () => {
  const lines = handoverFailureNotice("engineer", "https://example.test/runs/1", "someone");

  test("it says no further run is coming, and names the person it addresses", () => {
    expect(lines[0]).toContain("@someone ");
    expect(lines[0]).toContain("no further run is coming for it");
  });

  test("it says nothing was decided, and links the log that names what stopped it", () => {
    expect(lines.join("\n")).toContain("No agent ran for it");
    expect(lines).toContain("https://example.test/runs/1");
  });

  test("it offers the two ways to resume, through the agent that would run", () => {
    expect(lines).toContain("- Continue: comment `/engineer` and put what to do next on the following lines.");
    expect(lines.join("\n")).toContain("/engineer recover");
  });

  test("with nobody to mention it addresses nobody, rather than an empty `@`", () => {
    expect(handoverFailureNotice("engineer", "").join("\n")).not.toContain("@ ");
  });

  /**
   * The parent that is parked on this node: the run this notice reports is the close
   * that park was waiting for, so the person is told which node is stuck behind it.
   * A notice with no parent read — or one that is not waiting — keeps its words.
   */
  test("a parent parked on the node is named, and nothing else is", () => {
    const withParent = handoverFailureNotice("engineer", "https://example.test/runs/1", "someone", {
      parent: 42,
      open: true,
      parked: true,
    }).join("\n");
    expect(withParent).toContain("Parent #42");
    expect(withParent).toContain("no further run is coming for it");
    expect(handoverFailureNotice("engineer", "https://example.test/runs/1").join("\n")).not.toContain("Parent #");
  });
});
