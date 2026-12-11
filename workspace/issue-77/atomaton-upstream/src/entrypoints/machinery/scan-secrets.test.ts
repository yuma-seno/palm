import { describe, expect, test } from "bun:test";
import type { RunResult } from "../../adapters/github/gh.ts";
import { baseBranch, branchRange, scanSecrets, type BaseRead, type ScanDeps } from "./scan-secrets.ts";

/**
 * The scan, replayed one path at a time.
 *
 * This check is the template's only default, so what it answers when it did not look
 * is a merge decision: green is read as "this branch was looked at and was clean".
 * Each way of not looking is a case here, and each one has to end in a non-zero exit
 * carrying its own cause — an empty log would be the same silence whichever of them
 * happened.
 *
 * The fakes are the tools the script reaches (`git`, `gh`, and the commands whose exit
 * code decides whether gitleaks arrived), not a rearrangement of its steps: every
 * test states the answers it wants and reads the lines the check would have printed.
 */

/** One answer a fake tool gives when every `match` string appears in its arguments. */
interface Answer {
  match: string[];
  code?: number;
  stdout?: string;
}

type Tool = ((...args: string[]) => RunResult) & { calls: string[][] };

function fakeTool(answers: readonly Answer[] = []): Tool {
  const calls: string[][] = [];
  const tool = (...args: string[]): RunResult => {
    calls.push(args);
    const answer = answers.find((candidate) => candidate.match.every((part) => args.includes(part)));
    return { code: answer?.code ?? 0, stdout: answer?.stdout ?? "", stderr: "" };
  };
  return Object.assign(tool, { calls });
}

/** The commands the script runs itself: `bash` downloads gitleaks, `/tmp/gitleaks` scans. */
type External = ((cmd: string[]) => number) & { calls: string[][] };

function fakeCommands(codes: Record<string, number> = {}): External {
  const calls: string[][] = [];
  const external = (cmd: string[]): number => {
    calls.push(cmd);
    return codes[cmd[0] ?? ""] ?? 0;
  };
  return Object.assign(external, { calls });
}

interface Scan {
  readonly deps: ScanDeps;
  readonly out: string[];
  readonly err: string[];
  readonly git: Tool;
  readonly gh: Tool;
  readonly commands: External;
}

function scan(
  options: {
    env?: NodeJS.ProcessEnv;
    projectBase?: () => BaseRead;
    git?: Answer[];
    gh?: Answer[];
    commands?: Record<string, number>;
  } = {},
): Scan {
  const out: string[] = [];
  const err: string[] = [];
  const git = fakeTool(options.git);
  const gh = fakeTool(options.gh);
  const commands = fakeCommands(options.commands);
  return {
    deps: {
      git,
      gh,
      run: commands,
      env: options.env ?? {},
      projectBase: options.projectBase ?? (() => ({ known: true, branch: "main" })),
      out: (line) => out.push(line),
      err: (line) => err.push(line),
    },
    out,
    err,
    git,
    gh,
    commands,
  };
}

const MERGE_BASE: Answer = { match: ["merge-base"], stdout: "abc123" };
const TWO_COMMITS: Answer = { match: ["rev-list", "--count"], stdout: "2" };
const RELEASE: Answer = { match: ["repos/gitleaks/gitleaks/releases/latest"], stdout: "v8.18.0" };

