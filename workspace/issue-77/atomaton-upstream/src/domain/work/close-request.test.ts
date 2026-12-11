import { describe, expect, test } from "bun:test";
import {
  ALREADY_CLOSED_LINE,
  CLOSE_REQUEST_LINE,
  conclusionComment,
  type CloseAsk,
} from "./close-request.ts";
import type { TargetState } from "./closed-target.ts";

const OPEN: TargetState = { known: true, kind: "issue", state: "open" };
const CLOSED: TargetState = { known: true, kind: "issue", state: "done" };
const DROPPED: TargetState = { known: true, kind: "issue", state: "abandoned" };
const UNREADABLE: TargetState = { known: false, why: "HTTP 502: Bad Gateway" };

describe("conclusionComment", () => {
  test("asks in the first line, above what the agent had to say", () => {
    const { comment, ask } = conclusionComment({
      notify: "alice",
      body: "Atomaton: work complete.\n\nMerged.",
      state: OPEN,
    });
    const [first] = comment.split("\n");
    expect(first).toBe(`@alice ${CLOSE_REQUEST_LINE}`);
    // The report follows it rather than burying it.
    expect(comment.indexOf(CLOSE_REQUEST_LINE)).toBeLessThan(comment.indexOf("Merged."));
    expect(ask).toBe<CloseAsk>("asked");
  });

  test("still posts the request when nobody could be resolved to mention", () => {
    const { comment } = conclusionComment({ notify: "", body: "Atomaton: work complete.", state: OPEN });
    expect(comment.startsWith(CLOSE_REQUEST_LINE)).toBe(true);
    expect(comment).not.toContain("@");
  });

  test("is the request alone when the caller has nothing to add", () => {
    expect(conclusionComment({ notify: "bob", state: OPEN }).comment).toBe(`@bob ${CLOSE_REQUEST_LINE}`);
    expect(conclusionComment({ notify: "bob", body: "   ", state: OPEN }).comment).toBe(
      `@bob ${CLOSE_REQUEST_LINE}`,
    );
  });

  test("does not say the tool refused anything", () => {
    const { comment } = conclusionComment({ notify: "alice", body: "done", state: OPEN });
    for (const word of ["refus", "cannot", "could not", "failed", "not be closed"]) {
      expect(comment.toLowerCase()).not.toContain(word);
    }
  });

  /**
   * #1054: the request was written without reading the state, so an issue a person
   * had already closed by hand was asked to be closed. Both ways of being closed
   * answer the same here — a `done` issue and a dropped one are both waiting on
   * nobody.
   */
  for (const [what, state] of [["closed as done", CLOSED], ["dropped", DROPPED]] as const) {
    test(`an issue already ${what} is not asked to be closed`, () => {
      const { comment, ask } = conclusionComment({ notify: "alice", body: "Shipped it.", state });
      expect(comment).not.toContain(CLOSE_REQUEST_LINE);
      expect(comment).not.toContain("please close it yourself");
      expect(comment).toContain(ALREADY_CLOSED_LINE);
      // The confirmation comes first, exactly where the request would have been, and
      // the report is still posted: it is the run's conclusion either way.
      expect(comment.indexOf(ALREADY_CLOSED_LINE)).toBeLessThan(comment.indexOf("Shipped it."));
      expect(ask).toBe<CloseAsk>("already-closed");
    });
  }

  /**
   * The middle answer, and the one that must not be silence. A request written over a
   * state nobody read is the defect; a comment that says nothing about closing is
   * indistinguishable from one that was never posted.
   */
  test("an unread state is said out loud, with what came back, and nothing is asked", () => {
    const { comment, ask } = conclusionComment({ notify: "alice", body: "Shipped it.", state: UNREADABLE });
    expect(comment).not.toContain(CLOSE_REQUEST_LINE);
    expect(comment).toContain("Whether this issue is still open could not be read");
    expect(comment).toContain("HTTP 502: Bad Gateway");
    expect(comment).toContain("Shipped it.");
    expect(ask).toBe<CloseAsk>("state-unreadable");
  });
});
