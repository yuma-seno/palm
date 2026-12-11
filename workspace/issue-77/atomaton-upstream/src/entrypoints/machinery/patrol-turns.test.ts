import { describe, expect, test } from "bun:test";
import { eventOf, requestOutstanding, shapedThread, type IdentifiedComment } from "../../domain/work/thread.ts";
import { commandLinesIn } from "../../domain/work/comment-command.ts";
import { readers } from "../../adapters/github/thread.ts";
import {
  escalationBody,
  patrolRecords,
  PATROL_ATTEMPT_LIMIT,
  redispatchRecordBody,
} from "./patrol-turns.ts";
import { makeConfigDir, removeTemp, runWithFakeGh, scriptPath, type FakeGhRule } from "./testing/harness.ts";
import { addedLabels } from "./testing/label-writes.ts";

const REPO = "acme/repo";

/** A GitHub timestamp `hours` before now, as `created_at` carries it. */
function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

/** The machinery's dispatch marker: the request shape a failed dispatch leaves behind. */
function marker(id: number, agent: string, hours: number) {
  return {
    id,
    body: `<!-- atomaton:dispatch=${agent} -->\nAtomaton: \`${agent}\` starting on this issue.`,
    user: { type: "Bot" },
    created_at: hoursAgo(hours),
  };
}

/** One of the patrol's own records, as a previous pass wrote it. */
function record(id: number, value: "redispatched" | "escalated", hours: number) {
  return {
    id,
    body: `<!-- atomaton:patrol=${value} -->\n\nAtomaton: the patrol did something. <!-- atomaton:llm-context=exclude -->`,
    user: { type: "Bot" },
    created_at: hoursAgo(hours),
  };
}

/**
 * A person's comment, as the REST API reports it — `author_association` is the field that
 * says whether they could start a run here, and it is on the wire.
 */
function comment(id: number, body: string, hours: number, association = "MEMBER") {
  return { id, body, user: { type: "User" }, author_association: association, created_at: hoursAgo(hours) };
}

/**
 * The receipt `dispatchRunner` writes for an ask it walked past: a `wrapped-up` handover
 * record. Posted AFTER the marker that supersedes it, which is the whole reason the pass
 * has to be able to see through it.
 */
function wrappedUp(id: number, ask: number, hours: number) {
  return {
    id,
    body:
      `<!-- atomaton:handover=wrapped-up ask=${ask} run=0 -->\n\nAtomaton: the request that was ` +
      "holding this node was never taken up, and no run is coming for it.",
    user: { type: "Bot" },
    created_at: hoursAgo(hours),
  };
}

/**
 * A node after `attempts` re-dispatches, in the shape `dispatchRunner` leaves it.
 *
 * One attempt is a marker for the agent, then — posted after it — the `wrapped-up` receipt
 * for the ask the dispatch walked past, then the patrol's record. So every attempt leaves
 * the machinery's own settlement as the thread's newest turn event and the request that
 * stands one comment below it, which is the state the pass has to read as its own.
 */
function afterAttempts(attempts: number, newestHours = 6): Record<string, unknown>[] {
  const comments: Record<string, unknown>[] = [marker(900, "reviewer", 9)];
  let previous = 900;
  let id = 901;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const ask = id++;
    const hours = newestHours + (attempts - attempt) * 0.5;
    comments.push(marker(ask, "reviewer", hours), wrappedUp(id++, previous, hours), record(id++, "redispatched", hours));
    previous = ask;
  }
  return comments;
}

/**
 * The fixtures above, shaped the way every thread reader shapes them.
 *
 * The fake `gh` holds no state, so a thread that a dispatch would leave cannot be produced
 * by running one — it is written out by hand (`afterAttempts`) and these assertions are
 * what keep the shape honest: the states the pass is judged on are the states the fold
 * really reads, not the ones the test author pictured.
 */
function shape(comments: readonly unknown[]): ReturnType<typeof shapedThread<IdentifiedComment>> {
  const entries: IdentifiedComment[] = comments.map((comment) => {
    const raw = comment as Record<string, unknown>;
    const user = (raw.user ?? {}) as { type?: string };
    return {
      id: Number(raw.id),
      body: String(raw.body ?? ""),
      isHuman: user.type !== "Bot",
      authorIsMember: (raw as { author_association?: string }).author_association !== undefined,
    };
  });
  return shapedThread(entries, readers);
}

