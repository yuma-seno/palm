import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importable, runWithFakeGh, scriptPath, type FakeGhRule } from "../../entrypoints/machinery/testing/harness.ts";
import { claimOnMarkerBody } from "../../entrypoints/machinery/claim-turn.ts";

/**
 * dispatch.test.ts — how `dispatchRunner` classifies a dispatch in the ops log.
 *
 * The op name is the ONE structured signal `chain_continues` reads
 * (`ops-log.ts`), so the classification is load-bearing twice over: the audit
 * trail, and the result comment's claim about whether anything runs next. The
 * default is a comparison against the node the run sits on; `continuesChain` is
 * the caller's override for the dispatch that comparison cannot see — a merged
 * pull request's re-invocation of the issue it delivers, which is neither on the
 * run's node nor under it, and is exactly the run's own outcome.
 *
 * Run through a subprocess, like `aggregation.test.ts`: mutating PATH and
 * calling a `gh`-shelling function in the long-lived bun:test process has given
 * wrong results before.
 */

const LIB_DIR = import.meta.dir;

interface Run {
  ops: Record<string, unknown>[];
  dispatched: boolean;
}

function run(opts: { type: string; number: string; target: number; continuesChain?: boolean }): Run {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-dispatch-"));
  const opsLog = join(dir, "ops.log");
  const shim = join(dir, "shim.ts");
  writeFileSync(
    shim,
    `import { dispatchRunner } from "${importable(join(LIB_DIR, "dispatch.ts"))}";
const outcome = dispatchRunner({
  context: "dispatch.test.ts",
  agent: "engineer",
  type: "${opts.type}",
  number: ${opts.target},
  repo: "owner/repo",
  claim: { kind: "comment", id: 7 },
 ${opts.continuesChain ? "continuesChain: true," : ""}
});
console.log(outcome);
`,
  );
  // The target must be open (`mayStartWorkOn`), and the dispatch itself is one
  // `workflow run`. A dispatch carrying a claim posts no marker and runs no ordering
  // check — its claim is verified against the thread instead (#285), so the fixture
  // answers that read with a `waiting` turn event that answers no ask: the state a
  // validation dispatch is still owed. Endings carry `answers=`/`run=` now (#285) — an
  // old-format ending is unreadable, which is the migration's own rule. The comments rule
  // is listed BEFORE the state rule, whose path is a substring of the comments path too.
  const rules: FakeGhRule[] = [
    {
      match: ["api", `repos/owner/repo/issues/${opts.target}/comments`],
      stdout: JSON.stringify([{ id: 7, body: "<!-- atomaton:ended=waiting answers=0 run=0 -->", user: { type: "Bot" } }]),
    },
    { match: ["api", `repos/owner/repo/issues/${opts.target}`], stdout: JSON.stringify({ state: "open" }) },
    { match: ["workflow", "run", "atomaton-runner.yml"], stdout: "" },
  ];
  try {
    const r = runWithFakeGh(shim, [], {
      rules,
      env: {
        TYPE: opts.type,
        NUMBER: opts.number,
        ATOMATON_OPS_LOG: opsLog,
      },
    });
    expect(r.stdout.trim()).toBe("dispatched");
    const ops = readFileSync(opsLog, "utf8")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    return { ops, dispatched: true };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("dispatchRunner's ops-log classification", () => {
  test("a dispatch onto the node this run sits on is `dispatch`", () => {
    const { ops } = run({ type: "issue", number: "300", target: 300 });
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ op: "dispatch", target: "issue", agent: "engineer", number: 300 });
  });

  test("a dispatch onto another node from a pull request run is `dispatch-elsewhere`", () => {
    const { ops } = run({ type: "issue", number: "802", target: 300 });
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ op: "dispatch-elsewhere", target: "issue", agent: "engineer", number: 300 });
  });

  test("continuesChain records the run's own conclusion as `dispatch` wherever it lands", () => {
    // The post-merge restart: the run sits on pull request #802, the run it wakes
    // sits on issue #300, and the dispatch is the merge's own outcome. This is the
    // case the node comparison gets wrong and the caller has to name.
    const { ops } = run({ type: "issue", number: "802", target: 300, continuesChain: true });
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ op: "dispatch", target: "issue", agent: "engineer", number: 300 });
  });
});

/**
 * dispatch.test.ts — the claim's verification (#283, #1230).
 *
 * A dispatch carrying a `claim` says the thread still waits for what it delivers, and
 * says WHICH request that is: a comment by id, or the node's own body. That replaced a
 * boolean `answersRequest` beside an optional `ask` id, where "answers a request" and
 * "names no request" could be written together and the module's answer was one log line
 * (#1230). The verification lives in `verifyClaim`, which reads the thread and refuses
 * when the ball has moved on — and, for a body claim, notices when the request cannot be
 * identified at all. #282 is the case: while validation
 * polled CI, the run handed off to the reviewer, that reviewer reviewed and returned
 * the ball — and validation then dispatched the same reviewer onto the same head
 * again, posting no marker and so leaving the thread silent about who started it.
 *
 * A `returned` verdict is two facts wearing one event, and the gate tells them apart:
 * the reviewer's own verdict on the head (#282, refused) against the engineer's fix
 * report with no directive of its own — the ordinary fix cycle, whose green
 * validation routes the push to the reviewer whose directive it answered (#211), and
 * whose red validation sends the engineer back to fix CI. The verdict comment names
 * its author (`atomaton:agent`); whether that verdict still stands is not in the
 * thread at all, so validation passes it (`verdictPassed`).
 *
 * Run through a subprocess like the classification tests above.
 */

const WAITING = { id: 7, body: "<!-- atomaton:ended=waiting answers=0 run=0 -->", user: { type: "Bot" } };
const HANDOFF = { id: 7, body: "<!-- atomaton:ended=handoff answers=0 run=0 -->", user: { type: "Bot" } };

/**
 * A person's command as the ask a validation dispatch quotes: the dispatch names its
 * id, the run it starts claims it, and its answer closes it (#285).
 */
const COMMAND = (id: number, agent: string) => ({ id, body: `/${agent}`, user: { type: "User" } });
const CLAIM = (id: number, ask: number, run: number) => ({
  id,
  // As the runner writes it: the tags, then the line a person reads (#349).
  body: `<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:took=${ask} run=${run} -->\nAtomaton: claimed this turn.`,
  user: { type: "Bot" },
});
/** The push comment `commit_and_push` posts as the ask the re-validated run claims (#285). */
const PUSH_COMMENT = (id: number) => ({
  id,
  body: `<!-- atomaton:llm-context=exclude -->\nAtomaton: pushed abc1234 to this pull request. Running CI; the result routes what happens next.`,
  user: { type: "Bot" },
});
const RESULT = (id: number, o: { agent?: string; verb: string; answers: number; run: number }) => ({
  id,
  body: [
    ...(o.agent ? [`<!-- atomaton:agent=${o.agent} -->`] : []),
    `<!-- atomaton:ended=${o.verb} answers=${o.answers} run=${o.run} -->`,
  ].join("\n"),
  user: { type: "Bot" },
});

/** The thread a `waiting`-thread test reads, as one `gh` rule. */
function threadRule(target: number, comments: unknown[]): FakeGhRule {
  return { match: ["api", `repos/owner/repo/issues/${target}/comments`], stdout: JSON.stringify(comments) };
}

