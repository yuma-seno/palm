/**
 * handoff-validation.test.ts — the decision a handoff makes about a pull request's
 * head commit (#632).
 *
 * The rule this pins: a pull request handed to a person must be one they can merge,
 * so a required context that is missing from the head commit (or present and not
 * passing — a held `action_required` run is the shape #632 hit) starts a validation,
 * and everything else starts nothing.
 *
 * The dispatch half is pinned through `manage-turn-labels.test.ts`, which is the
 * script every handoff runs; this file is the decision it makes and the one promise
 * the dispatched validation relies on.
 */
import { describe, expect, test } from "bun:test";
import type { BranchRules } from "../../../adapters/github/branch-rules.ts";
import { MIRROR_EXTERNAL_ID } from "../../../domain/delivery/standing-verdict.ts";
import { decideValidationOutcome } from "../../../domain/work/pr-validation.ts";
import { addressed } from "../../../domain/work/testing/addressee.ts";
import { handoffValidationNeeded, type HandoffSignals } from "./handoff-validation.ts";

const CHECK = "atomaton-check";

function required(contexts: string[] = [CHECK]): BranchRules {
  return { known: true, enforceable: true, contexts, pullRequestRequired: true };
}

function signals(overrides: Partial<HandoffSignals> = {}): HandoffSignals {
  return {
    kind: "pr",
    state: "OPEN",
    isDraft: false,
    // What #632's pull request reported: the merge is blocked on a required context.
    mergeStateStatus: "BLOCKED",
    required: required(),
    checks: [],
    ...overrides,
  };
}

/**
 * A check run of one of the two kinds on this commit.
 *
 * The default is a MIRROR — the run `validate-pull-request.ts` writes through the
 * Checks API, which carries the marker `MIRROR_EXTERNAL_ID` in `external_id`. A
 * workflow's own run is `jobRun`, whose `external_id` is the job's UUID.
 *
 * Both are runs of the required context's name, and which of them speaks is
 * `domain/delivery/standing-verdict.ts`'s rule: the mirrors when the commit has any, and
 * otherwise the name's own runs — so a green job run with no mirror anywhere satisfies the
 * context too. What the marker decides is which run the writer moves.
 */
const run = (name: string, status: string, conclusion: string | null, externalId = MIRROR_EXTERNAL_ID) => ({
  name,
  status,
  conclusion,
  external_id: externalId,
});
const jobRun = (name: string, status: string, conclusion: string | null) =>
  run(name, status, conclusion, "b6b1f2d4-0000-4000-8000-000000000000");

