/**
 * awaiting-checks.test.ts — the turn that ends waiting for the checks its merge
 * needed, held over the real wire format, the real readers and the generated
 * workflows (#937, #942).
 *
 * The ending is a decision with two halves, and both were once taken in the wrong
 * place: a reviewer told by `check_merge_readiness` that a required check had not
 * landed reported that and stopped, and its turn handed the node back to a person.
 * The check landed minutes later, the green verdict could not re-deliver the reviewer
 * (#282 — the same agent's verdict already on the thread), and `waiting-for-person`
 * said the work had stopped.
 *
 * So the criteria are held here as the things that have to keep agreeing:
 *
 *   1. the ending is `awaiting-checks`, from BOTH conditions and only from both, and
 *      the guard stays held, so the label write never says `waiting-for-person`
 *   2. exactly one Validate PR is armed for it, carrying the ask #285 verifies
 *   3. the comment it writes reads as `waiting`, which is what lets the green verdict
 *      dispatch the same reviewer again — and what makes neither the run watch nor
 *      #822's take-down fire in the meantime
 *   4. a turn that delivered a judgement is not this ending at all
 *
 * What is NOT here: that a reviewer is told to do this. That is prose in
 * `src/content/agent-definitions/reviewer.md`, and the machinery does not read it —
 * it reads the readiness answer the tool recorded.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AGENT_TAG, CHANGED_TAG, ENDED_TAG } from "../../src/adapters/github/tags.ts";
import { endingWalkReaders, readers } from "../../src/adapters/github/thread.ts";
import { decideValidationOutcome } from "../../src/domain/work/pr-validation.ts";
import { endingLeftBy } from "../../src/domain/work/run-report.ts";
import { addressed } from "../../src/domain/work/testing/addressee.ts";
import { addresseeName } from "../../src/domain/work/addressee.ts";
import {
  askStanding,
  askSuperseded,
  shapedThread,
  threadHold,
  type IdentifiedComment,
} from "../../src/domain/work/thread.ts";
import { endingOf, shouldReleaseGuard } from "../../src/domain/work/turn.ts";
import { endedTag } from "../../src/entrypoints/machinery/lib/post-result/ending.ts";
import {
  buildCommentBody,
  makesCompletionMention,
} from "../../src/entrypoints/machinery/lib/post-result/comment-body.ts";
import { isResultComment } from "../../src/adapters/github/tags.ts";
import {
  hermeticEnv,
  parseGithubOutput,
  removeTemp,
  scriptPath,
} from "../../src/entrypoints/machinery/testing/harness.ts";

type Step = { id?: string; name?: string; run?: string; if?: string; env?: Record<string, string> };
type WorkflowDocument = { jobs?: Record<string, { steps?: Step[] }> };

const runners = Object.values(
  (Bun.YAML.parse(readFileSync("dist/.github/workflows/atomaton-runner.yml", "utf8")) as WorkflowDocument).jobs ?? {},
).flatMap((job) => job.steps ?? []);
const validator = Object.values(
  (Bun.YAML.parse(readFileSync("dist/.github/workflows/atomaton-validate-pr.yml", "utf8")) as WorkflowDocument).jobs ?? {},
).flatMap((job) => job.steps ?? []);

const REVIEWER = addressed("reviewer");
const ENGINEER = addressed("engineer");
/**
 * The request the reviewer is called back for (#1230): the run's own `awaiting-checks`
 * result comment, which is the ask this validation was armed with and the one the
 * reviewer's next run claims. The contract is about who runs, so the carrier is fixed.
 */
const REVIEW_REQUEST = { agent: REVIEWER, claim: { kind: "comment" as const, id: 1 } };

/** The ending this contract is about, built the way the runner builds it. */
const waiting = endingOf({
  succeeded: true,
  endedBecause: "completed",
  loopLimitReached: false,
  chainContinues: false,
  directive: undefined,
  reported: true,
  readinessBlockers: ["checks-pending"],
});

/**
 * The comment that ending writes, as the runner writes it: the reviewer's own result
 * comment, answering the ask its run claimed.
 */
const REARMED_ASK = 412;
const REVIEWER_RUN = 5311;
const resultComment = (overrides: { readinessBlockers?: string[]; merged?: boolean; directive?: ReturnType<typeof addressed> } = {}) =>
  buildCommentBody({
    agent: "reviewer",
    notify: "octocat",
    ask: 77,
    "run-id": REVIEWER_RUN,
    readinessBlockers: overrides.readinessBlockers ?? ["checks-pending"],
    merged: overrides.merged,
    directive: overrides.directive,
    runUrl: "https://example.test/run/1",
    output: "The required check `test` has not finished, so this merge cannot be decided.",
  });