function runAnswers(opts: {
  target: number;
  thread: FakeGhRule[];
  probeId?: number;
  agent?: string;
  verdictPassed?: boolean;
  /** The ask comment id the dispatch quotes (#285), when it answers a comment. */
  ask?: number;
  /** Which carrier the request lives on (#1230): a comment's id, or the node's body. */
  claim?: "comment" | "body";
}): { outcome: string; stderr: string; ghCalls: string[][] } {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-dispatch-"));
  const opsLog = join(dir, "ops.log");
  const shim = join(dir, "shim.ts");
  writeFileSync(
    shim,
    `import { dispatchRunner } from "${importable(join(LIB_DIR, "dispatch.ts"))}";
const outcome = dispatchRunner({
  context: "dispatch.test.ts",
  agent: ${JSON.stringify(opts.agent ?? "reviewer")},
  type: "pr",
  number: ${opts.target},
  repo: "owner/repo",
  claim: ${opts.claim === "body" ? `{ kind: "body", agent: ${JSON.stringify(opts.agent ?? "reviewer")} }` : `{ kind: "comment", id: ${opts.ask ?? 1} }`},
  ${opts.probeId !== undefined ? `freshnessProbeId: ${opts.probeId},` : ""}
  ${opts.verdictPassed !== undefined ? `verdictPassed: ${opts.verdictPassed},` : ""}
});
console.log(outcome);
`,
  );
  const rules: FakeGhRule[] = [
    ...opts.thread,
    { match: ["api", `repos/owner/repo/issues/${opts.target}`], stdout: JSON.stringify({ state: "open" }) },
    { match: ["workflow", "run", "atomaton-runner.yml"], stdout: "" },
  ];
  try {
    const r = runWithFakeGh(shim, [], { rules, env: { TYPE: "pr", NUMBER: "802", ATOMATON_OPS_LOG: opsLog } });
    return { outcome: r.stdout.trim(), stderr: r.stderr, ghCalls: r.ghCalls };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("the answers-request check (#285)", () => {
  test("a thread still waiting (`waiting`) is dispatched, and posts no marker", () => {
    const { outcome, ghCalls } = runAnswers({ target: 300, thread: [threadRule(300, [WAITING])] });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(true);
    // An answers-request dispatch makes no marker: the request it answers is not one
    // it is making, and a second marker for one turn is what the marker check exists
    // to refuse.
    expect(ghCalls.some((call) => call.includes("POST"))).toBe(false);
  });

  test("a reviewer's own verdict on the quoted ask is refused — the #282 repro", () => {
    // The racing validations' thread, in order: the `waiting` ending that opened the
    // pull request (the ask both validations quote), the first run's claim of it, and
    // that reviewer's own verdict answering it. The dispatch would re-deliver exactly
    // the judgement the thread already holds, and the caller's green verdict confirms
    // it rather than refuting it.
    const comments = [WAITING, CLAIM(2, 1, 9), RESULT(3, { agent: "reviewer", verb: "done", answers: 1, run: 9 })];
    const { outcome, stderr, ghCalls } = runAnswers({
      target: 300,
      ask: 1,
      thread: [threadRule(300, comments)],
      verdictPassed: true,
    });
    expect(outcome).toBe("superseded");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    // Quiet by design: nothing posted, nothing to take back. One log line is the
    // account, and it says what resolved.
    expect(ghCalls.some((call) => call.includes("POST") || call.includes("DELETE"))).toBe(false);
    expect(stderr).toContain("no longer waiting");
  });

  test("a green validation after a fix push dispatches the reviewer — the fix cycle (#211)", () => {
    // The ordinary shape the first cut of this gate broke: the reviewer's directive
    // sent the engineer to fix, the engineer pushed and ended with no directive of
    // its own (`ended=done`), and the green validation routes that push to the
    // reviewer whose directive it answered. The ask quoted here is the push comment
    // `commit_and_push` posted for exactly this dispatch — fresh, so no earlier
    // claim holds it and the claim race cannot eat the cycle (quoting the
    // engineer's own ask did exactly that, once). The check's own question: the
    // engineer's return is not the reviewer's verdict, and the reviewer has not
    // spoken on this work at all.
    const comments = [
      COMMAND(1, "engineer"),
      CLAIM(2, 1, 9),
      RESULT(3, { agent: "engineer", verb: "done", answers: 1, run: 9 }),
      PUSH_COMMENT(4),
    ];
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      ask: 4,
      thread: [threadRule(300, comments)],
      verdictPassed: true,
    });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(true);
  });

  test("a red validation after a fix push sends the engineer back — the retry", () => {
    // The same thread with CI red: the engineer's "done" was wrong about its own
    // push, and the retry the verdict calls for is the one dispatch that can happen.
    const comments = [
      COMMAND(1, "engineer"),
      CLAIM(2, 1, 9),
      RESULT(3, { agent: "engineer", verb: "done", answers: 1, run: 9 }),
      PUSH_COMMENT(4),
    ];
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      ask: 4,
      agent: "engineer",
      thread: [threadRule(300, comments)],
      verdictPassed: false,
    });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(true);
  });

  test("a `returned` verdict the caller says nothing about is treated as standing", () => {
    // The conservative side of the fact validation supplies: an unrefuted verdict of
    // the dispatched agent's own stands, and #282's refusal survives a caller that
    // forgot `verdictPassed`.
    const comments = [COMMAND(1, "reviewer"), CLAIM(2, 1, 9), RESULT(3, { agent: "reviewer", verb: "done", answers: 1, run: 9 })];
    expect(runAnswers({ target: 300, ask: 1, thread: [threadRule(300, comments)] }).outcome).toBe("superseded");

    // A verdict comment that names no agent is treated the same way: unattributable
    // is not provably somebody else's, and the dispatch would still re-deliver a
    // judgement already on the thread.
    const anonymous = [COMMAND(1, "reviewer"), CLAIM(2, 1, 9), RESULT(3, { verb: "done", answers: 1, run: 9 })];
    expect(runAnswers({ target: 300, ask: 1, thread: [threadRule(300, anonymous)], verdictPassed: true }).outcome).toBe(
      "superseded",
    );
  });

  test("an unclaimed dispatch marker as the quoted ask is refused — a run is already coming", () => {
    // The marker is the machinery saying it started a run; until that run claims,
    // the ask it names is the marker itself, and a second dispatch for it would be a
    // second run on one node.
    const marker = [threadRule(300, [{ id: 1, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } }])];
    expect(runAnswers({ target: 300, ask: 1, thread: marker }).outcome).toBe("superseded");
  });

  test("a person's command is dispatched — validation is what starts it", () => {
    // A person's `/reviewer` on a pull request reaches validation, not a runner: no
    // dispatch is queued for the node, and this dispatch is the only thing that turns
    // the command into a run. Refusing it dropped every review a person asked for
    // (found when a /reviewer typed on a pull request started nothing).
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      ask: 3,
      thread: [threadRule(300, [COMMAND(3, "reviewer")])],
    });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(true);
  });

  test("a quoted ask claimed but unanswered goes — the race separates the runs at claim time", () => {
    // Two validations reached for one command; the first dispatch's run claimed it
    // and is working. Refusing here would strand the fix cycle the same shape — the
    // engineer's claimed-but-unreported ask, whose push this dispatch routes — so
    // the dispatch goes, and the two runs' claims for one ask are separated by id
    // when the runner claims: the older claim holds the turn, the newer run backs
    // off and reports nothing.
    const comments = [COMMAND(1, "reviewer"), CLAIM(2, 1, 9)];
    expect(runAnswers({ target: 300, ask: 1, thread: [threadRule(300, comments)] }).outcome).toBe("dispatched");
  });

  test("a thread the caller just handed off (`handed-off`) is dispatched — the reload keeps working", () => {
    // The reload quotes its own hand-off comment as the ask: claimed by nobody yet
    // (the dispatch IS what starts the run that claims it) and answered by nothing.
    const { outcome, ghCalls } = runAnswers({ target: 300, ask: 7, thread: [threadRule(300, [HANDOFF])] });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(true);
  });

  test("a thread that cannot be read is refused, not dispatched blind", () => {
    const { outcome, stderr, ghCalls } = runAnswers({
      target: 300,
      thread: [{ match: ["api", "repos/owner/repo/issues/300/comments"], code: 1, stdout: "gh: boom" }],
    });
    expect(outcome).toBe("superseded");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    expect(stderr).toContain("could not read the thread");
  });

  test("a thread with no turn events yet is dispatched — nothing has moved", () => {
    // A pull request whose body names a reviewer and whose thread is empty: the body
    // is not a comment and is deliberately not read as an event, so there is no
    // evidence the wait resolved and the dispatch is the one that should happen.
    const { outcome, ghCalls } = runAnswers({ target: 300, ask: 1, thread: [threadRule(300, [])] });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(true);
  });

  test("a thread longer than one page is read whole, not refused as unreadable", () => {
    // `--paginate` writes one JSON array per page back to back, which is not one
    // JSON document: parsed whole, page two made the read throw and the gate stand
    // down on a thread it could have judged. The fix cycle, arriving past the page
    // boundary, must still be dispatched.
    const page1 = [
      COMMAND(1, "engineer"),
      { id: 2, body: "chatter", user: { type: "User" } },
      { id: 3, body: "<!-- atomaton:dispatch=engineer -->", user: { type: "Bot" } },
    ];
    const page2 = [{ id: 4, body: "<!-- atomaton:agent=engineer -->\n<!-- atomaton:ended=done answers=3 run=9 -->\nFixed, pushed.", user: { type: "Bot" } }];
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      ask: 1,
      thread: [
        {
          match: ["api", "repos/owner/repo/issues/300/comments"],
          stdout: JSON.stringify(page1) + JSON.stringify(page2),
        },
      ],
      verdictPassed: true,
    });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(true);
  });

  test("a probe the read has not caught up with is retried, then judged on what it shows", () => {
    // The reload's lag: the handoff comment (id 99, the ask it quotes) is missing
    // from the first read, which would refuse the restart over an ask it cannot see.
    // The retry sees it: unclaimed, unanswered, nothing newer — the restart goes.
    const withoutProbe: unknown[] = [];
    const withProbe = [{ id: 99, body: "<!-- atomaton:ended=handoff answers=0 run=0 -->", user: { type: "Bot" } }];
    const { outcome } = runAnswers({
      target: 300,
      ask: 99,
      probeId: 99,
      thread: [
        { match: ["api", "repos/owner/repo/issues/300/comments"], attempt: 1, stdout: JSON.stringify(withoutProbe) },
        { match: ["api", "repos/owner/repo/issues/300/comments"], attempt: 2, stdout: JSON.stringify(withProbe) },
      ],
    });
    expect(outcome).toBe("dispatched");
  });

  test(
    "a probe that never becomes visible stands down",
    // The retry widens past bun's default 5s test timeout by design: 1s + 2s + 4s of
    // widening is what the marker check runs, and the point of the test is that the
    // whole of it is not enough.
    () => {
      const { outcome, stderr, ghCalls } = runAnswers({
        target: 300,
        ask: 99,
        probeId: 99,
        thread: [threadRule(300, [])],
      });
      expect(outcome).toBe("superseded");
      expect(ghCalls.some((call) => call[0] === "workflow")).toBe(false);
      // A read this run could not trust decides nothing, and that includes the
      // take-down: the ask may well be live and the read is what is wrong (#822).
      expect(ghCalls.some((call) => call.includes("DELETE"))).toBe(false);
      expect(stderr).toContain("could not be established");
    },
    15_000,
  );
});

