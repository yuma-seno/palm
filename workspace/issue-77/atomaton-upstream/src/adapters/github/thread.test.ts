import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { FAKE_GH_IMPL } from "../../entrypoints/machinery/testing/fake-gh-env.ts";
import { endingWalkReaders, keptCommentIds, readers } from "./thread.ts";
import { AGENT_TAG, ENDED_TAG, TOOK_TAG } from "./tags.ts";
import { shapedThread, type ThreadEntry } from "../../domain/work/thread.ts";
import { turnClaimedBy } from "../../domain/work/run-report.ts";

/**
 * The two answers the validation routing asks of one thread, as the adapter wires them.
 *
 * The folds are tested in `domain/work/thread.test.ts`; what this pins is that ONE
 * `gh` listing answers both questions the routing asks -- who the thread's newest
 * request names, and where the ball sits when the verdict lands -- because a
 * validation runs on every push to every agent pull request and the API has a rate
 * limit. The standing request keeps the strict parse a dispatch and the guard act
 * on; the hold is the newest event plus the open claim, straight from the walk.
 *
 * A thread read that failed throws, and the script turns that into the hold that
 * starts nothing -- pinned in `domain/work/pr-validation.test.ts` as "an unreadable
 * thread starts nothing".
 *
 * ## Why a child process
 *
 * The `gh` seam is an environment variable (`ATOMATON_FAKE_GH`, see
 * `adapters/github/gh.ts`), and `Bun.spawnSync` without an explicit `env` does not see
 * a `process.env` mutated after the runtime started — measured on Bun 1.4.3: a child
 * sees the original value, not the one the test set. So the adapter is exercised in a
 * process whose environment is handed to it, the same way the machinery's own tests
 * reach their fake.
 */
const SRC = join(import.meta.dir, "thread.ts");
const ADDRESSEE = join(import.meta.dir, "../../domain/work/addressee.ts");

/** Read one thread through the real adapter, with the fake `gh` answering it. */
function latestRequest(body: string, comments: unknown[]): unknown {
  // The roster is the two names these threads use, handed in as the resolver the
  // adapter now takes; the answer travels out as a NAME, because the destination is an
  // opaque value a child process cannot serialise.
  const script = `
    const { latestRequestOn } = await import(${JSON.stringify(SRC)});
    const { addresseeName, resolver } = await import(${JSON.stringify(ADDRESSEE)});
    const answered = latestRequestOn("o/r", 7, resolver(() => ["engineer", "reviewer"]));
    const newest = answered.newestRequest;
    process.stdout.write(
      JSON.stringify({
        ...answered,
        newestRequest: newest === undefined ? undefined : { agent: addresseeName(newest.agent), claim: newest.claim },
      }),
    );
  `;
  const proc = Bun.spawnSync({
    cmd: [process.execPath, "-e", script],
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      ATOMATON_FAKE_GH: FAKE_GH_IMPL,
      FAKE_GH_RESPONSES: JSON.stringify([
        // The body read is the one carrying `--jq`; the comments read is the one whose
        // path goes on to `/comments`.
        { match: ["repos/o/r/issues/7", "--jq"], stdout: body },
        { match: ["repos/o/r/issues/7/comments"], stdout: JSON.stringify(comments) },
      ]),
      // Nothing here may reach the real CLI; see `fake-gh-env.ts`.
      GH_TOKEN: "fake-gh-must-be-used",
      GITHUB_TOKEN: "fake-gh-must-be-used",
    },
  });
  const out = proc.stdout.toString();
  if (proc.exitCode !== 0) throw new Error(`child failed: ${proc.stderr.toString() || out}`);
  return JSON.parse(out);
}

/** A comment as the issues API returns it. */
function comment(id: number, createdAt: string, body: string, type = "Bot"): unknown {
  return { id, created_at: createdAt, body, user: { type } };
}