describe("the commits to scan", () => {
  test("with the merge base known, the range is the one git answered", () => {
    const git = fakeTool([MERGE_BASE]);
    expect(branchRange({ known: true, branch: "main" }, git)).toEqual({ known: true, range: "abc123..HEAD" });
    expect(git.calls).toContainEqual(["fetch", "--quiet", "origin", "main"]);
  });

  test("a base nobody could name fails the scan instead of scanning nothing", () => {
    const s = scan({
      projectBase: () => ({ known: false, why: "origin could not be read, so its default branch is unknown" }),
    });
    expect(scanSecrets(s.deps)).toBe(1);
    // Not one line of scanning: the failure is the whole of what this run did.
    expect(s.out).toEqual([]);
    expect(s.err.join("\n")).toContain("::error::");
    expect(s.err.join("\n")).toContain("origin could not be read, so its default branch is unknown");
  });

  test("a base that cannot be fetched fails the scan", () => {
    const s = scan({
      git: [{ match: ["fetch", "origin", "main"], code: 1 }, MERGE_BASE],
    });
    expect(scanSecrets(s.deps)).toBe(1);
    expect(s.out).toEqual([]);
    expect(s.err.join("\n")).toContain("could not fetch 'main' from origin");
  });

  test("a merge base git cannot find fails the scan", () => {
    const s = scan({ git: [{ match: ["merge-base"], code: 1 }] });
    expect(scanSecrets(s.deps)).toBe(1);
    expect(s.out).toEqual([]);
    expect(s.err.join("\n")).toContain("no merge base with 'main'");
  });

  test("the pull request's own base outranks the project's", () => {
    const s = scan({
      env: { GITHUB_BASE_REF: "release/2" },
      // Asked only when the event names no base, and this event does.
      projectBase: () => {
        throw new Error("the project's base must not be read when the event carries one");
      },
      git: [{ match: ["fetch", "origin", "release/2"], code: 1 }],
    });
    expect(scanSecrets(s.deps)).toBe(1);
    expect(s.err.join("\n")).toContain("could not fetch 'release/2' from origin");
    expect(s.git.calls).toContainEqual(["fetch", "--quiet", "origin", "release/2"]);
  });

  test("a count that fails is not a range that adds nothing", () => {
    const s = scan({ git: [MERGE_BASE, { match: ["rev-list"], code: 1 }] });
    expect(scanSecrets(s.deps)).toBe(1);
    expect(s.out).toContain("Scanning abc123..HEAD");
    expect(s.err.join("\n")).toContain("could not count the commits this branch adds");
  });
});

describe("the scan", () => {
  test("a range that adds no commit passes, with the count", () => {
    const s = scan({ git: [MERGE_BASE, { match: ["rev-list", "--count"], stdout: "0" }] });
    expect(scanSecrets(s.deps)).toBe(0);
    expect(s.out).toContain("Scanning abc123..HEAD");
    expect(s.out).toContain("0 commits: nothing this branch adds");
    // Nothing was fetched and nothing was run: an empty branch is answered by the count.
    expect(s.gh.calls).toEqual([]);
    expect(s.commands.calls).toEqual([]);
  });

  test("a range that adds commits downloads gitleaks and scans it", () => {
    const s = scan({ git: [MERGE_BASE, TWO_COMMITS], gh: [RELEASE] });
    expect(scanSecrets(s.deps)).toBe(0);
    expect(s.out).toContain("Scanning abc123..HEAD");
    expect(s.gh.calls[0]).toContain("repos/gitleaks/gitleaks/releases/latest");

    const [download, gitleaks] = s.commands.calls;
    expect(download?.[0]).toBe("bash");
    // Without pipefail a `curl` that failed is reported through `tar`, which succeeds
    // on an empty stream and leaves no gitleaks behind.
    expect(download?.join(" ")).toContain("set -o pipefail");
    expect(gitleaks).toContain("--log-opts=abc123..HEAD");
  });

  test("a gitleaks release that cannot be resolved fails the scan", () => {
    const s = scan({ git: [MERGE_BASE, TWO_COMMITS], gh: [{ match: ["repos/gitleaks/gitleaks/releases/latest"], code: 1 }] });
    expect(scanSecrets(s.deps)).toBe(1);
    expect(s.err.join("\n")).toContain("could not resolve the latest gitleaks release");
    expect(s.err.join("\n")).not.toContain("found a credential");
    // Nothing was downloaded and nothing was scanned.
    expect(s.commands.calls).toEqual([]);
  });

  test("a download that fails fails the scan, and gitleaks is not run", () => {
    const s = scan({ git: [MERGE_BASE, TWO_COMMITS], gh: [RELEASE], commands: { bash: 1 } });
    expect(scanSecrets(s.deps)).toBe(1);
    expect(s.err.join("\n")).toContain("could not download gitleaks v8.18.0");
    expect(s.err.join("\n")).not.toContain("found a credential");
    expect(s.commands.calls).toHaveLength(1);
  });

  test("a credential gitleaks finds is reported as one, and is non-zero", () => {
    const s = scan({ git: [MERGE_BASE, TWO_COMMITS], gh: [RELEASE], commands: { "/tmp/gitleaks": 1 } });
    expect(scanSecrets(s.deps)).toBe(1);
    expect(s.err.join("\n")).toContain("::error::gitleaks found a credential in this branch's commits");
  });

  test("the event's base is the one read, ahead of the project's", () => {
    expect(baseBranch({ GITHUB_BASE_REF: " release/2 " }, () => ({ known: true, branch: "main" }))).toEqual({
      known: true,
      branch: "release/2",
    });
  });
});
