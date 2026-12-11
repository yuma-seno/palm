import { describe, expect, test } from "bun:test";
import { runWithFakeGh, scriptPath, makeConfigDir, removeTemp, threadReadPrecedes } from "./testing/harness.ts";
import { addedLabels, removedLabels } from "./testing/label-writes.ts";

/**
 * The run watch's reconciliation, asked of the script the workflow actually runs,
 * with the fake `gh` answering. The pure judgement lives in
 * `domain/work/run-report.test.ts`; what is pinned here is the FLOW — that the
 * gates come before the reads, that a notice carries the turn tags AND closes the
 * ask it reports (#285: the notice is the ending), and that the label follows the
 * rule the thread states.
 *
 * #285 replaced the two time-based gates with one identity rule: the watched run's
 * id is compared against the claims (`atomaton:took`) and the endings
 * (`atomaton:ended`) the thread carries. A run that claimed an ask and left no
 * ending with its own id on the thread is the notice; everything else is silence.
 */

const REPO = "o/r";
const AGENT = "engineer";
const NUMBER = 7;
const RUN_URL = "https://github.com/o/r/actions/runs/123";
/** The watched run's id — `github.event.workflow_run.id` in the workflow. */
const RUN_ID = 424242;
/** The ask the watched run claimed. */
const ASK = 55;
/** When the watched run started — `github.event.workflow_run.run_started_at`. */
const STARTED_AT = "2026-12-03T05:00:00Z";
/** A comment placed while the dead run was already dying: a newer turn's word. */
const LATER = "2026-12-03T05:10:00Z";
/** A comment's `created_at`: the request was placed a minute before the run began. */
const PLACED_AT = "2026-12-03T04:59:00Z";

/** The arguments the workflow passes, as the step builds them. */
function argv(overrides: Record<string, string> = {}): string[] {
  return [
    "--display-title", overrides["display-title"] ?? `${AGENT} on #${NUMBER}`,
    "--run-id", overrides["run-id"] ?? String(RUN_ID),
    "--run-url", overrides["run-url"] ?? RUN_URL,
    "--started-at", overrides["started-at"] ?? STARTED_AT,
    ...(overrides.conclusion === undefined ? [] : ["--conclusion", overrides.conclusion]),
  ];
}

/** A comment as the Issues API returns it. */
function apiComment(body: string, id?: number, createdAt = PLACED_AT): Record<string, unknown> {
  return { id, body, user: { type: "Bot" }, created_at: createdAt };
}

/** The claim the watched run's runner wrote at start (#285), including the line a person reads (#349). */
function claim(ask = ASK, run = RUN_ID): string {
  return `<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:took=${ask} run=${run} -->\nAtomaton: claimed this turn.`;
}

/** An ending in the #285 wire format. */
function ending(verb: string, answers: number, run: number, agent?: string): string {
  return [
    ...(agent ? [`<!-- atomaton:agent=${agent} -->`] : []),
    `<!-- atomaton:ended=${verb} answers=${answers} run=${run} -->`,
  ].join("\n");
}

/** A person's command as the Issues API returns it. */
function command(body: string, id?: number, createdAt = PLACED_AT): Record<string, unknown> {
  return { id, body, user: { type: "User" }, created_at: createdAt };
}

function configDir(): string {
  // The label's name read from a config this test wrote, not from whichever
  // checkout the suite happens to run in.
  return makeConfigDir({ chain: { labels: { in_progress: "atomaton/in-progress" } } });
}

const LABELS_ON = JSON.stringify(["atomaton/in-progress", "other"]);
const LABELS_OFF = JSON.stringify(["other"]);

type FakeGhRules = NonNullable<Parameters<typeof runWithFakeGh>[2]>["rules"];

/**
 * The thread the one canonical read finds. There is no second listing to seed: the gates
 * and the judgment answer from this reading, and a test that wants a word to have landed
 * puts it here (#1067).
 */
