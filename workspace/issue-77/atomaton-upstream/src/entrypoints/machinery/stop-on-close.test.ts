import { describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { COMMENT_READBACK_RULES, commentWrites, makeConfigDir, runWithFakeGh, scriptPath } from "./testing/harness.ts";
import type { FakeGhRule } from "./testing/harness.ts";

/**
 * Every comment write a run made, whichever spelling it used: the root's receipt goes
 * through `gh api --method POST` because its body is read back, a descendant's notice
 * through `gh issue comment`.
 */
const writes = (r: { ghCalls: string[][] }) => commentWrites(r.ghCalls);

/** The body posted on `number`, or "" when nothing was. */
const bodyOn = (r: { ghCalls: string[][] }, number: string) =>
  writes(r).find((write) => write.number === number)?.body ?? "";

/**
 * Closing ends a line of work, not one node. What these assert is the reach: the right
 * closes stop and close everything under them, and the wrong ones touch nothing.
 *
 * The pull request rule names the tag it searches for, and that is not decoration. The
 * fake `gh` matches a rule when each string appears somewhere in the argv, and the
 * pull request search carries `atomaton:parent-issue=` — which contains "issue". A bare
 * `["issue", "list"]` rule therefore swallowed the `gh pr list` call as well, and the
 * pull request half of the tree came back empty while every assertion about it still
 * read as if it had been looked for. Two tests passed that way before this was written.
 */
describe("stop-on-close.ts", () => {
  const RUNNING_ROOT = JSON.stringify({ state: "open", labels: [] });
  const CLOSED_ARGS = ["--number", "803", "--closer", "octocat", "--closer-type", "User"];

  /**
   * A thread whose last turn-changing event is a request for an agent, with the claim
   * the run wrote when it started -- a run is in flight. `running` is read from the
   * thread now, not the `atomaton/in-progress` label, and the claim is what a receipt's
   * sentence about a run is judged on (#1051).
   */
  const RUNNING_THREAD = JSON.stringify([
    { id: 1, body: "<!-- atomaton:dispatch=engineer -->", user: { type: "Bot" } },
    { id: 2, body: "<!-- atomaton:took=1 run=7 -->", user: { type: "Bot" } },
  ]);
  /** A thread with nothing asked for: no run is in flight. */
  const IDLE_THREAD = "[]";
  /**
   * The thread a merged pull request was left holding (#449, measured on #442/#445/#446).
   *
   * A merged pull request re-invokes the issue it delivers; the runner wrote that
   * dispatch onto the PULL REQUEST as `ended=handoff`, a promise that the next agent
   * runs here — on a node nothing can ever run on again. Every such pull request read
   * as "a run is working or coming" forever, and a close listed it among the runs it
   * was stopping.
   */
  const MERGED_PR_HANDOFF_THREAD = JSON.stringify([
    { id: 10, body: "/engineer", user: { type: "User" } },
    { id: 11, body: "<!-- atomaton:took=10 run=5 -->", user: { type: "Bot" } },
    {
      id: 12,
      body: "<!-- atomaton:agent=reviewer -->\n<!-- atomaton:ended=handoff answers=10 run=5 -->\nMerged.",
      user: { type: "Bot" },
    },
  ]);

  /**
   * The sub-issues under a node, as GitHub's own links report them.
   *
   * They used to come from an `atomaton:parent=N in:body` search, and these fixtures
   * were about that half with the native half answering empty. The tag is gone and
   * the link is the record — see `adapters/github/parent-issue.ts`. Pull requests are still found
   * by their own tag, because GitHub does not keep its PR-to-issue link in this
   * design.
   */
  const subIssues = (...children: { number: number; state?: string }[]) => ({
    match: ["api", "graphql"],
    stdout: JSON.stringify({
      data: {
        repository: {
          issueOrPullRequest: {
            __typename: "Issue",
            parent: null,
            subIssues: {
              nodes: children.map((child) => ({
                number: child.number,
                title: `#${child.number}`,
                state: child.state ?? "OPEN",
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
  const NO_NATIVE_LINKS = subIssues();

  function run(args: string[], rules: FakeGhRule[]) {
    const configDir = makeConfigDir({});
    try {
      return runWithFakeGh(scriptPath("stop-on-close.ts"), args, {
        cwd: configDir,
        env: { GITHUB_REPOSITORY: "owner/repo" },
        rules: [...COMMENT_READBACK_RULES, ...rules],
      });
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  }

  test("asks the run to stop, and says so where the run is looking", () => {
    const r = run(CLOSED_ARGS, [
      { match: ["api", "issues/803/comments"], stdout: RUNNING_THREAD },
      { match: ["api", "issues/803"], stdout: RUNNING_ROOT },
      { match: ["pr", "list", "parent-issue="], stdout: "[]" },
      NO_NATIVE_LINKS,
      { match: ["issue", "comment"] },
    ]);
    expect(r.status).toBe(0);
    const comment = writes(r).map((write) => write.body).join("\n");
    // The stop tag is the request: the running job polls for it. Without it this is a
    // notice telling somebody a stop is coming that never arrives.
    expect(comment).toContain("atomaton:stop=requested");
    expect(comment).toContain("Closing does not stop a run by itself");
    // The run's own result comment says those, seconds later, and mentions them there.
    expect(comment).not.toContain("@octocat");
    expect(comment).not.toContain("/resume");
  });

  /**
   * An agent closing the issue it is working on is how it finishes. The workflow gates
   * on this too; the script refuses as well, so the rule survives being called from
   * somewhere else.
   */
  test("a bot's close reaches nothing, and reads nothing to find that out", () => {
    const r = run(["--number", "803", "--closer", "atomaton-bot", "--closer-type", "Bot"], []);
    expect(r.status).toBe(0);
    expect(r.ghCalls).toEqual([]);
  });

  /**
   * The case the old shape got wrong. It read the root's label, found none, and
   * returned — right about the root and wrong about the work, because an issue can be
   * closed with nothing running on it and a live chain underneath.
   */
  test("closes the work under an issue even when nothing was running on it", () => {
    const r = run(CLOSED_ARGS, [
      { match: ["api", "issues/803/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/807/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/803"], stdout: JSON.stringify({ state: "closed", labels: [] }) },
      { match: ["pr", "list", "parent-issue="], stdout: "[]" },
      subIssues({ number: 807 }),
      { match: ["issue", "comment"] },
      { match: ["issue", "close"] },
    ]);
    expect(r.status).toBe(0);
    expect(r.ghCalls.some((c) => c[0] === "issue" && c[1] === "close" && c.includes("807"))).toBe(true);
  });

  /**
   * The receipt is what the close did, not what the walk expected it to do (#1044).
   *
   * Two things are asserted, and both were wrong before: the list of closed nodes comes
   * from the closes' own results, and the receipt is written after them — so a node
   * GitHub refuses is reported as still open rather than counted in a list nobody could
   * check until later.
   */
  const closedUnder = (r: ReturnType<typeof run>, number: string) => bodyOn(r, number);

  test("names the work it actually closed, after closing it", () => {
    const r = run(CLOSED_ARGS, [
      { match: ["api", "issues/803/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/807/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/803"], stdout: JSON.stringify({ state: "closed", labels: [] }) },
      { match: ["pr", "list", "parent-issue="], stdout: "[]" },
      subIssues({ number: 807 }),
      { match: ["issue", "comment"] },
      { match: ["issue", "close"] },
    ]);
    expect(r.status).toBe(0);
    const close = r.ghCalls.findIndex((c) => c[0] === "issue" && c[1] === "close" && c.includes("807"));
    const receipt = r.ghCalls.findIndex((c) => c[0] === "api" && c.includes("POST") && /\/issues\/803\/comments/.test(c.join(" ")));
    expect(close).toBeGreaterThan(-1);
    // Written after the close it reports: a sentence about a close cannot be true before
    // the close was attempted.
    expect(receipt).toBeGreaterThan(close);
    const body = closedUnder(r, "803");
    expect(body).toContain("The work under it is closed too: #807");
    expect(body).not.toContain("Could not close");
  });

  test("a close GitHub refused is named as still open, not counted as closed", () => {
    const r = run(CLOSED_ARGS, [
      { match: ["api", "issues/803/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/807/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/803"], stdout: JSON.stringify({ state: "closed", labels: [] }) },
      { match: ["pr", "list", "parent-issue="], stdout: "[]" },
      subIssues({ number: 807 }),
      { match: ["issue", "comment"] },
      { match: ["issue", "close"], code: 1, stdout: "gh: HTTP 422" },
    ]);
    // The close attempt is reported, not swallowed: a warning in the log, and the
    // receipt saying which node is still open.
    expect(r.status).toBe(0);
    const body = closedUnder(r, "803");
    expect(body).not.toContain("closed too");
    expect(body).toContain("Atomaton could not close #807, which is still open");
    expect(r.stderr).toContain("could not close #807");
  });

  // A tree read that failed already fails the step (above). This is the OTHER read — the
  // one taken at the write (#1051) — and its failure must not become either answer: the
  // receipt says it could not tell, and the tag goes out anyway.
  test("a thread nobody could read at the moment of the write says so, and still asks", () => {
    const r = run(CLOSED_ARGS, [
      // The walk's read answers; every read after it fails.
      { match: ["api", "issues/803/comments"], attempt: 1, stdout: IDLE_THREAD },
      { match: ["api", "issues/803/comments"], code: 1, stdout: "gh: HTTP 403" },
      { match: ["api", "issues/807/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/803"], stdout: JSON.stringify({ state: "closed", labels: [] }) },
      { match: ["pr", "list", "parent-issue="], stdout: "[]" },
      subIssues({ number: 807 }),
      { match: ["issue", "comment"] },
      { match: ["issue", "close"] },
    ]);
    expect(r.status).toBe(0);
    const body = closedUnder(r, "803");
    expect(body).toContain("could not be read");
    expect(body).not.toContain("Nothing was running on it");
    expect(body).toContain("atomaton:stop=requested");
    expect(r.stderr).toContain("could not read the thread on #803");
  });

  test("nothing running and nothing open under it is nothing to do", () => {
    const r = run(CLOSED_ARGS, [
      { match: ["api", "issues/803/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/803"], stdout: JSON.stringify({ state: "closed", labels: [] }) },
      { match: ["pr", "list", "parent-issue="], stdout: "[]" },
      NO_NATIVE_LINKS,
    ]);
    expect(r.status).toBe(0);
    expect(writes(r)).toEqual([]);
    expect(r.ghCalls.some((c) => c.includes("close"))).toBe(false);
  });

  /**
   * A failed read is not "nothing to do". Answering it as one would close an issue and
   * leave the chain under it running, with nobody told.
   */
  test("a tree it could not read fails loudly rather than staying quiet", () => {
    const r = run(CLOSED_ARGS, [{ match: ["api", "issues/803"], code: 1, stdout: "gh: not found" }]);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("::error::");
    expect(r.ghCalls.some((c) => c.includes("close"))).toBe(false);
  });

  /**
   * A stop reaches every running node under the closed one, and each is told where it
   * came from — nobody typed anything there, and an unexplained stop reads as a
   * malfunction.
   */
  test("a running sub-issue is stopped and told why", () => {
    const r = run(CLOSED_ARGS, [
      { match: ["api", "issues/803/comments"], stdout: RUNNING_THREAD },
      { match: ["api", "issues/807/comments"], stdout: RUNNING_THREAD },
      { match: ["api", "issues/803"], stdout: RUNNING_ROOT },
      { match: ["pr", "list", "parent-issue="], stdout: "[]" },
      subIssues({ number: 807 }),
      { match: ["issue", "comment"] },
      { match: ["issue", "close"] },
    ]);
    expect(r.status).toBe(0);
    const toChild = bodyOn(r, "807");
    expect(toChild).toContain("atomaton:stop=requested");
    expect(toChild).toContain("#803 was closed");
  });

  /**
   * A merged pull request has left the tree: GitHub cannot close one, and attempting it
   * would report a failure that is not one.
   */
  test("a merged pull request under the issue is left alone", () => {
    const r = run(CLOSED_ARGS, [
      { match: ["api", "issues/803/comments"], stdout: RUNNING_THREAD },
      { match: ["api", "issues/817/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/803"], stdout: RUNNING_ROOT },
      {
        match: ["pr", "list", "parent-issue="],
        stdout: JSON.stringify([
          { number: 817, body: "<!-- atomaton:parent-issue=803 -->", state: "MERGED", labels: [] },
        ]),
      },
      NO_NATIVE_LINKS,
      { match: ["issue", "comment"] },
    ]);
    expect(r.status).toBe(0);
    expect(r.ghCalls.some((c) => c[0] === "pr" && c[1] === "close")).toBe(false);
  });

  /**
   * The observed defect (#443, 2026-11-05): a parent whose work had all landed was
   * closed and the machinery announced stopping two runs — on #445 and #446, pull
   * requests that had merged hours before and had had no run since.
   *
   * The cause was a reader, not a racer: every merged pull request's thread ended
   * `ended=handoff` (the post-merge dispatch of the issue it delivers, written onto the
   * pull request), and `runInFlight` reads a hand-off as a run working or coming. So
   * the assertion is the whole criterion — neither the sentence about runs nor the
   * stop request appears, because there was nothing to stop.
   */
  describe("closing a parent whose only children are merged pull requests", () => {
    const MERGED_PR = {
      number: 817,
      body: "<!-- atomaton:parent-issue=803 -->",
      state: "MERGED",
      labels: [] as string[],
    };

    test("says nothing about stopping runs, and does not ask anything to stop", () => {
      const r = run(CLOSED_ARGS, [
        { match: ["api", "issues/803/comments"], stdout: IDLE_THREAD },
        // The pull request's own thread, still carrying the hand-off the old shape wrote.
        { match: ["api", "issues/817/comments"], stdout: MERGED_PR_HANDOFF_THREAD },
        { match: ["api", "issues/803"], stdout: JSON.stringify({ state: "closed", labels: [] }) },
        {
          match: ["pr", "list", "parent-issue="],
          stdout: JSON.stringify([MERGED_PR]),
        },
        NO_NATIVE_LINKS,
        { match: ["issue", "comment"] },
      ]);
      expect(r.status).toBe(0);
      const commented = writes(r).map((write) => write.body);
      expect(commented, JSON.stringify(commented)).toEqual([]);
      expect(r.ghCalls.some((c) => c.join(" ").includes("atomaton:stop=requested"))).toBe(false);
    });

    /**
     * And the same close, where something under it IS open and does need closing: the
     * comment that gets posted is about the close, not about a run. This is the pair
     * that matters — the fix must not silence a close that has real work to report, it
     * must stop inventing runs.
     */
    test("with an open sub-issue, the receipt is about the close and not about a run", () => {
      const r = run(CLOSED_ARGS, [
        { match: ["api", "issues/803/comments"], stdout: IDLE_THREAD },
        { match: ["api", "issues/807/comments"], stdout: IDLE_THREAD },
        { match: ["api", "issues/817/comments"], stdout: MERGED_PR_HANDOFF_THREAD },
        { match: ["api", "issues/803"], stdout: JSON.stringify({ state: "closed", labels: [] }) },
        {
          match: ["pr", "list", "parent-issue="],
          stdout: JSON.stringify([MERGED_PR]),
        },
        subIssues({ number: 807 }),
        { match: ["issue", "comment"] },
        { match: ["issue", "close"] },
      ]);
      expect(r.status).toBe(0);
      const toRoot = bodyOn(r, "803");
      expect(toRoot).toContain("#803 stays closed");
      // The two claims #443 got wrong: nothing was running on the root, and #817 was
      // not a run being stopped.
      expect(toRoot).not.toContain("an agent was working on it");
      expect(toRoot).not.toContain("Runs were going on");
      expect(toRoot).not.toContain("atomaton:stop=requested");
      // The close itself still reaches the open child.
      expect(r.ghCalls.some((c) => c[0] === "issue" && c[1] === "close" && c.includes("807"))).toBe(true);
    });
  });

  /**
   * A close whose root is idle while a CHILD is live. The root's receipt is about the
   * root, so it must not claim a run was working there; the child is what gets the
   * stop request, and it gets it on its own node.
   */
  test("an idle root and a running child: the receipt is the root's, the stop is the child's", () => {
    const r = run(CLOSED_ARGS, [
      { match: ["api", "issues/803/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/807/comments"], stdout: RUNNING_THREAD },
      { match: ["api", "issues/803"], stdout: JSON.stringify({ state: "closed", labels: [] }) },
      { match: ["pr", "list", "parent-issue="], stdout: "[]" },
      subIssues({ number: 807 }),
      { match: ["issue", "comment"] },
      { match: ["issue", "close"] },
    ]);
    expect(r.status).toBe(0);
    const toRoot = bodyOn(r, "803");
    expect(toRoot).not.toContain("an agent was working on it");
    expect(toRoot).not.toContain("atomaton:stop=requested");
    // The child is named as what was stopped, and the tag is where its job polls.
    expect(toRoot).toContain("Runs were going on #807");
    const toChild = bodyOn(r, "807");
    expect(toChild).toContain("atomaton:stop=requested");
  });

  /**
   * A close GitHub refused is named on the receipt (#1126).
   *
   * The receipt used to be composed from the open nodes under the root BEFORE the closes
   * ran, so a node that could not be closed was named as closed and the only trace was
   * `::warning::could not close #807` in a job log nobody opens. The receipt is written
   * after the closes now, and it says what happened.
   */
  test("a close that did not happen is named on the receipt, not only in the log", () => {
    const r = run(CLOSED_ARGS, [
      { match: ["api", "issues/803/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/807/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/803"], stdout: JSON.stringify({ state: "closed", labels: [] }) },
      { match: ["pr", "list", "parent-issue="], stdout: "[]" },
      subIssues({ number: 807 }),
      { match: ["issue", "comment"] },
      { match: ["issue", "close"], code: 1, stdout: "gh: server error" },
    ]);
    expect(r.status).toBe(0);
    const receipt = bodyOn(r, "803");
    expect(receipt).toContain("could not close #807");
    expect(receipt).not.toContain("The work under it is closed too");
  });

  /** An open pull request is a node like any other, and closes with its issue. */
  test("an open pull request under the issue is closed with it", () => {
    const r = run(CLOSED_ARGS, [
      { match: ["api", "issues/803/comments"], stdout: RUNNING_THREAD },
      { match: ["api", "issues/826/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/803"], stdout: RUNNING_ROOT },
      {
        match: ["pr", "list", "parent-issue="],
        stdout: JSON.stringify([
          { number: 826, body: "<!-- atomaton:parent-issue=803 -->", state: "OPEN", labels: [] },
        ]),
      },
      NO_NATIVE_LINKS,
      { match: ["issue", "comment"] },
      { match: ["pr", "close"] },
    ]);
    expect(r.status).toBe(0);
    expect(r.ghCalls.some((c) => c[0] === "pr" && c[1] === "close" && c.includes("826"))).toBe(true);
  });
});

/**
 * Whether the receipt is news to the person who closed the issue (#994).
 *
 * The close triggers this comment, and the run's own report follows it by seconds,
 * mentioning the same person. When that person is the closer there is nothing in the
 * receipt they need, so only the stop tag is posted; when somebody else asked for the
 * work, this comment is the only thing that tells them what happened.
 */
describe("stop-on-close.ts and the person who closed it", () => {
  const CLOSER_ARGS = (closer: string) => ["--number", "803", "--closer", closer, "--closer-type", "User"];
  /** The same node, with octocat as the person whose run reports here. */
  const NODE_OF_OCTOCAT = JSON.stringify({
    state: "open",
    body: "<!-- atomaton:notify=octocat -->",
    labels: [],
  });
  const RUNNING_THREAD = JSON.stringify([
    { id: 1, body: "<!-- atomaton:dispatch=engineer -->", user: { type: "Bot" } },
    { id: 2, body: "<!-- atomaton:took=1 run=7 -->", user: { type: "Bot" } },
  ]);
  const IDLE_THREAD = "[]";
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
  const POST = { match: ["issue", "comment"] };

  function run(args: string[], rules: FakeGhRule[]) {
    const configDir = makeConfigDir({});
    try {
      return runWithFakeGh(scriptPath("stop-on-close.ts"), args, {
        cwd: configDir,
        env: { GITHUB_REPOSITORY: "owner/repo" },
        rules: [...COMMENT_READBACK_RULES, ...rules],
      });
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  }


  test("the closer's run will report to them, so the receipt is left off", () => {
    const r = run(CLOSER_ARGS("octocat"), [
      { match: ["api", "issues/803/comments"], stdout: RUNNING_THREAD },
      { match: ["api", "issues/803"], stdout: NODE_OF_OCTOCAT },
      NO_PRS,
      NO_LINKS,
      POST,
    ]);
    // Suppressed is not failed: the stop still landed, and the step has to say so.
    expect(r.status).toBe(0);
    expect(writes(r)).toHaveLength(1);
    const body = bodyOn(r, "803");
    expect(body).toContain("atomaton:stop=requested");
    // The one line GitHub draws, and not the close notice the run's report will repeat.
    expect(body).toContain("Atomaton: stop requested.");
    expect(body).not.toContain("was closed while an agent was working on it");
  });

  /**
   * Suppression is a claim about the receipt's CONTENT, not about who reads it (#1126).
   *
   * The receipt is left off when it would only repeat the run's report — but a child that
   * could not be closed is a fact no run will report, because no run there was told. So the
   * same close that is suppressed above is posted here, and names the node GitHub refused.
   */
  test("a failure under a suppressed receipt is news, so the receipt is posted after all", () => {
    const r = run(CLOSER_ARGS("octocat"), [
      { match: ["api", "issues/803/comments"], stdout: RUNNING_THREAD },
      { match: ["api", "issues/807/comments"], stdout: RUNNING_THREAD },
      { match: ["api", "issues/803"], stdout: NODE_OF_OCTOCAT },
      { match: ["pr", "list", "parent-issue="], stdout: "[]" },
      {
        match: ["api", "graphql"],
        stdout: JSON.stringify({
          data: {
            repository: {
              issueOrPullRequest: {
                __typename: "Issue",
                parent: null,
                subIssues: { nodes: [{ number: 807, title: "#807", state: "OPEN", labels: { nodes: [] } }] },
                closedByPullRequestsReferences: { nodes: [] },
                timelineItems: { nodes: [] },
              },
            },
          },
        }),
      },
      { match: ["issue", "comment"] },
      { match: ["issue", "close"], code: 1, stdout: "gh: server error" },
    ]);
    expect(r.status).toBe(0);
    const body = bodyOn(r, "803");
    expect(body).toContain("atomaton:stop=requested");
    expect(body).toContain("could not close #807");
    // And the whole receipt, not the tag on its own: it is the failures that make it
    // news, and the rest of the prose comes with them.
    expect(body).toContain("was closed while an agent was working on it");
    expect(body).toContain("Runs were going on #807");
  });

  test("somebody else closed it, so the receipt is what tells them", () => {
    const r = run(CLOSER_ARGS("hubot"), [
      { match: ["api", "issues/803/comments"], stdout: RUNNING_THREAD },
      { match: ["api", "issues/803"], stdout: NODE_OF_OCTOCAT },
      NO_PRS,
      NO_LINKS,
      POST,
    ]);
    expect(r.status).toBe(0);
    expect(bodyOn(r, "803")).toContain("was closed while an agent was working on it");
  });

  /**
   * Nothing anywhere is running, so no report is coming. The receipt is then the only
   * word the closer gets, and it says the close reached an idle node.
   */
  test("with no run left to report, the closer still gets the receipt", () => {
    const r = run(CLOSER_ARGS("octocat"), [
      { match: ["api", "issues/803/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/807/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/803"], stdout: NODE_OF_OCTOCAT },
      NO_PRS,
      {
        match: ["api", "graphql"],
        stdout: JSON.stringify({
          data: {
            repository: {
              issueOrPullRequest: {
                __typename: "Issue",
                parent: null,
                subIssues: {
                  nodes: [{ number: 807, title: "#807", state: "OPEN", labels: { nodes: [] } }],
                },
                closedByPullRequestsReferences: { nodes: [] },
                timelineItems: { nodes: [] },
              },
            },
          },
        }),
      },
      POST,
      { match: ["issue", "close"] },
    ]);
    expect(r.status).toBe(0);
    expect(bodyOn(r, "803")).toContain("#803 stays closed");
  });

  /**
   * The root is idle and the only run is under it, for the person who closed the issue:
   * that run's report is the same news, so the root gets nothing at all — a comment of
   * pure tags would still notify the person the rule is sparing.
   */
  test("an idle root whose only run reports to the closer gets no comment", () => {
    const r = run(CLOSER_ARGS("octocat"), [
      { match: ["api", "issues/803/comments"], stdout: IDLE_THREAD },
      { match: ["api", "issues/807/comments"], stdout: RUNNING_THREAD },
      { match: ["api", "issues/803"], stdout: NODE_OF_OCTOCAT },
      { match: ["api", "issues/807"], stdout: NODE_OF_OCTOCAT },
      NO_PRS,
      {
        match: ["api", "graphql"],
        stdout: JSON.stringify({
          data: {
            repository: {
              issueOrPullRequest: {
                __typename: "Issue",
                parent: null,
                subIssues: {
                  nodes: [{ number: 807, title: "#807", state: "OPEN", labels: { nodes: [] } }],
                },
                closedByPullRequestsReferences: { nodes: [] },
                timelineItems: { nodes: [] },
              },
            },
          },
        }),
      },
      POST,
      { match: ["issue", "close"] },
    ]);
    expect(r.status).toBe(0);
    expect(bodyOn(r, "803")).toBe("");
    // The child still gets the tag its job is polling for, over the one line that keeps
    // the comment from reading as blank — and not the notice naming the root.
    const child = bodyOn(r, "807");
    expect(child).toContain("atomaton:stop=requested");
    expect(child).toContain("Atomaton: stop requested.");
    expect(child).not.toContain("reached this work");
  });
});