/**
 * A comment carrying the id the fake gives the dispatch's own marker, already in the
 * listing. The fake holds no state, so this is how the marker is "visible" to the
 * freshness probe `dispatchRunner` makes after posting it. A plain notice in body, so it
 * is no request of its own.
 */
function markerVisible() {
  return {
    id: 1001,
    body: "Atomaton: a notice that is not a request.",
    user: { type: "Bot" },
    created_at: hoursAgo(10),
  };
}

/** An ending: the turn given back to a person, or moved on. */
function ending(id: number, verb: string, answers: number, hours: number) {
  return {
    id,
    body: `<!-- atomaton:ended=${verb} answers=${answers} run=42 -->\n\nAtomaton: the run finished.`,
    user: { type: "Bot" },
    created_at: hoursAgo(hours),
  };
}

/**
 * The link read's answer: what is open UNDER a node (#1176).
 *
 * `openUnderOf` folds two lists out of one GraphQL call — the sub-issues the node
 * launched and the pull requests it opened — so open work is spelled here as open
 * entries in each. A pull request's own links are the issues it closes and no children:
 * it is a leaf of the tree.
 */
function linksAnswer(
  open: { subIssues?: number[]; pullRequests?: number[]; pullRequest?: boolean } = {},
): string {
  const asPr = (number: number) => ({ number, title: `#${number}`, state: "OPEN", merged: false, body: "" });
  const issue = {
    __typename: "Issue",
    parent: null,
    subIssues: {
      nodes: (open.subIssues ?? []).map((number) => ({
        number,
        title: `#${number}`,
        state: "OPEN",
        labels: { nodes: [] },
      })),
    },
    closedByPullRequestsReferences: { nodes: (open.pullRequests ?? []).map(asPr) },
    timelineItems: { nodes: [] },
  };
  const pullRequest = { __typename: "PullRequest", closingIssuesReferences: { nodes: [] } };
  return JSON.stringify({
    data: { repository: { issueOrPullRequest: open.pullRequest === true ? pullRequest : issue } },
  });
}

/** One open node, as the multi-node fake below needs it. */
interface NodeFixture {
  number: number;
  pullRequest?: boolean;
  comments: unknown[];
  /** The work open under it. Omitted is nothing open. */
  open?: { subIssues?: number[]; pullRequests?: number[] };
  /** The link read failed, which is not the same answer as "nothing is open". */
  unreadable?: boolean;
}

/**
 * The fake `gh` for a pass over several open nodes at once.
 *
 * Same rule order as `rules()` — the more specific path first, because the fake matches
 * on substrings and `issues/5` is a prefix of `issues/5/comments` — with one set of
 * answers per node, and each node's link read keyed on its own number.
 */
function rulesForNodes(nodes: NodeFixture[]): FakeGhRule[] {
  const listing = nodes.map((node) =>
    node.pullRequest === true ? { number: node.number, pull_request: {} } : { number: node.number },
  );
  return [
    { match: ["api", "issues?state=open"], stdout: JSON.stringify(listing) },
    ...nodes.flatMap((node): FakeGhRule[] => [
      node.unreadable === true
        ? { match: ["api", "graphql", `number=${node.number}`], code: 1, stderr: "gh: could not reach GitHub" }
        : {
            match: ["api", "graphql", `number=${node.number}`],
            stdout: linksAnswer({ ...node.open, pullRequest: node.pullRequest }),
          },
      { match: ["api", `issues/${node.number}/comments`, "POST"], stdout: "1001" },
      {
        match: ["api", `issues/${node.number}/comments`],
        stdout: JSON.stringify([markerVisible(), ...node.comments]),
      },
    ]),
    { match: ["issue", "comment"], stdout: "" },
    { match: ["label", "create"], stdout: "" },
    { match: ["api", "labels"], stdout: "" },
    ...nodes.map(
      (node): FakeGhRule => ({
        match: ["api", `issues/${node.number}`],
        stdout: JSON.stringify({ state: "open", login: "alice", type: "User", labels: [] }),
      }),
    ),
    { match: ["run", "list"], stdout: "[]" },
    { match: ["workflow", "run"] },
  ];
}

