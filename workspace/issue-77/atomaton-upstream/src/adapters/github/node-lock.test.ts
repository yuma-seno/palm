/**
 * node-lock.test.ts — the outside reads an unclaimed ask's death is decided from (#985).
 *
 * The judgement is `domain/work/stale-lock.ts`'s; what this file holds is the two reads
 * that feed it, through the real modules against a fake `gh`: which runs count as a node's
 * (the runner's "`agent` on `#N`" and the entry workflows' "`#N`", and no other title),
 * which comment is the request standing on the thread, and what the thread's records say
 * became of it.
 *
 * The cases are #984's own: a hand-off's result comment, no claim on it, no ending
 * answering it, no run for the node — and a node nobody could get a comment into for over
 * an hour. The two answers that must never come back dead are the run that exists and the
 * listing that failed.
 *
 * A child process with `ATOMATON_FAKE_GH`, the seam `workflow-runs.test.ts` uses: mutating
 * PATH and calling a `gh`-shelling function in the long-lived bun:test process has given
 * wrong results before.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LockFreshness, RunPresenceRead, StandingAsk } from "../../domain/work/stale-lock.ts";

const NODE_LOCK = join(import.meta.dir, "node-lock.ts");
const STALE_LOCK = join(import.meta.dir, "../../domain/work/stale-lock.ts");

/** `now` for every case here: a fixed instant, so no test depends on when it runs. */
const NOW = Date.parse("2026-12-05T01:30:00Z");

/** An instant `minutes` before NOW, as GitHub prints `created_at`. */
function ago(minutes: number): string {
  return new Date(NOW - minutes * 60_000).toISOString();
}

/** One `gh` call's answer, matched on every substring appearing anywhere in its argv. */
interface Rule {
  match: string[];
  stdout?: string;
  stderr?: string;
  code?: number;
}

/**
 * Run `body` with a fake `gh` that answers from `rules`, and hand back every argv asked.
 *
 * The calls come from the fake's own log, so what is asserted is what was really run —
 * "the entry workflows are consulted" is a fact about the argv, not about the answer.
 */
function withFakeGh<T>(rules: Rule[], body: () => T): { result: T; calls: string[][] } {
  const dir = mkdtempSync(join(tmpdir(), "node-lock-"));
  const rulesPath = join(dir, "rules.json");
  const callsPath = join(dir, "calls.jsonl");
  const impl = join(dir, "fake-gh.ts");
  writeFileSync(rulesPath, JSON.stringify(rules));
  writeFileSync(callsPath, "");
  writeFileSync(
    impl,
    `import { appendFileSync, readFileSync } from "node:fs";\n` +
      `const rules = JSON.parse(readFileSync(${JSON.stringify(rulesPath)}, "utf8"));\n` +
      `const argv = process.argv.slice(2);\n` +
      `appendFileSync(${JSON.stringify(callsPath)}, JSON.stringify(argv) + "\\n");\n` +
      `const line = argv.join(" ");\n` +
      `const rule = rules.find((r) => r.match.every((m) => line.includes(m)));\n` +
      `if (!rule) {\n` +
      `  process.stderr.write("the fake gh has no rule for: " + line);\n` +
      `  process.exit(2);\n` +
      `}\n` +
      `process.stdout.write(rule.stdout ?? "");\n` +
      `process.stderr.write(rule.stderr ?? "");\n` +
      `process.exit(rule.code ?? 0);\n`,
  );
  const before = process.env.ATOMATON_FAKE_GH;
  process.env.ATOMATON_FAKE_GH = impl;
  try {
    const result = body();
    const calls = readFileSync(callsPath, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as string[]);
    return { result, calls };
  } finally {
    process.env.ATOMATON_FAKE_GH = before;
    rmSync(dir, { recursive: true, force: true });
  }
}

/** What the modules answered for one node: the ask as read, and the judgement on it. */
interface AskRead {
  standing: StandingAsk | null;
  freshness: LockFreshness | null;
}

/** Run `expression` in a child against the fake `gh`, and parse what it printed. */
function inChild<T>(expression: string): T {
  const proc = Bun.spawnSync({
    cmd: [
      process.execPath,
      "-e",
      `const { standingAskOn, liveRunForNode } = await import(${JSON.stringify(NODE_LOCK)});\n` +
        `const { askFreshness } = await import(${JSON.stringify(STALE_LOCK)});\n` +
        `const out = await (async () => ${expression})();\n` +
        `process.stdout.write(JSON.stringify(out));`,
    ],
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, GH_TOKEN: "the-workflows-own-token" },
  });
  if (proc.exitCode !== 0) throw new Error(proc.stderr.toString() || proc.stdout.toString());
  return JSON.parse(proc.stdout.toString()) as T;
}

