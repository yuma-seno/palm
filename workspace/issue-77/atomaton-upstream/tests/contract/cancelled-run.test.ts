/**
 * Pins the cancelled run's inside report.
 *
 * A cancelled run claims the turn at start and reaches no step that could close it:
 * "Post result comment" is gated on the agent step succeeding or failing, and a
 * cancellation is neither. The claim then stands with nothing coming to answer it —
 * the exact state that used to need the outside sweep, and the one a person hits
 * first (a cancel is the commonest way a run dies mid-work).
 *
 * `report-cancelled-run.ts` closes the claim from inside: an `ended=stopped` turn
 * comment answering the ask, naming the run. If either half of this wiring
 * disappears — the step from the generated runner, or the ending's identity from
 * the script — a person's cancel wedges the node again: the guard deletes what they
 * write next, a validation's verdict refuses to dispatch, and no run is coming.
 *
 * The notice's own composition — the tags it writes, the recovery lines, and the
 * sentence saying nothing was decided — is held where it is written, in
 * `src/entrypoints/machinery/report-cancelled-run.test.ts`. Only the wiring is here.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

type Step = { name?: string; if?: string; run?: string; env?: Record<string, string> };
type WorkflowDocument = { jobs?: Record<string, { steps?: Step[] }> };

describe("the cancelled run's inside report", () => {
  const workflow = Bun.YAML.parse(
    readFileSync("dist/.github/workflows/atomaton-runner.yml", "utf8"),
  ) as WorkflowDocument;
  const steps = Object.values(workflow.jobs ?? {}).flatMap((job) => job.steps ?? []);

  test("the runner carries the step, gated on a cancellation that claimed the turn", () => {
    const step = steps.find((s) => s.name === "Report a cancelled run");
    expect(step, "the step must exist").toBeDefined();
    expect(step?.if ?? "").toContain("steps.atoma.outcome == 'cancelled'");
    expect(step?.if ?? "").toContain("always()");
    expect(step?.if ?? "").toContain("steps.claim.outputs.claimed == 'true'");
  });

  /**
   * One stopped run, one comment.
   *
   * "Write the turn's ending" reads its exit code from the asking step's outputs, and
   * a cancelled asking step publishes none: gated on the FIRST turn alone, it ran,
   * found the code empty and exited with "the machinery failed before it did" — which
   * "Post result comment" then posted as a death, beside the handback for the same
   * run. Cancelling the second turn is now the commonest way to stop a re-ask run, so
   * the condition is the whole of the fix and is held here.
   */
  test("and no other step reports an ending for the same cancelled run", () => {
    const ending = steps.find((s) => s.name === "Write the turn's ending");
    expect(ending, "the step that reads, and reports, the run's ending").toBeDefined();
    expect(
      ending?.if ?? "",
      "a cancellation during the second turn leaves the report to the handback",
    ).toContain("steps.reask.outcome != 'cancelled'");
  });

  /**
   * And the cancellation that had NO writer: "Write the turn's ending" itself, cancelled
   * under a run whose agent step succeeded. That step neither succeeded nor failed — it
   * was cancelled — so "Post result comment" is gated off (it reports on one or the
   * other), and the report was gated on the two agent steps alone. The run then died with
   * the claim standing and nothing on the thread, which every reader takes for a live
   * run: the guard deletes what a person writes next and a verdict refuses to dispatch,
   * on work nothing was doing.
   */
  test("a cancellation of the step that reads the ending is reported too", () => {
    const step = steps.find((s) => s.name === "Report a cancelled run");
    expect(step?.if ?? "").toContain("steps.finish.outcome == 'cancelled'");
    // Still behind the claim: a run that never took the turn owns nothing to report.
    expect(step?.if ?? "").toContain("steps.claim.outputs.claimed == 'true'");
  });

  test("the report carries the turn's identity, so it closes the claim it answers", () => {
    const step = steps.find((s) => s.name === "Report a cancelled run");
    expect(step?.run ?? "").toContain("report-cancelled-run.ts");
    // The ending answers the ask the run claimed (#285): without `--ask`/`--run-id`
    // the comment would be an answer to nothing, matching no real claim.
    expect(step?.run ?? "").toContain("--ask");
    expect(step?.run ?? "").toContain("--run-id");
  });

  /**
   * The release step's anchor is the ending THIS run wrote (#998): on the ordinary
   * endings the result step's comment, on a cancellation this report. The label move
   * passes the shared handover judgment before it writes, and the judgment checks
   * the anchor against the thread's newest turn event — a cancellation ending posted
   * but not anchored would stand a clean hand-back down, leaving `atomaton/in-progress`
   * on a node whose turn came back. Both writers publish `comment_id`, and the step
   * must take whichever wrote.
   */
  test("the release step anchors on the ending this run wrote, whichever writer wrote it", () => {
    const release = steps.find((s) => s.name?.startsWith("Move the turn labels"));
    expect(release, "the runner's release step").toBeDefined();
    expect(release?.run ?? "").toContain("--ending-comment-id");
    const anchor = release?.env?.ENDING_COMMENT ?? "";
    // The result step's comment on the ordinary endings...
    expect(anchor).toContain("steps.post-result.outputs.comment_id");
    // ...and the cancellation report's on a cancelled run, both through `||`.
    expect(anchor).toContain("steps.report-cancelled.outputs.comment_id");
  });
});