/**
 * The thread as it stands when the verdict comes back: the ask the reviewer claimed,
 * the claim itself, and the result comment.
 *
 * `shapedThread` is the fold every reader shares, so building the thread once here is
 * what keeps these answers about the same thread rather than three threads that
 * happen to carry the same bodies.
 */
function threadBody(): IdentifiedComment[] {
  return [
    { id: 412, isHuman: false, body: "<!-- atomaton:dispatch=reviewer -->\n\nReview this." },
    { id: 500, isHuman: false, body: `<!-- atomaton:took=412 run=${REVIEWER_RUN} -->` },
    { id: 600, isHuman: false, body: resultComment() },
  ];
}

describe("the ending itself (#937)", () => {
  test("a readiness answer of not-yet, and no judgement delivered, is the ending", () => {
    expect(waiting.ended).toBe("awaiting-checks");
    expect(waiting.next).toBeUndefined();
    // Not the person's: the machinery armed the wait, and the label write is gated on
    // this one boolean.
    expect(shouldReleaseGuard(waiting)).toBe(false);
  });

  /** Criterion 4, in one place: an ending with a judgement in it is never this one. */
  test("a verdict delivered — a merge, a directive — is not this ending", () => {
    const verdicts = [
      { readinessBlockers: ["checks-pending"], merged: true },
      { readinessBlockers: ["checks-pending"], directive: REVIEWER },
      // A blocker that is a decision rather than a wait.
      { readinessBlockers: ["checks-failing"] },
      { readinessBlockers: [] },
      {},
    ];
    for (const overrides of verdicts) {
      const ending = endingOf({
        succeeded: true,
        endedBecause: "completed",
        loopLimitReached: false,
        chainContinues: false,
        directive: undefined,
        reported: true,
        ...overrides,
      });
      const label = JSON.stringify(overrides);
      expect(["finished", "handed-off"], label).toContain(ending.ended);
      // Held for the hand-off, released for every ending that delivered a merge or a
      // blocker that is a decision: those hand the node back, so nothing may keep its
      // label on the "somebody is working here" claim.
      expect(shouldReleaseGuard(ending), label).toBe(ending.ended !== "handed-off");
    }
  });
});

describe("the wire word the comment carries (#937)", () => {
  test("the ending is written as `waiting`, and never as a hand-off", () => {
    expect(endedTag(waiting)).toBe("waiting");
    const tag = ENDED_TAG.readProse(resultComment());
    expect(tag).toEqual({ verb: "waiting", answers: 77, run: REVIEWER_RUN });
  });

  /**
   * The two readers that would otherwise take the hold for something else, read off
   * the same comment through the real readers:
   *
   *   - `isResultComment`: the tallies walk result comments, and a `waiting` body used
   *     to be excluded because only a park wrote one. Excluded, a turn that ends
   *     `awaiting-checks` is one no hand-off count and no no-progress count ever sees,
   *     and a wait that never ends would never reach the chain's limits.
   *   - `threadHold`: `parked` is the hold a green verdict may dispatch in. Read as
   *     `with-person` — which is what `finished` writes — the verdict that lands has
   *     nobody to start, which is the whole defect this ending replaces.
   */
  test("the comment is a result comment, and the thread it leaves is held by the machinery", () => {
    const entries = threadBody();
    const body = resultComment();
    expect(isResultComment(body)).toBe(true);

    const shaped = shapedThread(entries, readers);
    expect(shaped.events[shaped.events.length - 1]).toBe("waiting");
    expect(threadHold(shaped.events, shaped.openClaim)).toEqual({ kind: "parked" });
  });
});

