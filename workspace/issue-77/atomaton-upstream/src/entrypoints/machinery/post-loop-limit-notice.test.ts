/**
 * post-loop-limit-notice.test.ts — the comment that withdraws a hand-off the chain's
 * limit refused (#194).
 *
 * Two things are pinned, and neither is visible from the workflow's own gate. The first
 * is the WIRE: `ended=refused` answering the result comment the promise was written on,
 * this run's id beside it, the reason the chain stopped, and the line naming who would
 * have run — all of it from `ENDED_TAG` and the sentence `manage-dispatch-loop.ts`
 * decided, so the notice and the result comment cannot disagree about the vocabulary.
 *
 * The second is that the write is judged. This comment replaces the thread's newest word
 * and the thread has no other correction coming: a notice that did not land leaves the
 * node saying "handed off" to every later reader, which is work nothing will start. So a
 * refused post, a read that never finds it, and a read that finds something else are all
 * red, and each says which of the three it was.
 */
import { describe, expect, test } from "bun:test";
import { postedBody, runWithFakeGh, scriptPath, type FakeGhRule } from "./testing/harness.ts";
import { ENDED_TAG, LLM_CONTEXT_TAG } from "../../adapters/github/tags.ts";

const ARGS = [
  "--number", "1124",
  "--directive", "reviewer",
  "--reason", "The last 2 agent runs changed nothing — no commit was pushed by any of them (limit 2).",
  "--notify", "octocat",
  "--ask-comment", "900",
  "--run-id", "4359",
  "--run-url", "https://github.com/owner/repo/actions/runs/4359",
];

/** The one POST this script makes, through the comments API the verified write uses. */
const noticePost = (stdout = "991"): FakeGhRule => ({ match: ["--method", "POST"], stdout });

/** What the run posted, as the thread would read it. */
function noticeBody(calls: string[][]): string {
  return postedBody(calls.find((call) => call.includes("--method") && call.includes("POST")));
}

describe("post-loop-limit-notice.ts", () => {
  test("withdraws the promise: the refused ending, on the ask the hand-off named", () => {
    const r = runWithFakeGh(scriptPath("post-loop-limit-notice.ts"), ARGS, {
      env: { GITHUB_REPOSITORY: "owner/repo" },
      rules: [noticePost()],
    });
    expect(r.status, r.stderr).toBe(0);
    const body = noticeBody(r.ghCalls);
    // The verb comes from `endedTag`'s answer for a chain-over ending, and the ids are
    // the turn's: an ending that answers no ask matches no promise and corrects nothing.
    expect(ENDED_TAG.readProse(body)).toEqual({ verb: "refused", answers: 900, run: 4359 });
    expect(body).toContain(LLM_CONTEXT_TAG.write("exclude"));
  });

  /** Why the chain stopped, who would have run, and how to resume — in that order. */
  test("says why it stopped, who would have run, and how a person resumes it", () => {
    const r = runWithFakeGh(scriptPath("post-loop-limit-notice.ts"), ARGS, {
      env: { GITHUB_REPOSITORY: "owner/repo" },
      rules: [noticePost()],
    });
    const body = noticeBody(r.ghCalls);
    expect(body, "the sentence manage-dispatch-loop decided, not one assembled here").toContain(
      "The last 2 agent runs changed nothing",
    );
    expect(body).toContain("@octocat - ");
    expect(body).toContain("The next agent would have been reviewer.");
    expect(body).toContain("(e.g. /reviewer)");
    expect(body).toContain("https://github.com/owner/repo/actions/runs/4359");
  });

  /** No notify login configured is no mention: nothing to notify is not a broken notice. */
  test("mentions nobody when there is nobody to mention", () => {
    const r = runWithFakeGh(
      scriptPath("post-loop-limit-notice.ts"),
      ARGS.filter((arg, index, all) => arg !== "--notify" && all[index - 1] !== "--notify"),
      { env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [noticePost()] },
    );
    expect(r.status).toBe(0);
    expect(noticeBody(r.ghCalls)).not.toContain("@");
  });

  /**
   * And the held node mentions nobody even with a login configured (#1118): work open
   * under the node hands the turn to the child collecting it, so a person is not the
   * ball's next holder and must not be called as one. The refusal still stands in the
   * body — the node is held, and the sentence saying so is what a later reader needs.
   */
  test("mentions nobody on a held node, and says the node is held instead", () => {
    const r = runWithFakeGh(scriptPath("post-loop-limit-notice.ts"), [...ARGS, "--held", "true"], {
      env: { GITHUB_REPOSITORY: "owner/repo" },
      rules: [noticePost()],
    });
    expect(r.status, r.stderr).toBe(0);
    const body = noticeBody(r.ghCalls);
    expect(body).not.toContain("@octocat");
    expect(body).toContain("Work is still open under this node");
    expect(body).not.toContain("To resume, post a manual comment");
    // The ending is still the refusal: the hand-off was refused whatever holds the node.
    expect(ENDED_TAG.readProse(body)).toEqual({ verb: "refused", answers: 900, run: 4359 });
  });

  /**
   * A notice is a promise's correction, so the ending has to answer something: with no
   * directive there is no hand-off to withdraw, and writing `refused` over a turn nobody
   * promised anything to would be the same lie in the other direction.
   */
  test("refuses to write a refusal with no hand-off to refuse", () => {
    const r = runWithFakeGh(
      scriptPath("post-loop-limit-notice.ts"),
      ARGS.filter((arg, index, all) => arg !== "--directive" && all[index - 1] !== "--directive"),
      { env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [noticePost()] },
    );
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("usage: post-loop-limit-notice.ts");
    expect(r.ghCalls).toHaveLength(0);
  });

  /**
   * The three ways the write can fail to be a write. The thread is the only place this
   * correction can live, so each one is red rather than a warning: the result comment
   * still says "handed off", and nothing else will ever say otherwise.
   */
  test("turns red when the notice cannot be posted", () => {
    const r = runWithFakeGh(scriptPath("post-loop-limit-notice.ts"), ARGS, {
      env: { GITHUB_REPOSITORY: "owner/repo" },
      rules: [{ match: ["--method", "POST"], code: 1, stdout: "gh: Validation Failed" }],
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("could not post the loop-limit notice on #1124");
    expect(r.stderr).toContain("gh: Validation Failed");
  });

  test("turns red when the notice does not read back as written", () => {
    const r = runWithFakeGh(scriptPath("post-loop-limit-notice.ts"), ARGS, {
      env: { GITHUB_REPOSITORY: "owner/repo" },
      rules: [
        noticePost(),
        // The comment the id names holds the promise it was meant to replace.
        {
          match: ["issues/comments/991", "--jq", ".body"],
          stdout: "<!-- atomaton:ended=handoff answers=900 run=4359 -->\nStart.",
        },
      ],
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("did not read back as written");
    expect(r.stderr).toContain("comment 991");
  });

  /**
   * And the read that never finds it. Three reads over three seconds, then red: a write
   * whose only evidence is the exit status is the shape this machinery stopped accepting.
   */
  test(
    "turns red when the notice never becomes visible",
    () => {
      const r = runWithFakeGh(scriptPath("post-loop-limit-notice.ts"), ARGS, {
        env: { GITHUB_REPOSITORY: "owner/repo" },
        rules: [noticePost(), { match: ["issues/comments/991"], code: 1, stdout: "gh: Not Found" }],
      });
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("never read back on #1124 (comment 991)");
      expect(r.stderr).toContain("gh: Not Found");
    },
    20_000,
  );
});
