import { describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { makeConfigDir, runWithFakeGh, scriptPath } from "./testing/harness.ts";

/**
 * The thread the guard reads, as the fake `gh` returns it.
 *
 * The guard reads the node's comments — never the body, which cannot race a run — and
 * folds them into "whose turn is it". The body rule stays in the fixture so that a
 * reintroduced body read either answers harmlessly or is caught by the assertions; the
 * fold itself is tested in `domain/work/thread.test.ts`.
 */
/**
 * A thread whose ball is with an agent, in the #285 wire: a claim is open. The fixture
 * carries the tags and the line a person reads under them (#349), as the runner posts
 * it, and is written by the machinery (`bot(...)` below) because that is who posts a
 * claim.
 *
 * The comment it is paired with — a bare `/engineer` — used to be the whole fixture, and
 * its last event read `asked`: for #285 that was the event rule the guard no longer used,
 * and a person's comment in that window was kept. #965 reversed that half: an unclaimed
 * request is a run that has been asked for and has not started, so the guard removes a
 * comment there too. A claim is still the fixture's subject because a claim is what the
 * stale-lock tests need — a run that took the turn and can be asked whether it is still
 * there.
 */
const OPEN_CLAIM = "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:took=55 run=7 -->\nAtomaton: claimed this turn.";

/**
 * The hold `commit_and_push`, `create_pr` and `check_merge_readiness` put on a pull
 * request while its validation runs (#965), as they write it.
 */
const HOLD =
  "<!-- atomaton:llm-context=exclude -->\n" +
  "<!-- atomaton:hold=validation -->\n" +
  "Atomaton: CI is running on this pull request; the result routes what happens next.";

/**
 * The `awaiting-checks` ending `post-result-comment` writes (#937): a `waiting` verb the
 * aggregation did not write, told apart by `atomaton:changed` beside the agent tag.
 */
const AWAITING_CHECKS =
  "<!-- atomaton:llm-context=exclude -->\n" +
  "<!-- atomaton:agent=reviewer -->\n" +
  "<!-- atomaton:changed=no -->\n" +
  "<!-- atomaton:ended=waiting answers=55 run=7 -->\n" +
  "Atomaton: waiting on the checks this merge needs.";

/**
 * A comment the MACHINERY wrote — `user.type: "Bot"`, which is what
 * `adapters/github/actor.ts` reads as the machinery and what the runner's own comments
 * always carry.
 *
 * The walk asks who wrote each comment, so a fixture that left a claim looking like a
 * person's would be testing a thread no runner produces (#965): the claim would be a
 * human comment arriving mid-turn, removed, and the ball would read as the machinery's
 * instead of the agent's.
 */
const bot = (body: string): { body: string; bot: true } => ({ body, bot: true });

const thread = (body: string, comments: ReadonlyArray<string | { body: string; bot: true }>) => [
  { match: ["api", "/issues/9", "--jq"], stdout: body },
  {
    match: ["api", "/issues/9/comments"],
    stdout: JSON.stringify(
      comments.map((comment, i) =>
        typeof comment === "string"
          ? { id: 100 + i, body: comment }
          : { id: 100 + i, body: comment.body, user: { type: "Bot" } },
      ),
    ),
  },
];

/**
 * The same comment list, with each comment's author named, for the tests that need the
 * walk to know who wrote what. Ids are 100 + index, like `thread`. An optional third
 * element is the comment's `created_at`, which only the tests that need a lock's AGE
 * (a park's grace) supply — the walk reads the field as "when it was written, or
 * absent when the read did not have it".
 */
const threadAs = (specs: ReadonlyArray<readonly [string, boolean, string?]>) => [
  {
    match: ["api", "/issues/9/comments"],
    stdout: JSON.stringify(
      specs.map(([body, human, at], i) => ({
        id: 100 + i,
        body,
        user: { type: human ? "User" : "Bot" },
        ...(at === undefined ? {} : { created_at: at }),
      })),
    ),
  },
];

/**
 * The one comment the guard reads back before deleting it, as
 * `gh api repos/.../issues/comments/{id} --jq .body` returns it. `--jq` is in the
 * match so the rule cannot catch the DELETE to the same id -- the fake's first
 * matching rule wins, and the DELETE carries no `--jq`.
 */
const readBack = (id: number, body: string, code = 0) => ({
  match: ["api", `issues/comments/${id}`, "--jq"],
  stdout: body,
  code,
});

/**
 * One `gh run list` answer, from the runs as `--json` would print them (#985).
 *
 * Every run gets an id, because the read has to tell the run that is asking from the runs
 * that are coming — the exclusion #985's review found.
 */
const listing = (...runs: { title: string; status: string; id: number }[]): string =>
  JSON.stringify(runs.map((run) => ({ databaseId: run.id, displayTitle: run.title, status: run.status })));

/**
 * The three listings `liveRunForNode` reads, every workflow answered.
 *
 * An unanswered workflow is a failed read, and a failed read is `unknown` — not "no run is
 * coming" — so a test that meant "no run" has to say so for all three.
 */
const runList = (answers: { runner?: string; entry?: string; manual?: string } = {}) => [
  { match: ["run", "list", "atomaton-runner.yml"], stdout: answers.runner ?? "[]" },
  { match: ["run", "list", "atomaton-entry.yml"], stdout: answers.entry ?? "[]" },
  { match: ["run", "list", "atomaton-manual-comment.yml"], stdout: answers.manual ?? "[]" },
];

/** The exact `--body` of the notice the guard posted, or "" when it posted none. */
const noticeOf = (calls: string[][]): string => {
  const call = calls.find((c) => c.includes("comment"));
  if (!call) return "";
  return call[call.indexOf("--body") + 1] ?? "";
};

describe("guard-comment-during-run.ts", () => {
  // The window this exists to close: a person asked for an agent, and before the
  // runner started another person commented. The ball is still the agent's.
  //
  // The comment being judged (123) is NOT in the listing — GitHub does not guarantee
  // read-after-write, so a comment just posted can be missing from it. The comment is
  // newer than everything the listing shows, so the fallback judges it as the latest
  // arrival over the whole listed thread.
  test("deletes the comment and notifies the commenter when the ball is with an agent", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", ["/engineer", bot(OPEN_CLAIM)]),
            readBack(123, "my careful note"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/123"))).toBe(true);
      const notice = noticeOf(r.ghCalls);
      expect(notice).toContain("@octocat");
      // The text somebody spent time writing is folded into the notice, tagged as a
      // quotation of the deleted comment. See the tests below for each half.
      expect(notice).toContain("atomaton:quotes=123");
      expect(notice).toContain("<details>");
      expect(notice).toContain("my careful note");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  test("leaves the comment alone when the ball is with a person", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: thread("", []),
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(false);
      expect(r.ghCalls.some((c) => c.includes("comment"))).toBe(false);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // A person's own `/engineer` is the request that STARTS the turn, not a comment made
  // mid-turn: in the walk it arrives while the ball is still the person's, so the
  // shaping keeps it. The old exclusion-based check answered the same thing by removing
  // the comment before folding; the walk answers it without the special case.
  test("does not delete a person's own command — it is the request that starts the turn", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "100", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: thread("", ["/engineer", bot(OPEN_CLAIM)]),
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(false);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // The incident the walk-at-its-position rule fixes (#206): a person wrote an ordinary
  // comment while the ball was theirs, and seconds later typed `/atomaton`. Judged by
  // exclusion, the later command moved the turn first and the ordinary comment was
  // deleted for racing a run that started after it was written — and, being gone, it
  // never reached the run's context either. Judged in the walk, it arrived on a
  // person's turn and stays.
  test("keeps a comment that arrived on a person's turn, even when a command follows it", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "101", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([
              ["<!-- atomaton:ended=done -->\nDone.", false],
              ["just a remark", true],
              ["/atomaton", true],
            ]),
            readBack(101, "just a remark"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(false);
      // The body is read to count commands (#217) — one command here, so the reason to
      // take it away never arises. It is not the thread that decides this one.
      expect(noticeOf(r.ghCalls)).toBe("");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // The other half of the same rule: a comment that arrives while the ball IS with the
  // agent is still removed. The walk judges each comment at its own arrival — this one
  // arrives after the command, so it goes.
  test("deletes a comment that arrives while the ball is with an agent", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "102", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([
              ["/engineer", true],
              [OPEN_CLAIM, false],
              ["just a remark", true],
            ]),
            readBack(102, "just a remark"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/102"))).toBe(true);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // #217: a comment asking for two agents starts one and silently loses the other. The
  // machinery reads the first command and takes the rest for prose, so which request won
  // is invisible on the page. Refused on a person's turn too: nothing about the turn
  // makes the second request reachable.
  test("deletes a comment carrying more than one command, and says which", () => {
    const configDir = makeConfigDir({});
    try {
      const body = "/engineer\n直してほしい\n\n/reviewer\nも見てほしい";
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "101", "--commenter", "octocat", "--parsed", "true", "--state", "open"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([["<!-- atomaton:ended=done -->\nDone.", false]]),
            readBack(101, body),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/101"))).toBe(true);
      const notice = noticeOf(r.ghCalls);
      expect(notice).toContain("more than one command");
      expect(notice).toContain("/engineer");
      expect(notice).toContain("/reviewer");
      // The text survives on the page, like the in-progress notice's does.
      expect(notice).toContain("直してほしい");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // The strict reader, so a request written in reply to a quotation stays one request:
  // `> /engineer` is prose here, and the machinery would not act on it either.
  test("a quoted command is not a second command", () => {
    const configDir = makeConfigDir({});
    try {
      const body = "> /engineer で始めてください\n\n/reviewer";
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "101", "--commenter", "octocat", "--parsed", "true", "--state", "open"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([["<!-- atomaton:ended=done -->\nDone.", false]]),
            readBack(101, body),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(false);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // #311, same answer for a fenced sample: a `/reviewer` inside a code block is part
  // of a quotation about the format. The entry parses prose-only and the thread reads
  // prose-only, so nothing would ever act on it, and refusing the comment for it would
  // be the commands rule punishing a quotation.
  test("a fenced command is not a second command", () => {
    const configDir = makeConfigDir({});
    try {
      const body = [
        "/engineer",
        "直してほしい",
        "",
        "The dispatch format, for reference:",
        "",
        "```html",
        "/reviewer",
        "```",
      ].join("\n");
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "101", "--commenter", "octocat", "--parsed", "true", "--state", "open"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([["<!-- atomaton:ended=done -->\nDone.", false]]),
            readBack(101, body),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(false);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // #208, 案1: a parked node holds the turn too, and the notice names the resume
  // moment — "the agents working under it" — rather than a run the person would
  // wait for in vain.
  test("a comment on a parked node is removed, and the notice names the resume moment", () => {
    const configDir = makeConfigDir({});
    try {
      const body = "one more thing while the children run";
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "102", "--commenter", "octocat", "--parsed", "true", "--state", "open"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([
              ["<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:took=55 run=7 -->\nAtomaton: claimed this turn.", false],
              ["<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:ended=waiting answers=55 run=7 -->", false],
              [body, true],
            ]),
            readBack(102, body),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/102"))).toBe(true);
      const notice = noticeOf(r.ghCalls);
      expect(notice).toContain("parked the turn on the agents working under it");
      expect(notice).toContain("once the parent has picked the work back up");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // The parse step does not run for somebody who is not a repository member, so their
  // comment is never dispatched: deleting it and saying "it would have started the
  // first" would be a lie about a comment nobody was going to read.
  test("does not refuse two commands when the parse step never ran", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "101", "--commenter", "outsider", "--state", "open"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([["<!-- atomaton:ended=done -->\nDone.", false]]),
            readBack(101, "/engineer\n/reviewer"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(false);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // A closed node's commands are the closed guard's to answer, and its answer is to keep
  // the comment: nothing is running, so the deletion costs and gains nothing.
  test("does not refuse two commands on a closed node", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "101", "--commenter", "octocat", "--parsed", "true", "--state", "closed"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([["<!-- atomaton:ended=done -->\nDone.", false]]),
            readBack(101, "/engineer\n/reviewer"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(false);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // Both reasons in one notice, so the person does not split the comment, post the first
  // half, and get a second notice for the reason they could have been told now.
  test("says the ball is with an agent too when both rules hold", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat", "--parsed", "true", "--state", "open"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([["/engineer", true], [OPEN_CLAIM, false]]),
            readBack(123, "/engineer\n/reviewer"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/123"))).toBe(true);
      const notice = noticeOf(r.ghCalls);
      expect(notice).toContain("more than one command");
      expect(notice).toContain("atomaton:quotes=123");
      expect(notice).toContain("A run also holds the turn");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // A pull request body naming a reviewer is a request the validation dispatch is
  // already handling. The guard reads comments alone — it never reads the node's body —
  // so it does not delete a person's comment on the strength of it, which would tell
  // them to wait for a run their comment was not racing.
  test("a pull request body naming a reviewer does not block a comment", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: thread("/reviewer\n\nCloses #1", []),
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(false);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // The notice used to name the `atomaton/in-progress` label and tell the person to
  // wait for it to come off. The decision never read the label — it reads the thread —
  // so removing the label changed nothing and the next comment was deleted the same
  // way. Observed on #17. The notice now says what the decision actually looked at.
  test("the notice says the ball is with an agent, not that a label is active", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", ["/engineer", bot(OPEN_CLAIM)]),
            readBack(123, "my careful note"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      const notice = r.ghCalls.find((c) => c.includes("comment"))?.join(" ") ?? "";
      expect(notice).toContain("the ball is with an agent");
      expect(notice).not.toContain("label");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * #965's own window: the machinery holds a pull request for a validation it started,
   * and its thread has no claim at all — the run takes up the `waiting` ending on the
   * ISSUE. A person's comment landing there races the verdict, and is removed with a
   * notice naming the wait that is actually happening.
   */
  test("deletes a person's comment while the machinery holds a validation (#965)", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", [bot(HOLD)]),
            readBack(123, "my careful note"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/123"))).toBe(true);
      const notice = noticeOf(r.ghCalls);
      expect(notice).toContain("@octocat");
      expect(notice).toContain("the machinery holds the turn");
      expect(notice).not.toContain("the ball is with an agent");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * The same answer where the request is a person's own command and nothing has claimed
   * it yet (#965): the dispatch went out when the command was read, so a comment arriving
   * before the run starts is an interruption of a turn that is starting — #285 said it
   * was kept, and that is the answer this issue overturns.
   */
  test("deletes a person's comment after an unclaimed command (#965)", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", ["/engineer"]),
            readBack(123, "wait, actually"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/123"))).toBe(true);
      expect(noticeOf(r.ghCalls)).toContain("the machinery holds the turn");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * And the line's other side: once the run has answered, the ball is a person's again,
   * whatever markers sit above it on the thread. The hold #965 adds must not outlive the
   * turn it held.
   */
  test("keeps a person's comment once the agent has handed the turn back", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", [
              "/engineer",
              bot(OPEN_CLAIM),
              bot("<!-- atomaton:ended=done answers=55 run=7 -->\nAtomaton: done."),
            ]),
            readBack(123, "one more thing"),
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(false);
      expect(noticeOf(r.ghCalls)).toBe("");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * The incident's own shape, without the hold tag having to be posted (#965): a node
   * whose run ended `awaiting-checks` with NO claim open on this thread — the run started
   * from the node's body, so `answers` names nothing here. Its last event is the `waiting`
   * ending, which reads `asked`, and the ball is the machinery's; the comment posted one
   * minute later on PR #964 was kept by the claim-only rule this replaces.
   */
  test("deletes a person's comment under an awaiting-checks ending with no claim (#965)", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([[AWAITING_CHECKS.replace("answers=55", "answers=0"), false]]),
            readBack(123, "one more thing"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/123"))).toBe(true);
      // The awaiting-checks wait, not an agent's claim and not a subtree's park: the
      // notice has to name the wait the person is actually in.
      expect(noticeOf(r.ghCalls)).toContain("the checks a validation is waiting on");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * `awaiting-checks` is a park with a different wait (#937, #965): the node is held for a
   * validation whose CI wait defaults to 2400s under a 45-minute job, so the aggregation's
   * thirty-minute grace would release a live wait's hold — and the guard would keep a
   * comment the verdict is about to act on. Forty minutes in, the hold still stands.
   */
  test("keeps deleting on an awaiting-checks hold inside its own grace", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "102", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([
              [OPEN_CLAIM, false],
              [AWAITING_CHECKS, false, new Date(Date.now() - 40 * 60_000).toISOString()],
              ["a remark", true],
            ]),
            {
              match: ["graphql"],
              stdout: JSON.stringify({
                data: {
                  repository: {
                    issueOrPullRequest: {
                      __typename: "PullRequest",
                      subIssues: { nodes: [] },
                      closedByPullRequestsReferences: { nodes: [] },
                      timelineItems: { nodes: [] },
                    },
                  },
                },
              }),
            },
            { match: ["actions/runs/7"], stdout: '{"status":"completed"}' },
            readBack(102, "a remark"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/102"))).toBe(true);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // A failed read is not "the ball is with a person". The guard exists to keep a
  // comment out of a race, so an answer it could not determine must not be the one
  // that lets the comment through.
  test("fails closed when the thread cannot be read", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [{ match: ["api", "/issues/9"], code: 1 }],
        },
      );
      expect(r.status).toBe(1);
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(false);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // The body has to be read back BEFORE the delete: afterwards the id is gone and the
  // read 404s. The content somebody spent time writing is only retrievable while the
  // comment still exists.
  test("reads the comment's body back before deleting it", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", ["/engineer", bot(OPEN_CLAIM)]),
            readBack(123, "my careful note"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      const calls = r.ghCalls.map((c) => c.join(" "));
      const readAt = calls.findIndex((c) => c.includes("--jq") && c.includes("issues/comments/123"));
      const deleteAt = calls.findIndex((c) => c.includes("DELETE"));
      expect(readAt).toBeGreaterThanOrEqual(0);
      expect(deleteAt).toBeGreaterThan(readAt);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // The quotation is kept verbatim, and a comment that itself carries a code fence —
  // somebody's own code block, exactly the thing worth preserving — must not close the
  // fence around it: everything after would leave the block and be read as this
  // notice's speech. The fence is one run longer than the longest run in the text.
  test("the preserved body is fenced one longer than any fence inside it", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", ["/engineer", bot(OPEN_CLAIM)]),
            readBack(123, "look:\n\n```\nsome code\n```\n\ndone"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      const notice = noticeOf(r.ghCalls);
      expect(notice).toContain("````");
      expect(notice).toContain("some code");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // A read-back that failed is said, not papered over: presenting the notice as
  // complete when the text is gone would be the loss the notice exists to prevent,
  // wearing a message that claims otherwise. The tag is absent too — nothing was
  // preserved, so the notice is not a quotation.
  test("says the text could not be preserved when the read-back fails", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", ["/engineer", bot(OPEN_CLAIM)]),
            readBack(123, "", 1),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      const notice = noticeOf(r.ghCalls);
      expect(notice).toContain("could not be read back");
      expect(notice).not.toContain("<details>");
      expect(notice).not.toContain("atomaton:quotes=");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // A delete that failed leaves the comment on the page: quoting it in the notice
  // would be showing it twice. The notice still goes out — it says "could not be
  // removed", which is the case it names.
  test("does not quote the body when the deletion failed", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", ["/engineer", bot(OPEN_CLAIM)]),
            readBack(123, "my careful note"),
            { match: ["api", "DELETE"], code: 1 },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      const notice = noticeOf(r.ghCalls);
      expect(notice).toContain("could not be removed");
      expect(notice).not.toContain("<details>");
      expect(notice).not.toContain("my careful note");
      expect(notice).not.toContain("atomaton:quotes=");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * #462: the claim outlives its run, and this guard used to delete on that alone.
   *
   * A run that dies without reporting leaves `atomaton:took` standing with no ending after
   * it, and every reader here read that as "an agent is working". The guard then removed
   * every comment a person wrote, on a node where nothing was running and nothing was
   * coming — a lock nobody could open, from the outside or from within. The run the claim
   * names is now asked about directly, and a finished one keeps the comment and lets the
   * dispatch go.
   *
   * The fixture's claim carries no timestamps, so the run is the ONLY thing that can
   * answer: `actions/runs/7` reporting `completed` is the whole case.
   */
  test("keeps the comment when the run that claimed the turn has finished", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", ["/engineer", bot(OPEN_CLAIM)]),
            readBack(123, "my careful note"),
            // The claim is `run=7`, and that run is over.
            { match: ["actions/runs/7"], stdout: '{"status":"completed"}' },
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      // Neither deleted nor answered with a notice: the comment is an ordinary turn starter
      // on a node nothing holds, and the dispatch that follows takes it up.
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(false);
      expect(noticeOf(r.ghCalls)).toBe("");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * The same fixture with the run still going, so the difference between the two tests is
   * the one read and nothing else. Without this, the test above would pass on a guard that
   * had simply stopped deleting.
   */
  test("still deletes while the run that claimed the turn is going", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", ["/engineer", bot(OPEN_CLAIM)]),
            readBack(123, "my careful note"),
            { match: ["actions/runs/7"], stdout: '{"status":"in_progress"}' },
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/123"))).toBe(true);
      expect(noticeOf(r.ghCalls)).toContain("@octocat");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * A run status nobody could read is not a finished run. Removing a LIVE run's comments is
   * the harm this guard exists to prevent, so an unreadable answer keeps the old behaviour
   * — matching the thread it cannot read, which already has its own test.
   */
  test("keeps deleting when the run's status cannot be read", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", ["/engineer", bot(OPEN_CLAIM)]),
            readBack(123, "my careful note"),
            { match: ["actions/runs/7"], code: 1 },
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/123"))).toBe(true);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * A park past its grace with NOTHING open under it is released by the verdict the
   * guard now asks (`lockAbandoned` is `lockVerdict(...) === "release"` — the whole
   * verdict, not the narrower park-exempting reading it replaced): no aggregation is
   * coming, so the person's comment is kept, and it reaches a node whose turn nothing
   * holds. The fixture supplies what the verdict actually reads, because without them
   * the park cannot be told from "nobody could say": the waiting ending's
   * `created_at` puts the park past `PARK_COLLECTION_MINUTES`, and the graphql link
   * read answers "nothing open under this node". The `completed` run is the point —
   * a finished run's claim does not keep a missed park alive.
   */
  test("keeps a person's comment on a park past its grace with nothing open under it", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "102", "--commenter", "octocat", "--parsed", "true", "--state", "open"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([
              [OPEN_CLAIM, false],
              [
                "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:ended=waiting answers=55 run=7 -->",
                false,
                // Two hours old: past PARK_COLLECTION_MINUTES (thirty minutes).
                new Date(Date.now() - 2 * 60 * 60_000).toISOString(),
              ],
              ["a remark", true],
            ]),
            {
              match: ["graphql"],
              stdout: JSON.stringify({
                data: {
                  repository: {
                    issueOrPullRequest: {
                      __typename: "Issue",
                      subIssues: { nodes: [] },
                      closedByPullRequestsReferences: { nodes: [] },
                      timelineItems: { nodes: [] },
                    },
                  },
                },
              }),
            },
            { match: ["actions/runs/7"], stdout: '{"status":"completed"}' },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/102"))).toBe(false);
      expect(noticeOf(r.ghCalls)).toBe("");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * The other side of the same verdict: a park whose collection may still be coming
   * keeps the thread's word, and the guard deletes. Two ways for that to be true —
   * the grace has not passed, or work is still open under the node — and both are
   * pinned, because they are the checks the verdict runs in order. Each runs with a
   * `completed` claim run on purpose: a finished run's claim does not by itself make
   * the park releasable.
   */
  test("keeps deleting on a park whose grace has not passed", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "102", "--commenter", "octocat", "--parsed", "true", "--state", "open"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([
              [OPEN_CLAIM, false],
              [
                "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:ended=waiting answers=55 run=7 -->",
                false,
                // Five minutes old: well inside PARK_COLLECTION_MINUTES.
                new Date(Date.now() - 5 * 60_000).toISOString(),
              ],
              ["a remark", true],
            ]),
            {
              match: ["graphql"],
              stdout: JSON.stringify({
                data: {
                  repository: {
                    issueOrPullRequest: {
                      __typename: "Issue",
                      subIssues: { nodes: [] },
                      closedByPullRequestsReferences: { nodes: [] },
                      timelineItems: { nodes: [] },
                    },
                  },
                },
              }),
            },
            readBack(102, "a remark"),
            { match: ["actions/runs/7"], stdout: '{"status":"completed"}' },
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/102"))).toBe(true);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  test("keeps deleting on a park with work still open under it", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "102", "--commenter", "octocat", "--parsed", "true", "--state", "open"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...threadAs([
              [OPEN_CLAIM, false],
              [
                "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:ended=waiting answers=55 run=7 -->",
                false,
                new Date(Date.now() - 2 * 60 * 60_000).toISOString(),
              ],
              ["a remark", true],
            ]),
            {
              match: ["graphql"],
              stdout: JSON.stringify({
                data: {
                  repository: {
                    issueOrPullRequest: {
                      __typename: "Issue",
                      subIssues: { nodes: [{ number: 12, title: "child", state: "OPEN" }] },
                      closedByPullRequestsReferences: { nodes: [] },
                      timelineItems: { nodes: [] },
                    },
                  },
                },
              }),
            },
            readBack(102, "a remark"),
            { match: ["actions/runs/7"], stdout: '{"status":"completed"}' },
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/102"))).toBe(true);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * #986: the other way a node holds a turn nobody is coming for.
   *
   * A run ended `handoff`, so its result comment carries the directive for the next agent
   * and no claim followed it — the dispatch that would have started that run never fired
   * (#984). The thread's newest turn event is therefore a request in the machinery's
   * hands, and the guard removed every comment a person wrote under it, leaving them no
   * way in. `#985`'s standing-ask judgement is what tells that ask apart from one a run is
   * on its way for: the presence read says no run of the node is queued or running, and
   * the ask is past the grace.
   *
   * The run THIS guard is a step of is listed as `#9` and still running, which is the
   * exclusion #985's review found: without it the read answers "a run is coming" with the
   * run that is asking, always.
   */
  test("keeps a person's comment when the hand-off's request has no run coming (#986)", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "101", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo", GITHUB_RUN_ID: "500" },
          rules: [
            ...threadAs([
              // The hand-off's result comment: the directive for the next agent, and the
              // ending of the run that wrote it. Seventy minutes old — past the grace.
              ["/engineer\n\n<!-- atomaton:ended=handoff answers=55 run=7 -->", false, new Date(Date.now() - 70 * 60_000).toISOString()],
              ["my careful note", true],
            ]),
            ...runList({ runner: listing({ id: 500, title: "#9", status: "in_progress" }) }),
            readBack(101, "my careful note"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(false);
      expect(noticeOf(r.ghCalls)).toBe("");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * The same thread with a run for the node queued: a run IS coming, so the request is
   * live and the comment is an interruption, exactly as before #986.
   */
  test("keeps deleting while a run for the node is queued (#986)", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "101", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo", GITHUB_RUN_ID: "500" },
          rules: [
            ...threadAs([
              ["/engineer\n\n<!-- atomaton:ended=handoff answers=55 run=7 -->", false, new Date(Date.now() - 70 * 60_000).toISOString()],
              ["my careful note", true],
            ]),
            ...runList({ entry: listing({ id: 501, title: "#9", status: "queued" }) }),
            readBack(101, "my careful note"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE") && c.join(" ").includes("comments/101"))).toBe(true);
      expect(noticeOf(r.ghCalls)).toContain("@octocat");
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * A run listing nobody could read is not "no run is coming". Removing a live run's
   * comments is the harm this guard exists to prevent, so the unreadable answer keeps the
   * old behaviour — the same asymmetry every read here has.
   */
  test("keeps deleting when the node's run listing cannot be read (#986)", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "101", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo", GITHUB_RUN_ID: "500" },
          rules: [
            ...threadAs([
              ["/engineer\n\n<!-- atomaton:ended=handoff answers=55 run=7 -->", false, new Date(Date.now() - 70 * 60_000).toISOString()],
              ["my careful note", true],
            ]),
            {
              match: ["run", "list", "atomaton-runner.yml"],
              code: 1,
              stdout: "HTTP 403: Resource not accessible by integration",
            },
            ...runList({}),
            readBack(101, "my careful note"),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(true);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // The ceiling keeps the notice under GitHub's 65,536-character limit on a comment
  // body, so a very long comment cannot turn the notice itself into the thing that
  // fails. The cut is said.
  test("truncates a body over the ceiling, and says so", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", ["/engineer", bot(OPEN_CLAIM)]),
            readBack(123, "x".repeat(30_001)),
            { match: ["api", "DELETE"] },
            { match: ["issue", "comment"] },
          ],
        },
      );
      expect(r.status).toBe(0);
      const notice = noticeOf(r.ghCalls);
      expect(notice).toContain("longer than 30,000 characters");
      expect(notice.length).toBeLessThan(65_536);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  /**
   * The notice is the only account of a comment that is already gone (#1126).
   *
   * It used to be a fire-and-forget post: `commentOn`'s answer was dropped, the step went
   * green, and a person whose words had been taken away was told nothing at all — the
   * empty page read as a malfunction and nothing pointed anywhere else. The delete has
   * already happened by then and cannot be undone, so the red step IS the signal: it is
   * what brings somebody to the log line naming the comment that went.
   */
  test("a notice that could not be posted fails the step", () => {
    const configDir = makeConfigDir({});
    try {
      const r = runWithFakeGh(
        scriptPath("guard-comment-during-run.ts"),
        ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
        {
          cwd: configDir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            ...thread("", ["/engineer", bot(OPEN_CLAIM)]),
            readBack(123, "my careful note"),
            { match: ["api", "DELETE"] },
            // The notice is the only `issue comment` this script posts.
            { match: ["issue", "comment"], code: 1, stdout: "gh: server error" },
          ],
        },
      );
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain("::error::");
      expect(r.stderr).toContain("#123");
      // The comment was removed all the same: the failure is the telling, not the delete.
      expect(r.ghCalls.some((call) => call.includes("api") && call.includes("DELETE"))).toBe(true);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  // ## The turn the notice speaks of is the one it was posted into (#1050)
  //
  // The sentence a person reads about their own comment is in the present tense, and the
  // DELETE sits between the read that removed the comment and the write that explains
  // why. A run that finishes in that window hands the turn back, and the notice used to
  // go on saying "a run has claimed the turn and has not handed it back yet" — false in
  // the one sentence its reader came for.
  //
  // The two reads are told apart by `attempt`: the same comments endpoint answers twice,
  // with a claim the first time and with that claim answered the second. What the notice
  // says is then evidence of which answer it was built from, and the call log says the
  // DELETE fell between them.
  describe("the turn is read again immediately before the notice (#1050)", () => {
    /** A thread whose newest turn event is an ending: the claim is answered, ball with a person. */
    const HANDED_BACK = [
      ["<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:took=55 run=7 -->\nAtomaton: claimed this turn.", false],
      ["<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:ended=done answers=55 run=7 -->\nAtomaton: done.", false],
    ] as const;

    /** The comment the guard removes, on the arrival read but not on the posting one. */
    const REMOVED = "/engineer\n\nmy careful note";

    const rules = (arrival: readonly (readonly [string, boolean, string?])[], posting: readonly (readonly [string, boolean, string?])[]) => [
      ...threadAs(arrival).map((rule) => ({ ...rule, attempt: 1 })),
      ...threadAs(posting).map((rule) => ({ ...rule, attempt: 2 })),
      readBack(123, REMOVED),
      { match: ["api", "DELETE"] },
      // `--body` because the listing read is `.../issues/9/comments` and a rule matching
      // plain "issue" + "comment" answers that read with an empty comment list: once the
      // attempt-limited read rules above are spent, the fall-through would be this rule.
      { match: ["issue", "comment", "--body"] },
    ];

    /** Where each of the three calls fell, so "read, delete, read, post" is checkable. */
    const order = (calls: readonly (readonly string[])[]) => ({
      deletes: calls.findIndex((call) => call.includes("DELETE")),
      reads: calls.reduce(
        (last, call, index) => (call.includes("--paginate") && call.some((a) => a.includes("/comments")) ? index : last),
        -1,
      ),
      post: calls.findIndex((call) => call.includes("comment")),
    });

    test("says the turn came back when the run handed it back during the delete", () => {
      const configDir = makeConfigDir({});
      try {
        const r = runWithFakeGh(
          scriptPath("guard-comment-during-run.ts"),
          ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
          {
            cwd: configDir,
            env: { GITHUB_REPOSITORY: "owner/repo" },
            rules: rules(
              [
                ["/engineer", true],
                [OPEN_CLAIM, false],
                [REMOVED, true],
              ],
              [
                ["/engineer", true],
                [HANDED_BACK[0][0], false],
                [HANDED_BACK[1][0], false],
              ],
            ),
          },
        );
        expect(r.status, r.stderr).toBe(0);
        const notice = noticeOf(r.ghCalls);
        // The thread rule did remove it — that decision stands, and the notice says so in
        // the past tense of the moment it was made.
        expect(notice).toContain("the turn was held when it arrived");
        expect(notice).toContain("Nothing holds it now, so comment again.");
        // The claim read at arrival is not what the person is told.
        expect(notice).not.toContain("has not handed it back yet");
      } finally {
        rmSync(configDir, { recursive: true, force: true });
      }
    });

    test("places the second read after the DELETE and before the notice", () => {
      const configDir = makeConfigDir({});
      try {
        const r = runWithFakeGh(
          scriptPath("guard-comment-during-run.ts"),
          ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
          {
            cwd: configDir,
            env: { GITHUB_REPOSITORY: "owner/repo" },
            rules: rules(
              [
                ["/engineer", true],
                [OPEN_CLAIM, false],
                [REMOVED, true],
              ],
              [
                ["/engineer", true],
                [OPEN_CLAIM, false],
                [REMOVED, false],
              ],
            ),
          },
        );
        expect(r.status, r.stderr).toBe(0);
        const at = order(r.ghCalls);
        expect(at.deletes, r.ghCalls.map((c) => c.join(" ")).join("\n")).toBeGreaterThan(-1);
        expect(at.reads).toBeGreaterThan(at.deletes);
        expect(at.post).toBeGreaterThan(at.reads);
      } finally {
        rmSync(configDir, { recursive: true, force: true });
      }
    });

    /**
     * Neither answer is what a read that did not come back found. "Still held" would leave
     * the author of a deleted comment waiting for nothing; "handed back" would announce a
     * run ending nobody saw. This guard's rule everywhere else is that an unreadable answer
     * is not the convenient one, and the notice says which fact it is short of.
     */
    test("says the turn could not be read again rather than picking a side", () => {
      const configDir = makeConfigDir({});
      try {
        const r = runWithFakeGh(
          scriptPath("guard-comment-during-run.ts"),
          ["--number", "9", "--comment-id", "123", "--commenter", "octocat"],
          {
            cwd: configDir,
            env: { GITHUB_REPOSITORY: "owner/repo" },
            rules: [
              ...threadAs([
                ["/engineer", true],
                [OPEN_CLAIM, false],
                [REMOVED, true],
              ]).map((rule) => ({ ...rule, attempt: 1 })),
              // The second read fails outright. A non-5xx: nothing here is retried, and the
              // guard is the thing under test rather than `ghRead`.
              { match: ["api", "/issues/9/comments"], attempt: 2, code: 1, stdout: "HTTP 403: Resource not accessible by integration" },
              readBack(123, REMOVED),
              { match: ["api", "DELETE"] },
              { match: ["issue", "comment", "--body"] },
            ],
          },
        );
        expect(r.status, r.stderr).toBe(0);
        expect(r.ghCalls.some((c) => c.includes("DELETE"))).toBe(true);
        const notice = noticeOf(r.ghCalls);
        expect(notice).toContain("could not be read again before this notice was written");
        expect(notice).not.toContain("has not handed it back yet");
        expect(notice).not.toContain("Nothing holds it now");
      } finally {
        rmSync(configDir, { recursive: true, force: true });
      }
    });
  });
});
