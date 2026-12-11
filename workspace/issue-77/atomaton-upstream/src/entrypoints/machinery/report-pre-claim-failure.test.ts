import { describe, expect, test } from "bun:test";
import { runWithFakeGh, scriptPath } from "./testing/harness.ts";
import { AGENT_TAG, ENDED_TAG, HANDOVER_TAG, LLM_CONTEXT_TAG } from "../../adapters/github/tags.ts";
import { recoveryLines } from "../../domain/work/comment-command.ts";

/**
 * The settlement a run leaves when it stops before it claims the turn (#791, #847).
 *
 * Four facts are the whole of it, and any one missing puts the node back where it was:
 * the record has to land (a dead run whose thread says nothing is what the issue is
 * about); it has to name the ask and the run, because both are compared and neither can
 * be read out of prose; it must NOT be written in the turn's vocabulary, because no turn
 * was taken; and it must not be written at all where the thread says a run took or kept
 * the ask — a claimed handover is a completed one.
 */
describe("report-pre-claim-failure.ts", () => {
  const args = ["--number", "9", "--agent", "engineer", "--run-id", "4359"];
  const url = "https://example.test/actions/runs/4359";
  const env = { GITHUB_REPOSITORY: "acme/widgets" };

  /**
   * The rule that answers the thread read — before every other, because a listing's path
   * carries "comment" too. `ids` names the comment ids where the test's question is about
   * an ask's place on the thread (a request placed after another is an id, not a time).
   */
  const thread = (bodies: string[], code = 0, ids?: number[]) => ({
    match: ["comments"],
    stdout: JSON.stringify(
      bodies.map((body, index) => ({ id: ids?.[index] ?? 100 + index, body, user: { type: "Bot" } })),
    ),
    code,
  });
  /** The node's state, as the canonical read's closure question asks it. */
  const nodeState = (state: "open" | "closed") => ({
    match: ["api", "issues/9"],
    stdout: JSON.stringify({ state, labels: [] }),
  });
  const post = (code = 0) => ({ match: ["issue", "comment"], code });
  /** The machinery's own marker: the request a dispatch put down for the successor run. */
  const marker = "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting on this issue.";

  /** The body of the comment this script posted, or "" when it posted none. */
  function postedBody(r: ReturnType<typeof runWithFakeGh>): string {
    const call = r.ghCalls.find((c) => c[0] === "issue" && c[1] === "comment");
    return call === undefined ? "" : (call[call.indexOf("--body") + 1] ?? "");
  }

  test("settles the handover with a record of its own, naming the ask and the run", () => {
    const r = runWithFakeGh(
      scriptPath("report-pre-claim-failure.ts"),
      [...args, "--ask", "55", "--run-url", url, "--notify", "yuma-seno"],
      { rules: [thread([]), post()], env },
    );
    expect(r.status).toBe(0);
    const body = postedBody(r);
    expect(HANDOVER_TAG.readProse(body)).toEqual({ state: "wrapped-up", ask: 55, run: 4359 });
    // Not the turn's ending: no run took the turn this would have ended.
    expect(ENDED_TAG.readProse(body)).toBeUndefined();
    // Not a result comment either — tagging it as one would file it with the runs that
    // reported.
    expect(AGENT_TAG.readProse(body)).toBeUndefined();
    // Addressed to a person, so the next run carries it rather than acting on it.
    expect(LLM_CONTEXT_TAG.read(body)).toBe("exclude");
    expect(body).toContain("@yuma-seno");
    expect(body).toContain("no further run is coming for it");
    // The log is where the failing step is named — the notice cannot name it.
    expect(body).toContain(url);
    for (const line of recoveryLines("engineer")) {
      expect(body).toContain(line);
    }
  });

  /**
   * The parent context: a node whose parent is parked on the work under it. The run
   * that just died is the one that would have carried this node to the close that park
   * waits for, and no other thread says the parent is waiting (#621).
   */
  test("names the parent that is parked on the node", () => {
    const r = runWithFakeGh(
      scriptPath("report-pre-claim-failure.ts"),
      [...args, "--ask", "55", "--run-url", url, "--notify", "yuma-seno"],
      {
        rules: [
          // The parent's thread first: its path contains the state read's path, and both
          // contain the word the generic thread rule below matches.
          {
            match: ["api", "repos/acme/widgets/issues/3/comments"],
            stdout: JSON.stringify([
              { id: 900, body: "<!-- atomaton:ended=waiting answers=41 run=9 -->", user: { type: "Bot" } },
            ]),
          },
          { match: ["api", "repos/acme/widgets/issues/3"], stdout: JSON.stringify({ state: "open", labels: [] }) },
          {
            match: ["graphql", "parent{number}"],
            stdout: JSON.stringify({ data: { repository: { issue: { parent: { number: 3 } } } } }),
          },
          thread([]),
          post(),
        ],
        env,
      },
    );
    expect(r.status).toBe(0);
    const body = postedBody(r);
    expect(body).toContain("Parent #3");
    expect(body).toContain("parked on the work under it");
  });

  test("a parent that is not parked is not named — the notice keeps its words", () => {
    const r = runWithFakeGh(
      scriptPath("report-pre-claim-failure.ts"),
      [...args, "--ask", "55", "--run-url", url, "--notify", "yuma-seno"],
      {
        rules: [
          {
            match: ["api", "repos/acme/widgets/issues/3/comments"],
            // A returned ending: the parent's turn is a person's, not a park.
            stdout: JSON.stringify([
              { id: 900, body: "<!-- atomaton:ended=done answers=41 run=9 -->", user: { type: "Bot" } },
            ]),
          },
          { match: ["api", "repos/acme/widgets/issues/3"], stdout: JSON.stringify({ state: "open", labels: [] }) },
          {
            match: ["graphql", "parent{number}"],
            stdout: JSON.stringify({ data: { repository: { issue: { parent: { number: 3 } } } } }),
          },
          thread([]),
          post(),
        ],
        env,
      },
    );
    expect(r.status).toBe(0);
    expect(postedBody(r)).not.toContain("Parent #3");
  });

  /**
   * The thread is read BEFORE the record is written, and that order is the whole of the
   * race protection: what the record says ("no run took this ask") is a claim about the
   * thread, and it may not be posted over a thread that says otherwise.
   */
  test("the thread is read before anything is posted", () => {
    const r = runWithFakeGh(scriptPath("report-pre-claim-failure.ts"), [...args, "--ask", "55", "--run-url", url], {
      rules: [thread([]), post()],
      env,
    });
    expect(r.status).toBe(0);
    const read = r.ghCalls.findIndex((c) => c[0] === "api");
    const posted = r.ghCalls.findIndex((c) => c[0] === "issue" && c[1] === "comment");
    expect(read).toBeGreaterThanOrEqual(0);
    expect(posted).toBeGreaterThan(read);
  });

  /**
   * A run started by the node's own body has no ask until it claims one (#636) — the
   * step that never ran here. `ask=0` names no comment; inventing an id would name
   * somebody else's.
   */
  test("a run with no ask records that it had none", () => {
    const r = runWithFakeGh(scriptPath("report-pre-claim-failure.ts"), [...args, "--run-url", url], {
      rules: [thread([]), post()],
      env,
    });
    expect(r.status).toBe(0);
    expect(HANDOVER_TAG.readProse(postedBody(r))).toEqual({ state: "wrapped-up", ask: 0, run: 4359 });
  });

  /**
   * The race the claim path backs off in, seen from this writer: another run took the
   * ask. The ball is that run's, and a settlement here would close a handover that
   * completed — the duplicate dispose the record must never make.
   */
  test("an ask another run already claimed is not settled", () => {
    const r = runWithFakeGh(scriptPath("report-pre-claim-failure.ts"), [...args, "--ask", "55", "--run-url", url], {
      rules: [thread(["/engineer", "<!-- atomaton:took=55 run=4000 -->"]), post()],
      env,
    });
    expect(r.status).toBe(0);
    expect(postedBody(r)).toBe("");
    expect(r.stderr).toContain("taken");
  });

  /**
   * #1048: the record's own refusals are closed to this run's ask and run id, so a word
   * placed AFTER the ask — the dispatch marker of the successor run the predecessor's
   * hand-off started — was invisible to it. The record then said "no further run is
   * coming for it" over the successor that was starting, and folded the turn onto a
   * person while an agent was picking it up. The canonical read answers whether anything
   * stands after the ask, and anything that does is this writer's silence.
   */
  test("a successor request after the ask is a run still coming, so nothing is declared dead", () => {
    const r = runWithFakeGh(scriptPath("report-pre-claim-failure.ts"), [...args, "--ask", "155", "--run-url", url], {
      rules: [thread(["/engineer\ndo it", marker], 0, [155, 156]), post()],
      env,
    });
    expect(r.status).toBe(0);
    expect(postedBody(r)).toBe("");
    expect(r.stderr).toContain("newer-ask");
  });

  /**
   * A node that closed has nobody to resume. The record's two ways forward — comment
   * again, or run the agent by name — address a person about work that is over, and no
   * label it moves can be taken up either.
   */
  test("a closed node is not told that a person's turn has come", () => {
    const r = runWithFakeGh(scriptPath("report-pre-claim-failure.ts"), [...args, "--ask", "55", "--run-url", url], {
      rules: [thread([]), nodeState("closed"), post()],
      env,
    });
    expect(r.status).toBe(0);
    expect(postedBody(r)).toBe("");
    expect(r.stderr).toContain("is closed");
  });

  /**
   * A re-run of a failed job keeps its `github.run_id`, so the second attempt finds the
   * first one's record and says nothing. One death, one settlement.
   */
  test("a run that already settled its handover does not settle it again", () => {
    const r = runWithFakeGh(scriptPath("report-pre-claim-failure.ts"), [...args, "--ask", "55", "--run-url", url], {
      rules: [thread(["<!-- atomaton:handover=wrapped-up ask=55 run=4359 -->"]), post()],
      env,
    });
    expect(r.status).toBe(0);
    expect(postedBody(r)).toBe("");
    expect(r.stderr).toContain("already-recorded");
  });

  /**
   * An unreadable thread is not an answer, and the record is a claim about the thread.
   * Red rather than silent-green: the run's log is the only place that says the
   * settlement was not made.
   */
  test("a thread that cannot be read writes nothing, and says so in the log", () => {
    const r = runWithFakeGh(scriptPath("report-pre-claim-failure.ts"), [...args, "--ask", "55", "--run-url", url], {
      rules: [thread([], 1), post()],
      env,
    });
    expect(r.status).toBe(1);
    expect(postedBody(r)).toBe("");
    expect(r.stderr).toContain("::error::");
    expect(r.stderr).toContain("could not read #9's thread");
  });

  /**
   * The run died before the step that resolves who to tell, so the login arrives
   * empty. Resolving it from the thread is what makes this a notification rather than
   * a comment somebody has to go looking for.
   */
  test("resolves the person to mention when none was passed at all", () => {
    const r = runWithFakeGh(scriptPath("report-pre-claim-failure.ts"), [...args, "--ask", "55", "--run-url", url], {
      rules: [
        thread([]),
        { match: ["api"], stdout: JSON.stringify({ body: "", login: "asked-for-it", type: "User" }) },
        post(),
      ],
      env,
    });
    expect(r.status).toBe(0);
    expect(postedBody(r)).toContain("@asked-for-it");
  });

  test("turns red when the comment does not land — the log is the only record left", () => {
    const r = runWithFakeGh(
      scriptPath("report-pre-claim-failure.ts"),
      [...args, "--ask", "55", "--run-url", url, "--notify", "yuma-seno"],
      { rules: [thread([]), post(1)], env },
    );
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("::error::");
    expect(r.stderr).toContain("could not post the failed run's handover record");
  });
});