/** Whether `runInFlight` says a run is working or coming on #7, read through the adapter. */
function inFlight(comments: unknown[], options: { merged?: boolean } = {}): boolean {
  const script = `
    const { runInFlight } = await import(${JSON.stringify(SRC)});
    process.stdout.write(JSON.stringify(runInFlight("o/r", 7, ${JSON.stringify(options)})));
  `;
  const proc = Bun.spawnSync({
    cmd: [process.execPath, "-e", script],
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      ATOMATON_FAKE_GH: FAKE_GH_IMPL,
      FAKE_GH_RESPONSES: JSON.stringify([{ match: ["repos/o/r/issues/7/comments"], stdout: JSON.stringify(comments) }]),
      GH_TOKEN: "fake-gh-must-be-used",
      GITHUB_TOKEN: "fake-gh-must-be-used",
    },
  });
  const out = proc.stdout.toString();
  if (proc.exitCode !== 0) throw new Error(`child failed: ${proc.stderr.toString() || out}`);
  return JSON.parse(out);
}

/**
 * The chain a hand-off leaves behind, and what a refusal must change (#194).
 *
 * Ask, claim, hand-off: to every reader that walks the thread, the newest word is "a
 * hand-off" — `runInFlight` reads it as a run working or coming, and it stays that way
 * while the thread goes untouched, which is exactly what a refused successor leaves
 * behind. The refusal's own ending is what ends the flight: same readers, one verb.
 */
describe("runInFlight", () => {
  const handoff = [
    comment(10, "2026-10-24T09:00:00Z", "/engineer", "User"),
    comment(11, "2026-10-24T09:00:10Z", "<!-- atomaton:took=10 run=5 -->"),
    comment(12, "2026-10-24T09:14:00Z", "<!-- atomaton:agent=engineer -->\n<!-- atomaton:ended=handoff answers=10 run=5 -->\nHanding off."),
  ];

  test("an unanswered hand-off is a run in flight", () => {
    expect(inFlight(handoff)).toBe(true);
  });

  test("the refusal's own ending ends the flight", () => {
    const refused = [
      ...handoff,
      comment(
        13,
        "2026-10-24T09:14:05Z",
        "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:ended=refused answers=12 run=5 -->\nAtomaton: `reviewer` was not started on #7, because #7 is closed.",
      ),
    ];
    expect(inFlight(refused)).toBe(false);
  });

  /**
   * A handover that never completed ends the flight too, on a node that can still host a
   * run (#847). An entry run cancelled before it claimed leaves the record and no claim,
   * and every reader that asks "is a run working or coming" — the stop poll above all —
   * must read the thread's newest word rather than the request nobody took up. Before
   * the record, the newest word was the person's command, and the machinery's own
   * comments on a node with no run behind them are what it kept deleting.
   */
  test("a wrapped-up handover record leaves no run in flight", () => {
    const asked = [comment(10, "2026-10-24T09:00:00Z", "/engineer", "User")];
    expect(inFlight(asked)).toBe(true);
    const settled = [
      ...asked,
      comment(
        11,
        "2026-10-24T09:05:00Z",
        "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:handover=wrapped-up ask=10 run=5 -->\nAtomaton: this run stopped before it took the turn.",
      ),
    ];
    expect(inFlight(settled)).toBe(false);
    // The narrowing a merged pull request applies is not what did it: this node can
    // still host a run, and the thread's own word is the whole reason.
    expect(inFlight(settled, { merged: true })).toBe(false);
  });

  /**
   * The data the old shape left behind, and the reason a reader had to change (#449).
   *
   * A merged pull request re-invoked the issue it delivers, and the runner wrote that
   * dispatch onto the PULL REQUEST as `ended=handoff` — a promise that the next agent
   * runs here, on a node where nothing can ever run again. Six of them accumulated
   * (#442, #445, #446 among them) and every one read as "a run is working or coming",
   * which is what made closing a parent report stopping runs that did not exist.
   *
   * These threads are not repaired, they are READ: `merged` says the node can no longer
   * host a run, so a request or a hand-off as the newest word is a promise nobody can
   * keep rather than a run on its way.
   */
  describe("on a merged pull request", () => {
    test("the leftover hand-off is not a run in flight", () => {
      expect(inFlight(handoff, { merged: true })).toBe(false);
    });

    /** The same thread on an OPEN node is in flight — the fix is the merge, not the tag. */
    test("while the same thread on an open node still is", () => {
      expect(inFlight(handoff)).toBe(true);
    });

    /**
     * The "working" half still answers, and it has to: a reviewer merges its own pull
     * request and then carries on to report. The claim is written by a run that has
     * actually started, so a merge does not hide the run that performed it — which a
     * stop still has to reach.
     */
    test("a run that has taken the turn is still in flight — the merge alone does not hide it", () => {
      const claiming = [
        comment(10, "2026-10-24T09:00:00Z", "/engineer", "User"),
        comment(11, "2026-10-24T09:00:10Z", "<!-- atomaton:took=10 run=5 -->"),
      ];
      expect(inFlight(claiming, { merged: true })).toBe(true);
    });

    /** And the merge does not resurrect anything a later ending already closed. */
    test("a thread that handed back stays handed back", () => {
      const done = [
        ...handoff,
        comment(13, "2026-10-24T09:15:00Z", "<!-- atomaton:ended=done answers=10 run=5 -->\nMerged."),
      ];
      expect(inFlight(done, { merged: true })).toBe(false);
    });
  });

  /**
   * A closed ISSUE is not this. Closing is how a run finishes — an agent closes the
   * issue it was working on and keeps going — so the wider answer is kept for it, and
   * only a merge (which is final) narrows anything. This is asserted without the flag,
   * because that is exactly what the tree reader passes for an issue.
   */
  test("a closed issue keeps the wider answer", () => {
    expect(inFlight(handoff)).toBe(true);
  });
});

