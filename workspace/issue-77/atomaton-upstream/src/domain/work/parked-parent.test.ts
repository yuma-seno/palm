import { describe, expect, test } from "bun:test";
import { parkedParentLine, type ParentWait } from "./parked-parent.ts";

/**
 * The one sentence a child's death notice adds when its parent is parked on the work
 * under it. The notice itself is reported on the child's thread, so without this a
 * person reads "nothing else will run" beside a parent whose thread still says an agent
 * holds the turn — and never learns the two are the same event.
 */
describe("parkedParentLine", () => {
  const waiting: ParentWait = { parent: 42, open: true, parked: true };

  test("a parent that is open and parked is named, so the death reads as one node's", () => {
    const line = parkedParentLine(waiting);
    expect(line).toContain("#42");
    expect(line).toContain("parked");
    // What the person does next, in the terms the park is collected by.
    expect(line).toContain("close the issue");
    expect(line).toContain("when its last child closes");
    // What was READ, and nothing about what is or is not running: a sibling's run, or
    // the parent's own re-invoked run, is not part of this read.
    expect(line).not.toMatch(/nothing is running/i);
  });

  test("a root issue has no parent to name", () => {
    expect(parkedParentLine({ ...waiting, parent: 0 })).toBeUndefined();
  });

  test("a parent that closed has nothing left to resume", () => {
    expect(parkedParentLine({ ...waiting, open: false })).toBeUndefined();
  });

  test("a parent whose newest event is not a park is not described as one", () => {
    expect(parkedParentLine({ ...waiting, parked: false })).toBeUndefined();
  });

  test("a parent nobody could read says nothing rather than guessing", () => {
    expect(parkedParentLine(undefined)).toBeUndefined();
  });
});