/**
 * dispatch.test.ts — the request a pull request's own BODY carries (#1230).
 *
 * A pull request opened with a `/<agent>` line in its body asks for that agent, and
 * there is no comment on its thread to name the ask. The reader used to answer the NAME
 * and drop the carrier, so the dispatch went out with an empty `ask`, `refuseSupersededAsk`
 * refused it for naming nothing, and the refusal was one line in a log: green CI, no
 * reviewer, and nothing on the thread saying why — the reported case.
 *
 * The claim now names the body, and what is verified is the body's own question: does
 * this pull request still say it asks for this agent, and is the turn still one a verdict
 * may take? A request that cannot be identified any more is a NOTICE, not silence.
 */
describe("a request the pull request's body carries (#1230)", () => {
  /** The node's own body, as `readThread` reads it — the `--jq .body` read. */
  const body = (text: string): FakeGhRule => ({ match: ["api", "repos/owner/repo/issues/300", "--jq"], stdout: text });
  const bodyNames = (agent: string) => body(`/${agent}\n\nPart of #219`);

  const notice = (calls: string[][]): string =>
    calls
      .filter((call) => call[0] === "issue" && call[1] === "comment")
      .map((call) => call[call.indexOf("--body") + 1] ?? "")
      .join("\n");

  test("a body-named reviewer is dispatched, and the run mints its own ask", () => {
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      claim: "body",
      thread: [bodyNames("reviewer"), threadRule(300, [])],
    });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(true);
    // A body is not a comment: there is no id to claim, so the run mints its own marker
    // at claim time (#636) — the same shape a body-started run has always had.
    const dispatch = ghCalls.find((call) => call[0] === "workflow") ?? [];
    expect(dispatch.join(" ")).toContain("ask= ");
  });

  test("a body rewritten while CI ran starts nobody, and says so", () => {
    // `update_pr` is not the only way a body changes: a person can edit it. The request
    // the verdict was told to fulfil is not on the thread any more, and the old answer
    // was to start nobody and write nothing anywhere a person would look.
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      claim: "body",
      thread: [bodyNames("engineer"), threadRule(300, [])],
    });
    expect(outcome).toBe("unidentified");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    expect(notice(ghCalls)).toContain("could not be identified");
    expect(notice(ghCalls)).toContain("asks for `engineer` now, not the `reviewer`");
  });

  test("a body that asks for nobody at all is unidentified too", () => {
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      claim: "body",
      thread: [body("Part of #219"), threadRule(300, [])],
    });
    expect(outcome).toBe("unidentified");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    expect(notice(ghCalls)).toContain("no longer asks for any agent");
  });

  test("a newer comment request stands the dispatch down, quietly", () => {
    // A person said `/engineer` while CI ran. That comment is the live request and its
    // own validation is what delivers it; this one would re-deliver a superseded ask, so
    // it stays silent — the resolved case #283 says must not be restated on the thread.
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      claim: "body",
      thread: [bodyNames("reviewer"), threadRule(300, [{ id: 9, body: "/engineer", user: { type: "User" } }])],
    });
    expect(outcome).toBe("superseded");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    expect(ghCalls.some((call) => call.includes("POST") || call.includes("DELETE"))).toBe(false);
  });

  test("a turn already handed back to a person is not taken", () => {
    const done = { id: 9, body: "<!-- atomaton:ended=done answers=0 run=4 -->", user: { type: "Bot" } };
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      claim: "body",
      thread: [bodyNames("reviewer"), threadRule(300, [done])],
    });
    expect(outcome).toBe("superseded");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    expect(ghCalls.some((call) => call.includes("POST"))).toBe(false);
  });

  test("a thread the body claim depends on cannot be read: nobody starts, and a notice says so", () => {
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      claim: "body",
      thread: [{ match: ["api", "repos/owner/repo/issues/300/comments"], code: 1, stdout: "gh: boom" }],
    });
    expect(outcome).toBe("unidentified");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    expect(notice(ghCalls)).toContain("could not be read");
  });
});