describe("latestRequestOn", () => {
  // The marker is what routes. The reviewer's result comment ends with `- /engineer`
  // — the model's markdown mangling the directive — and the machinery's marker taking
  // it up is the request the strict readers answer, at `newestRequestedAgent`. What
  // the mangled line is NOT, any longer, is a second ask with an author: the ask a
  // push could answer is a question the routing no longer asks.
  test("the marker is the standing request, however the model mangled the directive", () => {
    const request = latestRequest(
      "/reviewer\n\nPart of #219",
      [
        comment(1, "2026-10-19T17:41:32Z", "Problems found.\n\nNeed a fix.\n\n- /engineer\n<!-- atomaton:agent=reviewer -->"),
        comment(2, "2026-10-19T17:41:46Z", "<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting."),
        comment(3, "2026-10-19T18:05:00Z", "<!-- atomaton:agent=engineer -->\nFixed it."),
      ],
    ) as { newestRequest?: { agent: string; claim?: unknown }; hold?: unknown };

    expect(request.newestRequest?.agent).toBe("engineer");
    // ...and one unclaimed ask is the state a verdict may act in: the call is waiting
    // for exactly this delivery.
    expect(request.hold).toEqual({ kind: "free" });
  });

  // The strict half, and the reason the tolerance is scoped: a person's markdown bullet
  // was never a command the machinery acted on, so it is not the standing request a
  // dispatch is routed by — while the request already in the thread is.
  test("a person's bulleted command is not the standing request", () => {
    const request = latestRequest("/reviewer", [
      comment(1, "2026-10-19T18:00:00Z", "- /engineer", "User"),
    ]) as { newestRequest?: { agent: string; claim?: unknown }; hold?: unknown };

    expect(request.newestRequest?.agent).toBe("reviewer");
    // And a person's comment IS an event: nobody has taken it up, so the ball is
    // where a green verdict may hand the standing request to its agent.
    expect(request.hold).toEqual({ kind: "free" });
  });

  // The body's own `/<agent>` line is the standing request: a push is part of the
  // work it asked for, and the hold below is the state that lets the verdict act on
  // it -- that is the standing request's whole purpose now.
  test("the body's own line is the standing request", () => {
    const request = latestRequest("/reviewer\n\nPart of #219", []) as {
      newestRequest?: { agent: string; claim?: unknown };
      hold?: unknown;
    };

    expect(request.newestRequest).toEqual({ agent: "reviewer", claim: { kind: "body", agent: "reviewer" } });
    expect(request.hold).toEqual({ kind: "free" });
  });

  // The hold half, from real tags. A run parked the turn on the pull request it
  // opened (the `create_pr` ending), and the validating machinery is the promised
  // collector: the green verdict may start the reviewer the body names.
  test("a parked turn is the park that lets the collection happen", () => {
    const request = latestRequest("/reviewer", [
      comment(1, "2026-10-19T18:00:00Z", "<!-- atomaton:agent=engineer -->\nPull request opened.\n\n<!-- atomaton:ended=waiting answers=0 run=2 -->"),
    ]) as { hold?: unknown };

    expect(request.hold).toEqual({ kind: "parked" });
  });

  // The run said its piece and gave the turn back. Nothing dispatches into that.
  test("an agent result that returned the turn puts the ball with a person", () => {
    const request = latestRequest("/reviewer", [
      comment(1, "2026-10-19T18:00:00Z", "<!-- atomaton:agent=engineer -->\nReviewed. Found problems.\n\n<!-- atomaton:ended=done answers=0 run=2 -->"),
    ]) as { hold?: unknown };

    expect(request.hold).toEqual({ kind: "with-person" });
  });

  // A claimed ask nobody has reported on: a run is working right now.
  test("a claim the run is still holding is in flight", () => {
    const request = latestRequest("/reviewer", [
      comment(1, "2026-10-19T18:00:00Z", "<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting."),
      comment(2, "2026-10-19T18:00:10Z", "<!-- atomaton:took=1 run=4 -->"),
    ]) as { hold?: unknown };

    expect(request.hold).toEqual({ kind: "in-flight" });
  });

  // The tag decides an attribution, and the fence decides it is a sample (#304): a
  // dispatch marker quoted in a fenced block is somebody documenting the markers, and
  // must not move the turn to the agent it names.
  test("a dispatch marker quoted in a fenced sample is not the standing request", () => {
    const request = latestRequest("/reviewer", [
      comment(1, "2026-10-19T18:00:00Z", ["The dispatch markers, for the record:", "```html", "<!-- atomaton:dispatch=engineer -->", "```"].join("\n")),
    ]) as { newestRequest?: { agent: string; claim?: unknown } };

    expect(request.newestRequest?.agent).toBe("reviewer");
  });

  // The guard's notice preserving a removed comment carries `atomaton:quotes` and the
  // removed text verbatim. It is a QUOTATION of a person's words, not the machinery
  // speaking: the `/engineer` line inside it must not become the standing request, or
  // the deleted comment names the next agent after all — the power the guard removed
  // it to take away, handed back through the message that replaced it.
  test("the guard's quotation does not name the next agent", () => {
    const request = latestRequest("/reviewer", [
      comment(1, "2026-10-19T18:00:00Z", "<!-- atomaton:dispatch=reviewer -->\nAtomaton: `reviewer` starting."),
      comment(
        2,
        "2026-10-19T18:05:00Z",
        [
          "<!-- atomaton:quotes=9 -->",
          "<details><summary>Your comment, as you wrote it</summary>",
          "",
          "```",
          "/engineer",
          "```",
          "",
          "</details>",
        ].join("\n"),
      ),
    ]) as { newestRequest?: { agent: string; claim?: unknown } };

    expect(request.newestRequest?.agent).toBe("reviewer");
  });

  // The tag is read only on a machinery comment. A person writing `atomaton:quotes` in
  // their own text is prose about the machinery, and their command stays theirs: the
  // tag must not turn their comment into a quotation and silence it.
  test("a person's own comment carrying the quotes tag is not a quotation", () => {
    const request = latestRequest("/reviewer", [
      comment(1, "2026-10-19T18:00:00Z", "<!-- atomaton:quotes=3 -->\nPlease run this instead:\n\n/engineer", "User"),
    ]) as { newestRequest?: { agent: string; claim?: unknown } };

    expect(request.newestRequest?.agent).toBe("engineer");
  });
});

