/**
 * Pins the loop-limit notice as a turn event (#194).
 *
 * A chain that stops on its own limit refused the hand-off its result comment
 * already wrote: the comment says "handed off", the notice says why nobody is
 * coming. The notice therefore carries `ended=refused` — the tag that ends the
 * turn — and answers the promise it withdraws. If that line disappears from the
 * thread, the newest word goes back to "a hand-off" and the node looks busy to
 * every later reader on work nothing will ever start.
 *
 * The body is `post-loop-limit-notice.ts`'s now, so what is held here is the
 * WIRING: the step runs that script, and the script is handed the identity of the
 * promise. What the comment says — the tag and both ids, the reason, the line
 * naming who would have run — is held where it is written, in
 * `src/entrypoints/machinery/post-loop-limit-notice.test.ts`, against the same
 * `ENDED_TAG` the thread reads.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

type Step = { id?: string; name?: string; if?: string; run?: string };
type WorkflowDocument = { jobs?: Record<string, { steps?: Step[] }> };

describe("the loop-limit notice ends the turn (#194)", () => {
  const workflow = Bun.YAML.parse(
    readFileSync("dist/.github/workflows/atomaton-runner.yml", "utf8"),
  ) as WorkflowDocument;

  const steps = Object.values(workflow.jobs ?? {}).flatMap((job) => job.steps ?? []);
  const notice = steps.find((s) => s.name === "Comment on loop limit reached");

  test("the notice step exists and posts the refused ending", () => {
    expect(notice, "the chain-over path must keep its notice").toBeDefined();
    expect(notice?.run ?? "", "the notice is a verified write, not inline bash").toContain(
      "post-loop-limit-notice.ts",
    );
    // The identity is runtime: the ask the successor was to claim is this run's result
    // comment, and this run is the one withdrawing the promise.
    expect(notice?.run ?? "").toContain("ASK_COMMENT");
    expect(notice?.run ?? "").toContain("RUN_ID");
    // The fire condition: the limit refused a NAMED hand-off. The ending carries the
    // name, and this step may only speak when there is a name to withdraw.
    expect(notice?.if ?? "").toContain("chain_over_to");
  });

  test("the validation dispatch carries the chain identity too", () => {
    const validate = Bun.YAML.parse(
      readFileSync("dist/.github/workflows/atomaton-validate-pr.yml", "utf8"),
    ) as WorkflowDocument;
    const vsteps = Object.values(validate.jobs ?? {}).flatMap((job) => job.steps ?? []);
    const dispatch = vsteps.find((s) => (s.run ?? "").includes("dispatch-agent"));
    expect(dispatch, "validation's dispatch step must exist").toBeDefined();
    expect(dispatch?.run ?? "").toContain("run-id");
  });
});