/**
 * The command the machinery will never run (#822).
 *
 * A refused dispatch posts nothing, with one exception: where the ask it answers is a
 * person's COMMAND that nothing will ever take up, the comment comes down and its
 * author is told why. Left alone it sits on the thread looking like a request still
 * waiting for its turn — the `/reviewer` of #822, which a newer `/engineer` had already
 * taken the turn from, and which nothing on the machinery's paths could resolve.
 */
describe("the dead ask a refusal proves nothing will run (#822)", () => {
  /** The person's command as the API answers one by id, and the DELETE that follows. */
  const askRules = (id: number, agent = "reviewer"): FakeGhRule[] => [
    // First, because the fake is first-match-wins on substrings and a rule for the
    // comment's path answers a DELETE on that path too.
    { match: ["api", "--method", "DELETE", `issues/comments/${id}`], stdout: "" },
    { match: ["api", `repos/owner/repo/issues/comments/${id}`], stdout: JSON.stringify({ body: `/${agent}`, login: "mocha", type: "User" }) },
  ];

  const removed = (calls: string[][]): boolean => calls.some((call) => call.includes("DELETE"));

  const notice = (calls: string[][]): string =>
    calls
      .filter((call) => call[0] === "issue" && call[1] === "comment")
      .map((call) => call[call.indexOf("--body") + 1] ?? "")
      .join("\n");

  test("a person's command the newer one superseded is taken down, and its author told", () => {
    // #822's repro: `/reviewer` at 09:29:58 and `/engineer` at 09:30:13 on one pull
    // request. The validation for the reviewer's ask lands, finds a newer request on
    // the thread, and dispatches nobody — so nothing was ever going to act on it.
    //
    // The newer command arrives while the ball is a PERSON's here, and since #965 that
    // is the only way it can arrive at all: a comment written while a request of the
    // machinery's stands unclaimed — the 09:29:58 `/reviewer`'s own window — is removed
    // by the guard, with a notice. So it is a run that took the turn in between (the
    // claim and its answer below) that leaves a person free to supersede the old ask,
    // and the take-down is still what the thread needs to be told about.
    const comments = [
      COMMAND(1, "reviewer"),
      CLAIM(2, 99, 7),
      { id: 3, body: "<!-- atomaton:ended=done answers=99 run=7 -->\nAtomaton: did the other thing.", user: { type: "Bot" } },
      COMMAND(5, "engineer"),
    ];
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      ask: 1,
      thread: [{ match: ["api", "repos/owner/repo/issues/300/comments"], stdout: JSON.stringify(comments) }, ...askRules(1)],
    });
    expect(outcome).toBe("superseded");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    expect(removed(ghCalls)).toBe(true);
    const body = notice(ghCalls);
    expect(body).toContain("atomaton:llm-context=exclude");
    expect(body).toContain("atomaton:quotes=1");
    expect(body).toContain("@mocha");
    expect(body).toContain("/reviewer");
    expect(body).toContain("A newer command on this issue/PR");
  });

  test("a marker ask is machinery, so nothing is removed", () => {
    // The refused marker: `run-coming`, and the comment is the machinery saying a run
    // is on its way. Removing it would take the only record that one is.
    const marker = [{ id: 1, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } }];
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      ask: 1,
      thread: [{ match: ["api", "repos/owner/repo/issues/300/comments"], stdout: JSON.stringify(marker) }, ...askRules(1)],
    });
    expect(outcome).toBe("superseded");
    expect(removed(ghCalls)).toBe(false);
    expect(notice(ghCalls)).toBe("");
  });

  test("an ask the thread answered stays: the comment is the record of work that started", () => {
    const comments = [COMMAND(1, "reviewer"), CLAIM(2, 1, 9), RESULT(3, { agent: "reviewer", verb: "done", answers: 1, run: 9 })];
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      ask: 1,
      thread: [{ match: ["api", "repos/owner/repo/issues/300/comments"], stdout: JSON.stringify(comments) }, ...askRules(1)],
      verdictPassed: true,
    });
    expect(outcome).toBe("superseded");
    expect(removed(ghCalls)).toBe(false);
    expect(notice(ghCalls)).toBe("");
  });

  test("a dispatch onto a closed target takes the command down after its refusal notice", () => {
    // Nothing is ever dispatched onto a closed node, so the command that asked for
    // this run is a request nobody will answer. The refusal notice goes first: it is
    // the explanation, and the take-down says the other half.
    const state = { match: ["api", "repos/owner/repo/issues/300"], stdout: JSON.stringify({ state: "closed" }) };
    const { outcome, ghCalls } = runAnswers({
      target: 300,
      ask: 1,
      thread: [
        { match: ["api", "repos/owner/repo/issues/300/comments"], stdout: JSON.stringify([COMMAND(1, "reviewer")]) },
        state,
        ...askRules(1),
      ],
    });
    expect(outcome).toBe("refused-closed");
    expect(removed(ghCalls)).toBe(true);
    const bodies = ghCalls.filter((call) => call[0] === "issue" && call[1] === "comment").map((call) => call[call.indexOf("--body") + 1] ?? "");
    expect(bodies[0], "the refusal is what a person reads first").toContain("is closed");
    expect(bodies.join("\n")).toContain("comment carrying it was removed");
  });
});

/**
 * The refused hand-off (#194): a hand-off is a promise the dispatch either keeps or
 * withdraws. With `refusalEnding` the withdrawal is written on the thread, so the
 * thread's newest word stops being "a hand-off", which `runInFlight` reads as a run
 * working or coming, forever. Without it the notices stay the plain escalations they
 * always were.
 *
 * The record the withdrawal is written IN changed with #938: it was `ended=refused`, and
 * is now the `wrapped-up` handover record (#847). A refusal here is a handover that never
 * completed — no run claimed the ask — and a turn ending says how a TURN ended, which no
 * run in this case ever took. What the readers need is unchanged, and `wrapped-up` carries
 * it in the vocabulary written for it: nothing is running, nothing is coming, the ball is
 * a person's.
 */