describe("the recovery, from the thread the ending left (#937)", () => {
  const entries = threadBody();
  const shaped = shapedThread(entries, readers);
  const hold = threadHold(shaped.events, shaped.openClaim);

  /** Criterion 3, green: the same reviewer, called back — and #282 does not refuse it. */
  test("a green verdict dispatches the reviewer again, and the standing-verdict refusal stays shut", () => {
    const outcome = decideValidationOutcome({
      conclusion: "success",
      reviewerRequest: REVIEW_REQUEST,
      engineerAgent: ENGINEER,
      hold,
    });
    expect(outcome.verdict).toBe("passed");
    expect(outcome.next && addresseeName(outcome.next.agent)).toBe("reviewer");

    // The dispatch quotes this run's result comment as its ask, and #282's comparison
    // finds no verdict on the thread answering it: the reviewer delivered none.
    expect(askSuperseded(entries, readers, 600, "reviewer", true)).toBeUndefined();
  });

  /**
   * The contrast that keeps the assertion above from being vacuous: the same quoted
   * ask, answered by the same agent's own `returned` verdict, is the refusal #282
   * exists for — so the thread above is genuinely the shape that lets the dispatch
   * through rather than a comparison that never fires.
   */
  test("a verdict of the same agent on that ask is refused, which is what green CI now cannot be", () => {
    const withVerdict: IdentifiedComment[] = [
      // A plain ask, not a dispatch marker: an unclaimed marker refuses as `run-coming`
      // before the standing verdict is ever compared.
      { id: 412, isHuman: false, body: "Please review this." },
      {
        id: 600,
        isHuman: false,
        body: [
          AGENT_TAG.write("reviewer"),
          CHANGED_TAG.write("no"),
          ENDED_TAG.write({ verb: "done", answers: 412, run: REVIEWER_RUN }),
          "Looks fine to me.",
        ].join("\n"),
      },
    ];
    expect(askSuperseded(withVerdict, readers, 412, "reviewer", true)).toBe("own-verdict");
  });

  /** Red and no-conclusion are the paths they already were. */
  test("red still hands the fix to the agent the thread names, and a missing conclusion still stops", () => {
    const red = decideValidationOutcome({
      conclusion: "failure",
      reviewerRequest: REVIEW_REQUEST,
      engineerAgent: ENGINEER,
      hold,
    });
    expect(red.verdict).toBe("failed");
    expect(red.next && addresseeName(red.next.agent)).toBe("reviewer");

    const silent = decideValidationOutcome({
      conclusion: "",
      reviewerRequest: REVIEW_REQUEST,
      engineerAgent: ENGINEER,
      hold,
    });
    expect(silent.verdict).toBe("no-conclusion");
    expect(silent.next).toBeUndefined();
  });

  /** Criterion 5, the run watch: this run reported, so nothing is settled beside it. */
  test("the run watch sees the ending the run left, and settles nothing", () => {
    expect(endingLeftBy(entries.map((e) => ({ body: e.body })), REVIEWER_RUN, endingWalkReaders)).toBe(true);
  });

  /**
   * Criterion 5, #822: the ask the re-armed validation quotes is this run's own
   * comment, which is nobody's command. It is the live request — nothing has taken it
   * up — so the take-down has nothing of a person's to remove.
   */
  test("the ask is a live machinery comment, not a person's command", () => {
    expect(askStanding(entries, readers, 600)).toBe("newest");
  });
});