/**
 * The fake `gh` for one pass over an issue whose thread is `comments`.
 *
 * The order is the rule the fake applies: the first match wins, so the comments read has
 * to be answered before the node read, which the same path is a prefix of. `extra` sits
 * between them because it is where a test overrides `run list` — the one answer the pass
 * asks three times, once per turn workflow.
 */
function rules(comments: unknown[], extra: FakeGhRule[] = []): FakeGhRule[] {
  return [
    // A test's own answers, FIRST: this is where one refuses a specific write — the marker
    // the dispatch posts, the record it leaves after it — and a rule placed after the
    // catch-alls below could never do that. `run list` overrides land here too.
    ...extra,
    { match: ["api", "issues?state=open"], stdout: JSON.stringify([{ number: 5 }]) },
    { match: ["api", "issues/5/comments", "POST"], stdout: "1001" },
    { match: ["api", "issues/5/comments"], stdout: JSON.stringify(comments) },
    // The work under the node (#1176). Nothing open here, so every test that was written
    // before that rule keeps the answer it was written against: a node with no children
    // is re-dispatched exactly as it was.
    { match: ["api", "graphql"], stdout: linksAnswer() },
    // The writes that are not reads of the thread: `comments.ts` posts with
    // `gh issue comment`, and the label writes are `gh label create` and the REST
    // labels endpoints (`lib/turn-labels.ts`, #1154).
    { match: ["issue", "comment"], stdout: "" },
    { match: ["label", "create"], stdout: "" },
    { match: ["api", "labels"], stdout: "" },
    { match: ["run", "list"], stdout: "[]" },
    // One answer for both readings of the node: `readTargetState` wants `state`, and
    // `resolveNotify` wants the requester, and neither is disturbed by the other's field.
    {
      match: ["api", "issues/5"],
      stdout: JSON.stringify({ state: "open", login: "alice", type: "User", labels: [] }),
    },
    { match: ["workflow", "run"] },
  ];
}

function run(args: string[], ghRules: FakeGhRule[], config: Record<string, unknown> = { patrol: { mode: "on" } }) {
  const configDir = makeConfigDir(config);
  try {
    return runWithFakeGh(scriptPath("patrol-turns.ts"), args, { cwd: configDir, rules: ghRules });
  } finally {
    removeTemp(configDir);
  }
}

const PASS = ["--repo", REPO];

/** The dispatch, if one was made: the `gh workflow run` argv. */
function dispatched(calls: readonly (readonly string[])[]): string | undefined {
  const call = calls.find((candidate) => candidate[0] === "workflow");
  return call === undefined ? undefined : call.join(" ");
}

/** Every dispatch the pass made, in order — a pass that starts one turn must show one. */
function dispatches(calls: readonly (readonly string[])[]): string[] {
  return calls.filter((call) => call[0] === "workflow").map((call) => call.join(" "));
}

/** The comments the pass posted, as bodies — `--body` is the one spelling `comments.ts` writes. */
function posted(calls: readonly (readonly string[])[]): string[] {
  return calls.flatMap((call) => {
    const at = call.indexOf("--body");
    return at === -1 ? [] : [call[at + 1] ?? ""];
  });
}

describe("the patrol's record is not a turn event", () => {
  /**
   * The patrol writes into the thread it judges, so its own comment must be invisible to
   * the fold. A record that read as a request would be an ask the next pass found
   * stranded and re-dispatched; one that read as an ending would move the turn. Both
   * failures are silent, and both are answered by the body's shape.
   */
  const markerEntry: IdentifiedComment = {
    id: 900,
    body: "<!-- atomaton:dispatch=reviewer -->",
    isHuman: false,
  };

  const bodies = [
    ["redispatched", redispatchRecordBody("reviewer", 1)],
    ["escalated", escalationBody({ agent: "reviewer", type: "issue", attempts: 3, notify: "alice" })],
    // The escalation a pass writes when it could not record its attempt (#1185): a second
    // sentence, and the same rule about what a record may contain.
    [
      "escalated after an unrecorded attempt",
      escalationBody({ agent: "reviewer", type: "issue", attempts: 1, notify: "alice", recordFailed: true }),
    ],
  ] as const;

  for (const [name, body] of bodies) {
    test(`the ${name} record is no turn event, and leaves the thread where it was`, () => {
      const entry: IdentifiedComment = { id: 1001, body, isHuman: false };
      expect(eventOf(entry, readers)).toBeUndefined();

      const shaped = shapedThread([markerEntry, entry], readers);
      // The marker is still the newest word, the ball is still the machinery's, and the
      // request is still outstanding: nothing about the thread moved.
      expect(shaped.comments.map((comment) => comment.id)).toEqual([900, 1001]);
      expect(shaped.holder).toBe("machine");
      expect(requestOutstanding(shaped.events)).toBe(true);
    });

    test(`the ${name} record carries no command line`, () => {
      // A line of the record that a reader would take for `/agent` is a request the pass
      // posted at itself. Checked through the parser every thread reader uses.
      expect(commandLinesIn(body)).toEqual([]);
      expect(body).toContain("atomaton:llm-context=exclude");
    });
  }
});