describe("the refused hand-off (#194)", () => {
  function runHandoff(opts: {
    target: number;
    /** The target's state; `closed` is refused before the marker goes out. */
    state: "open" | "closed";
    /** The dispatch call itself fails after the marker is up. */
    workflowFails?: boolean;
    /** The listing never shows the marker, so the ordering check stands down. */
    markerNeverVisible?: boolean;
    withIdentity?: boolean;
    /** Rules listed ahead of the dispatch, for a call that is refused on its first try. */
    beforeDispatch?: FakeGhRule[];
    /** Comments already on the thread, oldest first; the dispatch's own marker follows them. */
    thread?: unknown[];
    /**
     * The `--repo` this dispatch names. `null` is the runner's own hand-off step, which
     * passes none — `dispatch-agent.ts` reads `--repo` and the step does not give it one.
     */
    repo?: string | null;
    /** Extra environment for the dispatch — `GITHUB_RUN_ID` is the run making the read. */
    env?: Record<string, string>;
  }): { outcome: string; stderr: string; ghCalls: string[][]; ops: Record<string, unknown>[] } {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-dispatch-refusal-"));
    const opsLog = join(dir, "ops.log");
    const shim = join(dir, "shim.ts");
    writeFileSync(
      shim,
      `import { dispatchRunner } from "${importable(join(LIB_DIR, "dispatch.ts"))}";
const outcome = dispatchRunner({
  context: "the engineer handed off",
  agent: "reviewer",
  type: "issue",
  number: ${opts.target},
  repo: ${opts.repo === null ? "undefined" : JSON.stringify(opts.repo ?? "owner/repo")},
  ${opts.withIdentity ? 'refusalEnding: { answers: 900, run: 42 },' : ""}
});
console.log(outcome);
`,
    );
    const rules: FakeGhRule[] = [
      // The marker POST, then the listing, then the state — first match wins, and the
      // state path is a substring of the comments paths.
      { match: ["api", `repos/owner/repo/issues/${opts.target}/comments`, "POST"], stdout: "555" },
      threadRule(
        opts.target,
        opts.markerNeverVisible
          ? []
          : [...(opts.thread ?? []), { id: 555, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } }],
      ),
      { match: ["api", `repos/owner/repo/issues/${opts.target}`], stdout: JSON.stringify({ state: opts.state }) },
      ...(opts.beforeDispatch ?? []),
      {
        match: ["workflow", "run", "atomaton-runner.yml"],
        ...(opts.workflowFails ? { code: 1, stdout: "boom" } : { stdout: "" }),
      } as FakeGhRule,
    ];
    try {
      const r = runWithFakeGh(shim, [], {
        rules,
        env: { TYPE: "issue", NUMBER: String(opts.target), ATOMATON_OPS_LOG: opsLog, ...opts.env },
      });
      // A refusal that never reached the dispatch writes no entry, so the file may not be there.
      const ops = existsSync(opsLog)
        ? readFileSync(opsLog, "utf8")
            .split("\n")
            .filter(Boolean)
            .map((line) => JSON.parse(line) as Record<string, unknown>)
        : [];
      return { outcome: r.stdout.trim(), stderr: r.stderr, ghCalls: r.ghCalls, ops };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  test("a closed target's refusal carries the ending when the chain is named", () => {
    const { outcome, ghCalls } = runHandoff({ target: 400, state: "closed", withIdentity: true });
    expect(outcome).toBe("refused-closed");
    const notice = ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(notice.join(" ")).toContain("<!-- atomaton:ended=refused answers=900 run=42 -->");
    expect(notice.join(" ")).toContain("llm-context=exclude");
    expect(notice.join(" ")).toContain("was not started");
    // No dispatch, and the marker was never posted: there is nothing to take back.
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    expect(ghCalls.some((call) => call.includes("DELETE"))).toBe(false);
  });

  test("without the chain identity the refusal stays a plain notice", () => {
    const { outcome, ghCalls } = runHandoff({ target: 400, state: "closed" });
    expect(outcome).toBe("refused-closed");
    const notice = ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(notice.join(" ")).toContain("was not started");
    expect(notice.join(" ")).not.toContain("atomaton:ended=");
  });

  /**
   * #1052: the answer to the dispatch call was lost. GitHub may have accepted it, and the
   * run it started has not claimed yet — the claim lands seconds later — so "was not
   * started … start it by hand" was written under a run that was already picking the turn
   * up, and the person reading it wrote a second request for the same work. The notice now
   * says what the thread says at the moment it is written, and the advice follows from it.
   */
  test("a lost answer does not tell a person the run was not started", () => {
    const lostAnswer: FakeGhRule = {
      match: ["workflow", "run"],
      code: 1,
      stdout: "HTTP 502: Bad Gateway",
    };
    const { outcome, ghCalls } = runHandoff({
      target: 400,
      state: "open",
      withIdentity: true,
      workflowFails: true,
      beforeDispatch: [lostAnswer],
    });
    expect(outcome).toBe("failed");
    const notice = (ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? []).join(" ");
    expect(notice).toContain("may have been started");
    expect(notice).not.toContain("was not started");
    expect(notice).not.toContain("Nothing will retry");
    // The thread was read at the notice, and its answer is what the advice is made of.
    expect(notice).toContain("shows a claim yet");
    expect(ghCalls.some((call) => call.includes("--paginate") && call.join(" ").includes("/comments"))).toBe(true);
  });

  test("a rejected dispatch takes its phantom marker back and settles the handover", () => {
    const { outcome, ghCalls } = runHandoff({ target: 400, state: "open", workflowFails: true, withIdentity: true });
    expect(outcome).toBe("failed");
    expect(ghCalls.some((call) => call.includes("DELETE") && call.join(" ").includes("comments/555"))).toBe(true);
    const notice = ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(notice.join(" ")).toContain("<!-- atomaton:handover=wrapped-up ask=900 run=42 -->");
    expect(notice.join(" ")).toContain("GitHub rejected the dispatch call");
    // The cause, quoted: #914's notice said only that GitHub had refused, and the person
    // who recovered it by hand could not tell a permission from a throttle.
    expect(notice.join(" ")).toContain("> boom");
    // And no ending: no turn was taken, so there is no turn to end (#938).
    expect(notice.join(" ")).not.toContain("atomaton:ended=");
    expect(notice.join(" ")).toContain("llm-context=exclude");
  });

  /**
   * The bound, and the record of it (#938).
   *
   * #914's dispatch was refused once and nothing tried again. A rate limit and a 5xx are
   * the refusals a second call clears, so they are retried within the bound — and each
   * attempt that failed is in the ops log, so a chain that took three tries and one that
   * took one are told apart. The attempt that SUCCEEDED writes no `dispatch-attempt`
   * entry: the `dispatch` entry below it is that call's record, and two entries for one
   * dispatch is what the op names' exact matching exists to avoid.
   */
  test("a transiently refused dispatch is retried, and the attempts are in the ops log", () => {
    const { outcome, ghCalls, ops } = runHandoff({
      target: 400,
      state: "open",
      beforeDispatch: [{ match: ["workflow", "run"], attempt: 1, code: 1, stdout: "HTTP 429: Too Many Requests" }],
    });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.filter((call) => call[0] === "workflow")).toHaveLength(2);
    // Nothing is posted for a refusal that sorted itself out.
    expect(ghCalls.some((call) => call[0] === "issue" && call[1] === "comment")).toBe(false);
    expect(ops.filter((entry) => entry.op === "dispatch-attempt")).toEqual([
      expect.objectContaining({ target: "issue", agent: "reviewer", number: 400, attempt: 1, rejection: "transient" }),
    ]);
    expect(ops.filter((entry) => entry.op === "dispatch")).toHaveLength(1);
  });

  /**
   * A permission is not a throttle: the same call would be refused again, so it is not
   * made again, and the person is told sooner with the cause (#938).
   */
  test("a permanent refusal is not retried", () => {
    const { outcome, ghCalls, ops } = runHandoff({
      target: 400,
      state: "open",
      withIdentity: true,
      beforeDispatch: [{ match: ["workflow", "run"], code: 1, stdout: "HTTP 403: Resource not accessible by integration" }],
    });
    expect(outcome).toBe("failed");
    expect(ghCalls.filter((call) => call[0] === "workflow")).toHaveLength(1);
    expect(ops.filter((entry) => entry.op === "dispatch-attempt")).toEqual([
      expect.objectContaining({ attempt: 1, rejection: "permanent" }),
    ]);
    const notice = ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(notice.join(" ")).toContain("> HTTP 403: Resource not accessible by integration");
    // One attempt: the notice must not claim it was retried.
    expect(notice.join(" ")).not.toContain("tried");
  });

  test(
    "an unconfirmable marker is taken back, and its refusal carries the ending",
    () => {
      const { outcome, ghCalls } = runHandoff({ target: 400, state: "open", markerNeverVisible: true, withIdentity: true });
      expect(outcome).toBe("unconfirmed");
      // Both the original marker and the repost come down: either appearing later
      // would sit in the thread as a request nobody claimed.
      expect(ghCalls.filter((call) => call.includes("DELETE") && call.join(" ").includes("comments/")).length).toBe(2);
      const notice = ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
      expect(notice.join(" ")).toContain("<!-- atomaton:ended=refused answers=900 run=42 -->");
      expect(notice.join(" ")).toContain("could not be confirmed");
    },
    15_000,
  );

  /**
   * #986: a request nothing is coming for is not a reason to refuse a dispatch.
   *
   * A dispatch that fails after its marker has gone out leaves that marker behind as a
   * request no run ever claimed, and a person's command can be stranded the same way when
   * the run its dispatch would have started never came. Both used to refuse every later
   * dispatch on the node — and the guard removed the person's comment too — so nobody could
   * move it at all (#984). `#985`'s judgement releases them: no run of the node is queued
   * or running, and the ask is past the grace.
   *
   * The dispatch's own run is listed as `#400` and still running. Without the exclusion
   * #985's review found, the presence read would answer "a run is coming" with the run that
   * is asking, and nothing would ever be released.
   */
  const ago = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();

  /** The three listings `liveRunForNode` reads, so "no run" is answered rather than failed. */
  const listings = (runs: { runner?: string; entry?: string; manual?: string } = {}): FakeGhRule[] => [
    { match: ["run", "list", "atomaton-runner.yml"], stdout: runs.runner ?? "[]" },
    { match: ["run", "list", "atomaton-entry.yml"], stdout: runs.entry ?? "[]" },
    { match: ["run", "list", "atomaton-manual-comment.yml"], stdout: runs.manual ?? "[]" },
  ];

  /** One `gh run list` answer, as `--json` prints it — see `node-lock.test.ts`. */
  const listing = (...runs: { title: string; status: string; id: number }[]): string =>
    JSON.stringify(runs.map((run) => ({ databaseId: run.id, displayTitle: run.title, status: run.status })));

  /** The read `takeDownPersonCommand` makes of the ask before it deletes it. */
  const askRead = (id: number, body: string, type: "User" | "Bot"): FakeGhRule => ({
    match: ["api", `issues/comments/${id}`, "--jq"],
    stdout: JSON.stringify({ body, login: "mocha", type }),
  });

  /** The dispatch's own run: in progress, and titled with the node it sits on. */
  const OWN_RUN = listing({ id: 900, title: "reviewer on #400", status: "in_progress" });

  test("a person's command nobody is coming for is taken down, and the dispatch goes", () => {
    const dead = { id: 300, body: "/engineer", user: { type: "User" }, created_at: ago(70) };
    const { outcome, ghCalls } = runHandoff({
      target: 400,
      state: "open",
      thread: [dead],
      env: { GITHUB_RUN_ID: "900" },
      beforeDispatch: [...listings({ runner: OWN_RUN }), askRead(300, "/engineer", "User")],
    });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(true);
    expect(ghCalls.some((call) => call.includes("DELETE") && call.join(" ").includes("comments/300"))).toBe(true);
    const notice = ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    const body = notice[notice.indexOf("--body") + 1] ?? "";
    expect(body).toContain("will never be run");
    expect(body).toContain("No run exists for this request");
  });

  /**
   * #1207: the dispatch that IS the run a stranded command is waiting for must not settle
   * that command.
   *
   * The patrol re-dispatches the agent a person's command named, and that dispatch meets
   * the same command on the thread with the same `release` verdict the patrol acted on.
   * Settling it deleted the command and told its author it would never be run — in the very
   * call that started the run executing it. Nothing has to be written in the old command's
   * place: the marker above it is the newer request, so the command stops standing on its
   * own.
   */
  test("a dead ask this dispatch is the run for is left on the thread, and the dispatch goes", () => {
    const dead = { id: 300, body: "/reviewer", user: { type: "User" }, created_at: ago(70) };
    const { outcome, ghCalls } = runHandoff({
      target: 400,
      state: "open",
      thread: [dead],
      env: { GITHUB_RUN_ID: "900" },
      // `askRead` is what a settling dispatch would read the command's body with: without
      // it the take-down would fail on an unreadable comment and take nothing down, and
      // the assertions below would pass on the code this test exists against.
      beforeDispatch: [...listings({ runner: OWN_RUN }), askRead(300, "/reviewer", "User")],
    });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(true);
    // The command stays: it is the instruction the run that just started is working from.
    expect(ghCalls.some((call) => call.includes("DELETE") && call.join(" ").includes("comments/300"))).toBe(false);
    // And nothing on the thread says the run for it is not coming.
    const bodies = ghCalls
      .filter((call) => call[0] === "issue" && call[1] === "comment")
      .map((call) => call[call.indexOf("--body") + 1] ?? "");
    expect(bodies.join("\n")).not.toContain("will never be run");
    expect(bodies.join("\n")).not.toContain("never taken up");
  });

  /**
   * #1207, end to end: the dispatch AND the claim of the run it starts.
   *
   * The dispatch's own half is the test above, but it is not the whole behaviour: the run
   * it starts claims the MARKER, and `claim-turn.ts` sweeps every person's command older
   * than the ask it took up — so the command the dispatch had just spared was removed
   * seconds later by the run's first step, with the same "will never be run" notice, and
   * the thread a person read afterwards was unchanged from before the fix. This runs both
   * steps, on the thread the dispatch itself leaves behind.
   */
  test("the run this dispatch starts leaves the command it executes alone", () => {
    const dead = { id: 300, body: "/reviewer", user: { type: "User" }, created_at: ago(70) };
    const handoff = runHandoff({
      target: 400,
      state: "open",
      thread: [dead],
      env: { GITHUB_RUN_ID: "900" },
      beforeDispatch: [...listings({ runner: OWN_RUN }), askRead(300, "/reviewer", "User")],
    });
    expect(handoff.outcome).toBe("dispatched");

    // The two facts the run starts from, taken from the calls the dispatch made rather
    // than restated here: the marker it posted, and the ask it told the runner to claim.
    const markerPost = handoff.ghCalls.find((call) => call.includes("POST"));
    const markerBody = (markerPost?.find((arg) => arg.startsWith("body=")) ?? "").slice("body=".length);
    expect(markerBody).toContain("atomaton:dispatch=reviewer");
    // The run claims the MARKER, not the command — which is why the command is older than
    // the ask the claim sweeps from, and why the sweep has to know what it is executing.
    const runnerCall = handoff.ghCalls.find((call) => call[0] === "workflow") ?? [];
    expect(runnerCall.find((arg) => arg.startsWith("ask="))).toBe("ask=555");

    const dir = mkdtempSync(join(tmpdir(), "atomaton-claim-after-dispatch-"));
    const outputFile = join(dir, "github_output");
    const marker = { id: 555, body: markerBody, user: { type: "Bot" } };
    const claimed = { id: 555, body: claimOnMarkerBody(markerBody, { ask: 555, run: 900 }), user: { type: "Bot" } };
    const thread = JSON.stringify([dead, marker]);
    const afterClaim = JSON.stringify([dead, claimed]);
    try {
      const claim = runWithFakeGh(
        scriptPath("claim-turn.ts"),
        ["--number", "400", "--ask", "555", "--run-id", "900", "--agent", "reviewer", "--type", "issue", "--repo", "owner/repo"],
        {
          rules: [
            // The DELETE first: a rule for the comment's own path answers a DELETE on it too.
            { match: ["api", "--method", "DELETE"], stdout: "" },
            {
              match: ["api", "issues/comments/300"],
              stdout: JSON.stringify({ body: "/reviewer", login: "mocha", type: "User" }),
            },
            { match: ["api", "issues/400/comments", "--paginate"], attempt: 1, stdout: thread },
            { match: ["api", "issues/comments/555", "--method", "PATCH"], stdout: "" },
            { match: ["api", "issues/400/comments", "--paginate"], attempt: 2, stdout: afterClaim },
            { match: ["api", "issues/400/comments", "--paginate"], attempt: 3, stdout: afterClaim },
            // The take-down's own fresh read, which a sweep that removed the command would
            // make before it removed it. Unused by the code this test wants.
            { match: ["api", "issues/400/comments", "--paginate"], attempt: 4, stdout: afterClaim },
            { match: ["issue", "comment"], stdout: "" },
          ],
          env: { GITHUB_REPOSITORY: "owner/repo", GITHUB_OUTPUT: outputFile },
        },
      );
      expect(claim.status).toBe(0);
      expect(readFileSync(outputFile, "utf8")).toContain("claimed=true");
      expect(claim.ghCalls.some((call) => call.includes("DELETE"))).toBe(false);
      expect(claim.ghCalls.some((call) => call[0] === "issue" && call[1] === "comment")).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a machinery ask nobody is coming for is settled with its wrapped-up record", () => {
    const dead = {
      id: 300,
      body: "<!-- atomaton:dispatch=reviewer -->\nAtomaton: `reviewer` starting on this issue.",
      user: { type: "Bot" },
      created_at: ago(70),
    };
    const { outcome, ghCalls } = runHandoff({
      target: 400,
      state: "open",
      thread: [dead],
      env: { GITHUB_RUN_ID: "900" },
      beforeDispatch: [...listings({ runner: OWN_RUN }), askRead(300, dead.body, "Bot")],
    });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(true);
    const record = ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(record[record.indexOf("--body") + 1] ?? "").toContain("<!-- atomaton:handover=wrapped-up ask=300 run=0 -->");
  });

  test("a dead ask with a run for the node queued is still refused", () => {
    // The other side of the judgement: a run IS coming, so the ask is live however old it
    // is, and the refusal is what keeps a second run off the node.
    const dead = { id: 300, body: "/engineer", user: { type: "User" }, created_at: ago(70) };
    const { outcome, ghCalls } = runHandoff({
      target: 400,
      state: "open",
      thread: [dead],
      env: { GITHUB_RUN_ID: "900" },
      beforeDispatch: listings({ entry: listing({ id: 901, title: "#400", status: "queued" }) }),
    });
    expect(outcome).toBe("refused-outstanding");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    expect(ghCalls.some((call) => call.includes("DELETE") && call.join(" ").includes("comments/555"))).toBe(true);
    expect(ghCalls.some((call) => call.includes("DELETE") && call.join(" ").includes("comments/300"))).toBe(false);
  });

  /**
   * #991's first review finding: the path #984 measured is the runner's own hand-off, whose
   * step passes no `--repo` (`atomaton-runner.yml`, "Dispatch next agent"), so `d.repo` is
   * `undefined` and `{owner}/{repo}` used to reach the judgement. `gh api` fills that
   * placeholder in; `gh run list --repo` does not, so the listing failed, the dead ask read
   * `unknown`, and the dispatch was refused — the node still stuck on the shape this work
   * exists for.
   *
   * The repository is therefore resolved before the judgement, from `GITHUB_REPOSITORY`
   * (which GitHub sets for every step) or the checkout's origin. The ask here is a dispatch
   * marker, the shape a failed dispatch leaves behind and the one #986 settles; the thread
   * is read at the placeholder path by the cleanup, and the judgement's listing is read
   * against a slug `gh` can answer.
   */
  test("a dispatch with no --repo still releases the dead ask, read against the repository it runs in", () => {
    const dead = {
      id: 300,
      body: "<!-- atomaton:dispatch=reviewer -->\nAtomaton: `reviewer` starting on this issue.",
      user: { type: "Bot" },
      created_at: ago(70),
    };
    const threadWithMarker = [dead, { id: 555, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } }];
    const { outcome, ghCalls } = runHandoff({
      target: 400,
      state: "open",
      repo: null,
      thread: [dead],
      env: { GITHUB_RUN_ID: "901", GITHUB_REPOSITORY: "owner/repo" },
      beforeDispatch: [
        // The calls still written as `gh` paths, in the order `gh` sees them: the marker
        // POST, the thread the check and the cleanup read, and the target's state. The
        // comments path contains the state path, so it is listed first.
        { match: ["api", "repos/{owner}/{repo}/issues/400/comments", "POST"], stdout: "555" },
        { match: ["api", "repos/{owner}/{repo}/issues/400/comments"], stdout: JSON.stringify(threadWithMarker) },
        { match: ["api", "repos/{owner}/{repo}/issues/400"], stdout: JSON.stringify({ state: "open" }) },
        { match: ["issue", "comment", "400"], stdout: "" },
        // `gh` answers `--repo {owner}/{repo}` with a 404: the placeholder is `gh api`'s
        // alone. This is the read that made every dead ask on the hand-off path `unknown`.
        { match: ["run", "list", "{owner}/{repo}"], code: 1, stdout: "HTTP 404: Not Found" },
        ...listings(),
        askRead(300, dead.body, "Bot"),
      ],
    });
    expect(outcome).toBe("dispatched");
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(true);
    // The judgement's own read, against a repository `gh` can resolve — not the placeholder.
    const listCalls = ghCalls.filter((call) => call[0] === "run" && call[1] === "list");
    expect(listCalls).toHaveLength(3);
    for (const call of listCalls) expect(call[call.indexOf("--repo") + 1]).toBe("owner/repo");
    const record = ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(record[record.indexOf("--body") + 1] ?? "").toContain("<!-- atomaton:handover=wrapped-up ask=300 run=0 -->");
  });

  /**
   * #991's second review finding: the record names the run that never took the ask, and
   * `0` when no run did. A hand-off's result comment carries the ending of the run that
   * handed OFF — `run=900`, answering the ask BEFORE it — and that id must not reach this
   * record: `handoverOfRun` reads a record by run id, so `endingLeftBy` would answer
   * "settled" about a run that ended normally.
   *
   * The ending cannot be read off the ask itself: `requestOutstanding` is `events.at(-1) ===
   * "asked"`, and a body carrying an ending folds to that ending, never to `asked` — so a
   * dispatch settles only an ask that carries none. What this pins is the reachable form of
   * the same trap: an ending elsewhere on the thread, whose run id a future reader might
   * reach for.
   */
  test("a run that ended elsewhere on the thread is not the run the settled record names", () => {
    const handedOff = {
      id: 280,
      body: "/engineer\n\n<!-- atomaton:ended=handoff answers=55 run=900 -->",
      user: { type: "Bot" },
      created_at: ago(80),
    };
    const dead = {
      id: 300,
      body: "<!-- atomaton:dispatch=reviewer -->\nAtomaton: `reviewer` starting on this issue.",
      user: { type: "Bot" },
      created_at: ago(70),
    };
    const { outcome, ghCalls } = runHandoff({
      target: 400,
      state: "open",
      thread: [handedOff, dead],
      env: { GITHUB_RUN_ID: "901" },
      beforeDispatch: [
        { match: ["issue", "comment", "400"], stdout: "" },
        ...listings(),
        askRead(300, dead.body, "Bot"),
      ],
    });
    expect(outcome).toBe("dispatched");
    const record = ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(record[record.indexOf("--body") + 1] ?? "").toContain("<!-- atomaton:handover=wrapped-up ask=300 run=0 -->");
    expect(record[record.indexOf("--body") + 1] ?? "").not.toContain("run=900");
  });
});

