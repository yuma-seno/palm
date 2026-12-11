import { describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { SESSION_UNSAVED_TAG } from "../../adapters/github/tags.ts";
import { unsavedSessionNotice } from "./save-agent-session.ts";
import { removeTemp, runWithFakeGh, scriptPath } from "./testing/harness.ts";

/**
 * A `git` whose save fails, so the notice is what the run has left to show for it.
 *
 * A real remote cannot be made to fail one push and then answer again on purpose, and
 * the retrying save would pay a minute of backoff to get there. The failure that
 * matters to this file is "the save did not land", which is the first thing
 * `saveSession` does after reading the branch.
 */
function writeFailingGit(dir: string): string {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    join(bin, "git"),
    [
      "#!/bin/sh",
      'case "$1" in',
      "  ls-remote) exit 0 ;;",
      '  fetch) echo "fatal: unable to access \'https://example.invalid/\': Could not resolve host" >&2; exit 1 ;;',
      "  *) exit 0 ;;",
      "esac",
    ].join("\n"),
  );
  chmodSync(join(bin, "git"), 0o755);
  return bin;
}

/** A `git` that answers everything successfully, leaving the filesystem to fail. */
function writeQuietGit(dir: string): string {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "git"), "#!/bin/sh\nexit 0\n");
  chmodSync(join(bin, "git"), 0o755);
  return bin;
}

const SESSION = '{"messages":[{"role":"user","content":"what this run was doing"}]}';

describe("save-agent-session.ts", () => {
  test("a save that did not land is written on the node's thread, and the step stays green", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-save-"));
    try {
      const bin = writeFailingGit(dir);
      const session = join(dir, "session.json");
      writeFileSync(session, SESSION);
      const posted = SESSION_UNSAVED_TAG.write("unsaved");

      const r = runWithFakeGh(
        scriptPath("save-agent-session.ts"),
        ["--session", session, "--type", "issue", "--number", "42", "--agent", "engineer"],
        {
          env: {
            PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`,
            GITHUB_REPOSITORY: "owner/repo",
            GITHUB_RUN_ID: "48125339420",
          },
          rules: [
            { match: ["issues/comments/4321"], stdout: posted },
            { match: ["--method", "POST"], stdout: "4321" },
          ],
        },
      );

      expect(r.status, `save-agent-session.ts exited ${r.status}:\n${r.stderr}`).toBe(0);
      const post = r.ghCalls.find((call) => call.includes("--method") && call.includes("POST"));
      expect(post, "the thread was told the session is not stored").toBeDefined();
      const body = post!.find((arg) => arg.startsWith("body=")) ?? "";
      expect(body).toContain("sessions/issue-42/engineer.json");
      expect(body).toContain("Could not resolve host");
      expect(
        r.ghCalls.some((call) => call.some((arg) => arg.includes("issues/comments/4321"))),
        "the notice has to be read back, not just posted",
      ).toBe(true);
      expect(r.stdout).toContain("::warning::");
    } finally {
      removeTemp(dir);
    }
  });

  /**
   * The failure a disk raises rather than returns. `saveSession` creates its worktree
   * directory and writes the session through `node:fs`, and either can throw; before
   * this, the step died on the stack trace with no notice, which is the same silent
   * loss by a shorter route. `TMPDIR` names a directory that cannot be created, so the
   * raise happens inside `mkdtempSync` before any git runs — the shape a full or
   * read-only runner disk has.
   */
  test("a save that raises still writes the notice instead of dying on the stack trace", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-save-"));
    try {
      const bin = writeQuietGit(dir);
      const session = join(dir, "session.json");
      writeFileSync(session, SESSION);
      const posted = SESSION_UNSAVED_TAG.write("unsaved");

      const r = runWithFakeGh(
        scriptPath("save-agent-session.ts"),
        ["--session", session, "--type", "issue", "--number", "42", "--agent", "engineer"],
        {
          env: {
            PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`,
            GITHUB_REPOSITORY: "owner/repo",
            TMPDIR: join(dir, "no-such-directory"),
          },
          rules: [
            { match: ["issues/comments/4321"], stdout: posted },
            { match: ["--method", "POST"], stdout: "4321" },
          ],
        },
      );

      expect(r.status, `save-agent-session.ts exited ${r.status}:\n${r.stderr}`).toBe(0);
      const post = r.ghCalls.find((call) => call.includes("--method") && call.includes("POST"));
      expect(post, "the thread was told the session is not stored").toBeDefined();
      const body = post!.find((arg) => arg.startsWith("body=")) ?? "";
      expect(body).toContain("sessions/issue-42/engineer.json");
      expect(body).toContain("ENOENT");
      expect(
        r.ghCalls.some((call) => call.some((arg) => arg.includes("issues/comments/4321"))),
        "the notice has to be read back, not just posted",
      ).toBe(true);
    } finally {
      removeTemp(dir);
    }
  });

  test("a notice that could not be posted turns the step red", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-save-"));
    try {
      const bin = writeFailingGit(dir);
      const session = join(dir, "session.json");
      writeFileSync(session, SESSION);

      const r = runWithFakeGh(
        scriptPath("save-agent-session.ts"),
        ["--session", session, "--type", "issue", "--number", "42", "--agent", "engineer"],
        {
          env: {
            PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`,
            GITHUB_REPOSITORY: "owner/repo",
          },
          rules: [{ match: ["--method", "POST"], stdout: "gh: Service Unavailable (HTTP 503)", code: 1 }],
        },
      );

      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain("could not post the notice");
    } finally {
      removeTemp(dir);
    }
  });

  test("a notice that never reads back turns the step red", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-save-"));
    try {
      const bin = writeFailingGit(dir);
      const session = join(dir, "session.json");
      writeFileSync(session, SESSION);

      const r = runWithFakeGh(
        scriptPath("save-agent-session.ts"),
        ["--session", session, "--type", "issue", "--number", "42", "--agent", "engineer"],
        {
          env: {
            PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`,
            GITHUB_REPOSITORY: "owner/repo",
          },
          rules: [
            // Posted, but the read comes back as something that is not our notice.
            { match: ["issues/comments/4321"], stdout: "a different comment" },
            { match: ["--method", "POST"], stdout: "4321" },
          ],
        },
      );

      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain("never read back");
    } finally {
      removeTemp(dir);
    }
  });

  test("a run with no session to save says nothing on the thread", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-save-"));
    try {
      const r = runWithFakeGh(
        scriptPath("save-agent-session.ts"),
        ["--session", join(dir, "missing.json"), "--type", "issue", "--number", "42", "--agent", "engineer"],
        { env: { GITHUB_REPOSITORY: "owner/repo" } },
      );

      expect(r.status).toBe(0);
      expect(r.ghCalls).toEqual([]);
      expect(r.stderr).toContain("No session.json found");
    } finally {
      removeTemp(dir);
    }
  });

  test("the notice names what was to be saved and what failed", () => {
    const body = unsavedSessionNotice({
      target: "sessions/pr-9/reviewer.json",
      why: "could not push to atomaton-data: connection reset",
      runId: "123",
    });

    expect(SESSION_UNSAVED_TAG.hasProse(body)).toBe(true);
    expect(body).toContain("atomaton-data:sessions/pr-9/reviewer.json");
    expect(body).toContain("could not push to atomaton-data: connection reset");
  });
});
