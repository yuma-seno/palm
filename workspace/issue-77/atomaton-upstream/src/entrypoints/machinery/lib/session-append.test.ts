import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendSessionMessage } from "./session-append.ts";
import { removeTemp } from "../testing/harness.ts";

/**
 * The six `inject_*` scripts all end here, and each of them is the run telling the model
 * something before its next turn. What matters is not that the function returned but
 * that the file the next step reads holds the message — the read-back is the claim.
 */
describe("appendSessionMessage", () => {
  test("the message is appended, and the file reads back holding it", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-append-"));
    try {
      const path = join(dir, "session.json");
      writeFileSync(path, JSON.stringify({ messages: [{ role: "user", content: "what came before" }] }));

      appendSessionMessage("inject-example", path, () => ({ content: "what this step says", done: "appended" }));

      const written = JSON.parse(readFileSync(path, "utf8")) as { messages: { role: string; content: string }[] };
      expect(written.messages.map((message) => message.content)).toEqual(["what came before", "what this step says"]);
      expect(written.messages[1]?.role).toBe("user");
    } finally {
      removeTemp(dir);
    }
  });

  test("a script with nothing to say leaves the file exactly as it was", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-append-"));
    try {
      const path = join(dir, "session.json");
      const original = JSON.stringify({ messages: [{ role: "user", content: "unchanged" }] });
      writeFileSync(path, original);

      appendSessionMessage("inject-example", path, () => undefined);

      expect(readFileSync(path, "utf8")).toBe(original);
    } finally {
      removeTemp(dir);
    }
  });

  test("a session that was never written is a no-op, and is not created", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-append-"));
    try {
      const path = join(dir, "session.json");

      appendSessionMessage("inject-example", path, () => ({ content: "never written", done: "appended" }));

      // A run that failed before its first turn has no model to tell, and creating a
      // session here would be inventing one.
      expect(existsSync(path)).toBe(false);
    } finally {
      removeTemp(dir);
    }
  });
});