function rulesFor(
  opts: {
    comments?: Record<string, unknown>[];
    commentsStdout?: string;
    labels?: string;
    postCode?: number;
    state?: "open" | "closed";
    wearing?: string[];
    /**
     * The node's parent, with the parent's own thread — the read the parked-parent
     * sentence makes (`adapters/github/parked-parent.ts`). Absent means the parent
     * lookup is answered by no rule, which is the read that failed.
     */
    parent?: { number: number; open?: boolean; comments?: Record<string, unknown>[] };
  } = {},
): FakeGhRules {
  const parkedComments = opts.parent?.comments ?? [
    { id: 900, body: '<!-- atomaton:ended=waiting answers=41 run=9 -->', user: { type: "Bot" }, created_at: PLACED_AT },
  ];
  const rules: FakeGhRules = [
    // Order matters: the comments path CONTAINS the issue path, so the more
    // specific rule is listed first. The `--jq` form is `mostRecentAgentOn`'s
    // read, which asks for the bodies alone and only fires on the notice path.
    {
      match: ["api", `repos/${REPO}/issues/${NUMBER}/comments`, "--jq"],
      stdout: JSON.stringify(["<!-- atomaton:agent=engineer -->", "/engineer continue here"]),
    },
    {
      match: ["api", `repos/${REPO}/issues/${NUMBER}/comments`],
      stdout: opts.commentsStdout ?? JSON.stringify(opts.comments ?? []),
    },
  ];
  if (opts.parent !== undefined) {
    // Before the parent's state read, whose path the comments path contains.
    rules.push({
      match: ["api", `repos/${REPO}/issues/${opts.parent.number}/comments`],
      stdout: JSON.stringify(parkedComments),
    });
  }
  // The state read `applyTurnLabels` makes since #352, and the read-back it makes
  // since #1125 — both are this one call, so it is always answered: open, wearing the
  // running side, unless a test names something else. The Issues-API shape, labels
  // included, because the removals are presence-aware; the comments rules above must
  // stay in front, since their paths contain this one.
  const wearing = opts.wearing ?? ["atomaton/in-progress"];
  rules.push({
    match: ["api", `repos/${REPO}/issues/${NUMBER}`],
    stdout: JSON.stringify({ state: opts.state ?? "open", labels: wearing.map((name) => ({ name })) }),
  });
  if (opts.parent !== undefined) {
    rules.push({
      match: ["api", `repos/${REPO}/issues/${opts.parent.number}`],
      stdout: JSON.stringify({ state: opts.parent.open === false ? "closed" : "open", labels: [] }),
    });
    // GitHub's own sub-issue link, which is how the parent is known at all.
    rules.push({
      match: ["graphql", "parent{number}"],
      stdout: JSON.stringify({ data: { repository: { issue: { parent: { number: opts.parent.number } } } } }),
    });
  }
  rules.push(
    { match: [`repos/${REPO}/issues/${NUMBER}`, "--jq"], stdout: opts.labels ?? LABELS_ON },
    { match: ["issue", "comment"], ...(opts.postCode === undefined ? {} : { code: opts.postCode }) },
    { match: ["label"] },
    { match: ["api", "labels"] },
  );
  return rules;
}

function run(args: string[], rules: ReturnType<typeof rulesFor>): ReturnType<typeof runWithFakeGh> {
  const dir = configDir();
  try {
    return runWithFakeGh(scriptPath("reconcile-run-ending.ts"), args, { rules, env: { GITHUB_REPOSITORY: REPO }, cwd: dir });
  } finally {
    removeTemp(dir);
  }
}

function postedNotice(result: ReturnType<typeof runWithFakeGh>): string | undefined {
  const call = result.ghCalls.find((argv) => argv.includes("comment"));
  const at = call?.indexOf("--body");
  return at !== undefined && at >= 0 ? call?.[at + 1] : undefined;
}

