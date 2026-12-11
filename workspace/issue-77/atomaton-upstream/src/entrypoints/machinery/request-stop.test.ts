import { describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import {
  commandsAfterStop,
  parkEndedNotice,
  parkExit,
  stopCommentKeptNotice,
  stopRequestedNotice,
  strandedAskExit,
  strandedAskNotice,
} from "./request-stop.ts";
import { stopRequested } from "./watch-for-stop.ts";
import { COMMENT_READBACK_RULES, commentWrites, makeConfigDir, runWithFakeGh, scriptPath, threadReadPrecedes } from "./testing/harness.ts";
import { addedLabels, removedLabels } from "./testing/label-writes.ts";
import { ENDED_TAG, HANDOVER_TAG, LLM_CONTEXT_TAG, QUOTES_TAG, STOP_TAG } from "../../adapters/github/tags.ts";
import { readers } from "../../adapters/github/thread.ts";
import { shapedThread } from "../../domain/work/thread.ts";
import type { StandingAsk } from "../../domain/work/stale-lock.ts";

describe("request-stop.ts", () => {
  // The notice IS the request: the running job polls for this tag. A notice that
  // reads well and carries no tag would tell the person a stop is coming and stop
  // nothing.
  test("carries the tag the running job polls for", () => {
    expect(STOP_TAG.has(stopRequestedNotice("octocat", [], [], "run"))).toBe(true);
  });

  // A stop must not become the next run's context, and neither must the notice
  // about it.
  test("is excluded from the agent's context", () => {
    expect(stopRequestedNotice("octocat", [], [], "run")).toContain(LLM_CONTEXT_TAG.write("exclude"));
  });

  // A receipt, not a call to action. The run posts its own result comment seconds
  // later and mentions them there; a mention here would be a second notification for
  // one event, saying what the other one is about to say.
  test("names whose comment it was, and notifies nobody", () => {
    const notice = stopRequestedNotice("octocat", [], [], "run");
    expect(notice).toContain("octocat's");
    expect(notice).not.toContain("@octocat");
    expect(stopRequestedNotice("", [], [], "run")).toContain("The `!stop` comment");
  });

  /**
   * The comment is still there when this is posted, and the receipt must not say
   * otherwise: the receipt is where the deleted comment's own text is preserved, so the
   * removal happens after it. Saying "was removed" here was a claim about the future
   * written in the past tense, and when the post then failed the claim was the only
   * thing written down.
   */
  test("does not say the comment was removed before it has been", () => {
    const notice = stopRequestedNotice("octocat", [], [], "run");
    expect(notice).not.toContain("was removed");
    expect(notice).toContain("is removed once this receipt is posted");
    // The failure has a comment of its own, posted after the attempt.
    expect(stopCommentKeptNotice("octocat")).toContain("could not be removed");
    expect(stopCommentKeptNotice("octocat")).not.toContain(STOP_TAG.write("requested"));
  });

  // The lag is what people will misread: a stop is picked up on the next poll and
  // taken at the next turn, so the agent can finish a tool call and start another.
  test("says the stop is not immediate, and that the run will report", () => {
    const notice = stopRequestedNotice("octocat", [], [], "run");
    expect(notice).toContain("current step");
    expect(notice).toContain("report here");
    // The run saves the session; until it has, this cannot say so.
    expect(notice).not.toContain("session is saved");
    expect(notice).not.toContain("/resume");
  });

  // A stop reaches the work under the issue it was typed on, so the notice names
  // what it reached. It used to name the opposite -- the work it could NOT reach,
  // with instructions to go and stop each piece by hand.
  test("names the work under this issue that the stop also reached", () => {
    const notice = stopRequestedNotice("octocat", [12, 13], [], "run");
    expect(notice).toContain("#12, #13");
    expect(notice).toContain("also reached");
    expect(notice).not.toContain("does not reach");
    // One command brings all of it back, which is the half that makes the reach fair.
    expect(notice).toContain("`!resume`");
  });

  test("says nothing about other work when the stop reached none", () => {
    expect(stopRequestedNotice("octocat", [], [], "run")).not.toContain("also reached");
  });
});

/**
 * #297: a comment whose first command is `/stop` skips the in-progress/commands guard,
 * because a stop has to reach the running agent. The parser then acts on the stop and
 * drops the rest, and until this existed the person was never told.
 */
describe("stopRequestedNotice on a comment that also carried commands", () => {
  const extra = { commands: ["/reviewer"], original: "/stop\n/reviewer", commentId: 77 };

  test("names what it carried, and says it did not run", () => {
    const notice = stopRequestedNotice("octocat", [], [], "run", extra);
    expect(notice).toContain("It also carried `/reviewer`");
    expect(notice).toContain("not acted on");
    expect(notice).toContain("once the run has reported");
    // The tag is on the receipt; whether that tag is READ is a separate question, and the
    // one that was wrong -- see "is a stop the running job acts on" below.
    expect(STOP_TAG.has(notice)).toBe(true);
    // Preserved before the removal, not because of it: the quote is the copy that
    // survives if the delete happens and the reason it can happen at all.
    expect(notice).toContain(QUOTES_TAG.write(77));
  });

  /**
   * The regression for #297's review. Deleted-and-quoted is the one receipt shape that
   * carries BOTH tags, and the stop poll refused every body that quoted anybody -- so
   * `/stop` + `/reviewer` removed the comment, said the run would stop, and stopped
   * nothing. Asserting on the reader is the point: asserting the tag exists was what
   * let this through.
   */
  test("is a stop the running job acts on", () => {
    const notice = stopRequestedNotice("octocat", [], [], "run", extra);
    const since = new Date("2026-09-06T12:00:00Z");
    expect(stopRequested([{ body: notice, created_at: "2026-09-06T12:00:30Z" }], since)).toBe(true);
  });

  test("keeps the words, tagged as a quotation", () => {
    const original = "/stop\n/reviewer\n\nLook at the tests first, then the error paths.";
    const notice = stopRequestedNotice("octocat", [], [], "run", { commands: ["/reviewer"], original, commentId: 77 });
    expect(notice).toContain(QUOTES_TAG.write(77));
    expect(notice).toContain("<details>");
    expect(notice).toContain("Look at the tests first, then the error paths.");
    // The receipt is not model context; the quotation inside it must not become context
    // either, and the quoted command lines must not read as fresh requests.
    expect(LLM_CONTEXT_TAG.has(notice)).toBe(true);
  });

  /**
   * The quotation is the copy that has to survive the removal, so it goes out whether or
   * not the removal then succeeds: the receipt is posted BEFORE the delete (there is no
   * other order that preserves the words), and a receipt that withheld the copy until it
   * knew the outcome could never be the place the copy lives.
   */
  test("quotes the comment the receipt is about to replace", () => {
    const notice = stopRequestedNotice("octocat", [], [], "run", extra);
    expect(notice).toContain(QUOTES_TAG.write(77));
    expect(notice).toContain("<details>");
    // The person still has to know the second command did not run.
    expect(notice).toContain("/reviewer");
  });

  test("says each one, for more than two commands", () => {
    const notice = stopRequestedNotice("octocat", [], [], "run", {
      commands: ["/reviewer", "/engineer"],
      original: "/stop\n/reviewer\n/engineer",
      commentId: 78,
    });
    expect(notice).toContain("`/reviewer`, `/engineer`");
    expect(notice).toContain("each of them");
  });
});

describe("commandsAfterStop", () => {
  test("is empty for a comment that only stops", () => {
    expect(commandsAfterStop("/stop")).toEqual([]);
    expect(commandsAfterStop("")).toEqual([]);
  });

  test("names the rest in the order they were written", () => {
    expect(commandsAfterStop("/stop\n/reviewer\n/engineer")).toEqual(["/reviewer", "/engineer"]);
  });

  // A malformed line is what the person has to rewrite, so the receipt shows it as it
  // was written -- the same choice the commands guard makes.
  test("shows a malformed line as it was written", () => {
    expect(commandsAfterStop("/stop\n/engineer fix it")).toEqual(["/engineer fix it"]);
  });

  test("does not count a command quoted inside prose", () => {
    expect(commandsAfterStop("/stop\n> /reviewer")).toEqual([]);
  });

  // #311: a fenced sample is not a request anywhere -- the entry and the thread do not
  // take it -- so the receipt must not name it as something "not acted on".
  test("does not name a command quoted inside a fence", () => {
    const body = ["/stop", "", "The format:", "", "```html", "/reviewer", "```"].join("\n");
    expect(commandsAfterStop(body)).toEqual([]);
  });
});

/**
 * 判断4's exit, as the reviewer of the first cut forced into shape: a park's claim
 * has no run left to answer it, so the person's stop writes the ending — but only
 * when the hold really is a park. Both gates exist because an ending written in the
 * wrong state is a lie with the guard's weight behind it: on a live run it releases
 * the guard mid-turn, reopening the interruption window 案1 closed, and on a
 * re-invoked parent it pre-empts the ending that run will write itself.
 */
describe("parkExit", () => {
  test("a park ends: the ending closes the claim the waiting ending held open", () => {
    expect(parkExit({ ask: 5, run: 7, parked: true, claimed: false })).toEqual({ ask: 5, run: 0 });
  });

  test("a live run's claim is never ended by a stop receipt", () => {
    // Not a park: the newest event is an `asked` or nothing, because a running
    // claim writes no turn event.
    expect(parkExit({ ask: 5, run: 7, parked: false, claimed: false })).toBeUndefined();
  });

  test("a re-invoked parent working on the parked ask is not ended either", () => {
    // The newest event is still the park's `waiting`, but the newest comment is
    // the re-invoked run's claim: a live run holds the ball, and its own ending
    // will answer it.
    expect(parkExit({ ask: 12, run: 9, parked: true, claimed: true })).toBeUndefined();
  });

  test("no claim, no exit", () => {
    expect(parkExit(undefined)).toBeUndefined();
  });
});

describe("parkEndedNotice", () => {
  test("carries the ending that closes the parked claim", () => {
    const notice = parkEndedNotice({ ask: 5, run: 0 });
    expect(notice).toContain(ENDED_TAG.write({ verb: "stopped", answers: 5, run: 0 }));
    // Out of the model's context, like every notice addressed to a person.
    expect(notice).toContain(LLM_CONTEXT_TAG.write("exclude"));
    expect(notice).toContain("came back to you");
  });

  // The ending is its own comment rather than a line on the receipt: a receipt that
  // quotes the stopped comment carries `atomaton:quotes`, and the thread skips a
  // quotation whole — an ending inside one would reach no reader and the park would
  // stay shut.
  test("is not a quotation, so the readers see the ending", () => {
    expect(parkEndedNotice({ ask: 5, run: 0 })).not.toContain(QUOTES_TAG.marker);
  });
});

/**
 * #987: the other shape a stop meets — a request the machinery put down that no run
 * ever took up. There is no claim to end (that is the park above), so the stop ends the
 * WAIT instead, with the record `domain/work/handover.ts` owns. The one thing it must
 * never do is guess: a run that exists, and a read that failed, both leave the node
 * alone and the stop waiting for the run it believes is coming.
 */
describe("strandedAskExit", () => {
  const NOW = Date.parse("2026-09-06T12:00:00Z");
  const ask = (over: Partial<StandingAsk> = {}): StandingAsk => ({
    ask: 500,
    agent: "engineer",
    human: false,
    at: new Date(NOW - 90 * 60_000).toISOString(),
    claimed: false,
    answered: false,
    settled: false,
    run: { read: true, live: false },
    ...over,
  });

  test("an ask nothing took, with no run coming and the window passed, is settled", () => {
    expect(strandedAskExit(ask(), NOW)).toEqual({ state: "wrapped-up", ask: 500, run: 0 });
  });

  test("a run for the node holds the stop, however old the ask is", () => {
    expect(strandedAskExit(ask({ run: { read: true, live: true } }), NOW)).toBeUndefined();
  });

  // The dispatch window is the one thing the clock is for: a run dispatched seconds ago
  // is not visible to the listing yet, and settling it would hand a node to a person
  // while the run it was waiting for starts.
  test("inside the dispatch window nothing is settled", () => {
    expect(strandedAskExit(ask({ at: new Date(NOW - 5 * 60_000).toISOString() }), NOW)).toBeUndefined();
  });

  // Each of these means the ask is not stranded: something took it, answered it, or
  // recorded a handover that never completed. `fresh` is the judgement's word for it.
  for (const [name, over] of [
    ["a claim on it", { claimed: true }],
    ["an ending answering it", { answered: true }],
    ["a settlement naming it", { settled: true }],
  ] as const) {
    test(`${name} is not a wait to end`, () => {
      expect(strandedAskExit(ask(over), NOW)).toBeUndefined();
    });
  }

  // A read that failed is not an answer, and this is the direction that matters: an
  // unknown run must not be settled as if the listing had come back empty.
  test("a run listing nobody could read settles nothing", () => {
    expect(strandedAskExit(ask({ run: { read: false, why: "gh exited 1" } }), NOW)).toBeUndefined();
  });

  test("an ask whose time cannot be read settles nothing", () => {
    expect(strandedAskExit(ask({ at: "" }), NOW)).toBeUndefined();
  });

  test("a node with no ask on it is nothing to settle", () => {
    expect(strandedAskExit(undefined, NOW)).toBeUndefined();
  });
});

describe("strandedAskNotice", () => {
  const notice = () => strandedAskNotice({ state: "wrapped-up", ask: 500, run: 0 });

  test("carries the record that says the handover never completed", () => {
    expect(HANDOVER_TAG.readProse(notice())).toEqual({ state: "wrapped-up", ask: 500, run: 0 });
  });

  // Not the turn's ending: no run took the turn this would have ended, and an ending
  // answering the ask reads to every later reader as a completed handover.
  test("is not written in the turn's vocabulary", () => {
    expect(ENDED_TAG.readProse(notice())).toBeUndefined();
    expect(STOP_TAG.has(notice())).toBe(false);
  });

  test("is for the person, and nobody else's words", () => {
    expect(LLM_CONTEXT_TAG.read(notice())).toBe("exclude");
    expect(notice()).not.toContain(QUOTES_TAG.marker);
    expect(notice()).toContain("Nothing is running on this node");
  });

  /**
   * What the choice of record buys: the thread now says the ball is a person's, which
   * is what stops the guard removing what they write next. Read through the real readers
   * and the same shaping the guard uses, so this is the readers' answer and not a
   * restatement of the tag.
   */
  test("leaves the thread a person's turn, as `wrapped-up` and not as a returned ending", () => {
    const shaped = shapedThread(
      [
        { id: 500, body: "<!-- atomaton:dispatch=engineer -->", isHuman: false },
        { id: 503, body: notice(), isHuman: false },
      ],
      readers,
    );
    expect(shaped.events[shaped.events.length - 1]).toBe("wrapped-up");
    expect(shaped.holder).toBe("person");
  });
});

/**
 * The flow, on a fake `gh`: what a `/stop` on #984's node leaves behind. The reads are
 * the shape a node with a dispatch marker and no claim has, answered by the fake in
 * argv order — the comments listing before the issue it is under, because the listing's
 * path contains the issue's.
 */
describe("request-stop.ts on a request no run ever took up (#987)", () => {
  const ARGS = ["--number", "987", "--comment-id", "9001", "--commenter", "octocat"];
  const NOW = Date.now();
  const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

  /** The machinery's ask: a dispatch marker, and no run ever claimed it. */
  const ASK = 500;
  const ask = (ageMinutes: number) => ({
    id: ASK,
    body: "<!-- atomaton:dispatch=engineer -->",
    created_at: minutesAgo(ageMinutes),
    user: { type: "Bot" },
  });
  /** A run that took the ask and is still working: its own ending will answer it. */
  const CLAIM = { id: 501, body: "<!-- atomaton:took=500 run=4000 -->", created_at: minutesAgo(80), user: { type: "Bot" } };
  /** A parked turn (#208): the shape the existing exit owns. */
  const PARKED = [
    ask(90),
    CLAIM,
    {
      id: 502,
      body: "<!-- atomaton:agent=engineer -->\n<!-- atomaton:ended=waiting answers=500 run=4000 -->\nWaiting on the children.",
      created_at: minutesAgo(85),
      user: { type: "Bot" },
    },
  ];

  const thread = (comments: unknown[], code = 0) => ({
    match: ["api", "issues/987/comments"],
    stdout: JSON.stringify(comments),
    code,
  });
  const NODE = {
    match: ["api", "issues/987"],
    notMatch: ["labels"],
    stdout: JSON.stringify({ state: "open", labels: [{ name: "atomaton/in-progress" }] }),
  };
  const NO_PRS = { match: ["pr", "list", "parent-issue="], stdout: "[]" };
  const NO_LINKS = {
    match: ["api", "graphql"],
    stdout: JSON.stringify({
      data: {
        repository: {
          issueOrPullRequest: {
            __typename: "Issue",
            parent: null,
            subIssues: { nodes: [] },
            closedByPullRequestsReferences: { nodes: [] },
            timelineItems: { nodes: [] },
          },
        },
      },
    }),
  };
  const runs = (listed: unknown[], code = 0) => ({ match: ["run", "list"], stdout: JSON.stringify(listed), code });
  const WRITES = [
    { match: ["--method", "DELETE"] },
    { match: ["issue", "comment"] },
    { match: ["api", "labels"] },
    { match: ["label"] },
  ];

  function stop(
    comments: unknown[],
    listed: unknown[],
    opts: { runCode?: number; env?: Record<string, string>; overrides?: { match: string[]; stdout?: string; code?: number }[] } = {},
  ) {
    const configDir = makeConfigDir({});
    try {
      return runWithFakeGh(scriptPath("request-stop.ts"), ARGS, {
        cwd: configDir,
        env: { GITHUB_REPOSITORY: "owner/repo", ...opts.env },
        rules: [
          ...(opts.overrides ?? []),
          ...COMMENT_READBACK_RULES,
          thread(comments),
          NODE,
          NO_PRS,
          NO_LINKS,
          runs(listed, opts.runCode),
          ...WRITES,
        ],
      });
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  }

  /**
   * Every comment body this run posted, in order: the receipt first.
   *
   * Both spellings — the receipt is posted through `gh api --method POST` because its body
   * is read back, and the ending after it through `gh issue comment`.
   */
  const posted = (r: ReturnType<typeof stop>) => commentWrites(r.ghCalls).map((write) => write.body);

  test("settles the wait as a handover that never completed, and gives the node back", () => {
    const r = stop([ask(90)], []);
    expect(r.status).toBe(0);
    const bodies = posted(r);
    // The receipt, then the record: the record is its own comment so the receipt's
    // quotation cannot carry it out of every reader's sight.
    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toContain(STOP_TAG.write("requested"));
    const record = bodies[1] ?? "";
    expect(HANDOVER_TAG.readProse(record)).toEqual({ state: "wrapped-up", ask: ASK, run: 0 });
    expect(ENDED_TAG.readProse(record)).toBeUndefined();
    expect(LLM_CONTEXT_TAG.read(record)).toBe("exclude");
    expect(addedLabels(r.ghCalls)).toContain("atomaton/waiting-for-person");
    expect(removedLabels(r.ghCalls)).toContain("atomaton/in-progress");
  });

  /**
   * The run handling the `/stop` is itself a run listed for the node — `atomaton-manual-comment`
   * titles an issue's run `#987` — so counting it would answer "a run is coming" with the
   * run that is asking, and the branch would never fire. #985's review found exactly this
   * defect in the read; this pins the caller that has to pass its own id to it.
   */
  test("the stop's own run is not the run that is coming", () => {
    const own = 47457775402;
    const r = stop([ask(90)], [{ databaseId: own, displayTitle: "#987", status: "in_progress" }], {
      env: { GITHUB_RUN_ID: String(own) },
    });
    expect(r.status).toBe(0);
    expect(HANDOVER_TAG.readProse(posted(r)[1] ?? "")).toEqual({ state: "wrapped-up", ask: ASK, run: 0 });
  });

  // A run for the node is the answer, and a queued one has not started failing yet.
  test("a queued run is the one to wait for, so nothing is settled", () => {
    const r = stop([ask(90)], [{ databaseId: 7, displayTitle: "engineer on #987", status: "queued" }]);
    expect(r.status).toBe(0);
    expect(posted(r)).toHaveLength(1);
    expect(addedLabels(r.ghCalls)).toEqual([]);
  });

  test("a run that took the ask is the one to wait for, so nothing is settled", () => {
    const r = stop([ask(90), CLAIM], []);
    expect(r.status).toBe(0);
    expect(posted(r)).toHaveLength(1);
    expect(addedLabels(r.ghCalls)).toEqual([]);
  });

  // A read that failed is not an answer: the run listing's failure is `unknown`, so the
  // stop leaves the node exactly as it was rather than declaring a wait it could not
  // judge to be over.
  test("a run listing nobody could read settles nothing", () => {
    const r = stop([ask(90)], [], { runCode: 1 });
    expect(r.status).toBe(0);
    expect(posted(r)).toHaveLength(1);
    expect(addedLabels(r.ghCalls)).toEqual([]);
  });

  test("inside the dispatch window nothing is settled", () => {
    const r = stop([ask(5)], []);
    expect(r.status).toBe(0);
    expect(posted(r)).toHaveLength(1);
  });

  /**
   * A parked node and a dead ask can look alike from outside — both are "nobody is
   * running" — and the park has an exit of its own that answers a claim the dead-ask
   * path cannot. The park wins, and the device is not even asked: the run listing is
   * never read.
   */
  /**
   * The park's ending IS the write that hands the node back (#1126), so a post that fails
   * leaves the park holding it. The step fails and the labels stay: moving them would say
   * the turn is a person's while the thread still reads parked, and the guard would then
   * keep the person's next comment for a run that is not coming.
   */
  test("a park whose ending could not be posted keeps the node, and fails the step", () => {
    const r = stop(PARKED, [], { overrides: [{ match: ["issue", "comment", "987"], code: 1, stdout: "gh: server error" }] });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("::error::");
    expect(addedLabels(r.ghCalls)).toEqual([]);
  });

  test("a parked node ends through the park's own exit, and only that", () => {
    const r = stop(PARKED, []);
    expect(r.status).toBe(0);
    const bodies = posted(r);
    expect(bodies).toHaveLength(2);
    expect(ENDED_TAG.readProse(bodies[1] ?? "")).toEqual({ verb: "stopped", answers: ASK, run: 0 });
    expect(HANDOVER_TAG.has(bodies[1] ?? "")).toBe(false);
    expect(r.ghCalls.some((call) => call[0] === "run")).toBe(false);
  });
});

/**
 * A park a resumed run took back up, with the machinery's notice landing after the claim
 * (#1210).
 *
 * The measured thread, in order: the ask, the run that took it and parked on its
 * children, the re-invoked parent claiming the parked ask back, and the take-down of a
 * command that parent's own turn removed. The claim is not a turn event and neither is
 * the notice, so the park's `waiting` ending is still the newest event while the notice
 * is the newest comment. Read as "parked, and the newest word is not a claim", that pair
 * made `/stop` write "Nothing is running on this node" over a run that was — one turn
 * with two endings, and the machinery's the one that was false.
 */
describe("request-stop.ts and a park a resumed run took back up (#1210)", () => {
  const ARGS = ["--number", "987", "--comment-id", "9001", "--commenter", "octocat"];
  const NOW = Date.now();
  const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
  const ASK = 500;

  const SCENE = [
    { id: ASK, body: "<!-- atomaton:dispatch=engineer -->", created_at: minutesAgo(90), user: { type: "Bot" } },
    // The run that took the ask and parked on the agents under this node.
    { id: 501, body: "<!-- atomaton:took=500 run=4000 -->", created_at: minutesAgo(89), user: { type: "Bot" } },
    {
      id: 502,
      body: "<!-- atomaton:agent=engineer -->\n<!-- atomaton:ended=waiting answers=500 run=4000 -->\nWaiting on the children.",
      created_at: minutesAgo(85),
      user: { type: "Bot" },
    },
    // The re-invoked parent, claiming the parked ask under a run of its own.
    { id: 503, body: "<!-- atomaton:took=500 run=4001 -->", created_at: minutesAgo(3), user: { type: "Bot" } },
    // And the notice that parent's turn drew: newest on the thread, and a quotation, so
    // no reader folds it into the turn — which is why it must not decide the park either.
    {
      id: 504,
      body: [
        "<!-- atomaton:llm-context=exclude -->",
        "<!-- atomaton:quotes=9100 -->",
        "@octocat Your `!resume` command will never be run, so the comment carrying it was removed.",
        "A newer command on this issue/PR is the one the machinery took up, so this one was never going to be acted on.",
      ].join("\n"),
      created_at: minutesAgo(2),
      user: { type: "Bot" },
    },
  ];

  const thread = { match: ["api", "issues/987/comments", "--paginate"], stdout: JSON.stringify(SCENE) };
  const NODE = {
    match: ["api", "issues/987"],
    notMatch: ["labels"],
    stdout: JSON.stringify({ state: "open", labels: [{ name: "atomaton/in-progress" }] }),
  };
  const NO_PRS = { match: ["pr", "list", "parent-issue="], stdout: "[]" };
  const NO_LINKS = {
    match: ["api", "graphql"],
    stdout: JSON.stringify({
      data: {
        repository: {
          issueOrPullRequest: {
            __typename: "Issue",
            parent: null,
            subIssues: { nodes: [] },
            closedByPullRequestsReferences: { nodes: [] },
            timelineItems: { nodes: [] },
          },
        },
      },
    }),
  };
  const NO_RUNS = { match: ["run", "list"], stdout: "[]" };
  const WRITES = [
    { match: ["--method", "DELETE"] },
    { match: ["issue", "comment"] },
    { match: ["api", "labels"] },
    { match: ["label"] },
  ];

  function stop(comments: unknown[] = SCENE) {
    const configDir = makeConfigDir({});
    try {
      return runWithFakeGh(scriptPath("request-stop.ts"), ARGS, {
        cwd: configDir,
        env: { GITHUB_REPOSITORY: "owner/repo" },
        rules: [
          ...COMMENT_READBACK_RULES,
          { ...thread, stdout: JSON.stringify(comments) },
          NODE,
          NO_PRS,
          NO_LINKS,
          NO_RUNS,
          ...WRITES,
        ],
      });
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  }
  const posted = (r: ReturnType<typeof stop>) => commentWrites(r.ghCalls).map((write) => write.body);
  const moved = (r: ReturnType<typeof stop>) => [...addedLabels(r.ghCalls), ...removedLabels(r.ghCalls)];

  test("the stop reaches the run that holds the node, and writes no ending of its own", () => {
    const r = stop();
    expect(r.status).toBe(0);
    const bodies = posted(r);
    // The receipt alone: no park-ended ending, and no stranded-ask record either — a run
    // took this ask, which is what makes it no wait to settle.
    expect(bodies).toHaveLength(1);
    expect(bodies.every((body) => ENDED_TAG.readProse(body) === undefined)).toBe(true);
    expect(bodies.every((body) => !HANDOVER_TAG.has(body))).toBe(true);
    // The receipt's sentence about the run is the true one: it stops after the step it is
    // on, and its own report is the ending this turn will have.
    expect(bodies[0]).toContain("will stop after its current step");
    // And the turn stays the run's: nothing here hands the node to a person.
    expect(moved(r)).toEqual([]);
  });

  /**
   * The shape the reading above must not swallow: a node held for its checks writes the
   * same `waiting` ending from `post-result-comment`. `parkedOn` excludes it (that is a
   * wait on a check, not on a subtree) and `/stop` does not — a person stopping the node
   * means the turn, whichever of the two words says why it is waiting.
   */
  test("a node held for its checks is still ended by the stop", () => {
    const held = [
      SCENE[0]!,
      SCENE[1]!,
      {
        id: 505,
        body: [
          "<!-- atomaton:agent=engineer -->",
          "<!-- atomaton:changed=yes -->",
          "<!-- atomaton:ended=waiting answers=500 run=4000 -->",
          "Waiting for the required checks.",
        ].join("\n"),
        created_at: minutesAgo(2),
        user: { type: "Bot" },
      },
    ];
    const r = stop(held);
    expect(r.status).toBe(0);
    const bodies = posted(r);
    expect(bodies).toHaveLength(2);
    expect(ENDED_TAG.readProse(bodies[1] ?? "")).toEqual({ verb: "stopped", answers: ASK, run: 0 });
    expect(moved(r)).toContain("atomaton/waiting-for-person");
  });
});

/**
 * #998: the stranded-ask exit is a handover — "no run ever took the request, so the
 * turn is a person's" — and it passes the shared handover judgment before it writes.
 * The park exit is the documented exception: the person's `/stop` is what the
 * machinery dispatches over, and its test is the one with a newer dispatch marker on
 * the thread, which the park ends anyway.
 */
describe("request-stop.ts and the handover judgment (#998)", () => {
  const ARGS = ["--number", "987", "--comment-id", "9001", "--commenter", "octocat"];
  const NOW = Date.now();
  const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
  const ASK = 500;
  const ask = { id: ASK, body: "<!-- atomaton:dispatch=engineer -->", created_at: minutesAgo(90), user: { type: "Bot" } };

  // The attempts answer the reads before the judgment — the park's read, the standing
  // ask's, and the tree's, in that order — and the tail answers every read after them,
  // which is the judgment's own (#1066). So the tail is where each test puts what arrived
  // in the window, and a handback judged on a reused listing never sees it.
  const thread = (attempts: { attempt: number; comments: unknown[] }[], tail: { comments: unknown[]; code?: number } | undefined, code = 0) =>
    [
      ...attempts.map(({ attempt, comments }) => ({
        // `--paginate` because that is what a comment READ carries. Without it the
        // verified receipt post -- same node, same endpoint, no pagination -- matched
        // these needles too and consumed an attempt, so which read got the tail was an
        // accident of how many writes the script happened to make.
        match: ["api", "issues/987/comments", "--paginate"],
        attempt,
        stdout: JSON.stringify(comments),
      })),
      ...(tail === undefined
        ? []
        : [{ match: ["api", "issues/987/comments", "--paginate"], stdout: JSON.stringify(tail.comments), code: tail.code ?? 0 }]),
    ];
  const NODE = {
    match: ["api", "issues/987"],
    stdout: JSON.stringify({ state: "open", labels: [{ name: "atomaton/in-progress" }] }),
  };
  const NO_PRS = { match: ["pr", "list", "parent-issue="], stdout: "[]" };
  const NO_LINKS = {
    match: ["api", "graphql"],
    stdout: JSON.stringify({
      data: { repository: { issueOrPullRequest: { __typename: "Issue", parent: null, subIssues: { nodes: [] }, closedByPullRequestsReferences: { nodes: [] }, timelineItems: { nodes: [] } } } },
    }),
  };
  const runs = (listed: unknown[]) => ({ match: ["run", "list"], stdout: JSON.stringify(listed) });
  const WRITES = [
    { match: ["--method", "DELETE"] },
    { match: ["issue", "comment"] },
    { match: ["issue", "edit"] },
    { match: ["label"] },
  ];

  function stop(attemptComments: { attempt: number; comments: unknown[] }[], tail: { comments: unknown[]; code?: number } | undefined, listed: unknown[]) {
    const configDir = makeConfigDir({});
    try {
      return runWithFakeGh(scriptPath("request-stop.ts"), ARGS, {
        cwd: configDir,
        env: { GITHUB_REPOSITORY: "owner/repo" },
        rules: [...COMMENT_READBACK_RULES, ...thread(attemptComments, tail), NODE, NO_PRS, NO_LINKS, runs(listed), ...WRITES],
      });
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  }
  const posted = (r: ReturnType<typeof stop>) => commentWrites(r.ghCalls).map((write) => write.body);
  /** Every turn-label write the run made, in either direction. */
  const moved = (r: ReturnType<typeof stop>) => [...addedLabels(r.ghCalls), ...removedLabels(r.ghCalls)];

  test("the stranded-ask handback posts and moves the labels when nothing newer took the turn", () => {
    const r = stop(
      [
        { attempt: 1, comments: [ask] },
        { attempt: 2, comments: [ask] },
        { attempt: 3, comments: [ask] },
      ],
      { comments: [ask] },
      [],
    );
    expect(r.status).toBe(0);
    // Read → judge → write (#1066): three reads happen before the judgment — the park's,
    // the standing ask's, and the work tree's — and the judgment makes its own fourth,
    // which the notice follows. The tail in this file's `thread()` fixture IS that fourth
    // read, so the "claimed in the window" case below puts a claim on it that the
    // before never saw; a handback judged on a reused listing never reads it. The fifth
    // is the holding read the receipt's own sentence is written from (#1051).
    expect(r.ghCalls.filter((call) => call.includes("--paginate") && call.join(" ").includes("/comments"))).toHaveLength(5);
    expect(threadReadPrecedes(r.ghCalls, (call) => call[0] === "issue" && call[1] === "comment")).toBe(true);
    expect(posted(r), "the receipt, then the record").toHaveLength(2);
    expect(addedLabels(r.ghCalls)).toContain("atomaton/waiting-for-person");
  });

  test("a run that claimed the ask in the window stands the stranded handback down", () => {
    const r = stop(
      [{ attempt: 1, comments: [ask] }, { attempt: 2, comments: [ask] }, { attempt: 3, comments: [ask] }],
      {
        comments: [
          ask,
          // A claim on the machinery marker: a run took the ask over between the
          // standing-ask read and the write. The ask holds one took line in place —
          // the judgment's in-place check is what reads it, against run `0`.
          { id: 501, body: "<!-- atomaton:took=500 run=99 -->", created_at: minutesAgo(1), user: { type: "Bot" } },
        ],
      },
      [],
    );
    expect(r.status).toBe(0);
    expect(posted(r), "the receipt only — no stranded-ask record over a run in flight").toHaveLength(1);
    expect(moved(r)).toEqual([]);
    expect(r.stderr).toContain("stands down");
  });

  test("a newer dispatch on the thread stands the stranded handback down", () => {
    const r = stop(
      [{ attempt: 1, comments: [ask] }, { attempt: 2, comments: [ask] }, { attempt: 3, comments: [ask] }],
      {
        comments: [
          ask,
          {
            id: 503,
            body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting on this issue.",
            created_at: minutesAgo(1),
            user: { type: "Bot" },
          },
        ],
      },
      [],
    );
    expect(r.status).toBe(0);
    expect(posted(r)).toHaveLength(1);
    expect(moved(r)).toEqual([]);
  });

  test("an unreadable thread stands the stranded handback down", () => {
    const r = stop(
      [{ attempt: 1, comments: [ask] }, { attempt: 2, comments: [ask] }, { attempt: 3, comments: [ask] }],
      { comments: [], code: 1 },
      [],
    );
    expect(r.status).toBe(0);
    expect(posted(r)).toHaveLength(1);
    expect(moved(r)).toEqual([]);
  });

  /**
   * The park's exception: a newer turn parked on the thread (its own `waiting`
   * ending, the newest event) does not stand the park's ending down. The park exit
   * is not gated by the judgment — the person's `/stop` is what the machinery
   * dispatches over — and the ending and the labels write anyway.
   */
  test("the park ends even with a newer turn parked on the thread", () => {
    const parked = [
      ask,
      { id: 501, body: "<!-- atomaton:took=500 run=4000 -->", created_at: minutesAgo(80), user: { type: "Bot" } },
      {
        id: 502,
        body: "<!-- atomaton:agent=engineer -->\n<!-- atomaton:ended=waiting answers=500 run=4000 -->\nWaiting on the children.",
        created_at: minutesAgo(85),
        user: { type: "Bot" },
      },
      // A newer turn parked after this one: the newest event is a `waiting` ending
      // that is not the park's — the shape the judgment stands a handover down on.
      {
        id: 503,
        body: "<!-- atomaton:agent=engineer -->\n<!-- atomaton:ended=waiting answers=505 run=44 -->\nThe newer turn parked on its own wait.",
        created_at: minutesAgo(1),
        user: { type: "Bot" },
      },
    ];
    const r = stop(
      [{ attempt: 1, comments: parked }, { attempt: 2, comments: parked }, { attempt: 3, comments: parked }],
      { comments: parked },
      [],
    );
    expect(r.status).toBe(0);
    const bodies = posted(r);
    expect(bodies).toHaveLength(2);
    expect(ENDED_TAG.readProse(bodies[1] ?? "")).toEqual({ verb: "stopped", answers: ASK, run: 0 });
    expect(addedLabels(r.ghCalls)).toContain("atomaton/waiting-for-person");
  });
});

/**
 * Whether the receipt is news to the person who typed `!stop` (#994).
 *
 * The `!stop` triggers this comment, and the stopped run reports seconds later,
 * mentioning the same person. When that person asked for the work, the receipt has
 * nothing they need — but the tag still has to go out, because a running job learns of
 * a stop only by polling for it.
 */
describe("request-stop.ts and the person who typed it", () => {
  const NOW = Date.now();
  /**
   * A run in flight: the dispatch marker, and the claim the run wrote when it started.
   *
   * The claim is what the receipt's sentence about a run is judged on (#1051) — a marker
   * alone is a request nobody has picked up yet, and a run that has not started polls for
   * a stop from its own start.
   */
  const RUNNING_THREAD = JSON.stringify([
    {
      id: 700,
      body: "<!-- atomaton:dispatch=engineer -->",
      created_at: new Date(NOW - 60_000).toISOString(),
      user: { type: "Bot" },
    },
    {
      id: 701,
      body: "<!-- atomaton:took=700 run=7 -->",
      created_at: new Date(NOW - 59_000).toISOString(),
      user: { type: "Bot" },
    },
  ]);
  const OF_OCTOCAT = {
    match: ["api", "issues/900"],
    stdout: JSON.stringify({ state: "open", body: "<!-- atomaton:notify=octocat -->", labels: [] }),
  };
  const NO_PRS = { match: ["pr", "list", "parent-issue="], stdout: "[]" };
  const NO_LINKS = {
    match: ["api", "graphql"],
    stdout: JSON.stringify({
      data: {
        repository: {
          issueOrPullRequest: {
            __typename: "Issue",
            parent: null,
            subIssues: { nodes: [] },
            closedByPullRequestsReferences: { nodes: [] },
            timelineItems: { nodes: [] },
          },
        },
      },
    }),
  };
  const RULES = [
    OF_OCTOCAT,
    NO_PRS,
    NO_LINKS,
    { match: ["run", "list"], stdout: "[]" },
    { match: ["--method", "DELETE"] },
    { match: ["issue", "comment"] },
    { match: ["issue", "edit"] },
    { match: ["label"] },
  ];

  function stop(commenter: string, env: Record<string, string> = {}) {
    const configDir = makeConfigDir({});
    try {
      return runWithFakeGh(
        scriptPath("request-stop.ts"),
        ["--number", "900", "--comment-id", "7001", "--commenter", commenter],
        { cwd: configDir, env: { GITHUB_REPOSITORY: "owner/repo", ...env }, rules: [...COMMENT_READBACK_RULES, ...RULES] },
      );
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  }

  /** The comment writes, whichever spelling each one used — see `commentWrites`. */
  const posts = (r: ReturnType<typeof stop>) => {
    const writes = commentWrites(r.ghCalls);
    return { calls: writes.map((write) => write.number), bodies: writes.map((write) => write.body) };
  };

  test("the person the run will report to is sent the stop request without the receipt", () => {
    const r = stop("octocat");
    // A suppressed receipt is not a failed post: the stop landed, and the step says so.
    expect(r.status).toBe(0);
    expect(posts(r).calls).toHaveLength(1);
    expect(posts(r).bodies[0]).toContain(STOP_TAG.write("requested"));
    // The line GitHub draws, with none of the receipt's news — that is the run's to say.
    expect(posts(r).bodies[0]).toContain("Atomaton: stop requested.");
    expect(posts(r).bodies[0]).not.toContain("was removed");
  });

  test("anybody else still gets the receipt", () => {
    const r = stop("hubot");
    expect(r.status).toBe(0);
    expect(posts(r).bodies[0]).toContain("stop requested");
  });

  // The deleted comment's other commands are preserved on the receipt and exist nowhere
  // else, so that receipt is posted even when its reader is the person a run will report
  // to: suppressing it would delete the person's own words without a copy (#297).
  test("a stop that also carried commands still says what became of them", () => {
    const r = stop("octocat", { ATOMATON_COMMENT_BODY: "/stop\n/reviewer" });
    expect(r.status).toBe(0);
    expect(posts(r).bodies[0]).toContain("not acted on");
  });
});

/**
 * The order the receipt's arrival and the comment's removal are in (#1126).
 *
 * The receipt is where the removed comment's own text is preserved, so the removal has to
 * come after it — and only after the receipt has been READ BACK. Before this, the delete
 * ran first: a root post that failed took the person's words with it, and the step went
 * green saying only "could not post the stop request" while the text it was supposed to
 * preserve was already gone.
 *
 * `!stop` on a node with nothing running, so the receipt is posted in full — the
 * suppression branch would not exercise the post at all.
 */
describe("request-stop.ts, the receipt, and the delete", () => {
  const IDLE_THREAD = "[]";
  const NODE = JSON.stringify({ state: "open", labels: [] });
  const NO_PRS = { match: ["pr", "list", "parent-issue="], stdout: "[]" };
  const NO_LINKS = {
    match: ["api", "graphql"],
    stdout: JSON.stringify({
      data: {
        repository: {
          issueOrPullRequest: {
            __typename: "Issue",
            parent: null,
            subIssues: { nodes: [] },
            closedByPullRequestsReferences: { nodes: [] },
            timelineItems: { nodes: [] },
          },
        },
      },
    }),
  };
  const RULES = [
    { match: ["api", "issues/900/comments"], stdout: IDLE_THREAD },
    { match: ["api", "issues/900"], stdout: NODE },
    NO_PRS,
    NO_LINKS,
    { match: ["run", "list"], stdout: "[]" },
    { match: ["--method", "DELETE"] },
    { match: ["issue", "comment"] },
    { match: ["issue", "edit"] },
    { match: ["label"] },
  ];

  /** `overrides` are what a test wants to fail; they are matched before the defaults. */
  function stop(overrides: { match: string[]; stdout?: string; code?: number }[] = []) {
    const configDir = makeConfigDir({});
    try {
      return runWithFakeGh(
        scriptPath("request-stop.ts"),
        ["--number", "900", "--comment-id", "7001", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [...overrides, ...COMMENT_READBACK_RULES, ...RULES],
        },
      );
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  }

  const deletes = (r: ReturnType<typeof stop>) => r.ghCalls.filter((call) => call.includes("--method") && call.includes("DELETE"));

  test("the receipt is posted, read back, and only then is the comment removed", () => {
    const r = stop();
    expect(r.status).toBe(0);
    const postAt = r.ghCalls.findIndex((call) => call.includes("POST") && call.join(" ").includes("/comments"));
    // The read-back is a GET of the comment the post returned, by its id: the fake answers
    // with what was just written, which is the check `commentOnVerified` makes.
    const readAt = r.ghCalls.findIndex((call) => call.join(" ").includes("/issues/comments/900001"));
    const deleteAt = r.ghCalls.findIndex((call) => call.includes("--method") && call.includes("DELETE"));
    expect(postAt).toBeGreaterThan(-1);
    expect(readAt).toBeGreaterThan(postAt);
    expect(deleteAt).toBeGreaterThan(readAt);
    // And the body read back is the receipt itself, not merely a comment that exists.
    const posted = commentWrites(r.ghCalls).map((write) => write.body).join("\n");
    expect(posted).toContain(STOP_TAG.write("requested"));
    expect(posted).toContain("is removed once this receipt is posted");
  });

  /**
   * The failure this exists for: nothing was posted on the root, so there is no
   * preserved copy of the comment anywhere. Deleting it anyway loses the words the
   * receipt was going to keep.
   */
  test("a receipt that did not land leaves the comment where it is, and fails the step", () => {
    const r = stop([{ match: ["--method", "POST", "comments"], code: 1, stdout: "gh: server error" }]);
    expect(deletes(r)).toEqual([]);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("::error::");
  });

  /**
   * A post that answered zero is not the same as a receipt on the thread. The read-back is
   * what tells them apart, and it is what the delete waits for.
   */
  test("a receipt that did not read back as written is not taken as landed", () => {
    const r = stop([{ match: ["api", "issues/comments/", ".body"], stdout: "a different body entirely" }]);
    expect(deletes(r)).toEqual([]);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("::error::");
    // The receipt answered with an id, so it may be on the thread saying the removal
    // follows it. That is a claim about the comment, and the comment stayed: the thread is
    // told so, and the step does not report "nothing was posted" over a post that happened.
    expect(r.stderr).toContain("did not read back as it was written");
    expect(r.stderr).not.toContain("nothing was posted");
    const bodies = commentWrites(r.ghCalls).map((write) => write.body);
    expect(bodies.some((body) => body.includes("could not be removed"))).toBe(true);
  });

  /**
   * And the other half of the same order: the receipt said the removal follows it, so a
   * removal that did not happen has to be said on the thread too. A log line nobody reads
   * is not a correction.
   */
  test("a removal that failed is corrected on the thread", () => {
    const r = stop([{ match: ["--method", "DELETE"], code: 1, stdout: "gh: forbidden" }]);
    expect(r.status).toBe(0);
    const bodies = commentWrites(r.ghCalls).map((write) => write.body);
    expect(bodies.join("\n")).toContain("could not be removed");
    // Not a second stop request: the first one already went out.
    expect(bodies.find((body) => body.includes("could not be removed")) ?? "").not.toContain(
      STOP_TAG.write("requested"),
    );
  });
});
