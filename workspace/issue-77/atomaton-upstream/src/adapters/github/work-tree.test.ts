import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FAKE_GH_IMPL } from "../../entrypoints/machinery/testing/fake-gh-env.ts";
import { COMMENT_READBACK_RULES, commentWrites, importable, runWithFakeGh } from "../../entrypoints/machinery/testing/harness.ts";
import { STOP_TAG } from "./tags.ts";

/**
 * `lastEnding`, as the subtree resume asks it of the real adapter with a fake `gh`
 * answering. The fold over the tag is one line; what this pins is the READ: the
 * comments arrive as whole objects from the shared `listComments` (so a body's end is
 * known), the walk is newest first, the guard's notice quoting a removed comment is
 * stepped over -- the removed text is verbatim, so an `atomaton:ended` tag inside it is
 * the DELETED author's words -- and a read that failed is not a thread that said nothing.
 */
const SRC = join(import.meta.dir, "work-tree.ts");

/** A page of comments in the shape the API returns: whole objects, bodies inside. */
function asComments(bodies: string[]): { id: number; body: string }[] {
  return bodies.map((body, i) => ({ id: i + 1, body }));
}

/**
 * What the read answered, as JSON carries it: `{readable: true, ending?}` or
 * `{readable: false, problem}`. `ending` is absent past JSON rather than `undefined`,
 * which is why these assertions say `{readable: true}` and not `ending: undefined`.
 */
interface ReadAnswer {
  readable: boolean;
  ending?: string;
  problem?: string;
}

/** How the last run on #9 ended, through the real adapter with the fake `gh` answering. */
function lastEnding(bodies: string[]): ReadAnswer {
  return lastEndingStdout(JSON.stringify(asComments(bodies)));
}

/** The same, from raw stdout and an exit code -- the shapes `gh` itself writes. */
function lastEndingStdout(stdout: string, code = 0): ReadAnswer {
  const script = `
    const { lastEnding } = await import(${JSON.stringify(SRC)});
    process.stdout.write(JSON.stringify(lastEnding("o/r", 9)));
  `;
  const proc = Bun.spawnSync({
    cmd: [process.execPath, "-e", script],
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      ATOMATON_FAKE_GH: FAKE_GH_IMPL,
      FAKE_GH_RESPONSES: JSON.stringify([
        { match: ["repos/o/r/issues/9/comments"], stdout, code },
      ]),
      // Nothing here may reach the real CLI; see `fake-gh-env.ts`.
      GH_TOKEN: "fake-gh-must-be-used",
      GITHUB_TOKEN: "fake-gh-must-be-used",
    },
  });
  const out = proc.stdout.toString();
  if (proc.exitCode !== 0) throw new Error(`child failed: ${proc.stderr.toString() || out}`);
  return JSON.parse(out) as ReadAnswer;
}

