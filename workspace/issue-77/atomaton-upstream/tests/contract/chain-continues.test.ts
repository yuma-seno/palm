/**
 * Pins the dispatch read's wiring in the generated runner (#1105).
 *
 * `chain_continues` used to be a grep over the run's own ops log — `"op":"dispatch"`
 * present meant a chain continued — and that is a fact about what the run DID, not
 * about whether anything arrives. A run that dispatched somewhere mid-work and then
 * handed off wrote the entry too, and the log won (palm PR #16, konban PR #84).
 *
 * What answers the question now is the thread, read once by "Read the dispatch still
 * on its way", and the two steps that decide what it means both consume that same
 * value: "Post result comment" writes the ending onto the thread, and "Decide how this
 * turn ended" takes the label from it. If either half of this wiring disappears from
 * the generated workflow, the two can describe one run differently again.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

type Step = { name?: string; run?: string; env?: Record<string, string> };
type WorkflowDocument = { jobs?: Record<string, { steps?: Step[] }> };

describe("the dispatch read's wiring (#1105)", () => {
  const workflow = Bun.YAML.parse(
    readFileSync("dist/.github/workflows/atomaton-runner.yml", "utf8"),
  ) as WorkflowDocument;
  const steps = Object.values(workflow.jobs ?? {}).flatMap((job) => job.steps ?? []);
  const read = steps.find((s) => (s.run ?? "").includes("read-chain-continues.ts"));

  test("the thread is read by one step of its own", () => {
    expect(read, "the step that reads the threads must exist").toBeDefined();
    expect(read?.name).toBe("Read the dispatch still on its way");
  });

  /**
   * The deliver target is the issue the pull request carries in its own body, and the
   * only thing that says whether to look at it is whether this run merged.
   */
  test("it is told the node's kind, and whether this run merged", () => {
    expect(read?.run ?? "").toContain('--type "${TYPE}"');
    expect(read?.run ?? "").toContain('--merged "${MERGED}"');
    expect(read?.env?.MERGED).toContain("steps.finish.outputs.merged");
  });

  test("the ending decision consumes that read", () => {
    const decide = steps.find((s) => s.name === "Decide how this turn ended");
    expect(decide, "the ending decision must exist").toBeDefined();
    expect(decide?.run ?? "").toContain("--chain-continues ");
    expect(decide?.run ?? "").toContain("--chain-continues-unread ");
    expect(decide?.run ?? "").toContain("steps.chain-continues.outputs.chain_continues");
  });

  test("the ending the comment writes consumes the same one", () => {
    const comment = steps.find((s) => s.name === "Post result comment");
    expect(comment, "the result comment must exist").toBeDefined();
    expect(comment?.run ?? "").toContain("--chain-continues ");
    expect(comment?.run ?? "").toContain("--chain-continues-unread ");
    expect(comment?.run ?? "").toContain("steps.chain-continues.outputs.chain_continues");
  });

  /**
   * The read is before the comment, and that order is load-bearing: the comment answers
   * this run's ask and can itself become the newest request on the thread, so a read
   * taken after it would be reading this run's own hand-off as "a run is coming".
   */
  test("it is read before the comment that writes the ending", () => {
    const index = steps.indexOf(read as Step);
    const comment = steps.findIndex((s) => s.name === "Post result comment");
    expect(index).toBeGreaterThanOrEqual(0);
    expect(comment).toBeGreaterThan(index);
  });

  /**
   * And the signal has one source: `summarize-run.ts` no longer publishes it, so no
   * step can quietly go back to the ops log's dispatch entry.
   */
  test("nothing else publishes a chain_continues", () => {
    const publishers = steps.filter((s) => (s.run ?? "").includes("summarize-run.ts"));
    expect(publishers).toHaveLength(1);
    expect(publishers[0]?.run ?? "").not.toContain("chain_continues");
  });
});