/** `liveRunForNode` for one node, from a given run. */
function presence(number: number, ownRunId: number | undefined): RunPresenceRead {
  return inChild<RunPresenceRead>(`liveRunForNode("o/r", ${number}, ${ownRunId ?? "undefined"})`);
}

/**
 * `standingAskOn` for one node, with the judgement `askFreshness` puts on it.
 *
 * `exclude` is the caller's own just-written comment (#986): the dispatch's marker is the
 * newest request on the thread when it asks, and judging it would judge its own "a run is
 * coming" instead of the ask behind it.
 */
function ask(number: number, ownRunId: number | undefined = undefined, exclude?: number): AskRead {
  return inChild<AskRead>(
    `(() => {\n` +
      `  const standing = standingAskOn("o/r", ${number}, ${ownRunId ?? "undefined"}, ${exclude ?? "undefined"});\n` +
      `  return { standing: standing ?? null, freshness: standing === undefined ? null : askFreshness(standing, ${NOW}) };\n` +
      `})()`,
  );
}

/**
 * One `gh run list` answer, from the runs as `--json` would print them.
 *
 * Every run gets an id, because the read has to tell the run that is asking from the runs
 * that are coming. `id` defaults to one no case here asks with.
 */
function listing(...runs: { title: string; status: string; id?: number }[]): string {
  return JSON.stringify(
    runs.map((run) => ({ databaseId: run.id ?? 999, displayTitle: run.title, status: run.status })),
  );
}

/** The run making the read, in the cases that ask from inside a run of the node's own. */
const ASKING = 500;

/** The three listings, every workflow answered — an unanswered one is a failed read. */
function runs(answers: { runner?: string; entry?: string; manual?: string } = {}): Rule[] {
  const rule = (workflow: string, stdout: string | undefined): Rule => ({
    match: ["run", "list", workflow],
    stdout: stdout ?? "[]",
  });
  return [
    rule("atomaton-runner.yml", answers.runner),
    rule("atomaton-entry.yml", answers.entry),
    rule("atomaton-manual-comment.yml", answers.manual),
  ];
}

/** The node's thread, answered by the comments listing every reader starts from. */
function thread(comments: unknown[]): Rule {
  return { match: ["api", "repos/o/r/issues/42/comments"], stdout: JSON.stringify(comments) };
}

/**
 * The thread #984 left: a run ended `handoff`, so its result comment names the next agent,
 * and no claim on that comment. The ending answers the PREVIOUS ask (55), which is what
 * makes the hand-off comment itself the standing request.
 */
const HANDOFF = {
  id: 60,
  body: "/engineer\n\n<!-- atomaton:ended=handoff answers=55 run=900 -->",
  user: { type: "Bot" },
  created_at: ago(70),
};

/** A person's command, the other shape a standing request has. */
const command = (id: number, minutes: number) => ({
  id,
  body: "/reviewer",
  user: { type: "User" },
  created_at: ago(minutes),
});

describe("liveRunForNode", () => {
  test("a run titled for the node that has not finished is a run that may still come", () => {
    const queued = withFakeGh(
      runs({ runner: listing({ title: "engineer on #42", status: "queued" }) }),
      () => presence(42, undefined),
    );
    expect(queued.result).toEqual({ read: true, live: true });
    // The entry workflows' own shape: the node alone, no agent in the title. A person's
    // command's first run exists only as its caller's, so this is the same fact.
    const entry = withFakeGh(runs({ entry: listing({ title: "#42", status: "in_progress" }) }), () => presence(42, undefined));
    expect(entry.result).toEqual({ read: true, live: true });
  });

  test("a finished run is not one that may still take the turn", () => {
    const read = withFakeGh(
      runs({ runner: listing({ title: "engineer on #42", status: "completed" }) }),
      () => presence(42, undefined),
    );
    expect(read.result).toEqual({ read: true, live: false });
  });

  test("another node's run, and a title that names no node, are not this node's", () => {
    const other = listing(
      { title: "engineer on #43", status: "in_progress" },
      { title: "#4242", status: "in_progress" },
      // Runs of other workflows, which carry titles of other shapes.
      { title: "Atomaton Check on 0d5c1f2", status: "in_progress" },
      { title: "Atomaton Manual Comment", status: "in_progress" },
    );
    const read = withFakeGh(runs({ runner: other, entry: other, manual: other }), () => presence(42, undefined));
    expect(read.result).toEqual({ read: true, live: false });
  });

  test("the runner and both entry workflows are asked by file name", () => {
    const read = withFakeGh(runs(), () => presence(42, undefined));
    const workflows = read.calls.map((argv) => argv[argv.indexOf("--workflow") + 1]);
    expect(workflows).toEqual(["atomaton-runner.yml", "atomaton-entry.yml", "atomaton-manual-comment.yml"]);
  });

  test("a listing that failed is not 'no run'", () => {
    const read = withFakeGh(
      [{ match: ["run", "list", "atomaton-runner.yml"], code: 1, stderr: "HTTP 403: Resource not accessible\n" }],
      () => presence(42, undefined),
    );
    expect(read.result).toEqual({ read: false, why: "HTTP 403: Resource not accessible" });
  });

  test("a listing that is not JSON is not 'no run' either", () => {
    const read = withFakeGh([{ match: ["run", "list", "atomaton-runner.yml"], stdout: "not json" }], () =>
      presence(42, undefined),
    );
    expect(read.result).toEqual({ read: false, why: "the run listing was not JSON" });
  });
});