describe("lastEnding", () => {
  test("returns the most recent ending", () => {
    expect(
      lastEnding(["<!-- atomaton:ended=stopped answers=0 run=0 -->", "<!-- atomaton:ended=waiting answers=0 run=0 -->"]),
    ).toEqual({ readable: true, ending: "waiting" });
  });

  test("finds nothing when no comment ends a run", () => {
    expect(lastEnding([])).toEqual({ readable: true });
    expect(lastEnding(["just a remark"])).toEqual({ readable: true });
  });

  // The two answers that used to be one `undefined` (#1047). A read that failed used to
  // be "nothing interrupted here", so a node a stop held was left stopped with the log
  // saying nothing held it. The caller now warns; this is where the distinction exists.
  test("a thread that could not be read is not a thread with no ending", () => {
    const answer = lastEndingStdout('{"message":"Not Found"}', 1);
    expect(answer.readable).toBe(false);
    expect(answer.problem).toContain("could not read the thread on #9");
  });

  // A person quoting the ending format in a fenced sample is writing ABOUT endings,
  // not ending anything (#304) -- the same fence rule the quotation skip applies to
  // the guard's notice, and the reason the walk reads prose.
  test("an ending quoted in a fenced sample is not the node's ending", () => {
    const quoted = [
      "Someone documenting the endings:",
      "```html",
      "<!-- atomaton:ended=waiting answers=0 run=0 -->",
      "```",
    ].join("\n");
    expect(lastEnding([quoted])).toEqual({ readable: true });
    expect(lastEnding([quoted, "<!-- atomaton:ended=stopped answers=0 run=0 -->"])).toEqual({
      readable: true,
      ending: "stopped",
    });
  });

  // The notice's own line says the comment it replaced will not be acted on; the
  // quoted text inside it must not act either. The walk steps over the notice and
  // finds the ending underneath.
  test("the notice quoting a removed comment is not the node's ending", () => {
    const notice = [
      "<!-- atomaton:llm-context=exclude -->",
      "<!-- atomaton:quotes=5 -->",
      "@octocat Your comment was removed because the ball is with an agent on this issue/PR.",
      "<details><summary>Your comment, as you wrote it</summary>",
      "",
      "```",
      "<!-- atomaton:ended=waiting answers=0 run=0 -->",
      "```",
      "",
      "</details>",
    ].join("\n");
    expect(lastEnding(["<!-- atomaton:ended=stopped answers=0 run=0 -->", notice])).toEqual({
      readable: true,
      ending: "stopped",
    });
  });

  // With `--paginate`, `gh` writes one response body per page back to back: past one
  // page the stdout is TWO arrays, not one document, and a whole-output `JSON.parse`
  // throws. A read that parsed it as one document returned `undefined` for a thread
  // past 100 comments -- which `/resume` reads as "nothing was interrupted here",
  // silently skipping a stopped node. `listComments` splits the pages, so the answer
  // survives the boundary; this is the only test whose fake emits it.
  test("a thread past one page still names its ending", () => {
    const firstPage = JSON.stringify(asComments(["just a remark", "<!-- atomaton:ended=stopped answers=0 run=0 -->"]));
    const secondPage = JSON.stringify(asComments(["<!-- atomaton:ended=waiting answers=0 run=0 -->"]));
    expect(lastEndingStdout(firstPage + secondPage)).toEqual({ readable: true, ending: "waiting" });
  });

  test("a response with no JSON in it is a thread with no comments", () => {
    // Exit 0 with something that is not JSON: `listComments` finds no page in it and
    // answers "no comments", so this function was handed an empty thread and has nothing
    // to say. That fold is the READER's -- the reader cannot tell an empty listing from
    // one it could not parse -- and it is the one place this distinction does not reach.
    // A read that FAILS is the case above.
    expect(lastEndingStdout("not json at all")).toEqual({ readable: true });
  });
});

/**
 * The receipt gate, through the real adapter: who a subtree-wide stop posts its prose
 * to, and the three-state answer its caller reads.
 *
 * The sentinel receipt is a word no other line would produce, so "the prose was posted"
 * and "the tags went out instead" are one assertion each rather than a search for a
 * sentence that might have been reworded.
 */