/**
 * A marker is a record only where the machinery wrote it (#972).
 *
 * The turn's vocabulary gives a claim and an ending to different comments: the claim
 * step writes a `took` tag alone, and every body that ends a turn writes an `ended`
 * tag and nothing else of the turn's. So a `took` under an ending is a QUOTATION —
 * an agent's report naming the marker it was reading, or a person explaining the
 * format — and reading it as a claim opens one nothing closes: `holder` stays the
 * agent's, and the guard removes every person's comment from then on.
 *
 * PR #969 is the measured case. Its ending report (2026-12-04T16:10:48Z) quoted
 * `took` inline while describing a fixture, beside the ending it legitimately wrote,
 * and the pull request then refused two of a person's commands with "a run has claimed
 * the turn and has not handed it back yet".
 *
 * Read through the readers directly rather than through `gh`: what is pinned is what
 * one body means, and the listing is not part of it.
 */
describe("a quoted marker is not a turn marker (#972)", () => {
  /** One comment as the shaping takes them. */
  function entry(id: number, body: string, isHuman = false): ThreadEntry & { id: number } {
    return { id, body, isHuman };
  }

  /** The `took` form as the machinery writes it, quoted inline in somebody's prose. */
  const quotedTook = `\`${TOOK_TAG.write({ ask: 999, run: 3 })}\``;

  test("an ending that quotes a took tag still hands the node back to a person", () => {
    const thread = [
      entry(700, "/atomaton", true),
      entry(701, TOOK_TAG.write({ ask: 701, run: 5 })),
      entry(
        702,
        [
          AGENT_TAG.write("atomaton"),
          ENDED_TAG.write({ verb: "done", answers: 701, run: 5 }),
          "",
          `The fixture used the wire form ${quotedTook} and read it back.`,
        ].join("\n"),
      ),
    ];

    const shaped = shapedThread(thread, readers);
    expect(shaped.holder).toBe("person");
    expect(shaped.openClaim).toBeUndefined();
    // The ending is still read as the ending it is: the rule drops the claim, not the
    // body.
    expect(readers.ending(thread[2]!.body)).toBe("returned");
  });

  test("the run watch cannot read a claim out of an ending either", () => {
    const ending = [
      ENDED_TAG.write({ verb: "done", answers: 701, run: 5 }),
      "",
      `The fixture used the wire form ${quotedTook} and read it back.`,
    ].join("\n");

    expect(endingWalkReaders.claim(ending)).toBeUndefined();
    // Which is what "did THIS run take a turn" asks, for the run the quoted tag named.
    expect(turnClaimedBy([{ body: ending }], 3, endingWalkReaders)).toBeUndefined();
  });

  test("a claim and an ending on one body is impossible, so the ending wins", () => {
    const both = [
      TOOK_TAG.write({ ask: 701, run: 5 }),
      ENDED_TAG.write({ verb: "done", answers: 701, run: 5 }),
    ].join("\n");

    expect(readers.claim(both)).toBeUndefined();
    // A claim alone is still read: the rule is about the body that ends a turn, not
    // about claims.
    expect(readers.claim(TOOK_TAG.write({ ask: 701, run: 5 }))).toEqual({ ask: 701, run: 5 });
  });

  test("a person's comment quoting the tag does not take the turn from them", () => {
    const comments = [
      { id: 700, body: `For the record, a claim looks like ${quotedTook}.`, user: { type: "User" } },
      { id: 701, body: "/reviewer", user: { type: "User" } },
    ];

    // The second is what a person said next. It is kept only if the first never
    // claimed the turn — and before #972 the quoted marker was read as exactly that.
    expect([...keptCommentIds(comments)]).toEqual([700, 701]);
  });

  test("a fenced sample of the marker is still not read, and a person still keeps it", () => {
    const comments = [
      {
        id: 700,
        body: ["The claim marker, for the record:", "```html", TOOK_TAG.write({ ask: 999, run: 3 }), "```"].join("\n"),
        user: { type: "User" },
      },
      { id: 701, body: "/reviewer", user: { type: "User" } },
    ];

    expect([...keptCommentIds(comments)]).toEqual([700, 701]);
  });
});