describe("the wiring in the generated workflows (#937)", () => {
  /** Criterion 2: one dispatch per ending, and it is the Validate PR workflow. */
  test("exactly one step arms the wait, gated on the ending's own output", () => {
    const arming = runners.filter((step) => (step.run ?? "").includes("dispatch-pr-validation.ts"));
    expect(arming.length).toBe(1);
    const [step] = arming;
    expect(step?.if).toContain("arm_checks");
    expect(step?.if).toContain("'true'");
    // The ask the re-armed validation carries, and the branch this run resolved: the
    // same identity a hand-off passes (#285).
    expect(step?.run).toContain("--ask");
    expect(step?.env?.ASK).toContain("comment_id");
    expect(step?.run).toContain("--branch");
    // #822's take-down only removes a PERSON's command; the ask here is the
    // machinery's own result comment, so the flag is not passed and the default
    // (`false`) holds.
    expect(step?.run).not.toContain("asked-by-person");
    // The ask is the guard, inside the step (#933 review): a result comment that was
    // never posted leaves `comment_id` empty, and an ask-less validation is refused
    // silently on green with `next_agent` set — the expiry's other clause never fires
    // and the node sits held. A guard in `if` would skip the step and no outcome of
    // any kind would follow; failing INSIDE is what the `not-armed` expiry reads.
    expect(step?.run).toContain('if [ -z "$ASK" ]');
    expect(step?.run).toContain("exit 1");
    // And the guard is not an `if` on the step itself.
    expect(step?.if).not.toContain("comment_id");
  });

  /**
   * The arm is not stood down by a dispatch that already happened (#937 review).
   *
   * `check_merge_readiness` starts a validation itself for a required check that has
   * never run, and that dispatch names no ask — so the verdict's own dispatch takes its
   * request from the pull request's thread instead (#1230), and the hold that tool posted
   * is taken down either way: by the verdict when it dispatches nobody, and by the
   * dispatch when the agent it named was not started. There is therefore no "already
   * watched" suppression anywhere: the arm step's only gate is the ending's own output,
   * and it always carries an ask.
   */
  test("the arm is not suppressed by the tool's own mid-turn dispatch, and always carries an ask", () => {
    const decide = runners.find((step) => step.name === "Decide how this turn ended");
    expect(decide?.run).not.toContain("--checks-watched");
    const arming = runners.find((step) => (step.run ?? "").includes("dispatch-pr-validation.ts"));
    expect(arming?.if, "the ending's own output is the whole gate").not.toContain("checks_watched");
    // The two runs would be in one concurrency group, so arming over the earlier one
    // cancels it rather than racing it.
    const validate = Bun.YAML.parse(readFileSync("dist/.github/workflows/atomaton-validate-pr.yml", "utf8")) as {
      jobs?: Record<string, { concurrency?: { group?: string; "cancel-in-progress"?: boolean } }>;
    };
    const groups = Object.values(validate.jobs ?? {}).map((job) => job.concurrency);
    expect(groups.some((c) => c?.group?.includes("inputs.number") && c["cancel-in-progress"] === true)).toBe(true);
  });

  /**
   * Criterion 2's other half: the two facts come from the ops log, not from prose. */
  test("the ending decision reads the readiness answer and what it armed", () => {
    const decide = runners.find((step) => step.name === "Decide how this turn ended");
    expect(decide).toBeDefined();
    expect(decide?.run).toContain("--readiness-blockers");
    expect(decide?.run).toContain("--merged");

    const postResult = runners.find((step) => (step.run ?? "").includes("post-result-comment.ts"));
    expect(postResult?.run, "the comment writes the ending, so it needs the same facts").toContain("--readiness-blockers");
  });

  /**
   * Criterion 1: the label write that says `waiting-for-person` is gated on the release
   * flag, and the flag is false for this ending — so nothing has to be excluded beside
   * it.
   */
  test("`waiting-for-person` is written only when the guard is released", () => {
    const label = runners.find((step) => step.name === "Move the turn labels: the work hands back to a person");
    expect(label).toBeDefined();
    expect(label?.if).toContain("should_release == 'true'");
  });

  /**
   * Criterion 3's other outcome, and the state #937's decision says must not survive:
   * a wait that could not be armed, or could not conclude, hands the node back.
   *
   * Both writers go to one script, and each gate is exactly the case it is for.
   */
  test("the runner hands the node back when the arm itself failed", () => {
    const runnerExpiry = runners.find((step) => step.run?.includes("expire-checks-wait.ts") && step.run.includes("not-armed"));
    expect(runnerExpiry).toBeDefined();
    expect(runnerExpiry?.if).toContain("steps.arm-checks-wait.outcome == 'failure'");
    expect(runnerExpiry?.if, "a skipped arm is not a failed one").toContain("always()");
    // The ask is the fact the expiry re-reads the thread against (#961): the result
    // comment carrying the `waiting` ending is what makes the wait identifiable, and
    // a wait that is no longer the thread's newest word stands down instead of
    // telling a person the turn is theirs.
    expect(runnerExpiry?.run).toContain("--ask");
    expect(runnerExpiry?.env?.ASK).toBe("${{ steps.post-result.outputs.comment_id }}");
  });

  /**
   * The validation's half, and the clause that keeps it honest (#937 review).
   *
   * `conclusion` is empty for all three verdicts that reached no CI answer —
   * `no-conclusion`, `deliverable-invalid` and `dispatch-refused` — but only
   * `no-conclusion` leaves nobody to run: the other two carry a next agent and the
   * dispatch step above starts it. So the gate is the fact the notice claims — nobody
   * was dispatched — as well as the empty conclusion, or a person is told "nothing is
   * running now" while a reviewer starts and `with-person` lands under a run that is
   * about to write `running`.
   */
  test("the validation hands the node back only when nobody was dispatched", () => {
    const validationExpiry = validator.find((step) => step.run?.includes("expire-checks-wait.ts") && step.run.includes("no-conclusion"));
    expect(validationExpiry).toBeDefined();
    expect(validationExpiry?.if).toContain("steps.validate.outputs.next_agent == ''");
    expect(validationExpiry?.if).toContain("steps.validate.outputs.conclusion == ''");
    // Not for a person's command: #822's take-down already names them.
    expect(validationExpiry?.if).toContain("asked_by_person");
    // The wait's own identity, carried into the expiry so the re-read (#961) can tell
    // this wait from a newer one: an ask-less validation stands down rather than
    // guessing whose turn it is.
    expect(validationExpiry?.run).toContain("--ask");
    expect(validationExpiry?.env?.ASK).toBe("${{ inputs.ask }}");
    // The run the validation was waiting on, so the expiry can read it at the moment it
    // writes: the notification is the one a person reads seconds later, and what it may
    // say about CI depends on that run's state then, not on the verdict's own read (#1158).
    expect(validationExpiry?.run).toContain("--ci-run");
    expect(validationExpiry?.env?.CI_RUN).toBe("${{ steps.validate.outputs.ci_run }}");
    // And the reference above resolves only against the step that writes it: the id has to
    // be `validate`, or GitHub answers the whole reference with the empty string and the
    // expiry goes back to describing no run at all.
    const validateStep = validator.find((step) => (step.run ?? "").includes("validate-pull-request.ts"));
    expect(validateStep?.id).toBe("validate");

    // The `next_agent` clause is not decoration — the other two verdicts that reached no
    // CI answer carry a next agent, and the dispatch step above them starts it.
    const hold = { kind: "parked" } as const;
    for (const verdict of ["deliverable-invalid", "dispatch-refused"] as const) {
      const outcome = decideValidationOutcome({
        conclusion: "",
        reviewerRequest: REVIEW_REQUEST,
        engineerAgent: ENGINEER,
        hold,
        deliverableProblems: verdict === "deliverable-invalid" ? ["a problem"] : [],
        dispatchRefused: verdict === "dispatch-refused" ? "no workflow to start" : "",
      });
      expect(outcome.verdict, verdict).toBe(verdict);
      expect(outcome.next, verdict).toBeDefined();
    }
    const noConclusion = decideValidationOutcome({ conclusion: "", reviewerRequest: REVIEW_REQUEST, engineerAgent: ENGINEER, hold });
    expect(noConclusion.verdict).toBe("no-conclusion");
    expect(noConclusion.next).toBeUndefined();
  });

  /**
   * The hand-over's other half, and the one #1043 found: the label write says a person
   * has the turn, so it has to pass the same judgment every person-ward handover does.
   * It can only do that when the workflow hands it the turn's identity — the ask this
   * validation was started for, and the run making the move. Without them the script's
   * gate (`askId > 0`) is false and the judgment never runs, so `waiting-for-person`
   * landed over a `/reviewer` a person wrote while the verdict was being decided.
   */
  test("the label move carries the turn's identity so the handover judgment runs", () => {
    const label = validator.find((step) => (step.run ?? "").includes("manage-turn-labels.ts"));
    expect(label).toBeDefined();
    expect(label?.run).toContain("--ask");
    expect(label?.env?.ASK).toBe("${{ inputs.ask }}");
    expect(label?.run).toContain("--run-id");
    expect(label?.env?.RUN_ID).toBe("${{ github.run_id }}");
  });

  /**
   * The #938 residue this leaf cleared: the validation workflow's dispatch step wrote
   * its ops entries — including the `dispatch-attempt` record a refused dispatch
   * leaves — to the default path in `/tmp`, on a machine that keeps none of it.
   */
  test("the validation workflow's dispatch writes to a run directory, and creates it", () => {
    const dispatch = validator.find((step) => (step.run ?? "").includes("dispatch-agent.ts"));
    expect(dispatch).toBeDefined();
    expect(dispatch?.env?.ATOMATON_OPS_LOG).toContain("atomaton_ops.log");
    expect(dispatch?.env?.ATOMATON_OPS_LOG).not.toBe("/tmp/atomaton_ops.log");
    expect(dispatch?.run?.startsWith("mkdir -p")).toBe(true);
  });
});