describe("patrolRecords", () => {
  const entry = (id: number, body: string, isHuman = false): IdentifiedComment => ({ id, body, isHuman });
  const redispatch = (id: number) => entry(id, "<!-- atomaton:patrol=redispatched -->");
  const escalate = (id: number) => entry(id, "<!-- atomaton:patrol=escalated -->");

  test("counts the re-dispatches since the last thing that made progress", () => {
    const records = patrolRecords([entry(1, "/engineer", true), redispatch(2), redispatch(3)]);
    expect(records).toEqual({ attempts: 2, escalated: false });
  });

  test("a person speaking again gives the node a fresh budget", () => {
    const records = patrolRecords([redispatch(2), redispatch(3), entry(4, "/engineer", true)]);
    expect(records.attempts).toBe(0);
  });

  test("a run that took the turn up, or finished, is progress", () => {
    const claimed = entry(4, "<!-- atomaton:took=900 run=42 -->");
    expect(patrolRecords([redispatch(2), redispatch(3), claimed]).attempts).toBe(0);
    // And an ending, which is how a run that did something reports it.
    const ended = entry(5, "<!-- atomaton:ended=done answers=900 run=42 -->");
    expect(patrolRecords([redispatch(2), redispatch(3), ended]).attempts).toBe(0);
  });

  test("an escalation stands until something moves the thread on", () => {
    expect(patrolRecords([redispatch(2), redispatch(3), escalate(4)])).toEqual({
      attempts: 2,
      escalated: true,
    });
    expect(patrolRecords([escalate(4), entry(5, "/engineer", true)])).toEqual({ attempts: 0, escalated: false });
  });

  test("a quotation of a record is somebody else's words, not the patrol's", () => {
    const quoted: IdentifiedComment = {
      id: 9,
      body: "<!-- atomaton:patrol=redispatched -->",
      isHuman: false,
      quoted: true,
    };
    expect(patrolRecords([quoted]).attempts).toBe(0);
  });
});