/**
 * `parkedOn`: is this node's newest turn event a park, with no run of its own on top.
 *
 * The question a child's death notice asks of its parent (`adapters/github/parked-
 * parent.ts`). What it must not say "yes" to is the ordinary shape where the park's
 * turn has been RE-TAKEN: a re-invoked parent claims the parked ask without writing a
 * turn event, so the `waiting` ending stays newest while its run works — the same
 * `claimed` half `openClaimOn` answers.
 */
describe("parkedOn", () => {
  const park = comment(20, "2026-10-24T09:00:00Z", "<!-- atomaton:ended=waiting answers=41 run=9 -->");

  /** The park's question, read through the adapter with the fake `gh` answering it. */
  function parkedBody(comments: unknown[]): boolean {
    const script = `
      const { parkedOn } = await import(${JSON.stringify(SRC)});
      process.stdout.write(JSON.stringify(parkedOn("o/r", 7)));
    `;
    const proc = Bun.spawnSync({
      cmd: [process.execPath, "-e", script],
      stdout: "pipe",
      stderr: "pipe",
      env: {
        ...process.env,
        ATOMATON_FAKE_GH: FAKE_GH_IMPL,
        FAKE_GH_RESPONSES: JSON.stringify([{ match: ["repos/o/r/issues/7/comments"], stdout: JSON.stringify(comments) }]),
        GH_TOKEN: "fake-gh-must-be-used",
        GITHUB_TOKEN: "fake-gh-must-be-used",
      },
    });
    const out = proc.stdout.toString();
    if (proc.exitCode !== 0) throw new Error(`child failed: ${proc.stderr.toString() || out}`);
    return JSON.parse(out);
  }

  test("a park nothing has taken again is a park", () => {
    expect(parkedBody([park])).toBe(true);
  });

  test("a park a run claimed again is that run's, not a park (#621 review)", () => {
    const reclaimed = [
      park,
      comment(21, "2026-10-24T09:05:00Z", "<!-- atomaton:took=41 run=12 -->\nClaimed."),
    ];
    expect(parkedBody(reclaimed)).toBe(false);
  });

  test("a validation's hold is not a park on children", () => {
    const awaitingChecks = comment(
      22,
      "2026-10-24T09:00:00Z",
      [
        "<!-- atomaton:agent=engineer -->",
        "<!-- atomaton:changed=yes -->",
        "<!-- atomaton:ended=waiting answers=41 run=9 -->",
        "Waiting for the required checks.",
      ].join("\n"),
    );
    expect(parkedBody([awaitingChecks])).toBe(false);
  });

  test("a node whose newest event is not a waiting ending is not parked", () => {
    expect(
      parkedBody([park, comment(23, "2026-10-24T09:10:00Z", "<!-- atomaton:ended=done answers=41 run=9 -->")]),
    ).toBe(false);
  });
});