describe("liveRunForNode, from inside a run of the node's own", () => {
  test("the run that is asking is not a run that is coming", () => {
    // #984's shape after the first attempt: an issue command starts atomaton-manual-comment,
    // whose run is titled `#N`, and the guard is a step INSIDE it. Counting it would answer
    // "a run is coming" with the run that is asking, and the device would never fire.
    const read = withFakeGh(
      runs({ manual: listing({ id: ASKING, title: "#42", status: "in_progress" }) }),
      () => presence(42, ASKING),
    );
    expect(read.result).toEqual({ read: true, live: false });
  });

  test("another run for the same node still counts", () => {
    const read = withFakeGh(
      runs({
        manual: listing(
          { id: ASKING, title: "#42", status: "in_progress" },
          { id: 501, title: "engineer on #42", status: "queued" },
        ),
      }),
      () => presence(42, ASKING),
    );
    expect(read.result).toEqual({ read: true, live: true });
  });

  test("an excluded asker does not hide another node's run either", () => {
    const read = withFakeGh(
      runs({
        manual: listing(
          { id: ASKING, title: "#42", status: "in_progress" },
          { id: 501, title: "#43", status: "in_progress" },
        ),
      }),
      () => presence(42, ASKING),
    );
    expect(read.result).toEqual({ read: true, live: false });
  });
});