describe("requestStopAcross", () => {
  const RECEIPT = "RECEIPT-PROSE";
  const TAGS = join(import.meta.dir, "tags.ts");

  /** A thread whose newest word is a request for an agent: a run is in flight. */
  const RUNNING = JSON.stringify([{ id: 1, body: "<!-- atomaton:dispatch=engineer -->", user: { type: "Bot" } }]);
  /** Nothing asked for: no run is in flight. */
  const IDLE = "[]";

  /** A node whose requester resolves to `login` — the same chain a run's report uses. */
  const node = (login: string) => JSON.stringify({ state: "open", body: `<!-- atomaton:notify=${login} -->` });

  /** The sub-issues GitHub's own links report under #9. */
  const subIssues = (...numbers: number[]) => ({
    match: ["api", "graphql"],
    stdout: JSON.stringify({
      data: {
        repository: {
          issueOrPullRequest: {
            __typename: "Issue",
            parent: null,
            subIssues: {
              nodes: numbers.map((number) => ({
                number,
                title: `#${number}`,
                state: "OPEN",
                labels: { nodes: [] },
              })),
            },
            closedByPullRequestsReferences: { nodes: [] },
            timelineItems: { nodes: [] },
          },
        },
      },
    }),
  });
  const NO_PRS = { match: ["pr", "list", "parent-issue="], stdout: "[]" };
  const POST = { match: ["issue", "comment"] };

  interface StopRun {
    result: { stopped: number[]; suppressed: number[]; root: string; problems: string[] };
    posts: string[];
  }

  /**
   * `requestStopAcross("o/r", 9, ...)`, in a child process with the fake `gh` answering.
   *
   * `receiptExpr` is the body of the receipt callback, as source: a test that judges the
   * receipt against what the propagation achieved has to compose one from `p`, and the one
   * this takes by default says the same thing every time.
   */
  function stop(
    actor: string,
    rules: { match: string[]; stdout?: string; code?: number }[],
    receiptExpr = JSON.stringify(RECEIPT),
    holding: string = '"run"',
  ): StopRun {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-stoptree-"));
    try {
      const script = join(dir, "call.ts");
      writeFileSync(
        script,
        `const { requestStopAcross } = await import(${JSON.stringify(importable(SRC))});
const result = requestStopAcross("o/r", 9, { receipt: (p) => ${receiptExpr}, actor: ${JSON.stringify(actor)}, runHoldingRoot: () => ${holding} });
process.stdout.write(JSON.stringify(result));
`,
      );
      const r = runWithFakeGh(script, [], {
        env: { GITHUB_REPOSITORY: "o/r" },
        rules: [...COMMENT_READBACK_RULES, ...rules, POST],
      });
      if (r.status !== 0) throw new Error(`the adapter failed: ${r.stderr || r.stdout}`);
      return {
        result: JSON.parse(r.stdout) as StopRun["result"],
        posts: commentWrites(r.ghCalls).map((write) => write.body),
      };
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  }

  test("the person who acted is sent the tag, not a receipt the run will repeat", () => {
    const { result, posts } = stop("octocat", [
      { match: ["api", "issues/9/comments"], stdout: RUNNING },
      { match: ["api", "issues/9"], stdout: node("octocat") },
      NO_PRS,
      subIssues(),
    ]);
    // The state the caller's fatal check reads: not a failure, and not a receipt either.
    expect(result.root).toBe("suppressed");
    expect(result.suppressed).toEqual([9]);
    expect(result.stopped).toEqual([9]);
    // One comment, and it is the channel: the tag the running job polls for, under the
    // one line that keeps it from reading as a blank comment on the page.
    expect(posts).toHaveLength(1);
    expect(posts[0]).toBe(
      ["<!-- atomaton:llm-context=exclude -->", STOP_TAG.write("requested"), "Atomaton: stop requested."].join("\n"),
    );
    // The receipt's own prose is what the suppression leaves off; the news the run's
    // report will repeat is not here.
    expect(posts[0]).not.toContain(RECEIPT);
  });

  test("anybody else is told, exactly as before", () => {
    const { result, posts } = stop("hubot", [
      { match: ["api", "issues/9/comments"], stdout: RUNNING },
      { match: ["api", "issues/9"], stdout: node("octocat") },
      NO_PRS,
      subIssues(),
    ]);
    expect(result.root).toBe("posted");
    expect(result.suppressed).toEqual([]);
    expect(posts).toEqual([RECEIPT]);
  });

  // The issue's premise is "the run's report says it again". With nothing running there
  // is no such report, and the receipt is the only word the requester gets.
  test("with nothing running, the receipt is kept even for the person who acted", () => {
    const { result, posts } = stop(
      "octocat",
      [
        { match: ["api", "issues/9/comments"], stdout: IDLE },
        { match: ["api", "issues/9"], stdout: node("octocat") },
        NO_PRS,
        subIssues(),
      ],
      undefined,
      '"idle"',
    );
    expect(result.root).toBe("posted");
    expect(result.suppressed).toEqual([]);
    expect(posts).toEqual([RECEIPT]);
  });

  /**
   * The root is idle and two of its descendants run: one for the person who acted, one
   * for somebody else. The root's receipt would only repeat what the first descendant's
   * report will say, so nothing is worth posting there; each descendant is decided by
   * its own requester.
   */
  test("a subtree is decided per node, by that node's own requester", () => {
    const { result, posts } = stop("octocat", [
      { match: ["api", "issues/9/comments"], stdout: IDLE },
      { match: ["api", "issues/9"], stdout: node("octocat") },
      { match: ["api", "issues/10/comments"], stdout: RUNNING },
      { match: ["api", "issues/10"], stdout: node("octocat") },
      { match: ["api", "issues/11/comments"], stdout: RUNNING },
      { match: ["api", "issues/11"], stdout: node("hubot") },
      NO_PRS,
      subIssues(10, 11),
    ], JSON.stringify(RECEIPT), '"idle"');
    expect(result.root).toBe("suppressed");
    // The descendants are written first, so the root's suppression is decided — and
    // recorded — after theirs. The order is the fix: a list composed before the writes is
    // a receipt that names work it has not reached.
    expect(result.suppressed).toEqual([10, 9]);
    expect(result.stopped).toEqual([10, 11]);
    expect(posts).toHaveLength(2);
    expect(posts[0]).toContain(STOP_TAG.write("requested"));
    expect(posts[0]).toContain("Atomaton: stop requested.");
    expect(posts[0]).not.toContain("reached this work");
    // Somebody else asked for #11 and did not act: the notice is what tells them why a
    // stop arrived on an issue nobody typed on.
    expect(posts[1]).toContain("reached this work");
  });

  /**
   * The receipt is composed from what the posts ANSWERED (#1126).
   *
   * It used to be composed from the tree the stop was about to walk, so a descendant whose
   * notice could not be posted was named as reached, and the only trace was a warning in
   * the job log. Here #10 fails and #11 succeeds: the receipt has to name #11 and say that
   * #10 was not reached, which is the opposite of what the old order wrote.
   */
  test("a descendant the stop could not reach is not named as reached, and the receipt says so", () => {
    const { result, posts } = stop(
      // The person who acted, on a root whose own run reports to them: the receipt would be
      // left off as a repetition — except that #10 could not be reached, and no run there
      // will report anything. So it is posted, and the two lists are the truth.
      "octocat",
      [
        { match: ["api", "issues/9/comments"], stdout: RUNNING },
        { match: ["api", "issues/9"], stdout: node("octocat") },
        { match: ["api", "issues/10/comments"], stdout: RUNNING },
        { match: ["api", "issues/10"], stdout: node("octocat") },
        // The one notice that cannot be posted, and it is matched before the catch-all.
        { match: ["issue", "comment", "10"], code: 1, stdout: "gh: server error" },
        NO_PRS,
        subIssues(10),
      ],
      `${JSON.stringify(RECEIPT)} + " reached=[" + p.reached.join(",") + "] unreached=[" + p.unreached.join(",") + "]"`,
    );
    expect(result.stopped).toEqual([9]);
    expect(result.problems.some((problem) => problem.includes("#10"))).toBe(true);
    // Suppression is about the receipt's content, and a node nobody reached is content the
    // run's report cannot carry.
    expect(result.root).toBe("posted");
    // The root's receipt is the last write, after the one that failed.
    expect(posts.at(-1)).toBe(`${RECEIPT} reached=[] unreached=[10]`);
  });

  // #297's shape: a `/stop` that also carried other commands. The deleted comment's text
  // and the list of commands nobody acted on exist only on the receipt, so it is posted
  // however it reads.
  test("a receipt that says something the run will not is never left off", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-stoptree-"));
    try {
      const script = join(dir, "call.ts");
      writeFileSync(
        script,
        `const { requestStopAcross } = await import(${JSON.stringify(importable(SRC))});
const result = requestStopAcross("o/r", 9, {
  receipt: () => ${JSON.stringify(RECEIPT)},
  actor: "octocat",
  rootReceiptOnlyRepeats: false,
  runHoldingRoot: () => "run",
});
process.stdout.write(JSON.stringify(result));
`,
      );
      const r = runWithFakeGh(script, [], {
        env: { GITHUB_REPOSITORY: "o/r" },
        rules: [
          ...COMMENT_READBACK_RULES,
          { match: ["api", "issues/9/comments"], stdout: RUNNING },
          { match: ["api", "issues/9"], stdout: node("octocat") },
          NO_PRS,
          subIssues(),
          POST,
        ],
      });
      expect(r.status).toBe(0);
      const result = JSON.parse(r.stdout) as StopRun["result"];
      expect(result.root).toBe("posted");
      expect(result.suppressed).toEqual([]);
      expect(commentWrites(r.ghCalls)).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  // #1051's shape: the holding is read by this call, at the write, and the receipt speaks
  // for what that read found — not for the tree the walk saw seconds earlier.
  test("a node whose holding read says idle is suppressed, and the walk's running is not asked again", () => {
    // The thread fixture says a run is in flight, but the holding read — the one the
    // receipt is written from — says the turn came back. The receipt follows the read,
    // so the root is not counted as stopped and nothing is posted there.
    const { result, posts } = stop("octocat", [
      { match: ["api", "issues/9/comments"], stdout: RUNNING },
      { match: ["api", "issues/9"], stdout: node("octocat") },
      NO_PRS,
      subIssues(),
    ], JSON.stringify(RECEIPT), '"idle"');
    expect(result.root).toBe("suppressed");
    expect(result.stopped).toEqual([]);
    expect(posts).toHaveLength(0); // an idle root carries no tag, so nothing is posted there
  });

  test("a holding the read could not answer is named on the receipt, and is never left off", () => {
    const receiptExpr = "`unknown holding: ` + p.holding";
    const { result, posts } = stop("hubot", [
      { match: ["api", "issues/9/comments"], stdout: RUNNING },
      { match: ["api", "issues/9"], stdout: node("hubot") },
      NO_PRS,
      subIssues(),
    ], receiptExpr, '"unknown"');
    // The receipt is the one place the unreadable read is said, and no run will say it,
    // so the suppression that spares the person a repeated fact does not apply.
    expect(result.root).toBe("posted");
    expect(result.suppressed).toEqual([]);
    expect(posts.some((p) => p.includes("unknown holding: unknown"))).toBe(true);
  });
});