/**
 * The park a thread leaves, read by POSITION (#1210).
 *
 * Two shapes, and they are the pair a single reading has to keep apart:
 *
 *   - a park a resumed run took back up, with the take-down the machinery posted because
 *     that run's own turn removed a person's command. The claim is not a turn event and
 *     neither is the notice, so the park's `waiting` ending is still the newest EVENT while
 *     the notice is the newest COMMENT — the pair that used to read the node as parked with
 *     nobody on it, and had `/stop` write "nothing is running" over a run that was;
 *   - a validation's hold on its checks, which is the same `waiting` ending from
 *     `post-result-comment`. A child's death notice may not call that a park on a subtree,
 *     and a person's `/stop` returns the turn from it all the same — the two callers read
 *     the same comparison and differ on this one fact, so both are pinned here.
 */
describe("the park a thread leaves, read by position (#1210)", () => {
  const ASK = 500;
  const scene = [
    comment(30, "2026-10-24T09:00:00Z", "<!-- atomaton:dispatch=engineer -->"),
    comment(31, "2026-10-24T09:01:00Z", "<!-- atomaton:took=500 run=4000 -->"),
    comment(
      32,
      "2026-10-24T09:30:00Z",
      [
        "<!-- atomaton:agent=engineer -->",
        "<!-- atomaton:ended=waiting answers=500 run=4000 -->",
        "Waiting on the children.",
      ].join("\n"),
    ),
    // The re-invoked parent, claiming the parked ask under a run of its own.
    comment(33, "2026-10-24T10:00:00Z", "<!-- atomaton:took=500 run=4001 -->"),
    // And the machinery's own notice, newest on the thread: a quotation, so no reader
    // folds it into the turn — which is exactly why it must not decide the park either.
    comment(
      34,
      "2026-10-24T10:00:05Z",
      [
        "<!-- atomaton:llm-context=exclude -->",
        "<!-- atomaton:quotes=9100 -->",
        "@someone Your `!resume` command will never be run, so the comment carrying it was removed.",
        "A newer command on this issue/PR is the one the machinery took up, so this one was never going to be acted on.",
      ].join("\n"),
    ),
  ];

  /** Both answers a park's readers give, read through the adapter with the fake `gh`. */
  function read(comments: unknown[]): { parkedOn: boolean; openClaim: unknown } {
    const script = `
      const { openClaimOn, parkedOn } = await import(${JSON.stringify(SRC)});
      process.stdout.write(
        JSON.stringify({ parkedOn: parkedOn("o/r", 7), openClaim: openClaimOn("o/r", 7) }),
      );
    `;
    const proc = Bun.spawnSync({
      cmd: [process.execPath, "-e", script],
      stdout: "pipe",
      stderr: "pipe",
      env: {
        ...process.env,
        ATOMATON_FAKE_GH: FAKE_GH_IMPL,
        FAKE_GH_RESPONSES: JSON.stringify([{ match: ["repos/o/r/issues/7/comments"], stdout: JSON.stringify(comments) }]),
        GH_TOKEN: "fake-gh-must-be-used",
        GITHUB_TOKEN: "fake-gh-must-be-used",
      },
    });
    const out = proc.stdout.toString();
    if (proc.exitCode !== 0) throw new Error(`child failed: ${proc.stderr.toString() || out}`);
    return JSON.parse(out);
  }

  test("the resumed run's claim is the ball, wherever the notice landed", () => {
    const answers = read(scene);
    expect(answers.openClaim).toEqual({ ask: ASK, run: 4001, parked: false, claimed: true });
    expect(answers.parkedOn).toBe(false);
  });

  test("the same park without the resumed claim is still a park", () => {
    const answers = read(scene.filter((entry) => (entry as { id: number }).id !== 33));
    expect(answers.openClaim).toEqual({ ask: ASK, run: 4000, parked: true, claimed: false });
    expect(answers.parkedOn).toBe(true);
  });

  /**
   * The distinction the two callers keep, so neither can quietly take the other's shape:
   * a validation's hold is a wait a person's `/stop` ends, and not a park on a subtree.
   */
  test("a validation's hold is a wait to stop, and not a park on children", () => {
    const held = [
      comment(40, "2026-10-24T09:00:00Z", "<!-- atomaton:dispatch=engineer -->"),
      comment(41, "2026-10-24T09:01:00Z", "<!-- atomaton:took=500 run=4000 -->"),
      comment(
        42,
        "2026-10-24T10:00:00Z",
        [
          "<!-- atomaton:agent=engineer -->",
          "<!-- atomaton:changed=yes -->",
          "<!-- atomaton:ended=waiting answers=500 run=4000 -->",
          "Waiting for the required checks.",
        ].join("\n"),
      ),
    ];
    const answers = read(held);
    expect(answers.openClaim).toEqual({ ask: ASK, run: 4000, parked: true, claimed: false });
    expect(answers.parkedOn).toBe(false);
  });
});
