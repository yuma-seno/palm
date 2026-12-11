import { describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { findAgentSession } from "./restore-agent-session.ts";
import { nextArchiveSessionPath, sessionTargetPath, type StoredSession } from "./lib/atomaton-data.ts";
import { removeTemp, runWithFakeGh, scriptPath } from "./testing/harness.ts";

/**
 * A `git` that answers the way a store does, driven by env vars so one fixture puts the
 * script in each state a real remote can be in.
 *
 * The distinction this file is about lives between three git calls — the branch exists
 * (`ls-remote` exits 0) and the fetch is what fails — and no local repository can be put
 * in that state on purpose. `FAKE_GIT_FETCH` is how a transient failure is simulated,
 * and `FAKE_GIT_LS_REMOTE=2` is git's own "no such branch".
 */
function writeFakeGit(dir: string): string {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    join(bin, "git"),
    [
      "#!/bin/sh",
      'case "$1" in',
      '  ls-remote) exit "${FAKE_GIT_LS_REMOTE:-0}" ;;',
      '  fetch) if [ "${FAKE_GIT_FETCH:-0}" != 0 ]; then',
      "           echo \"fatal: unable to access 'https://example.invalid/': Could not resolve host\" >&2",
      '           exit "$FAKE_GIT_FETCH"',
      "         fi; exit 0 ;;",
      '  show) printf %s "${FAKE_GIT_SHOW:-}" ; exit 0 ;;',
      "  *) exit 0 ;;",
      "esac",
    ].join("\n"),
  );
  chmodSync(join(bin, "git"), 0o755);
  return bin;
}

describe("restore-agent-session.ts", () => {
  test("uses context directories and allocates per-agent archive sequence numbers", () => {
    expect(sessionTargetPath("issue", 42, "engineer")).toBe("sessions/issue-42/engineer.json");
    expect(nextArchiveSessionPath("issue", 42, "engineer", [])).toBe("sessions/issue-42/archive/engineer-1.json");
    expect(nextArchiveSessionPath("issue", 42, "engineer", ["engineer-1.json", "reviewer-9.json", "engineer-3.json"]))
      .toBe("sessions/issue-42/archive/engineer-4.json");
  });

  test("restores only the canonical context-scoped session", () => {
    const sessions = new Map<string, StoredSession>();
    const load = (target: string) => sessions.get(target) ?? { kind: "absent" as const };

    expect(findAgentSession("issue", 5, "reviewer", load)).toEqual({
      target: "sessions/issue-5/reviewer.json",
      kind: "absent",
    });

    sessions.set("sessions/issue-5/reviewer.json", { kind: "found", content: "hierarchical-issue" });
    expect(findAgentSession("issue", 5, "reviewer", load)).toEqual({
      target: "sessions/issue-5/reviewer.json",
      kind: "found",
      content: "hierarchical-issue",
    });
  });

  test("keeps a store that could not be read apart from a store with no session in it", () => {
    const cases = [
      { kind: "absent" as const },
      { kind: "failed" as const, why: "could not fetch atomaton-data: 502" },
    ];
    for (const stored of cases) {
      expect(findAgentSession("pr", 9, "reviewer", () => stored)).toEqual({
        target: "sessions/pr-9/reviewer.json",
        ...stored,
      });
    }
  });

  test("a failed read stops the step and leaves the session it could not read alone", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-restore-"));
    try {
      const bin = writeFakeGit(dir);
      const out = join(dir, "session.json");
      const previous = '{"messages":[{"role":"user","content":"history that must survive"}]}';
      writeFileSync(out, previous);

      const r = runWithFakeGh(
        scriptPath("restore-agent-session.ts"),
        ["--type", "issue", "--number", "42", "--agent", "engineer", "--out", out],
        {
          env: {
            PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`,
            FAKE_GIT_FETCH: "1",
          },
        },
      );

      expect(r.status, `restore-agent-session.ts exited ${r.status}:\n${r.stderr}`).not.toBe(0);
      expect(r.stderr).toContain("sessions/issue-42/engineer.json");
      expect(r.stderr).toContain("Could not resolve host");
      // The whole point: a run that cannot read the store must not be handed a session
      // to overwrite it with.
      expect(readFileSync(out, "utf8")).toBe(previous);
    } finally {
      removeTemp(dir);
    }
  });

  test("a repository with no session branch yet starts fresh rather than failing", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-restore-"));
    try {
      const bin = writeFakeGit(dir);
      const out = join(dir, "session.json");

      const r = runWithFakeGh(
        scriptPath("restore-agent-session.ts"),
        ["--type", "issue", "--number", "42", "--agent", "engineer", "--out", out],
        {
          // 2 is git's own answer for `ls-remote --exit-code` finding no matching ref.
          env: { PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`, FAKE_GIT_LS_REMOTE: "2" },
        },
      );

      expect(r.status, `restore-agent-session.ts exited ${r.status}:\n${r.stderr}`).toBe(0);
      expect(r.stderr).toContain("starting fresh");
      expect(existsSync(out)).toBe(false);
    } finally {
      removeTemp(dir);
    }
  });

  test("a stored session is written out and read back", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-restore-"));
    try {
      const bin = writeFakeGit(dir);
      const out = join(dir, "session.json");
      const stored = '{"messages":[{"role":"user","content":"yesterday"}]}';

      const r = runWithFakeGh(
        scriptPath("restore-agent-session.ts"),
        ["--type", "issue", "--number", "42", "--agent", "engineer", "--out", out],
        {
          env: {
            PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`,
            FAKE_GIT_SHOW: stored,
          },
        },
      );

      expect(r.status, `restore-agent-session.ts exited ${r.status}:\n${r.stderr}`).toBe(0);
      expect(readFileSync(out, "utf8")).toBe(stored);
      expect(r.stderr).toContain("Restored session");
    } finally {
      removeTemp(dir);
    }
  });

  test("recovery refuses to archive over a read it could not make", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-restore-"));
    try {
      const bin = writeFakeGit(dir);

      const r = runWithFakeGh(
        scriptPath("restore-agent-session.ts"),
        ["--type", "issue", "--number", "42", "--agent", "engineer", "--out", join(dir, "session.json"), "--session-mode", "recover"],
        {
          env: { PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`, FAKE_GIT_FETCH: "1" },
        },
      );

      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain("could not read the stored session");
    } finally {
      removeTemp(dir);
    }
  });
});
