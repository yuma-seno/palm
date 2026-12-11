import { describe, expect, test } from "bun:test";
import { MIRROR_EXTERNAL_ID, isMirrorCheckRun } from "../../domain/delivery/standing-verdict.ts";
import { mirrorCheckRunBody } from "./mirror-checks.ts";

/**
 * The body that creates a mirror, pinned against the read that later has to find it.
 *
 * Which run the read accepts is `standing-verdict.test.ts`'s; what this file holds is the
 * write, and the one property that matters is that a creation cannot be assembled without
 * the marker — an empty `external_id` is also what a check run posted by any other app
 * carries (#836).
 */
describe("the body that creates a mirror", () => {
  test("carries the marker, whatever the caller passes", () => {
    expect(mirrorCheckRunBody("atomaton-check", "abc1234", "completed", "success")).toEqual({
      name: "atomaton-check",
      head_sha: "abc1234",
      status: "completed",
      conclusion: "success",
      external_id: MIRROR_EXTERNAL_ID,
    });
  });

  // The point of the builder: a creation body is not assembled field by field at the
  // call site, so no verdict can be written without the marker a later read needs.
  test("is a mirror to the read above", () => {
    const body = mirrorCheckRunBody("atomaton-check", "abc1234", "completed", "failure");
    expect(isMirrorCheckRun(body)).toBe(true);
  });
});