describe("standingAskOn", () => {
  test("the hand-off nothing took up, with no run coming, is dead", () => {
    const read = withFakeGh([thread([HANDOFF]), ...runs()], () => ask(42));
    expect(read.result.standing).toMatchObject({
      ask: 60,
      at: ago(70),
      claimed: false,
      answered: false,
      settled: false,
      run: { read: true, live: false },
    });
    expect(read.result.freshness).toBe("stale");
  });

  test("the dead ask stays dead when the only run is the one asking", () => {
    // The end-to-end of the review's finding: the guard's own run is the only run GitHub
    // lists for the node, so the ask must still read as stranded once the grace has passed.
    const own = runs({ manual: listing({ id: ASKING, title: "#42", status: "in_progress" }) });
    expect(withFakeGh([thread([HANDOFF]), ...own], () => ask(42, ASKING)).result.freshness).toBe("stale");
    // And the same listing, read from outside a run, is a run that holds it — which is what
    // makes the exclusion a decision rather than a filter that hides the answer.
    expect(withFakeGh([thread([HANDOFF]), ...own], () => ask(42, undefined)).result.freshness).toBe("fresh");
  });

  test("a run for the node holds the same ask", () => {
    const read = withFakeGh(
      [thread([HANDOFF]), ...runs({ runner: listing({ title: "engineer on #42", status: "queued" }) })],
      () => ask(42),
    );
    expect(read.result.freshness).toBe("fresh");
  });

  test("a listing that could not be read is undetermined, so nothing is released", () => {
    const read = withFakeGh(
      [thread([HANDOFF]), { match: ["run", "list", "atomaton-runner.yml"], code: 1, stderr: "HTTP 403: Resource not accessible" }],
      () => ask(42),
    );
    expect(read.result.freshness).toBe("unknown");
  });

  test("a command dispatched a second ago is not dead", () => {
    const read = withFakeGh([thread([command(61, 1)]), ...runs()], () => ask(42));
    expect(read.result.freshness).toBe("fresh");
  });

  test("a claim naming the ask takes it out of this question", () => {
    const claim = { id: 61, body: "<!-- atomaton:took=60 run=901 -->", user: { type: "Bot" }, created_at: ago(65) };
    const read = withFakeGh([thread([HANDOFF, claim]), ...runs()], () => ask(42));
    expect(read.result.standing).toMatchObject({ ask: 60, claimed: true });
    expect(read.result.freshness).toBe("fresh");
  });

  test("an ending answering the ask takes it out of this question", () => {
    const ending = {
      id: 61,
      body: "<!-- atomaton:ended=stopped answers=60 run=901 -->",
      user: { type: "Bot" },
      created_at: ago(65),
    };
    const read = withFakeGh([thread([HANDOFF, ending]), ...runs()], () => ask(42));
    expect(read.result.standing).toMatchObject({ ask: 60, answered: true });
    expect(read.result.freshness).toBe("fresh");
  });

  test("a wrapped-up handover record takes it out of this question", () => {
    const record = {
      id: 61,
      body: "<!-- atomaton:handover=wrapped-up ask=60 run=0 -->",
      user: { type: "Bot" },
      created_at: ago(65),
    };
    const read = withFakeGh([thread([HANDOFF, record]), ...runs()], () => ask(42));
    expect(read.result.standing).toMatchObject({ ask: 60, settled: true });
    expect(read.result.freshness).toBe("fresh");
  });

  test("a newer request is the one judged, not the ask behind it", () => {
    // The machinery asked again — a dispatch marker beside the hand-off's comment. That
    // marker is the ball now, and the older comment is not judged at all.
    const marker = {
      id: 61,
      body: "<!-- atomaton:dispatch=reviewer -->\nAtomaton: `reviewer` starting on this issue.",
      user: { type: "Bot" },
      created_at: ago(1),
    };
    const read = withFakeGh([thread([HANDOFF, marker]), ...runs()], () => ask(42));
    expect(read.result.standing).toMatchObject({ ask: 61 });
    expect(read.result.freshness).toBe("fresh");
  });

  test("a person's comment under the machine's hold is shaped away, so it is no ask", () => {
    // The incident's own trap: the guard removes what a person writes while the ball is the
    // machinery's, so their command is not on the shaped thread and cannot be the request
    // that unsticks the node. The shaped listing is what every reader sees, this one too.
    const removed = command(61, 65);
    const read = withFakeGh([thread([HANDOFF, removed]), ...runs()], () => ask(42));
    expect(read.result.standing).toMatchObject({ ask: 60 });
  });

  test("a comment nobody can act on is not a request", () => {
    const remark = { id: 61, body: "thanks, that answers it", user: { type: "User" }, created_at: ago(1) };
    const read = withFakeGh([thread([remark]), ...runs()], () => ask(42));
    expect(read.result.standing).toBeNull();
    expect(read.result.freshness).toBeNull();
  });

  test("a command quoted in the guard's notice is not a request", () => {
    const notice = {
      id: 61,
      body: "<!-- atomaton:quotes=1 -->\n/engineer\n\natomaton removed this comment",
      user: { type: "Bot" },
      created_at: ago(1),
    };
    const read = withFakeGh([thread([notice]), ...runs()], () => ask(42));
    expect(read.result.standing).toBeNull();
  });

  test("the dispatch's own marker is not the ask it is refused by (#986)", () => {
    // The dispatch posts its marker and then asks this question, so the marker is the
    // newest request on the thread. Excluding it is what reaches the dead ask behind it.
    const marker = {
      id: 61,
      body: "<!-- atomaton:dispatch=reviewer -->\nAtomaton: `reviewer` starting on this issue.",
      user: { type: "Bot" },
      created_at: ago(0),
    };
    const read = withFakeGh([thread([HANDOFF, marker]), ...runs()], () => ask(42, undefined, 61));
    expect(read.result.standing).toMatchObject({ ask: 60 });
    expect(read.result.freshness).toBe("stale");
  });

  test("a live validation hold is the machinery's turn, not a stranded ask (#986)", () => {
    // A hold marker is a turn event (`isMachineryHold`) but names no agent, so it is not a
    // `request` to `isRequest`. Without the hold check the walk would step past it to the
    // command the validation is acting on and call that stranded while a run is on it.
    const hold = {
      id: 61,
      body:
        "<!-- atomaton:llm-context=exclude -->\n" +
        "<!-- atomaton:hold=validation -->\n" +
        "Atomaton: CI is running on this pull request; the result routes what happens next.",
      user: { type: "Bot" },
      created_at: ago(1),
    };
    const read = withFakeGh([thread([command(60, 70), hold]), ...runs()], () => ask(42));
    expect(read.result.standing).toBeNull();
  });
});