describe("patrol-turns.ts", () => {
  /**
   * The state the whole pass exists for: an agent was asked for, the dispatch never took,
   * no run is queued or running, and nothing would ever look again.
   */
  test("a stranded ask is re-dispatched, and the attempt is recorded after it", () => {
    const r = run(PASS, rules([markerVisible(), marker(900, "reviewer", 3)]));
    expect(r.status).toBe(0);

    const dispatch = dispatched(r.ghCalls);
    expect(dispatch, "the agent the ask names is started").toBeDefined();
    expect(dispatch).toContain("agent=reviewer");
    expect(dispatch).toContain("number=5");
    expect(dispatch).toContain("type=issue");

    const bodies = posted(r.ghCalls);
    const recordBody = bodies.find((body) => body.includes("atomaton:patrol=redispatched"));
    expect(recordBody, "the attempt is on the thread, where the next pass counts it").toBeDefined();
    // Posted AFTER the dispatch: a record written before a dispatch that then failed would
    // count an attempt nobody made.
    const recordAt = r.ghCalls.findIndex((call) => call.join(" ").includes("patrol=redispatched"));
    const dispatchAt = r.ghCalls.findIndex((call) => call[0] === "workflow");
    expect(recordAt).toBeGreaterThan(dispatchAt);
    expect(r.stderr).not.toContain("could not record");
  });

  /**
   * The shape #1176 is about. A parent that opened a pull request is WAITING on it, so the
   * request left on the parent is not a turn nobody is taking up — the park holds it. What
   * the pass must collect is the pull request's own stranded request, on the pull request:
   * one turn, on the node that can finish the work.
   *
   * Before this rule the parent was re-dispatched from its older request, and the parent's
   * runs could only hand off on the parent — while the same work's request on the pull
   * request was collected separately. Two runs, and only one of them able to merge.
   */
  test("a parent waiting on its open pull request is left alone, and the pull request's request is started", () => {
    const r = run(
      PASS,
      rulesForNodes([
        { number: 5, comments: [marker(900, "engineer", 6)], open: { pullRequests: [9] } },
        { number: 9, pullRequest: true, comments: [marker(901, "reviewer", 5)] },
      ]),
    );
    expect(r.status).toBe(0);

    const started = dispatches(r.ghCalls);
    expect(started.length, "one turn in the pass, and it is the child's").toBe(1);
    expect(started[0]).toContain("agent=reviewer");
    expect(started[0]).toContain("number=9");
    expect(started[0]).toContain("type=pr");
    expect(r.stdout).toContain("#5: 1 open item(s) under this node");
    expect(r.stdout).toContain("1 waiting on their children");
  });

  /**
   * A launched sub-issue parks the parent exactly as a pull request does, so the same rule
   * holds: nothing is re-dispatched on the parent while a child is open under it.
   */
  test("a parent waiting on an open sub-issue is left alone too", () => {
    const r = run(
      PASS,
      rulesForNodes([{ number: 5, comments: [marker(900, "engineer", 6)], open: { subIssues: [7] } }]),
    );
    expect(r.status).toBe(0);
    expect(dispatches(r.ghCalls)).toEqual([]);
    expect(r.stdout).toContain("1 open item(s) under this node");
  });

  /**
   * A person's own command is theirs to spend: they asked for a run on this node, and this
   * node is where it starts. The rule above is about what the machinery restarts, not about
   * what they asked for.
   */
  test("a person's own command on a parent with work under it still starts a run", () => {
    const r = run(
      PASS,
      rulesForNodes([
        { number: 5, comments: [comment(900, "/engineer", 6, "MEMBER")], open: { pullRequests: [9] } },
      ]),
    );
    expect(r.status).toBe(0);
    const started = dispatches(r.ghCalls);
    expect(started.length, "the request the person made, on the node they made it on").toBe(1);
    expect(started[0]).toContain("number=5");
    expect(started[0]).toContain("type=issue");
  });

  /**
   * A link read that did not answer is not "nothing is open under this node". Restarting on
   * an unanswered read is the direction that creates the duplicate turn, so the pass holds
   * instead — the same way it holds a node whose thread it could not read.
   */
  test("a node whose work under it could not be read is not restarted", () => {
    const r = run(
      PASS,
      rulesForNodes([{ number: 5, comments: [marker(900, "engineer", 6)], unreadable: true }]),
    );
    expect(r.status).toBe(0);
    expect(dispatches(r.ghCalls)).toEqual([]);
    expect(r.stdout).toContain("#5: the work under this node could not be read");
  });

  /**
   * The grace is the dispatch hold's own (`ASK_RUN_GRACE_MINUTES`), measured from the
   * ask's `created_at`. A pass that acted sooner would dispatch and be refused by its own
   * dispatch, and a pull request's command legitimately shows no run for the whole of a
   * validation.
   */
  test("an ask younger than the grace is left as it is", () => {
    const r = run(PASS, rules([marker(900, "reviewer", 0.1)]));
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toBeUndefined();
    expect(posted(r.ghCalls)).toEqual([]);
  });

  /**
   * The pass after a re-dispatch. The marker that dispatch posted is a new ask with a new
   * clock, so the next pass finds a fresh request and stops — which is what keeps one
   * stranded turn from being dispatched twice in a row.
   */
  test("a node the last pass re-dispatched is left alone until that dispatch's own clock runs out", () => {
    const r = run(PASS, rules([markerVisible(), ...afterAttempts(1, 0.2)]));
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toBeUndefined();
    expect(posted(r.ghCalls)).toEqual([]);
  });

  /**
   * The state a re-dispatch leaves once its own clock has run out — and the one the pass
   * has to keep working through, or the attempt limit and the notice after it are
   * unreachable in exactly the case the patrol exists for. `dispatchRunner` writes the
   * receipt for the ask it walked past AFTER the marker that supersedes it, so the fold's
   * newest event is the machinery's own settlement and the ball reads as a person's while
   * an unclaimed request stands one comment below. `afterAttempts` builds that shape,
   * receipt and order included.
   */
  test("a request that stands under the machinery's own settlement is re-dispatched", () => {
    const shaped = shape(afterAttempts(1));
    expect(shaped.holder, "the state the fix is for: the fold reads this as a person's turn").toBe("person");
    expect(shaped.events[shaped.events.length - 1]).toBe("wrapped-up");
    const r = run(PASS, rules([markerVisible(), ...afterAttempts(1)]));
    expect(r.status).toBe(0);
    const dispatch = dispatched(r.ghCalls);
    expect(dispatch, "the pass sees through its own settlement").toBeDefined();
    expect(dispatch).toContain("agent=reviewer");
    expect(posted(r.ghCalls).some((body) => body.includes("atomaton:patrol=redispatched"))).toBe(true);
  });

  /**
   * And the end of the chain in that same state: three recorded attempts under the
   * settlements they left, and the notice a person gets instead of a fourth. The hand-over
   * is anchored on the settlement, because that — not the ask below it — is the thread's
   * newest turn event; anchored on the ask it stands down and nobody is told.
   */
  test("three attempts under their own settlements end with a person being told", () => {
    const r = run(PASS, rules(afterAttempts(3)));
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toBeUndefined();
    const notice = posted(r.ghCalls).find((body) => body.includes("atomaton:patrol=escalated"));
    expect(notice, "the notice stands, anchored on the newest word the thread has").toBeDefined();
    expect(notice).toContain("@alice");
    expect(addedLabels(r.ghCalls)).toContain("atomaton/waiting-for-person");
  });

  /**
   * The count is the comments, so an attempt that cannot be recorded is an attempt nothing
   * can count: the next pass would read zero and dispatch again, for as long as the posting
   * keeps failing, and the limit above would never be reached (#1185).
   *
   * Measured on two pull requests whose marker the patrol was refused permission to post:
   * the dispatch failed, the record failed, and every pass after it tried the same thing
   * again. So an attempt that started nothing and could not be recorded is the last one this
   * chain gets, and the person is told in that same pass — in words that say the count is
   * what could not be kept, rather than claiming three tries this pass never saw.
   */
  test("a record that cannot be posted reaches a person in the same pass", () => {
    const r = run(
      PASS,
      rules([markerVisible(), marker(900, "reviewer", 3)], [
        // The 403 the reporter measured, on the dispatch's marker: without it in the thread
        // the dispatch stands down (`unconfirmed`), so nothing is started. This is the state
        // the whole test is about — an attempt that began no run and left no record.
        {
          match: ["api", "issues/5/comments", "POST"],
          code: 1,
          stderr: "gh: Resource not accessible by integration (HTTP 403)",
        },
        // The same refusal for the record alone: the tag is in the body, so this matches
        // the post that carries it and not the escalation's.
        {
          match: ["issue", "comment", "patrol=redispatched"],
          code: 1,
          stderr: "gh: Resource not accessible by integration (HTTP 403)",
        },
      ]),
    );
    expect(r.status).toBe(0);
    const notice = posted(r.ghCalls).find((body) => body.includes("atomaton:patrol=escalated"));
    expect(notice, "one unrecorded attempt and a person is told, not a fourth attempt").toBeDefined();
    expect(notice).toContain("@alice");
    expect(notice).toContain("could not record the attempt");
    expect(addedLabels(r.ghCalls)).toContain("atomaton/waiting-for-person");
    // The notice is the chain's record now, which is what stops the next pass: the body it
    // carries reads, through the same fold every pass uses, as "a person has been told".
    const asRecord: IdentifiedComment = { id: 950, body: notice ?? "", isHuman: false };
    expect(patrolRecords([asRecord]).escalated).toBe(true);
  });

  /**
   * A run that DID start is not a person's turn, whatever happened to the record (#998).
   *
   * The marker the dispatch posted is the thread's next clock and the run that claims it is
   * what the node waits on, so handing it to a person with "nothing is running here" would be
   * the false hand-over the shared judgment exists to catch. What is lost is the attempt's
   * place in the count, and the pass says that in its log.
   */
  test("a record that cannot be posted after a run started is logged, and nobody is told", () => {
    const r = run(
      PASS,
      rules([markerVisible(), marker(900, "reviewer", 3)], [
        {
          match: ["issue", "comment", "patrol=redispatched"],
          code: 1,
          stderr: "gh: Resource not accessible by integration (HTTP 403)",
        },
      ]),
    );
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls), "the run is on its way").toBeDefined();
    expect(posted(r.ghCalls).some((body) => body.includes("atomaton:patrol=escalated"))).toBe(false);
    expect(r.stdout).toContain("this attempt is missing from the count");
  });

  /**
   * The boundary, stated rather than hidden: when the thread refuses every comment, no
   * comment can tell anybody anything. What the pass can still do is say so, in the one
   * place left — its own log — instead of looking like a pass that had nothing to report.
   */
  test("when no comment can be written at all, the pass says so", () => {
    const r = run(
      PASS,
      rules([markerVisible(), marker(900, "reviewer", 3)], [
        {
          match: ["api", "issues/5/comments", "POST"],
          code: 1,
          stderr: "gh: Resource not accessible by integration (HTTP 403)",
        },
        // Every post the ship makes, and not the thread READ: that one is `gh api` and
        // matches "issue" and "comment" by substring, so `--repo` is what tells the two
        // apart.
        {
          match: ["issue", "comment", "--repo"],
          code: 1,
          stderr: "gh: Resource not accessible by integration (HTTP 403)",
        },
      ]),
    );
    expect(r.status).toBe(0);
    expect(r.stderr).toContain("could not record on #5");
    expect(r.stdout).toContain("nothing on this thread will stop the next pass");
  });

  test("a run that is queued or running is a run that may still come", () => {
    const live: FakeGhRule = {
      match: ["run", "list"],
      stdout: JSON.stringify([{ databaseId: 7, displayTitle: "reviewer on #5", status: "in_progress" }]),
    };
    const r = run(PASS, rules([marker(900, "reviewer", 3)], [live]));
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toBeUndefined();
  });

  /**
   * The one rule the dispatch hold's judgement cannot give on its own: a node whose last
   * word gave the turn back to a person is nobody's to start, however stale the request
   * behind that word is. `standingAskVerdict` answers `release` here — the older ask
   * nothing answered looks exactly like a stranded one — so the holder is what stops it.
   */
  test("a node whose turn a run gave back to a person is not started", () => {
    // The contrast that makes the exception above narrow: the fold reads both states as a
    // person's turn, and only one of them has a request waiting under it.
    const shaped = shape([marker(900, "reviewer", 3), ending(901, "done", 890, 2)]);
    expect(shaped.holder).toBe("person");
    expect(shaped.events[shaped.events.length - 1]).toBe("returned");
    const r = run(PASS, rules([marker(900, "reviewer", 3), ending(901, "done", 890, 2)]));
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toBeUndefined();
    // And not even a run listing was asked for: the pass stopped at the holder.
    expect(r.ghCalls.some((call) => call[0] === "run")).toBe(false);
  });

  /**
   * The trust boundary. A person may open issues and comment freely, and this pass reads
   * their comment off the thread and starts a run from it — so only a request from
   * somebody with write access to the repository may be acted on. The entry points ask the
   * same question in a job's `if:`; a comment is the one way an outside contributor could
   * otherwise reach the same dispatch.
   */
  test("a request from an outside contributor starts nothing", () => {
    const r = run(PASS, rules([comment(900, "/engineer", 3, "NONE")]));
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toBeUndefined();
    expect(posted(r.ghCalls)).toEqual([]);
    // And a machinery marker from somebody's hands is not a back door either: the same
    // read that refuses the command has no association to trust, so nothing is started.
    const forged = run(PASS, rules([comment(901, "<!-- atomaton:dispatch=engineer -->", 3, "CONTRIBUTOR")]));
    expect(dispatched(forged.ghCalls)).toBeUndefined();
  });

  test("a member's request is re-dispatched", () => {
    const r = run(PASS, rules([markerVisible(), comment(900, "/engineer", 3, "MEMBER")]));
    expect(r.status).toBe(0);
    const dispatch = dispatched(r.ghCalls);
    expect(dispatch, "a member's command is a request the pass may act on").toBeDefined();
    expect(dispatch).toContain("agent=engineer");
  });

  /**
   * A validation holds the node while its verdict decides what happens next, and the
   * verdict flow owns the turn. Inherited from `standingAskOn`, which answers no standing
   * ask at all when the newest event is the machinery's hold.
   */
  test("a node a validation holds is left to the verdict", () => {
    const hold = {
      id: 902,
      body: "<!-- atomaton:hold=validation -->\n\nAtomaton: validating this pull request.",
      user: { type: "Bot" },
      created_at: hoursAgo(2),
    };
    const r = run(PASS, rules([marker(900, "reviewer", 3), hold]));
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toBeUndefined();
  });

  /**
   * Three attempts and no progress is the point at which the machinery stops guessing and
   * says so. The notice mentions the person `notify` resolves, and the labels move the
   * turn onto them, so the state a reader finds is "a person has this" rather than "a
   * request nobody is working on".
   */
  test("after the third re-dispatch a person is told, and the turn moves to them", () => {
    const r = run(
      PASS,
      rules([
        marker(900, "reviewer", 3),
        record(910, "redispatched", 2.5),
        record(911, "redispatched", 2),
        record(912, "redispatched", 1.5),
      ]),
    );
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toBeUndefined();

    const notice = posted(r.ghCalls).find((body) => body.includes("atomaton:patrol=escalated"));
    expect(notice, "one notice, carrying the record that stops the next one").toBeDefined();
    expect(notice).toContain("@alice");
    expect(notice).toContain(`${PATROL_ATTEMPT_LIMIT} times`);
    expect(r.stderr).not.toContain("could not record");
    expect(addedLabels(r.ghCalls)).toContain("atomaton/waiting-for-person");
  });

  /**
   * The listing the pass walked is one read, and a node can close after it (#1208): another
   * run closes the issue, or a pull request merges, while this pass is still on an earlier
   * node. The pass's own read of the node is at the top and passes `nodeClosed: false` on
   * purpose (#352: `applyTurnLabels` strips both labels off a closed target), so the only
   * read left that says whether this node is still anybody's turn is the handover's own —
   * and it has to make it. Without it, a person is told to start work on a node nobody can
   * work, and the label move that follows strips both labels, leaving a thread whose words
   * say "a person has this" on a node wearing neither.
   */
  test("a node that closes after the listing gets no notice and no label move", () => {
    const r = run(
      PASS,
      rules(
        [
          marker(900, "reviewer", 3),
          record(910, "redispatched", 2.5),
          record(911, "redispatched", 2),
          record(912, "redispatched", 1.5),
        ],
        [
          // The node as the handover's own read finds it. The listing at the top of the pass
          // answered `open`; this is the same node, one read later and closed. `notMatch`
          // keeps the answer off the comments read and off `applyTurnLabels`' own reads,
          // which share the path as a prefix.
          {
            match: ["api", "issues/5"],
            notMatch: ["comments", "labels"],
            stdout: JSON.stringify({
              state: "closed",
              state_reason: "completed",
              login: "alice",
              type: "User",
              labels: [],
            }),
          },
        ],
      ),
    );
    expect(r.status).toBe(0);
    expect(posted(r.ghCalls), "nothing is written on a node that closed under the pass").toEqual([]);
    expect(addedLabels(r.ghCalls)).toEqual([]);
    expect(r.stdout).toContain("the escalation stands down");
    expect(r.stdout).toContain("the node is closed");
  });

  test("a node a person has already been told about is not told again", () => {
    const r = run(
      PASS,
      rules([
        marker(900, "reviewer", 3),
        record(910, "redispatched", 2.5),
        record(911, "redispatched", 2),
        record(912, "redispatched", 1.5),
        record(913, "escalated", 1),
      ]),
    );
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toBeUndefined();
    expect(posted(r.ghCalls)).toEqual([]);
  });

  /**
   * A person's turn is nobody's: the ball is theirs and the pass must not see it at all.
   */
  test("a node with no request and a person's last word is left alone", () => {
    const r = run(PASS, rules([comment(900, "I will look at this tomorrow.", 3)]));
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toBeUndefined();
    expect(r.ghCalls.some((call) => call[0] === "run")).toBe(false);
  });

  /**
   * The switch a project turns the pass off with. Not by deleting the workflow — that
   * file belongs to the release — so the run has to read it and stop before it lists
   * anything.
   */
  test("`patrol.mode: off` lists nothing and starts nothing", () => {
    const r = run(PASS, rules([marker(900, "reviewer", 3)]), { patrol: { mode: "off" } });
    expect(r.status).toBe(0);
    expect(r.ghCalls).toEqual([]);
  });
});
