/**
 * limit-notice.test.ts — the run's own ceiling has to reach a person (#1124).
 *
 * ## The two holes this holds shut
 *
 * The limit notice's step gate carried its own copy of the ceiling list — `runtime`,
 * `iterations`, `loop` — while the domain's `reachedLimit` had four. The fourth, the
 * model's context window, is the one whose way out is least obvious: a person told
 * "ran out of time" waits, and waiting never supplies a larger window. A run that hit it
 * wrote no notice at all, and the sentence it would have carried said the wrong thing.
 *
 * And the notice's own write was `gh issue comment` with the result dropped: a refused
 * body left the step GREEN. The comment is the only thing that fetches the person, so a
 * silent failure there is the run ending with nobody told.
 *
 * What is held here is the WIRING in the generated workflow, because neither half is
 * visible from a unit test: that the gate reads the published `limit_reached` instead of
 * spelling a list of its own, that the step runs the verified writer, and that the step
 * which publishes those facts runs on the failure path too — a run that died still
 * pushed commits, and `changed` is read from the ops log rather than from the exit
 * status.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

type Step = { name?: string; if?: string; run?: string; env?: Record<string, string> };
type WorkflowDocument = { jobs?: Record<string, { steps?: Step[] }> };

describe("the run's own ceiling reaches a person (#1124)", () => {
  const workflow = Bun.YAML.parse(
    readFileSync("dist/.github/workflows/atomaton-runner.yml", "utf8"),
  ) as WorkflowDocument;
  const steps = Object.values(workflow.jobs ?? {}).flatMap((job) => job.steps ?? []);

  const notice = steps.find((s) => s.name === "Notify that the run reached its limit");
  const finish = steps.find((s) => s.name === "Write the turn's ending");

  /**
   * One list, in the domain. A gate that spells `runtime || iterations || loop` again is
   * a gate that will be three the next time the domain grows a fourth — which is exactly
   * what happened, and what nothing noticed.
   */
  test("the notice's gate is the published ceiling answer, not a list of its own", () => {
    expect(notice, "the notice step must exist").toBeDefined();
    expect(notice?.if ?? "").toContain("steps.finish.outputs.limit_reached == 'true'");
    for (const word of ["runtime", "iterations", "context_limit"]) {
      expect(notice?.if ?? "", `the gate re-spells '${word}'`).not.toContain(word);
    }
    // Still the double-notification guard: the result comment mentions the same person
    // when it named them, and one event does not need two notifications.
    expect(notice?.if ?? "").toContain("steps.post-result.outputs.notified != 'true'");
  });

  test("the notice is written by the verified writer, and still hands over the judgment's ids", () => {
    expect(notice?.run ?? "").toContain("notify-limit-reached.ts");
    // The handover judgment's anchor (#998): the ask the run claimed, this run, and the
    // ending comment the result step wrote when it wrote one.
    expect(notice?.run ?? "").toContain("--ask");
    expect(notice?.run ?? "").toContain("--ending-comment-id");
  });

  test("the step that publishes those facts also runs for a run that died", () => {
    const during = finish?.run ?? "";
    const summarizeAt = during.indexOf("summarize-run.ts");
    const failedAt = during.indexOf("atoma_failed=true");
    expect(summarizeAt, "the summarize step must be called at all").toBeGreaterThan(-1);
    expect(failedAt, "the failure branch must still publish atoma_failed").toBeGreaterThan(-1);
    // Before the failure exit, because the exit ends the bash: after it, a crashed run
    // publishes no `changed` and the result comment reads the absence as NO.
    expect(summarizeAt, "the facts have to be read before the failure exit").toBeLessThan(failedAt);
    // And it is handed the exit status, which is how it knows the text it wrote is a
    // fragment rather than a closing judgement.
    expect(during).toContain("--exit-code");
  });
});
