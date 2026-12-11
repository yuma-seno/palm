import { describe, expect, test } from "bun:test";
import { blockedCloseMessage, forceCloseComment } from "./close-readiness.ts";

/**
 * #1156: the branch gate's two words — the refusal the agent reads and the
 * warning the person reads — pinned in pieces, because both have to survive a
 * reword and each names a different reader.
 */
describe("close-readiness", () => {
  describe("blockedCloseMessage", () => {
    test("names the issue, the branch and the destination", () => {
      const message = blockedCloseMessage(1069, ["atomaton/issue-1069"], "atomaton/issue-1057");
      expect(message).toContain("#1069");
      expect(message).toContain("`atomaton/issue-1069`");
      expect(message).toContain("`atomaton/issue-1057`");
      expect(message).toContain("not been delivered");
    });

    test("tells the agent what to do instead, and that force is not a close", () => {
      const message = blockedCloseMessage(1069, ["atomaton/issue-1069"], "main");
      expect(message).toContain("create_pr");
      expect(message).toContain("force: true");
      expect(message).toContain("warns a person on the issue and asks them to decide");
    });

    test("several undelivered branches are named together", () => {
      const message = blockedCloseMessage(1069, ["atomaton/issue-1069", "atomaton/issue-1069-2"], "main");
      expect(message).toContain("`atomaton/issue-1069`, `atomaton/issue-1069-2`");
      expect(message).toContain("branches");
      expect(message).toContain("hold");
    });
  });

  describe("forceCloseComment", () => {
    const body = "Atomaton: the agent on this issue considers its work complete.\n\nIt landed.";

    test("leads with the mention and the fact, and keeps the conclusion underneath", () => {
      const comment = forceCloseComment({
        notify: "yuma-seno",
        issue: 1069,
        branches: ["atomaton/issue-1069"],
        destination: "main",
        body,
      });
      expect(comment.startsWith("@yuma-seno")).toBe(true);
      expect(comment).toContain("not closed");
      expect(comment).toContain("`atomaton/issue-1069`");
      expect(comment).toContain("`main`");
      // The person judging whether to close over the branch reads the agent's
      // conclusion too.
      expect(comment).toContain("It landed.");
      // The ask comes before the report, because it is the sentence the reader
      // acts on.
      expect(comment.indexOf("Close the issue yourself")).toBeLessThan(comment.indexOf("It landed."));
    });

    test("says that force did not close, and what closes", () => {
      const comment = forceCloseComment({
        notify: "",
        issue: 1069,
        branches: ["atomaton/issue-1069"],
        destination: "main",
        body,
      });
      expect(comment).not.toContain("@");
      expect(comment).toContain("still not a close");
      expect(comment).toContain("Close the issue yourself");
    });
  });
});