describe("handoffValidationNeeded", () => {
  test("a required context with no run on the head starts a validation (#632)", () => {
    const decision = handoffValidationNeeded(signals());
    expect(decision.dispatch).toBe(true);
    expect(decision.why).toContain(CHECK);
  });

  // The held run is the shape #632 actually had: `atomaton-check` was on the commit,
  // held at `action_required`, and a completed-but-not-passing check is not a satisfied
  // context. It is not the mirror, and a person cannot merge past it.
  test("a required context held at action_required starts a validation", () => {
    const decision = handoffValidationNeeded(signals({ checks: [jobRun(CHECK, "completed", "action_required")] }));
    expect(decision.dispatch).toBe(true);
  });

  // A required context this repository does not write has no mirror for a validation to
  // write. Its own run is the whole answer then, and dispatching would start a run that
  // changes nothing about the commit (#828's branch A).
  test("a required context this repository never mirrored is answered by its own run", () => {
    expect(handoffValidationNeeded(signals({ checks: [jobRun(CHECK, "completed", "success")] })).dispatch).toBe(false);
  });

  // A run of the name that has not concluded is not passing either, so a context with no
  // mirror and a run in flight still dispatches. That is the direction that cannot leave
  // a person with a commit nothing will fix: a validation writes the mirror a ruleset
  // reads, and a green job run does not (#828's branch B).
  test("the same context still running dispatches", () => {
    expect(handoffValidationNeeded(signals({ checks: [jobRun(CHECK, "in_progress", null)] })).dispatch).toBe(true);
  });

  // #807, as the handoff met it. A re-run of the CI job concluded success at 12:08:33
  // on the same head as a failing mirror from 11:43:38, and a read that took the newest
  // run of the name answered "satisfied" and dispatched nothing. The merge was then
  // refused over the mirror the ruleset actually reads, with nothing left running that
  // would have rewritten it.
  test("a stale failing mirror is not overridden by a green re-run of the job", () => {
    const decision = handoffValidationNeeded(
      signals({ checks: [jobRun(CHECK, "completed", "success"), run(CHECK, "completed", "failure")] }),
    );
    expect(decision.dispatch).toBe(true);
    expect(decision.why).toContain(CHECK);
  });

  // The marker is the WRITER's identification, and the ruleset asks a different question:
  // the shipped ruleset requires the context's name and binds it to no app
  // (`domain/delivery/main-ruleset.ts`), so a green run of the name satisfies it whoever
  // wrote it. What the marker decides is which run this repository moves — not whether a
  // person could merge — so a green unmarked run stops the dispatch here, exactly as it
  // stops the refusal in `merge-readiness.ts`.
  test("a passing run that is not this repository's mirror still satisfies the context", () => {
    for (const externalId of ["", "another-app", "atomaton-mirror "]) {
      const decision = handoffValidationNeeded(
        signals({ checks: [{ name: CHECK, status: "completed", conclusion: "success", external_id: externalId }] }),
      );
      expect(decision.dispatch, JSON.stringify(externalId)).toBe(false);
    }
    // No `external_id` at all is the same run as an empty one.
    const absent = handoffValidationNeeded(
      signals({ checks: [{ name: CHECK, status: "completed", conclusion: "success" }] }),
    );
    expect(absent.dispatch).toBe(false);
  });

  // Both are mirrors of the name — an old validation wrote one, a newer wrote another —
  // and only one of them is green. Which one a ruleset reads is not visible from here,
  // so neither is "the" answer.
  test("one stale failing mirror among passing ones still starts a validation", () => {
    const decision = handoffValidationNeeded(
      signals({ checks: [run(CHECK, "completed", "success"), run(CHECK, "completed", "failure", MIRROR_EXTERNAL_ID)] }),
    );
    expect(decision.dispatch).toBe(true);
  });

  test("every required context passing starts nothing", () => {
    for (const conclusion of ["success", "neutral", "skipped"]) {
      const decision = handoffValidationNeeded(signals({ checks: [run(CHECK, "completed", conclusion)] }));
      expect(decision.dispatch, conclusion).toBe(false);
    }
  });

  test("a check run of another name does not stand in for a required context", () => {
    expect(handoffValidationNeeded(signals({ checks: [run("some-other-check", "completed", "success")] })).dispatch).toBe(
      true,
    );
  });

  test("an issue is never looked at: nothing merges it", () => {
    expect(handoffValidationNeeded(signals({ kind: "issue" })).dispatch).toBe(false);
  });

  test("a closed pull request is not validated", () => {
    expect(handoffValidationNeeded(signals({ state: "CLOSED" })).dispatch).toBe(false);
    expect(handoffValidationNeeded(signals({ state: "MERGED" })).dispatch).toBe(false);
  });

  test("a draft is not validated", () => {
    expect(handoffValidationNeeded(signals({ isDraft: true })).dispatch).toBe(false);
  });

  // `merge-readiness.ts`'s `CI_WOULD_BE_WASTED`: the commit changes before the person
  // merges it, so a check written now would be written on the wrong commit.
  test("a head commit that is about to change is not validated", () => {
    for (const mergeStateStatus of ["DIRTY", "BEHIND", "DRAFT", "UNKNOWN", "HAS_HOOKS", ""]) {
      const decision = handoffValidationNeeded(signals({ mergeStateStatus }));
      expect(decision.dispatch, mergeStateStatus || "(none)").toBe(false);
    }
  });

  // The other side of the same coin: these are the verdicts in which the commit is
  // final, and the repair is worth making.
  test("the verdicts in which the commit is final are the ones validated", () => {
    for (const mergeStateStatus of ["CLEAN", "UNSTABLE", "BLOCKED"]) {
      expect(handoffValidationNeeded(signals({ mergeStateStatus })).dispatch, mergeStateStatus).toBe(true);
    }
  });

  test("required contexts that cannot be read start nothing", () => {
    const decision = handoffValidationNeeded(
      signals({ required: { known: false, why: "the rules could not be read" } }),
    );
    expect(decision.dispatch).toBe(false);
    expect(decision.why).toContain("could not be read");
  });

  test("a repository that cannot require checks starts nothing", () => {
    const decision = handoffValidationNeeded(
      signals({
        required: { known: true, enforceable: false, contexts: [], pullRequestRequired: false, why: "a free account" },
      }),
    );
    expect(decision.dispatch).toBe(false);
  });

  test("a base branch that requires no status checks starts nothing", () => {
    expect(handoffValidationNeeded(signals({ required: required([]) })).dispatch).toBe(false);
  });

  test("every required context is asked for, not only the first", () => {
    const decision = handoffValidationNeeded(
      signals({
        required: required([CHECK, "lint"]),
        checks: [run(CHECK, "completed", "success")],
      }),
    );
    expect(decision.dispatch).toBe(true);
    expect(decision.why).toContain("lint");
    expect(decision.why).not.toContain(CHECK);
  });
});

/**
 * The promise the dispatch is made on: the validation this starts writes a check and
 * wakes nobody. The turn is with a person, so the verdict lands on a `with-person`
 * hold -- and that hold dispatches no agent, whatever the verdict is.
 */
describe("the validation started at a handoff", () => {
  test("dispatches nobody: the verdict lands with the person holding the turn", () => {
    for (const conclusion of ["success", "failure"]) {
      const outcome = decideValidationOutcome({
        conclusion,
        reviewerRequest: { agent: addressed("reviewer"), claim: { kind: "comment", id: 1 } },
        engineerAgent: addressed("engineer"),
        hold: { kind: "with-person" },
      });
      expect(outcome.next, conclusion).toBeUndefined();
    }
  });
});
