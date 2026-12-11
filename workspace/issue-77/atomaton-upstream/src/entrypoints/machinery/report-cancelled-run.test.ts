import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runWithFakeGh, parseGithubOutput, scriptPath, type FakeGhRule, threadReadPrecedes } from "./testing/harness.ts";
import { AGENT_TAG, ENDED_TAG, LLM_CONTEXT_TAG } from "../../adapters/github/tags.ts";
import { recoveryLines } from "../../domain/work/comment-command.ts";

/**
 * The cancelled run's own ending, as the script writes it.
 *
 * The step wiring is pinned in `tests/contract/cancelled-run.test.ts`; what is pinned
 * here is the wire the thread then reads. A cancellation is the one run shape whose
 * claim nothing else closes — "Post result comment" is gated off, the sweep is gone —
 * so this comment IS the handback: if its ending does not carry the claim's ask and
 * run, or does not land, the claim stands and the node wedges exactly as before. That
 * is why the failure path is tested as an exit: a comment that did not write must turn
 * the step red, because the job's log is the only place left to say so.
 */
describe("report-cancelled-run.ts", () => {
  const args = ["--number", "9", "--agent", "engineer", "--ask", "55", "--run-id", "4359"];

  /**
   * The thread and the node state the shared handover judgment reads before the
   * ending posts (#998), on a thread where nothing has moved since the claim: the
   * ask is a person's command, and nothing newer stands on the node.
   */
  const standingThread = {
    match: ["repos/owner/repo/issues/9/comments", "--paginate"],
    stdout: JSON.stringify([{ id: 55, body: "/engineer", created_at: "2024-01-01T00:00:00Z", user: { type: "User" } }]),
  };
  const openNode = { match: ["api", "repos/owner/repo/issues/9"], stdout: '{"state":"open"}' };
  // The ending POST, through the comments API the way the result step posts, so the
  // id comes back directly. Its argv carries the comments URL the thread read and the
  // state read both substring-match (`api` + `repos/.../issues/9`), so this rule must
  // sit between them: the thread read has `--paginate` and the state read has none of
  // `--method`, and only this rule asks for `--method`.
  const endingPost = (code = 0, stdout = "886") => ({ match: ["--method", "POST"], code, stdout });
  const bodyOf = (r: { ghCalls: string[][] }) => {
    const call = r.ghCalls.find((c) => c.includes("-f")) ?? [];
    return (call[call.indexOf("-f") + 1] ?? "").replace(/^body=/, "");
  };

  test("posts a `stopped` ending answering the claim, tagged for a person, and publishes its id", () => {
    const dir = mkdtempSync(join(tmpdir(), "cancelled-run-"));
    try {
    const githubOutput = join(dir, "github-output.txt");
    const r = runWithFakeGh(scriptPath("report-cancelled-run.ts"), args, {
      env: { GITHUB_REPOSITORY: "owner/repo", GITHUB_OUTPUT: githubOutput },
      rules: [standingThread, endingPost(), openNode],
    });
    expect(r.status).toBe(0);
    // Read → judge → write (#1066): the ending posts after the thread read. The script
    // makes no call before the judgment, so this records the shape — it cannot tell a
    // read at the judgment from one hoisted to the top.
    expect(threadReadPrecedes(r.ghCalls, (call) => call.includes("--method") && call.includes("POST"))).toBe(true);
    const body = bodyOf(r);
    // The identity is the whole point: an ending that does not name the ask and run
    // the claim carries answers nothing, and the claim survives it.
    expect(ENDED_TAG.readProse(body)).toEqual({ verb: "stopped", answers: 55, run: 4359 });
    expect(AGENT_TAG.readProse(body)).toBe("engineer");
    // The header is `exclude` from `turnCommentBody` itself (audience "person"): the
    // next run can do nothing with this comment but carry it.
    expect(LLM_CONTEXT_TAG.read(body)).toBe("exclude");
    expect(body).toContain("Nothing was decided");
    // The recovery lines are the one action a person takes next; a notice that says
    // nothing happened and nothing about what to do leaves them to guess.
    for (const line of recoveryLines("engineer")) {
      expect(body).toContain(line);
    }
    // The id is the release step's anchor on a cancellation (#998): the ending THIS
    // run wrote is the word its label move rides behind, so it has to reach the
    // workflow, the same way the result step publishes its `comment_id`.
    expect(parseGithubOutput(readFileSync(githubOutput, "utf8"))).toEqual({ comment_id: "886" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("turns red when the comment does not land — the log is the only record left", () => {
    const r = runWithFakeGh(scriptPath("report-cancelled-run.ts"), args, {
      env: { GITHUB_REPOSITORY: "owner/repo" },
      rules: [standingThread, endingPost(1), openNode],
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("::error::");
    expect(r.stderr).toContain("could not post the cancelled run's ending");
    // The judgment's two reads (the thread, the node state) precede the one POST: the
    // handover is judged before it is written, and the write that failed is the
    // thread's only loss.
    expect(r.ghCalls.filter((call) => call.includes("--method")).length).toBe(1);
  });

  /**
   * The other way a write is not a write: `gh` exits 0, the id comes back, and the
   * thread holds a different body. This comment is what closes the claim the run took —
   * a `stopped` ending answering the ask — so a write that landed as something else
   * leaves the node looking like a run that never reported, and the id published for it
   * would anchor the label move on a comment nobody wrote here.
   */
  test("turns red when the ending does not read back as written", () => {
    const r = runWithFakeGh(scriptPath("report-cancelled-run.ts"), args, {
      env: { GITHUB_REPOSITORY: "owner/repo" },
      rules: [
        standingThread,
        // The post lands, and the comment it named holds an ending from another run.
        { match: ["--method", "POST"], stdout: "886" },
        { match: ["issues/comments/886", "--jq", ".body"], stdout: "<!-- atomaton:ended=refused answers=55 run=4359 -->\nAtomaton: nothing to do." },
        openNode,
      ],
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("::error::");
    expect(r.stderr).toContain("did not read back as written");
    expect(r.stderr).toContain("comment 886");
  });

  /**
   * #998: the closing is a handover, and it stands down on the thread as it reads
   * now. A newer run that took the ask over is a turn in flight — its own ending will
   * close the claim in its own words — and a closing posted over it would hand the
   * node to a person while a run works.
   */
  test("a newer claim on the ask stands the closing down, and nothing posts", () => {
    const r = runWithFakeGh(scriptPath("report-cancelled-run.ts"), args, {
      env: { GITHUB_REPOSITORY: "owner/repo" },
      rules: [
        {
          match: ["repos/owner/repo/issues/9/comments", "--paginate"],
          stdout: JSON.stringify([
            { id: 55, body: "/engineer", created_at: "2024-01-01T00:00:00Z", user: { type: "User" } },
            // A separate claim beside a person's ask (#285): another run took the
            // turn over while this one was dying.
            { id: 56, body: "<!-- atomaton:took=55 run=99 -->", created_at: "2024-01-01T00:00:10Z", user: { type: "Bot" } },
          ]),
        },
        endingPost(),
        openNode,
      ],
    });
    expect(r.status).toBe(0);
    expect(r.ghCalls.some((call) => call.includes("--method"))).toBe(false);
    expect(r.stderr).toContain("stands down");
  });

  /**
   * A newer dispatch is on the thread: a run is coming for it, and "the turn came
   * back" is false the moment the marker posts. The judgment's newest-event rule is
   * what stands this down — a marker is an event a listing read can see.
   */
  test("a newer dispatch on the thread stands the closing down", () => {
    const r = runWithFakeGh(scriptPath("report-cancelled-run.ts"), args, {
      env: { GITHUB_REPOSITORY: "owner/repo" },
      rules: [
        {
          match: ["repos/owner/repo/issues/9/comments", "--paginate"],
          stdout: JSON.stringify([
            { id: 55, body: "/engineer", created_at: "2024-01-01T00:00:00Z", user: { type: "User" } },
            {
              id: 56,
              body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting on this issue.",
              created_at: "2024-01-01T00:00:10Z",
              user: { type: "Bot" },
            },
          ]),
        },
        endingPost(),
        openNode,
      ],
    });
    expect(r.status).toBe(0);
    expect(r.ghCalls.some((call) => call.includes("--method"))).toBe(false);
  });

  /** A closed node is nobody's turn to hand to a person (#352), through the judgment. */
  test("a node that closed stands the closing down", () => {
    const r = runWithFakeGh(scriptPath("report-cancelled-run.ts"), args, {
      env: { GITHUB_REPOSITORY: "owner/repo" },
      rules: [standingThread, endingPost(), { match: ["api", "repos/owner/repo/issues/9"], stdout: '{"state":"closed"}' }],
    });
    expect(r.status).toBe(0);
    expect(r.ghCalls.some((call) => call.includes("--method"))).toBe(false);
  });

  /**
   * An unreadable thread stands the closing down: writing a handover nobody could
   * verify against the thread is the harm the judgment exists to prevent, and the
   * claim a cancelled run left is dead on the read — `latestRequestOn` judges it by
   * this run, which the cancellation finished — so the read-heal is what remains.
   */
  test("a thread nobody could read stands the closing down, and the step exits clean", () => {
    const r = runWithFakeGh(scriptPath("report-cancelled-run.ts"), args, {
      env: { GITHUB_REPOSITORY: "owner/repo" },
      rules: [{ ...standingThread, code: 1 }, endingPost(), openNode],
    });
    expect(r.status).toBe(0);
    expect(r.ghCalls.some((call) => call.includes("--method"))).toBe(false);
    expect(r.stderr).toContain("::warning::could not read the thread");
  });

  /**
   * A run that claimed nothing names no anchor, so the judgment is not asked and the
   * plain record of a run that stopped posts as it always did — the ids arrive as `0`
   * from the step for the claimless shape (#636).
   */
  test("a run that claimed no ask posts the record without reading the thread", () => {
    const r = runWithFakeGh(scriptPath("report-cancelled-run.ts"), ["--number", "9", "--agent", "engineer"], {
      rules: [endingPost()],
    });
    expect(r.status).toBe(0);
    // The POST and the read-back that confirms it (`lib/posted-comment.ts`), and no
    // thread read: a run that claimed nothing names no anchor to judge.
    expect(r.ghCalls).toHaveLength(2);
    expect(ENDED_TAG.readProse(bodyOf(r))).toEqual({
      verb: "stopped",
      answers: 0,
      run: 0,
    });
  });
});