/**
 * The readiness read that failed (#947).
 *
 * `check_merge_readiness` writes `read: "failed"` before it raises, and a turn whose
 * last readiness ask is that entry must end held. Read as an answer it leaves an empty
 * blocker list, which says the merge is ready — the opposite of "nobody could tell" —
 * and the turn falls out as `finished` with the ball in nobody's hands.
 *
 * What is held here is the whole way that fact travels: the ops entry through the real
 * `summarize-run.ts`, into the real `decide-turn-ending.ts`, and out as the arm the
 * runner's release step reads. The writer's half — that the tool records the entry
 * before raising — is `mcp.test.ts`'s.
 */
describe("a readiness read that failed (#947)", () => {
  /** The last entry `check_merge_readiness` writes when the read itself refused. */
  const FAILED =
    '{"op":"merge-readiness","number":802,"read":"failed","blockers":[],"dispatched":false,"error":"gh api repos/o/r/commits/abc/check-runs: HTTP 404"}\n';

  /** A machinery root carrying the roster a directive would have to resolve against. */
  function machineryRoot(): string {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-readiness-root-"));
    const defs = join(dir, ".github", "atomaton", "agent-definitions");
    mkdirSync(defs, { recursive: true });
    writeFileSync(join(defs, "engineer.md"), "---\nname: engineer\n---\n");
    return dir;
  }

  /** One machinery script, run the way the workflow runs it, read off `$GITHUB_OUTPUT`. */
  function step(name: string, args: string[]): Record<string, string> {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-readiness-step-"));
    const root = machineryRoot();
    try {
      const githubOutput = join(dir, "github-output.txt");
      writeFileSync(githubOutput, "");
      const r = spawnSync("bun", ["run", scriptPath(name), ...args], {
        encoding: "utf8",
        env: { ...hermeticEnv(), ATOMATON_MACHINERY_ROOT: root, GITHUB_OUTPUT: githubOutput },
      });
      expect(r.status, r.stderr).toBe(0);
      return parseGithubOutput(readFileSync(githubOutput, "utf8"));
    } finally {
      removeTemp(dir);
      removeTemp(root);
    }
  }

  /** The step outputs the runner reads, from one ops log. */
  function summarize(ops: string): Record<string, string> {
    const runDir = mkdtempSync(join(tmpdir(), "atomaton-readiness-run-"));
    try {
      writeFileSync(join(runDir, "atomaton_ops.log"), ops);
      writeFileSync(join(runDir, "atomaton_output.txt"), "The readiness read failed, so this merge cannot be decided.\n");
      return step("summarize-run.ts", ["--run-dir", runDir, "--ending-invalid", "false"]);
    } finally {
      removeTemp(runDir);
    }
  }

  test("a failed entry is its own fact, and decides the held ending and its one arm", () => {
    const outputs = summarize(FAILED);
    expect(outputs.readiness_blockers, "it is not an answer with no blockers").toBe("");
    expect(outputs.readiness_unread).toBe("true");

    const ending = step("decide-turn-ending.ts", [
      "--outcome", "success",
      "--readiness-blockers", outputs.readiness_blockers ?? "",
      "--readiness-unread", outputs.readiness_unread ?? "",
      "--reported", "true",
    ]);
    expect(ending.ended).toBe("awaiting-checks");
    expect(ending.should_release, "the node is the machinery's, not a person's").toBe("false");
    expect(ending.arm_checks, "one Validate PR reads the answer again").toBe("true");
  });

  /**
   * The comment that turn writes is what the verdict lands on: `waiting` keeps the
   * thread's hold the machinery's, and the mention stays silent because a validation —
   * not a person — is what runs next.
   */
  test("the comment it writes says `waiting`, and mentions nobody", () => {
    const body = buildCommentBody({
      agent: "reviewer",
      notify: "octocat",
      ask: 77,
      "run-id": REVIEWER_RUN,
      readinessUnread: true,
      runUrl: "https://example.test/run/1",
      output: "The readiness read failed, so this merge cannot be decided.",
    });
    expect(ENDED_TAG.readProse(body)).toEqual({ verb: "waiting", answers: 77, run: REVIEWER_RUN });
    expect(makesCompletionMention({ notify: "octocat", readinessUnread: true, reported: true })).toBe(false);
  });

  /** Criterion 1 at the wiring: both steps that write the ending are given the fact. */
  test("both steps that write the ending read the fact", () => {
    const decide = runners.find((runner) => runner.name === "Decide how this turn ended");
    expect(decide?.run).toContain("--readiness-unread");
    const postResult = runners.find((runner) => (runner.run ?? "").includes("post-result-comment.ts"));
    expect(postResult?.run, "the comment writes the ending, so it needs the same fact").toContain(
      "--readiness-unread",
    );
  });
});
