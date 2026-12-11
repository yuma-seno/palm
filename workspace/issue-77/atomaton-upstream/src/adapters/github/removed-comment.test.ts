import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importable, runWithFakeGh, type FakeGhRule } from "../../entrypoints/machinery/testing/harness.ts";
import { takeDownDuringPark } from "./removed-comment.ts";
import { ENDED_TAG, QUOTES_TAG, TOOK_TAG } from "./tags.ts";
import type { WatchComment } from "../../domain/work/run-report.ts";

/**
 * removed-comment.test.ts — taking a person's command off the thread (#822).
 *
 * What is pinned here is the whole removal, not the pieces: the author and body checks
 * that decide whether the DELETE may happen at all, the fresh thread read that lets a
 * claim appearing in the meantime win, the notice's tags (which are what stop the
 * quoted `/reviewer` inside it being read back as a live request), and the quiet arms —
 * a comment already gone, a failed read, a thread that cannot be read.
 *
 * Run through a subprocess like `dispatch.test.ts`: a test that mutates `gh` in the
 * long-lived bun:test process has produced wrong answers before.
 */

const LIB_DIR = import.meta.dir;

interface TakeDown {
  status: number | null;
  outcome: string;
  stderr: string;
  ghCalls: string[][];
}

function takeDown(opts: {
  rules: FakeGhRule[];
  ask?: number;
  reason?: string;
  repo?: boolean;
  supersededBy?: { ask: number; run: number };
}): TakeDown {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-takedown-"));
  const shim = join(dir, "shim.ts");
  writeFileSync(
    shim,
    `import { takeDownPersonCommand } from "${importable(join(LIB_DIR, "removed-comment.ts"))}";
const outcome = takeDownPersonCommand({
  ${opts.repo === false ? "" : 'repo: "owner/repo",'}
  number: 7,
  askId: ${opts.ask ?? 9},
  ${opts.reason === undefined ? "" : `reason: ${JSON.stringify(opts.reason)},`}
  ${opts.supersededBy === undefined ? "" : `supersededBy: ${JSON.stringify(opts.supersededBy)},`}
  log: (message) => console.error(message),
});
console.log(outcome);
`,
  );
  try {
    const r = runWithFakeGh(shim, [], { rules: opts.rules });
    return { status: r.status, outcome: r.stdout.trim(), stderr: r.stderr, ghCalls: r.ghCalls };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The comment as the API answers one by id. */
function commentRule(body: string, type = "User", login = "mocha"): FakeGhRule {
  return {
    match: ["api", "repos/owner/repo/issues/comments/9"],
    stdout: JSON.stringify({ body, login, type }),
  };
}

/** The thread listing, shaped by the adapters' own readers. */
function threadRule(comments: unknown[]): FakeGhRule {
  return { match: ["api", "repos/owner/repo/issues/7/comments"], stdout: JSON.stringify(comments) };
}

const DELETE_RULE: FakeGhRule = { match: ["api", "--method", "DELETE", "issues/comments/9"], stdout: "" };

const deleted = (call: string[][]): boolean => call.some((c) => c.includes("DELETE"));

const notice = (calls: string[][]): string | undefined =>
  calls.filter((c) => c[0] === "issue" && c[1] === "comment").map((c) => c[c.indexOf("--body") + 1] ?? "")[0];

/** A newer command on the same node: the shape #822 was reported in. */
const NEWER = { id: 12, body: "/engineer", user: { type: "User" } };

describe("takeDownPersonCommand", () => {
  test("deletes the command and tells its author why, quoting what they wrote", () => {
    const r = takeDown({
      rules: [commentRule("/reviewer please look"), threadRule([NEWER]), DELETE_RULE],
      ask: 9,
    });
    expect(r.outcome).toBe("removed");
    expect(deleted(r.ghCalls)).toBe(true);
    const body = notice(r.ghCalls);
    expect(body, "a removal a person learns nothing about is a comment that vanished").toBeDefined();
    // The tags are the whole point: `llm-context=exclude` keeps the notice out of a
    // run's context, and `quotes=9` is what makes the thread read the `/reviewer`
    // inside it as a quotation rather than as a live command.
    expect(body).toContain("atomaton:llm-context=exclude");
    expect(body).toContain("atomaton:quotes=9");
    expect(body).toContain("@mocha");
    expect(body).toContain("/reviewer please look");
    expect(body).toContain("A newer command on this issue/PR");
    expect(body).toContain("Comment again if you still want that run.");
    // No ending: this is machinery speech about a removal, not a turn ending.
    expect(body).not.toContain("atomaton:ended");
    // And no supersession record: this was not a replacement (a validation, a closed
    // target), so the ask's closing is not this notice's to write (#827).
    expect(body).not.toContain("atomaton:supersede");
  });

  /**
   * #827: the claim that takes the turn is the one take-down whose reason IS the
   * thread's own replacement. It passes the claim's ask and run, and the notice records
   * them — so the closed ask reads back as `superseded` instead of being re-derived
   * from a comment that is no longer there.
   */
  test("the claim that replaced the ask records the replacement on the notice", () => {
    const r = takeDown({
      rules: [commentRule("/reviewer please look"), threadRule([NEWER]), DELETE_RULE],
      supersededBy: { ask: 12, run: 7 },
    });
    expect(r.outcome).toBe("removed");
    const body = notice(r.ghCalls);
    expect(body).toContain("atomaton:supersede=9 by=12 run=7");
    // The record and the quotation coexist: the tag closes the ask, and the block
    // still keeps what the person wrote.
    expect(body).toContain("atomaton:quotes=9");
    expect(body).toContain("/reviewer please look");
  });

  test("a claim that appeared since the caller decided keeps the comment", () => {
    // The race the fresh read exists for: the run that owns this ask took it between
    // the caller's decision and the delete. Deleting a claimed request would take the
    // thread's record of work that started.
    const r = takeDown({
      rules: [
        commentRule("/reviewer"),
        threadRule([{ id: 9, body: "/reviewer", user: { type: "User" } }, { id: 11, body: "<!-- atomaton:took=9 run=5 -->", user: { type: "Bot" } }]),
        DELETE_RULE,
      ],
    });
    expect(r.outcome).toBe("kept");
    expect(deleted(r.ghCalls)).toBe(false);
    expect(notice(r.ghCalls)).toBeUndefined();
    expect(r.stderr).toContain("has been claimed");
  });

  test("a comment that is already gone is a quiet no-op", () => {
    // Three sites can reach one ask, so the second arrival finds nothing. It must not
    // post a second notice about a comment nobody can see.
    const r = takeDown({ rules: [], ask: 9 });
    expect(r.outcome).toBe("gone");
    expect(notice(r.ghCalls)).toBeUndefined();
    expect(deleted(r.ghCalls)).toBe(false);
  });

  test("the machinery's own comment is never a candidate", () => {
    const r = takeDown({
      rules: [commentRule("<!-- atomaton:dispatch=reviewer -->", "Bot", "github-actions[bot]"), threadRule([NEWER]), DELETE_RULE],
    });
    expect(r.outcome).toBe("kept");
    expect(deleted(r.ghCalls)).toBe(false);
  });

  test("an ordinary remark with no command in it is never a candidate", () => {
    const r = takeDown({ rules: [commentRule("thanks, that looks right"), threadRule([NEWER]), DELETE_RULE] });
    expect(r.outcome).toBe("kept");
    expect(deleted(r.ghCalls)).toBe(false);
  });

  test("a command inside a fenced sample is not a command", () => {
    const r = takeDown({ rules: [commentRule("the format is:\n```\n/reviewer\n```"), threadRule([NEWER]), DELETE_RULE] });
    expect(r.outcome).toBe("kept");
    expect(deleted(r.ghCalls)).toBe(false);
  });

  test("the newest request without a caller's own reason is kept — a run may still come", () => {
    const r = takeDown({ rules: [commentRule("/reviewer"), threadRule([{ id: 9, body: "/reviewer", user: { type: "User" } }]), DELETE_RULE] });
    expect(r.outcome).toBe("kept");
    expect(deleted(r.ghCalls)).toBe(false);
    expect(r.stderr).toContain("still the newest request");
  });

  test("a caller that knows nothing will run says so, and takes the newest one down", () => {
    // A validation that concluded without dispatching, or a closed target: the fact is
    // not on the thread, so the caller supplies it and its sentence is the notice's
    // reason.
    const r = takeDown({
      rules: [commentRule("/reviewer"), threadRule([{ id: 9, body: "/reviewer", user: { type: "User" } }]), DELETE_RULE],
      reason: "CI concluded success, and nothing was dispatched.",
    });
    expect(r.outcome).toBe("removed");
    expect(notice(r.ghCalls)).toContain("CI concluded success, and nothing was dispatched.");
  });

  test("a refused DELETE is told truthfully, and quotes nothing", () => {
    // The comment is still on the page: quoting it would show it twice, and saying it
    // was removed would leave the author waiting with the evidence in front of them.
    const r = takeDown({
      // The DELETE rule first: the fake is first-match-wins on substrings, and a
      // `repos/.../comments/9` rule answers a DELETE on that path as well.
      rules: [{ match: ["api", "--method", "DELETE"], code: 1, stdout: "HTTP 403" }, commentRule("/reviewer"), threadRule([NEWER])],
    });
    expect(r.outcome).toBe("failed");
    const body = notice(r.ghCalls);
    expect(body).toContain("could not be removed");
    expect(body).not.toContain("atomaton:quotes=");
  });

  test("a refused DELETE records no replacement either — the ask was not closed", () => {
    const r = takeDown({
      rules: [{ match: ["api", "--method", "DELETE"], code: 1, stdout: "HTTP 403" }, commentRule("/reviewer"), threadRule([NEWER])],
      supersededBy: { ask: 12, run: 7 },
    });
    expect(r.outcome).toBe("failed");
    expect(notice(r.ghCalls)).not.toContain("atomaton:supersede=");
  });

  test("an ask a notice already recorded as superseded is kept, and no second notice is posted", () => {
    // The record is what makes this decidable after the command itself is gone: the
    // ask's closing survives on the notice, so a later site reaching the same ask reads
    // `superseded` instead of re-deriving it from a thread the command has left.
    const record = [
      "<!-- atomaton:llm-context=exclude -->",
      "<!-- atomaton:quotes=9 -->",
      "<!-- atomaton:supersede=9 by=11 run=5 -->",
      "@mocha Your `/reviewer` command will never be run.",
    ].join("\n");
    const r = takeDown({
      rules: [
        commentRule("/reviewer"),
        threadRule([
          { id: 11, body: "/engineer", user: { type: "User" } },
          { id: 12, body: record, user: { type: "Bot" } },
        ]),
        DELETE_RULE,
      ],
      supersededBy: { ask: 11, run: 5 },
    });
    expect(r.outcome).toBe("kept");
    expect(deleted(r.ghCalls)).toBe(false);
    expect(notice(r.ghCalls)).toBeUndefined();
    expect(r.stderr).toContain("has been superseded");
  });

  test("a thread that cannot be read keeps the comment", () => {
    const r = takeDown({ rules: [commentRule("/reviewer"), DELETE_RULE] });
    expect(r.outcome).toBe("kept");
    expect(deleted(r.ghCalls)).toBe(false);
  });

  test("a caller with no repository still reads and posts through the checkout's own", () => {
    const r = takeDown({
      repo: false,
      rules: [
        { match: ["api", "{owner}/{repo}/issues/comments/9"], stdout: JSON.stringify({ body: "/reviewer", login: "mocha", type: "User" }) },
        // The fake sees the argv, so the placeholder is what it matches: the real `gh`
        // is what fills it in from the checkout.
        { match: ["api", "{owner}/{repo}/issues/7/comments"], stdout: JSON.stringify([NEWER]) },
        DELETE_RULE,
      ],
    });
    expect(r.outcome).toBe("removed");
    expect(r.ghCalls.some((c) => c[0] === "issue" && c[1] === "comment" && !c.includes("--repo"))).toBe(true);
  });
});

/**
 * `takeDownDuringPark` — the take-down record a hand-back to a person still owes its
 * author (#967). Pure, so it is tested in process: it reads no `gh`, it reads the
 * comments it is handed.
 */
describe("takeDownDuringPark", () => {
  /** A comment as the watch carries it, with the shaping's own quotation rule. */
  function entry(opts: { id: number; body: string; human?: boolean }): WatchComment {
    const isHuman = opts.human ?? false;
    return { id: opts.id, body: opts.body, isHuman, quoted: !isHuman && QUOTES_TAG.has(opts.body), createdAt: "" };
  }

  /** The park the expiry ends: a `waiting` ending, the thread's newest turn event. */
  const PARK = entry({ id: 5, body: "<!-- atomaton:ended=waiting answers=3 run=1 -->" });

  /** The guard's notice for a comment taken down during the park, quoting what it removed. */
  function guardNotice(quotedId: number, author: string): WatchComment {
    return entry({
      id: 9,
      body: [
        "<!-- atomaton:llm-context=exclude -->",
        `<!-- atomaton:quotes=${quotedId} -->`,
        `@${author} Your comment was removed because this node's agent parked the turn on the agents working under it, and the ball comes back when they finish and the parent resumes. Nothing here reaches anyone before then, so please comment again once the parent has picked the work back up.`,
      ].join("\n"),
    });
  }

  test("the newest take-down during the park, its author named", () => {
    expect(takeDownDuringPark([PARK, guardNotice(2, "mocha")])).toEqual({ author: "mocha" });
  });

  test("the newest of two take-downs, both unanswered", () => {
    expect(takeDownDuringPark([PARK, guardNotice(2, "mocha"), guardNotice(6, "octocat")])).toEqual({ author: "octocat" });
  });

  /**
   * A claim is not a turn event, so the newest event alone does not say the park is
   * still standing: the run that picks the parked work back up (#208) claims it
   * without moving the newest event off `waiting`. The take-downs written under that
   * claim are the resumed run's, and the hand-back this reader feeds is not the one
   * that follows them.
   */
  test("a take-down under a resumed run's claim is the resumed run's, not the park's", () => {
    const resumed = entry({ id: 13, body: "<!-- atomaton:took=3 run=9 -->" });
    expect(takeDownDuringPark([PARK, resumed, guardNotice(2, "mocha")])).toBeUndefined();
  });

  test("a take-down the resume followed stands down with it", () => {
    const resumed = entry({ id: 13, body: "<!-- atomaton:took=3 run=9 -->" });
    expect(takeDownDuringPark([PARK, guardNotice(2, "mocha"), resumed])).toBeUndefined();
  });

  /** The #827 sweep's notice: the removed command was replaced by one the machinery took up. */
  test("a supersede record is a command the machinery took up, not one to re-post", () => {
    const sweep = entry({
      id: 14,
      body: [
        "<!-- atomaton:llm-context=exclude -->",
        "<!-- atomaton:quotes=2 -->",
        "<!-- atomaton:supersede=2 by=11 run=5 -->",
        "@mocha Your `/reviewer` command will never be run.",
      ].join("\n"),
    });
    expect(takeDownDuringPark([PARK, sweep])).toBeUndefined();
  });

  test("a person's word after the notice answers it", () => {
    const comments = [PARK, guardNotice(2, "mocha"), entry({ id: 12, body: "thanks — waiting for the subtree", human: true })];
    expect(takeDownDuringPark(comments)).toBeUndefined();
  });

  test("a take-down before the park's ending is not this hand-back's", () => {
    expect(takeDownDuringPark([guardNotice(2, "mocha"), PARK])).toBeUndefined();
  });

  test("a thread whose newest event is not a park has no answer", () => {
    const comments = [PARK, guardNotice(2, "mocha"), entry({ id: 6, body: "<!-- atomaton:ended=done answers=0 run=0 -->" })];
    expect(takeDownDuringPark(comments)).toBeUndefined();
  });

  test("an empty thread has no answer", () => {
    expect(takeDownDuringPark([])).toBeUndefined();
  });

  test("a stop receipt quotes a command that was acted on, not one that was discarded", () => {
    const receipt = entry({
      id: 11,
      body: [
        "<!-- atomaton:llm-context=exclude -->",
        "<!-- atomaton:quotes=2 -->",
        "<!-- atomaton:stop=requested -->",
        "Atomaton: stop requested.",
      ].join("\n"),
    });
    expect(takeDownDuringPark([PARK, receipt])).toBeUndefined();
  });

  test("a quotation of a comment still on the page is not a removal", () => {
    const stillThere = entry({ id: 2, body: "/reviewer\nplease", human: true });
    expect(takeDownDuringPark([stillThere, PARK, guardNotice(2, "mocha")])).toBeUndefined();
  });

  test("a notice that names nobody is answered unaddressed", () => {
    const anonymous = entry({
      id: 9,
      body: [
        "<!-- atomaton:llm-context=exclude -->",
        "<!-- atomaton:quotes=2 -->",
        "Your comment could not be removed, and will not be acted on, because the ball is with an agent.",
      ].join("\n"),
    });
    expect(takeDownDuringPark([PARK, anonymous])).toEqual({ author: "" });
  });
});

/**
 * The hold markers a verdict took back, and the claims that keep one (#965).
 *
 * The push comment `commit_and_push` writes is BOTH the machinery's hold marker and the
 * ask the re-validated run takes up, so a marker a claim names is the record of a run
 * that started rather than a wait nobody is coming for. That is also why the claim read
 * here has to be the machinery's own (#972): the ask an agent quotes while explaining
 * how a claim works is the id of a hold marker, so a `took` inside a turn's ending
 * would keep a marker alive for a run that does not exist, and `isMachineryHold` would
 * keep the node's turn with the machinery — the guard then refusing a person's comment
 * with "the machinery holds the turn".
 */
describe("takeDownUnclaimedHoldMarkers", () => {
  /** A hold marker as `validate-pull-request.ts` posts one. */
  function hold(id: number, body = "<!-- atomaton:hold=validation -->\nAtomaton: CI is running."): unknown {
    return { id, body, user: { type: "Bot" } };
  }

  /** The ids this read deleted, oldest first. */
  function removedFor(rules: FakeGhRule[]): number[] {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-holds-"));
    const shim = join(dir, "shim.ts");
    writeFileSync(
      shim,
      `import { takeDownUnclaimedHoldMarkers } from "${importable(join(LIB_DIR, "removed-comment.ts"))}";
console.log(takeDownUnclaimedHoldMarkers({ repo: "owner/repo", number: 7, log: (m) => console.error(m) }));
`,
    );
    try {
      const r = runWithFakeGh(shim, [], { rules });
      if (r.status !== 0) throw new Error(`child failed: ${r.stderr}`);
      return r.ghCalls
        .filter((call) => call.includes("DELETE"))
        .map((call) => Number(call[call.length - 1]!.split("/").pop()));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  const listing = (comments: unknown[]): FakeGhRule => ({
    match: ["api", "repos/owner/repo/issues/7/comments"],
    stdout: JSON.stringify(comments),
  });
  const DELETE_ANY: FakeGhRule = { match: ["api", "--method", "DELETE"], stdout: "" };

  test("a marker no run has taken up is taken down", () => {
    expect(removedFor([DELETE_ANY, listing([hold(30)])])).toEqual([30]);
  });

  test("a marker a claim names is kept — the run that started is the record", () => {
    const claim = { id: 31, body: TOOK_TAG.write({ ask: 30, run: 5 }), user: { type: "Bot" } };
    expect(removedFor([DELETE_ANY, listing([hold(30), claim])])).toEqual([]);
  });

  /** The finding: the quoted ask is this marker's own id, and it is not a claim. */
  test("a claim quoted inside a turn's ending does not keep the marker", () => {
    const ending = {
      id: 32,
      body: [
        ENDED_TAG.write({ verb: "done", answers: 31, run: 5 }),
        "",
        `The claim form is \`${TOOK_TAG.write({ ask: 30, run: 9 })}\` and the guard reads it.`,
      ].join("\n"),
      user: { type: "Bot" },
    };
    expect(removedFor([DELETE_ANY, listing([hold(30), ending])])).toEqual([30]);
  });

  test("a person quoting the claim form does not keep it either", () => {
    const person = {
      id: 33,
      body: `A claim looks like \`${TOOK_TAG.write({ ask: 30, run: 9 })}\`.`,
      user: { type: "User" },
    };
    expect(removedFor([DELETE_ANY, listing([hold(30), person])])).toEqual([30]);
  });
});