/**
 * The rejection a caller reports itself (#1059).
 *
 * Without a `refusalEnding`, `dispatchRunner` posts no notice: a hand-off's promise is not
 * what failed, and the caller holds the account. That is the aggregation gate, and until
 * `onRejected` existed its account was a job log nobody reads — the parent stayed open with
 * every child closed and no comment saying so. The callback is how the cause reaches the
 * caller that writes the notice, without changing any other caller's call.
 */
describe("a rejection reported to the caller that speaks for itself (#1059)", () => {
  function runReporting(opts: {
    state: "open" | "closed";
    /** Whether the `gh workflow run` call itself is refused. */
    refused?: boolean;
  }): { outcome: string; reported: string; ghCalls: string[][] } {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-dispatch-report-"));
    const shim = join(dir, "shim.ts");
    writeFileSync(
      shim,
      `import { dispatchRunner } from "${importable(join(LIB_DIR, "dispatch.ts"))}";
const reported: string[] = [];
const outcome = dispatchRunner({
  context: "the aggregation re-invoked the parent",
  agent: "atomaton",
  type: "issue",
  number: 500,
  repo: "owner/repo",
  markerCommentId: 555,
  onRejected: (failed) => { reported.push(failed.cause + "|" + failed.attempts); },
});
console.log(outcome);
console.log("reported:" + reported.join(","));
`,
    );
    const rules: FakeGhRule[] = [
      // The caller's own marker, which the ordering check probes for; the thread carries
      // the marker and no newer request, so the dispatch may go.
      threadRule(500, [{ id: 555, body: "<!-- atomaton:dispatch=atomaton -->", user: { type: "Bot" } }]),
      { match: ["api", "repos/owner/repo/issues/500"], stdout: JSON.stringify({ state: opts.state }) },
      opts.refused
        ? { match: ["workflow", "run"], code: 1, stdout: "HTTP 403: Resource not accessible by integration" }
        : { match: ["workflow", "run"], stdout: "" },
    ];
    try {
      const r = runWithFakeGh(shim, [], { rules });
      const [outcome, reported] = r.stdout.trim().split("\n");
      return { outcome: outcome ?? "", reported: reported ?? "", ghCalls: r.ghCalls };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  test("a refused call hands its cause and attempt count to the caller", () => {
    const { outcome, reported, ghCalls } = runReporting({ state: "open", refused: true });
    expect(outcome).toBe("failed");
    expect(reported).toBe("reported:HTTP 403: Resource not accessible by integration|1");
    // Nothing is posted and nothing deleted here: the caller's marker is the caller's.
    expect(ghCalls.some((call) => call[0] === "issue" && call[1] === "comment")).toBe(false);
    expect(ghCalls.some((call) => call.includes("DELETE"))).toBe(false);
  });

  test("a dispatch that started reports nothing", () => {
    const { outcome, reported } = runReporting({ state: "open" });
    expect(outcome).toBe("dispatched");
    expect(reported).toBe("reported:");
  });

  // Only the call being refused is a rejection. A closed target, an outstanding request and
  // an unconfirmable marker each have their own notice and their own answer.
  test("a refusal that never reached the call does not report a rejection", () => {
    const { outcome, reported } = runReporting({ state: "closed" });
    expect(outcome).toBe("refused-closed");
    expect(reported).toBe("reported:");
  });
});

/**
 * The evidence a dispatch leaves behind, and why it is a condition rather than a hope.
 *
 * `postDispatchMarker` failing used to be harmless: the dispatch went out with the
 * ordering check skipped. What that leaves is a run nobody can account for — no
 * `atomaton:dispatch` on the node for `wasLaunchedOn`, `mostRecentAgentOn` or the
 * guard to read, and no ask for the runner to claim, so `claim-turn.ts` cannot even
 * mint one and the run watch cannot tell a run that took no turn from a run that died.
 *
 * A dispatch that names an ask of its OWN is not in that position: the caller's comment
 * is the record, and the run's claim goes on it. It still goes out with the ordering
 * check skipped, which is what the hand-off has always done.
 */
describe("the dispatch's own evidence", () => {
  function runMarkerless(opts: {
    target: number;
    /** Post the dispatch's own marker rather than a caller supplying one. */
    ask?: number;
  }): { outcome: string; stderr: string; ghCalls: string[][] } {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-dispatch-no-marker-"));
    const shim = join(dir, "shim.ts");
    writeFileSync(
      shim,
      `import { dispatchRunner } from "${importable(join(LIB_DIR, "dispatch.ts"))}";
const outcome = dispatchRunner({
  context: "the aggregation re-invoked the parent",
  agent: "atomaton",
  type: "issue",
  number: ${opts.target},
  repo: "owner/repo",
  ${opts.ask === undefined ? "" : `ask: ${opts.ask},`}
});
console.log(outcome);
`,
    );
    const rules: FakeGhRule[] = [
      // The marker POST fails: a rate limit, a 5xx, a missing scope — the cause does not
      // matter, because what the dispatch has afterwards is the same nothing.
      { match: ["api", `repos/owner/repo/issues/${opts.target}/comments`, "POST"], code: 1, stdout: "API rate limit exceeded" },
      threadRule(opts.target, []),
      { match: ["api", `repos/owner/repo/issues/${opts.target}`], stdout: JSON.stringify({ state: "open" }) },
      { match: ["issue", "comment"], stdout: "" },
      { match: ["workflow", "run", "atomaton-runner.yml"], stdout: "" },
    ];
    try {
      const r = runWithFakeGh(shim, [], {
        rules,
        env: { TYPE: "issue", NUMBER: String(opts.target), ATOMATON_OPS_LOG: join(dir, "ops.log") },
      });
      return { outcome: r.stdout.trim(), stderr: r.stderr, ghCalls: r.ghCalls };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  test("a marker that could not be posted, and no ask of its own, dispatches nothing", () => {
    const { outcome, stderr, ghCalls } = runMarkerless({ target: 500 });
    expect(outcome).toBe("unconfirmed");
    // The whole point: `workflow_dispatch` never went out.
    expect(ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    // And a person is told, on the node, why nothing started.
    const notice = ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(notice.join(" ")).toContain("was not started");
    expect(notice.join(" ")).toContain("could not be confirmed");
    expect(stderr).toContain("could not be posted");
  });

  test("a dispatch whose caller named the ask still goes out, with the check skipped", () => {
    // The runner's hand-off: its own result comment is the record and the ask the
    // successor claims, so a marker that failed to post costs the ordering check and
    // nothing else. Refusing here would break every hand-off on a rate limit.
    const { outcome, ghCalls } = runMarkerless({ target: 500, ask: 900 });
    expect(outcome).toBe("dispatched");
    const dispatch = ghCalls.find((call) => call[0] === "workflow") ?? [];
    expect(dispatch.join(" ")).toContain("ask=900");
  });
});