describe("reconcile-run-ending.ts", () => {
  test("a run that posted its ending leaves the thread alone", () => {
    const comments = [apiComment(claim()), apiComment(ending("done", ASK, RUN_ID, AGENT))];
    const r = run(argv(), rulesFor({ comments }));
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((argv) => argv.includes("comment"))).toEqual([]);
  });

  test("a run that claimed and left no ending gets the notice — and the notice IS the ending", () => {
    // The thread as a dead run leaves it: its claim, an older turn's ending, and
    // nothing answering the claim. The notice carries `answers=<claimed ask>
    // run=<watch>` — it closes the ask it reports, which is what makes it a
    // once-per-ask event (#252's residue) — and the subject is the ASK, not the
    // run: what a reader needs is that the request went unanswered.
    const comments = [apiComment(ending("done", 41, 9, "engineer")), apiComment(claim())];
    const r = run(argv(), rulesFor({ comments }));
    expect(r.status).toBe(0);

    const body = postedNotice(r);
    expect(body).toContain(`atomaton:ended=done answers=${ASK} run=${RUN_ID}`);
    expect(body).toContain("atomaton:llm-context=exclude");
    expect(body).toContain("no answer was posted for it");
    expect(body).toContain(AGENT);
    expect(body).toContain(RUN_URL);
    // The two ways forward, and none of the claim the deaths this covers cannot
    // back: the report step that would know is the one that never ran.
    expect(body).toContain("`/engineer` and put what to do next on the following lines");
    expect(body).toContain("`/engineer recover`");
    expect(body).not.toMatch(/session was saved/i);

    expect(removedLabels(r.ghCalls)).not.toEqual([]);
  });

  /**
   * The parent context: a node whose parent is parked on the work under it. Its own
   * thread still says an agent holds the turn, and this notice is the only place the
   * death is reported — so the person is told which node is waiting on them.
   */
  test("the missing-ending notice names a parent that is parked on the node", () => {
    const comments = [apiComment(ending("done", 41, 9, "engineer")), apiComment(claim())];
    const r = run(argv(), rulesFor({ comments, parent: { number: 3 } }));
    expect(r.status).toBe(0);
    const body = postedNotice(r);
    expect(body).toContain("Parent #3");
    expect(body).toContain("parked on the work under it");
    // The mention reaches the person the parent is waiting on them for: this notice
    // used to name nobody at all.
    expect(body).toContain(" — Atomaton: this request was taken up");
  });

  test("a parent that is not parked is not named — the notice keeps its silence", () => {
    const comments = [apiComment(ending("done", 41, 9, "engineer")), apiComment(claim())];
    const r = run(
      argv(),
      // The parent's newest event is a returned ending, not a park.
      rulesFor({ comments, parent: { number: 3, comments: [apiComment(ending("done", 41, 9, "engineer"))] } }),
    );
    expect(r.status).toBe(0);
    expect(postedNotice(r)).not.toContain("Parent #3");
  });

  test("a parent that closed is not named either", () => {
    const comments = [apiComment(ending("done", 41, 9, "engineer")), apiComment(claim())];
    const r = run(argv(), rulesFor({ comments, parent: { number: 3, open: false } }));
    expect(r.status).toBe(0);
    expect(postedNotice(r)).not.toContain("Parent #3");
  });

  /**
   * #621 review: a park somebody took again is a run working, not a turn waiting. A
   * re-invoked parent claims the parked ask without writing a turn event, so the
   * `waiting` ending stays newest — and the sentence saying it is waiting on the child
   * would be false while that run is the very one that may resume it.
   */
  test("a parent whose park was taken again is not named", () => {
    const comments = [apiComment(ending("done", 41, 9, "engineer")), apiComment(claim())];
    const parentComments = [
      { id: 900, body: "<!-- atomaton:ended=waiting answers=41 run=9 -->", user: { type: "Bot" }, created_at: "2026-10-24T09:00:00Z" },
      { id: 901, body: "<!-- atomaton:took=41 run=12 -->", user: { type: "Bot" }, created_at: "2026-10-24T09:05:00Z" },
    ];
    const r = run(argv(), rulesFor({ comments, parent: { number: 3, comments: parentComments } }));
    expect(r.status).toBe(0);
    expect(postedNotice(r)).not.toContain("Parent #3");
  });

  /**
   * #1056: a run that CLAIMED and then ended without a word — green, as the incident was
   * — is still the notice. Nothing about the conclusion excuses it: the thread says the
   * ask was taken and no ending answers it, and the watch reads that at the moment it
   * decides rather than trusting a listing it took earlier.
   */
  test("a run that claimed and ended green without its ending is settled from the thread", () => {
    const comments = [command("/engineer\ndo the thing", ASK), apiComment(claim())];
    const r = run(argv({ conclusion: "success" }), rulesFor({ comments }));
    expect(r.status).toBe(0);
    const body = postedNotice(r);
    expect(body).toBeDefined();
    // The settlement is the ending the run owed: it names the claimed ask and the watch.
    expect(body).toContain(`atomaton:ended=done answers=${ASK} run=${RUN_ID}`);
    expect(body).toContain("no answer was posted for it");
    expect(threadReadPrecedes(r.ghCalls, (call) => call[0] === "issue" && call[1] === "comment")).toBe(true);
  });

  /**
   * #1049: the settlement carries recovery instructions — "your turn now" — and a node
   * that closed has nobody to resume. The closure is read at the judgment (it is one of
   * the canonical read's own facts), so a merge or a close that landed while the run was
   * dying stands the notice down instead of addressing a person about finished work. The
   * labels still come off: the dead run's `atomaton/in-progress` is a lie about a node
   * nobody will work, and a closed node wears neither label (#352).
   */
  test("a closed node gets no settlement, and its labels still come off", () => {
    const comments = [apiComment(ending("done", 41, 9, "engineer")), apiComment(claim())];
    const r = run(argv(), rulesFor({ comments, state: "closed" }));
    expect(r.status).toBe(0);
    expect(postedNotice(r)).toBeUndefined();
    expect(r.stderr).toContain("closed");
    expect(removedLabels(r.ghCalls)).toContain("atomaton/in-progress");
    expect(addedLabels(r.ghCalls)).not.toContain("atomaton/waiting-for-person");
  });

  test("the healed thread stays silent: a second watch for the same run posts nothing", () => {
    // The notice above is on the thread now, carrying the answer to the claim's
    // ask. The watch firing again — the run's own re-run, another watch's pass —
    // reads the ask as answered and says nothing, which is the "exactly once" of
    // #252's acceptance.
    const comments = [apiComment(claim()), apiComment(ending("done", ASK, 9)) ];
    const r = run(argv(), rulesFor({ comments }));
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((argv) => argv.includes("comment"))).toEqual([]);
  });

  /**
   * The shared handover judgment before the notice and before the labels (#998).
   *
   * The notice is an inner writer: the ending it is about to write does not exist
   * yet, so its claim's ask is its word. When the thread has moved past that ask —
   * a newer dispatch marker, a newer run's claim, a newer run's takeover of the
   * claimed ask — the run that will work the new word is already coming, and a
   * notice that handed the node to a person over it would say the ball is nobody's
   * when it is not. The stand-down writes nothing: the dead ask stays unanswered
   * and the thread's newest word stays the newer one, which is the honest residue
   * — no comment claims the turn is a person's, and no label says so either.
   *
   * The newer word the machinery actually writes for a person's command is what
   * these tests pin. The command itself, written beside an open claim, is folded
   * away by the shared shaping (`shapedThread` — the holder is an agent, and the
   * command is the guard's to take down), so what survives on the thread is its
   * dispatch marker, the take-down's supersede record, or the newer run's own
   * claim — each pinned below, and each read through the same vocabulary every
   * other handover path reads.
   */

  test("a newer run's claim stands the notice down", () => {
    // A newer ask was placed and another run took it up: its claim sits after the
    // dead run's, and the handover the watch would write names a run that no
    // longer holds the turn.
    const comments = [
      command("/engineer\ndo the thing", ASK),
      apiComment(claim()),
      apiComment(claim(90, 99), 91, LATER),
    ];
    const r = run(argv(), rulesFor({ comments }));
    expect(r.status).toBe(0);
    expect(postedNotice(r)).toBeUndefined();
    expect([...addedLabels(r.ghCalls), ...removedLabels(r.ghCalls)]).toEqual([]);
    expect(r.stderr).toContain("stands down");
  });

  test("a newer dispatch marker stands the notice down", () => {
    // The machinery's own marker is a dispatch the runner is on its way to claim:
    // the shape a person's new command takes once the machinery has placed it.
    const marker = "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting on this issue.";
    const comments = [command("/engineer\ndo the thing", ASK), apiComment(claim()), apiComment(marker, 90, LATER)];
    const r = run(argv(), rulesFor({ comments }));
    expect(r.status).toBe(0);
    expect(postedNotice(r)).toBeUndefined();
    expect([...addedLabels(r.ghCalls), ...removedLabels(r.ghCalls)]).toEqual([]);
    expect(r.stderr).toContain("stands down");
  });

  test("a newer run's takeover of the claimed ask stands the notice down", () => {
    // The sweep's supersede record (#827) beside the dead run's claim: a newer run
    // took the ask over, and the handover the watch would write names a run that
    // no longer holds the turn.
    const supersede = "<!-- atomaton:quotes -->\n```\n/engineer\n```\n<!-- atomaton:supersede=55 by=600 run=99 -->";
    const comments = [command("/engineer\ndo the thing", ASK), apiComment(claim()), apiComment(supersede, 90, LATER)];
    const r = run(argv(), rulesFor({ comments }));
    expect(r.status).toBe(0);
    expect(postedNotice(r)).toBeUndefined();
    expect([...addedLabels(r.ghCalls), ...removedLabels(r.ghCalls)]).toEqual([]);
    expect(r.stderr).toContain("stands down");
  });

  test("no conflict posts the notice over a thread whose ask is on it", () => {
    // The no-conflict shape with the ask comment present under its real id — the
    // production shape the older series above cannot pin, whose comments carry no
    // ids: the anchor is the newest event, the claim after it is the anchor run's
    // own, and the notice goes as it always did.
    const comments = [
      apiComment(ending("done", 41, 9, "engineer"), 41),
      command("/engineer\ndo the thing", ASK),
      apiComment(claim()),
    ];
    const r = run(argv(), rulesFor({ comments }));
    expect(r.status).toBe(0);
    // Read → judge → write (#1066): ONE canonical read, and the notice after it (#1067 —
    // the gates and the judgment answer from the same reading, so no word can land between
    // them). A second read would be the path's own snapshot back by another door.
    const threadReads = r.ghCalls.filter((call) => call.includes("--paginate") && call.join(" ").includes("/comments"));
    expect(threadReads).toHaveLength(1);
    expect(threadReadPrecedes(r.ghCalls, (call) => call[0] === "issue" && call[1] === "comment")).toBe(true);
    const body = postedNotice(r);
    expect(body).toContain(`atomaton:ended=done answers=${ASK} run=${RUN_ID}`);
    expect(removedLabels(r.ghCalls)).not.toEqual([]);
  });

  test("the gates and the judgment are one reading, so no word can land between them", () => {
    // #1067: the path used to read twice — once for the gates that found the dead ask,
    // once for the judgment — and a word landing in that window was the residue. There is
    // one read now, and the notice is decided on it; a word that arrives after it is the
    // next watch's turn, not a decision this one could have made either way.
    const comments = [
      apiComment(ending("done", 41, 9, "engineer"), 41),
      command("/engineer\ndo the thing", ASK),
      apiComment(claim()),
    ];
    const r = run(argv(), rulesFor({ comments }));
    expect(r.status).toBe(0);
    expect(postedNotice(r)).toBeDefined();
    const threadReads = r.ghCalls.filter((call) => call.includes("--paginate") && call.join(" ").includes("/comments"));
    expect(threadReads).toHaveLength(1);
  });

  test("the checks are never read on this path, so a conclusion on them stands nothing down", () => {
    // #1020's parent decision: the concluded-check stand-down belongs to the expiry
    // whose machinery-side wait stands behind the checks. This path holds no such
    // wait — the notice is about a dead run's missing report, not a wait on the
    // head — so the head's checks are not read at all, and their conclusion owns
    // no hand-off here. Pinned on the calls: no check-runs read beside the notice.
    const comments = [
      apiComment(ending("done", 41, 9, "engineer"), 41),
      command("/engineer\ndo the thing", ASK),
      apiComment(claim()),
    ];
    const r = run(argv(), rulesFor({ comments }));
    expect(r.status).toBe(0);
    expect(postedNotice(r)).toBeDefined();
    expect(r.ghCalls.some((c) => c.join(" ").includes("check-runs") || c[0] === "pr")).toBe(false);
  });

  /**
   * The inside writer's settlement, seen from outside (#847).
   *
   * A run that stopped before it claimed is settled by its own step; the record it left
   * carries the same run id a watch would compare. A watch that read only `atomaton:ended`
   * would see "claimed nothing, ended nothing" — and a watch that read only "no ending"
   * would post the missing-ending notice over the settlement, which is one death told
   * twice in two vocabularies. So the record counts as the run having spoken.
   */
  test("a handover the failed run already settled is not settled again", () => {
    const comments = [
      command("/engineer", ASK),
      apiComment(`<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:handover=wrapped-up ask=${ASK} run=${RUN_ID} -->\nAtomaton: this run stopped.`),
    ];
    const r = run(argv(), rulesFor({ comments }));
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((argv) => argv.includes("comment"))).toEqual([]);
    // No label move either: the state step beside the inside writer already handed the
    // node back, and this watch has nothing to reconcile.
    expect(removedLabels(r.ghCalls)).toEqual([]);
  });

  /** The same record for ANOTHER run settles nothing about the watched one. */
  test("another run's record is not this run's settlement", () => {
    const comments = [apiComment(claim()), apiComment(`<!-- atomaton:handover=wrapped-up ask=${ASK} run=999 -->`)];
    const r = run(argv(), rulesFor({ comments }));
    expect(r.status).toBe(0);
    // The watched run claimed the ask and reported nothing: its own notice still goes.
    expect(postedNotice(r)).toBeDefined();
  });

  test("a waiting ending still releases the label; a hand-off keeps it", () => {
    // The label follows the turn the thread had BEFORE the dead run took the ball:
    // the last ending that is not the notice's own.
    const waiting = [apiComment(ending("waiting", 41, 9)), apiComment(claim())];
    const rWaiting = run(argv(), rulesFor({ comments: waiting }));
    expect(rWaiting.status).toBe(0);
    expect(postedNotice(rWaiting)).toBeDefined();
    expect(removedLabels(rWaiting.ghCalls)).not.toEqual([]);

    const handoff = [apiComment(ending("handoff", 41, 9)), apiComment(claim())];
    const rHandoff = run(argv(), rulesFor({ comments: handoff }));
    expect(rHandoff.status).toBe(0);
    expect(removedLabels(rHandoff.ghCalls)).toEqual([]);
  });

  // #223's review removed the hasLabel early return: a run that fell over BEFORE
  // its labels were applied still ends with a person waiting, and the waiting side
  // is what that node is missing. The turn handed back, so both labels move — the
  // stale in-progress comes off (a warning when it was not there) and the
  // waiting-for-person goes on.
  test("a node that carried no label still gets the waiting-for-person one", () => {
    const comments = [apiComment(ending("done", 41, 9, "engineer")), apiComment(claim())];
    const r = run(argv(), rulesFor({ comments, labels: LABELS_OFF }));
    expect(r.status).toBe(0);
    expect(removedLabels(r.ghCalls)).toContain("atomaton/in-progress");
    expect(addedLabels(r.ghCalls)).toContain("atomaton/waiting-for-person");
  });

  // #352: the crash landed on a node that closed meanwhile — the pull request its
  // run merged, the issue a person closed while the run was dying. The node is
  // closed, so the labels come off and the waiting-for-person does NOT go on: the
  // read says the turn is over, and the caller's phase was stale.
  test("a node that closed takes both labels off and waits for nobody", () => {
    const comments = [apiComment(ending("done", 41, 9, "engineer")), apiComment(claim())];
    const r = run(argv(), rulesFor({ comments, state: "closed" }));
    expect(r.status).toBe(0);
    expect(removedLabels(r.ghCalls)).toContain("atomaton/in-progress");
    expect(addedLabels(r.ghCalls)).not.toContain("atomaton/waiting-for-person");
    expect(r.stderr).toContain("is closed");
  });

  // #352's presence half: the node is open and wearing nothing, so the removal is
  // not attempted at all — the waiting side still goes on, which is the part the
  // node is missing.
  test("a removal is attempted only for a label the read says is on", () => {
    const comments = [apiComment(ending("done", 41, 9, "engineer")), apiComment(claim())];
    const r = run(argv(), rulesFor({ comments, state: "open", wearing: [] }));
    expect(r.status).toBe(0);
    expect(removedLabels(r.ghCalls)).toEqual([]);
    expect(addedLabels(r.ghCalls)).toContain("atomaton/waiting-for-person");
  });

  test("a thread past one page still names its ending", () => {
    // What `gh api --paginate` writes past one page: one array per page, back to
    // back, and the ending only on the second.
    const stdout = JSON.stringify([apiComment("early remark")]) + JSON.stringify([
      apiComment("later remark"),
      apiComment(claim()),
      apiComment(ending("done", ASK, RUN_ID)),
    ]);
    const r = run(argv(), rulesFor({ commentsStdout: stdout }));
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((argv) => argv.includes("comment"))).toEqual([]);
  });

  test("a title that names no node does nothing at all, not even the read", () => {
    for (const title of ["Atomaton Runner", "deploy: apply v0.21.22", ""]) {
      const r = run(argv({ "display-title": title }), rulesFor());
      expect(r.status, title).toBe(0);
      expect(r.ghCalls, title).toEqual([]);
    }
  });

  test("a run id that cannot be read stays silent — the comparison has nothing to compare", () => {
    const r = run(argv({ "run-id": "" }), rulesFor({ comments: [apiComment(claim())] }));
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((argv) => argv.includes("comment"))).toEqual([]);
  });

  test("an entry run that claimed nothing and did not die stays silent", () => {
    // The no-op: `new_event_count == 0` skips the claim, the agent and the ending, and
    // the run ends green having taken no turn by design. The old gate estimated this
    // from the run's event and conclusion (#281's two measurements both lived there);
    // the conclusion is one of the comparisons now, not the estimate (#848), and a
    // conclusion nothing named — an absent one — is not a death either.
    for (const conclusion of ["success", "(absent)"]) {
      const r = run(
        argv({ "display-title": `#${NUMBER}`, ...(conclusion === "(absent)" ? {} : { conclusion }) }),
        rulesFor({ comments: [command("/engineer fix the flake", 55)] }),
      );
      expect(r.status, conclusion).toBe(0);
      expect(r.ghCalls.filter((call) => call.includes("comment")), conclusion).toEqual([]);
    }
  });

  /**
   * #848: the death no step of the dying run can reach.
   *
   * `report-pre-claim-failure.ts` settles a pre-claim death when a step of its own still
   * runs; a runner that vanished runs none, and an ENTRY run that died before the runner
   * was called has no inside writer deployed at all. Both leave the ask the run was
   * started for unclaimed at the end of the thread and `atomaton/in-progress` saying a
   * successor is working, with nothing coming. The watch's completion is the only
   * signal, so the watch writes the inside writer's own record — same two functions,
   * same tag — and moves the labels to a person.
   */
  test("a run that died before it claimed settles the handover it never took", () => {
    for (const conclusion of ["cancelled", "timed_out", "failure", "startup_failure", "stale"]) {
      const r = run(
        argv({ "display-title": `#${NUMBER}`, conclusion }),
        rulesFor({ comments: [command("/engineer\nfix the flake please", ASK)] }),
      );
      expect(r.status, conclusion).toBe(0);

      const body = postedNotice(r);
      expect(body, conclusion).toBeDefined();
      // The inside writer's record, id for id: the ask it never took, the run that never
      // took it, and no turn vocabulary — no turn ended.
      expect(body, conclusion).toContain(`atomaton:handover=wrapped-up ask=${ASK} run=${RUN_ID}`);
      expect(body, conclusion).toContain("atomaton:llm-context=exclude");
      expect(body, conclusion).toContain("stopped before it took the turn");
      expect(body, conclusion).toContain(RUN_URL);
      expect(body, conclusion).not.toContain("atomaton:ended");

      // in-progress -> waiting-for-person: the phase every handback uses, and the one
      // the dead run's own label step never reached.
      expect(removedLabels(r.ghCalls).includes("atomaton/in-progress"), conclusion).toBe(true);
      expect(addedLabels(r.ghCalls).includes("atomaton/waiting-for-person"), conclusion).toBe(true);
    }
  });

  /**
   * The same record, on a node whose parent is parked on it — the shape #621 is about:
   * the dead run is the one that would have carried this node to the close the parent's
   * park waits for, and nothing on the parent's thread will ever say so.
   */
  test("the settlement names the parent that is parked on the node", () => {
    const r = run(
      argv({ "display-title": `#${NUMBER}`, conclusion: "cancelled" }),
      rulesFor({ comments: [command("/engineer\nfix the flake please", ASK)], parent: { number: 3 } }),
    );
    expect(r.status).toBe(0);
    const body = postedNotice(r);
    expect(body).toContain("Parent #3");
    expect(body).toContain("parked on the work under it");
  });

  test("the same run settled once: a thread carrying the record settles nothing more", () => {
    // The inside writer got its step, or an earlier watch's record landed. The run id on
    // the record is the guarantee, whichever side of the run wrote it.
    const record = apiComment(
      `<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:handover=wrapped-up ask=${ASK} run=${RUN_ID} -->\nAtomaton: this run stopped.`,
    );
    const r = run(
      argv({ "display-title": `#${NUMBER}`, conclusion: "cancelled" }),
      rulesFor({ comments: [command("/engineer\nfix the flake please", ASK), record] }),
    );
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call.includes("comment"))).toEqual([]);
    expect(removedLabels(r.ghCalls)).toEqual([]);
  });

  test("the machinery's own marker is a dispatched run's ask, not this entry run's", () => {
    // `atomaton:dispatch` is the ask the machinery started the runner DIRECTLY for. The
    // entry run over that marker is not the run for it — it may be a no-op, and the
    // dispatched run may still be queued — so settling it would hand the node to a
    // person while an agent was picking it up.
    const marker = apiComment(
      `<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=${AGENT} -->\nAtomaton: \`${AGENT}\` starting on this issue.`,
      ASK,
    );
    const r = run(argv({ "display-title": `#${NUMBER}`, conclusion: "cancelled" }), rulesFor({ comments: [marker] }));
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call.includes("comment"))).toEqual([]);
  });

  test("a request placed after the run started is a later turn's, not this run's handover", () => {
    const later = command("/engineer\nfix the flake please", ASK, "2026-12-03T05:01:00Z");
    const r = run(argv({ "display-title": `#${NUMBER}`, conclusion: "cancelled" }), rulesFor({ comments: [later] }));
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call.includes("comment"))).toEqual([]);
  });

  test("a handover another run claimed is that run's, and is not settled", () => {
    // The claim race: the ask was taken by another run. Its own ending answers it, and a
    // settlement here would be the duplicate close `wrapUpHandover` refuses.
    const comments = [command("/engineer\nfix the flake please", ASK), apiComment(claim(ASK, 999999))];
    const r = run(argv({ "display-title": `#${NUMBER}`, conclusion: "cancelled" }), rulesFor({ comments }));
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call.includes("comment"))).toEqual([]);
  });

  test("no start time to compare against settles nothing", () => {
    // The unreadable direction every input here takes: without `run_started_at` there is
    // no answer to "was this ask placed before this run", and a guess would settle a
    // later turn's request.
    const r = run(
      argv({ "display-title": `#${NUMBER}`, conclusion: "cancelled", "started-at": "" }),
      rulesFor({ comments: [command("/engineer\nfix the flake please", ASK)] }),
    );
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call.includes("comment"))).toEqual([]);
  });

  test("the command's own run — it claimed the command — gets the notice when it dies", () => {
    // The manual-comment path: the command IS the ask, the runner claimed it at
    // start, and a death before the report leaves the claim open. The watch fires
    // for that run's completion and closes the ask with the notice.
    const comments = [command("/engineer\nfix the flake please", 55), apiComment(claim())];
    const r = run(argv({ "display-title": `#${NUMBER}` }), rulesFor({ comments }));
    expect(r.status).toBe(0);
    expect(postedNotice(r)).toContain("no answer was posted for it");
  });

  test("a run that claimed no ask stays silent — another run's claim is not its doing", () => {
    // The guard-only completion: a run whose own claim never went out (its ask was
    // the body, or it backed off the claim race) completes beside ANOTHER run's
    // open claim. The identity comparison names the claims by run id, so the
    // notice goes only to the run that claimed — the mix-up #281 measured twice
    // is not available to this gate.
    const r = run(argv(), rulesFor({ comments: [apiComment(claim(ASK, 999999)) ] }));
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((argv) => argv.includes("comment"))).toEqual([]);
  });

  test("a backed-off run's green completion is silence", () => {
    // The claim race's loser: it posted a claim, found an older one, took it back,
    // and ended having taken no turn. No claim, no ending — silence, which is what
    // losing a race looks like.
    const r = run(argv(), rulesFor({ comments: [] }));
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((argv) => argv.includes("comment"))).toEqual([]);
  });

  test("a manual-comment run on a pull request keeps the workflow's name and stays silent", () => {
    // A PR command dispatches validation instead of calling the runner — the run
    // completes without ever taking the turn. Its run-name is the workflow's own
    // name (the PR case of the expression), which no title shape reads as a node,
    // so the watch does nothing — not even the read. The PR chain is watched
    // through the runner run validation eventually starts.
    const r = run(argv({ "display-title": "Atomaton Manual Comment" }), rulesFor({ comments: [command("/reviewer ship it")] }));
    expect(r.status).toBe(0);
    expect(r.ghCalls).toEqual([]);
  });

  /**
   * #1037: the successor a hand-off dispatched DID start — and its run ended without
   * claiming anything and without a word. The marker its dispatch posted is the thread's
   * newest request, unclaimed and unanswered, so nobody is coming: the watch writes the
   * inside writer's record and hands the node back. A machinery marker is settled only by
   * the run its dispatch made, which is this one (the title names the agent); the entry
   * run over the same marker is the caller and is pinned below.
   */
  test("a runner run that never claimed settles the marker its own dispatch created", () => {
    const marker = apiComment(
      `<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=${AGENT} -->\nAtomaton: \`${AGENT}\` starting on this issue.`,
      ASK,
    );
    for (const conclusion of ["failure", "skipped"]) {
      const r = run(argv({ conclusion }), rulesFor({ comments: [marker] }));
      expect(r.status, conclusion).toBe(0);
      const body = postedNotice(r);
      expect(body, conclusion).toBeDefined();
      expect(body, conclusion).toContain(`atomaton:handover=wrapped-up ask=${ASK} run=${RUN_ID}`);
      expect(body, conclusion).toContain("stopped before it took the turn");
      expect(addedLabels(r.ghCalls).includes("atomaton/waiting-for-person"), conclusion).toBe(true);
    }
  });

  test("a settlement off a closed node is off even for a handover nobody took", () => {
    // #1049 read from the other writer: the outside settlement is the same record the
    // dying run posts, so it passes the same closure rule. Nobody can resume a closed
    // node, and the record's two ways forward would say somebody could.
    const r = run(
      argv({ "display-title": `#${NUMBER}`, conclusion: "cancelled" }),
      rulesFor({ comments: [command("/engineer\nfix the flake please", ASK)], state: "closed" }),
    );
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call.includes("comment"))).toEqual([]);
    expect(removedLabels(r.ghCalls)).toContain("atomaton/in-progress");
    expect(addedLabels(r.ghCalls)).toEqual([]);
  });

  test("a handover a newer request took over is not settled from outside", () => {
    // #1048's fact read by the outside writer: a request placed after the one this run
    // was started for is a later turn's, and its run is on its way. The record says "no
    // further run is coming" — false here, so nothing is written.
    const marker = (id: number) =>
      apiComment(
        `<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=${AGENT} -->\nAtomaton: \`${AGENT}\` starting on this issue.`,
        id,
        LATER,
      );
    const r = run(
      argv({ "display-title": `#${NUMBER}`, conclusion: "cancelled" }),
      rulesFor({ comments: [command("/engineer\nfix the flake please", ASK), marker(90)] }),
    );
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call.includes("comment"))).toEqual([]);
    expect(r.stderr).toContain("newer-ask");
  });

  test("an entry run over an untouched thread stays silent", () => {
    const r = run(argv({ "display-title": `#${NUMBER}` }), rulesFor({ comments: [command("just a remark")] }));
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((argv) => argv.includes("comment"))).toEqual([]);
  });

  test("a skipped run over a thread asking for nothing stays silent", () => {
    // A skipped run did no work, so whether it owes the thread an ending is the thread's
    // answer (#1037): read it, find no request waiting, say nothing. It used to leave
    // before the read, which is why nothing was ever settled for the successor a hand-off
    // dispatched and skipped.
    const r = run(argv({ conclusion: "skipped" }), rulesFor());
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call.includes("comment"))).toEqual([]);
    expect(r.stderr).toContain("nothing to settle");
  });

  test("an ending whose only evidence is a quotation does not excuse the run", () => {
    const quotation = apiComment(
      [
        "<!-- atomaton:llm-context=exclude -->",
        "<!-- atomaton:quotes=123 -->",
        "<details><summary>Your comment, as you wrote it</summary>",
        "",
        "```",
        "<!-- atomaton:ended=done answers=0 run=0 -->",
        "```",
        "</details>",
      ].join("\n"),
    );
    const r = run(argv(), rulesFor({ comments: [apiComment(claim()), quotation] }));
    expect(r.status).toBe(0);
    expect(postedNotice(r)).toBeDefined();
  });

  test("a thread that cannot be read fails the watch instead of answering no", () => {
    const rules: FakeGhRules = [
      { match: ["api", `repos/${REPO}/issues/${NUMBER}/comments`], code: 1 },
      { match: ["issue", "comment"] },
      { match: ["api", "labels"] },
    ];
    const r = run(argv(), rules);
    expect(r.status).toBe(1);
    expect(r.ghCalls.filter((argv) => argv.includes("comment"))).toEqual([]);
  });

  test("a comment GitHub refuses fails the watch: the red run is the signal", () => {
    const r = run(argv(), rulesFor({ comments: [apiComment(claim())], postCode: 1 }));
    expect(r.status).toBe(1);
    expect(removedLabels(r.ghCalls)).toEqual([]);
  });
});
