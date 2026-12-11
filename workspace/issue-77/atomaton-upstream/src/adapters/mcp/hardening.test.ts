/**
 * hardening.test.ts — what the serve boundary is told, and what it does with it.
 *
 * The property under test is the one the entries used to be trusted for: a process
 * that serves a credential has hardened itself, or its calls are refused with a
 * reason an agent can act on. The refusal text matters as much as the refusal — a
 * call refused without naming `tools/lib/harden.ts` is a run that cannot be fixed.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { hardeningRefusal, hardeningState, noteHardened, refuseHardening, resetHardening } from "./hardening.ts";

/**
 * The state is process-global by design (see hardening.ts, "Why module state is the
 * right place for it"), so this file also runs inside a process where another test
 * file imported a server entry — `tests/contract/attachments-*.test.ts` imports
 * `mcp/attachments.ts`, whose module top level hardens. `beforeEach` clears what
 * arrived before this file's first test; `afterEach` leaves nothing behind for the
 * file after this one. Neither is a workaround: the property under test is "what the
 * note says in a process that has not run the hardening", and that is only observable
 * from a state this file established itself.
 */
beforeEach(() => resetHardening());
afterEach(() => resetHardening());

describe("the note hardenCredentialHolder leaves", () => {
  test("a process that never ran it is refused, and told what to call", () => {
    expect(hardeningState()).toEqual({ kind: "not-run" });
    const refusal = hardeningRefusal();
    // The file to call is named, so the next reader can find the call, and so is
    // when to call it and that a call is not answered meanwhile.
    expect(refusal, "no reason at all").toBeDefined();
    expect(refusal!).toContain("tools/lib/harden.ts");
    expect(refusal!).toContain("at startup");
    expect(refusal!).toContain("No tool call is answered");
  });

  test("a process that ran it may answer", () => {
    noteHardened();
    expect(hardeningState()).toEqual({ kind: "ran" });
    expect(hardeningRefusal()).toBeUndefined();
  });

  /**
   * The PATH branch of the hardening runs after the transport is up, so the record
   * can turn into a refusal at any point in the run. What the agent gets is the
   * reason the branch wrote, not a generic one.
   */
  test("a refusal carries the reason, so the call says why", () => {
    noteHardened();
    refuseHardening("every PATH entry looked world-writable");
    const refusal = hardeningRefusal();
    expect(refusal).toContain("every PATH entry looked world-writable");
    expect(refusal).toContain("No tool call is answered");
  });
});
