import { afterAll, describe, expect, test } from "bun:test";
import { crc32 } from "node:zlib";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { NOTICE_MARKER } from "./notify-new-release.ts";
import { updateBranchFor, updateTitle, pushArgs, branchDisagreementComment } from "./update-atomaton.ts";
import { updateTokenFromEnv } from "../../adapters/github/update-token.ts";
import { RELEASE_MANIFEST } from "../../domain/machinery/machinery-layout.ts";
import { PR_ENTRY_WORKFLOW } from "../../domain/delivery/shipped-workflows.ts";
import { ASSET_NAME } from "./notify-new-release.ts";
import { removeTemp, runWithFakeGh, scriptPath, hermeticEnv, commentWrites, type FakeGhRule } from "./testing/harness.ts";
import { declinedUpdateMarker } from "./lib/declined-update.ts";

/**
 * The update, end to end against a real git repository and a fake `gh`.
 *
 * Everything the script does is either a write into a tree, a git command, or a
 * `gh` call — so the fixture is all three: a checkout whose files exist, an origin
 * that is a real bare repository the push can land in (measured afterwards by
 * asking the bare repo for the branch), and a `gh` that answers the reads the run
 * makes. Nothing about the push or the commit is mocked; only GitHub's API is.
 */

/** Temp directories this file made, removed in one place rather than at every call site. */
const MADE: string[] = [];
afterAll(() => {
  for (const dir of MADE) removeTemp(dir);
});

function temp(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  MADE.push(dir);
  return dir;
}

/** A tree's files beyond the manifest itself. */
type Tree = Record<string, string>;

const CHECK = ".github/workflows/atomaton-check.yml";
const GONE = ".github/workflows/atomaton-gone.yml";
const BASE_FILES: Tree = { [CHECK]: "check: one\n", [GONE]: "gone: one\n" };
const TARGET_FILES: Tree = { [CHECK]: "check: two\n" };
const UPSTREAM_REPO = "yuma-seno/atomaton";

const manifestJson = (version: string, files: string[]): string =>
  JSON.stringify({ version, files: [RELEASE_MANIFEST, ...files] });

/** One zip archive of `entries` plus the manifest naming them, as the release carries them. */
function zipOf(name: string, version: string, entries: Tree): string {
  const listed = Object.keys(entries);
  const members = new Map<string, string>([
    [RELEASE_MANIFEST, `${manifestJson(version, listed)}\n`],
    ...Object.entries(entries),
  ]);
  const bytes: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [entry, content] of members) {
    const data = Buffer.from(content, "utf8");
    const nameBytes = Buffer.from(entry, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    bytes.push(local, nameBytes, data);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt32LE(crc32(data), 16);
    header.writeUInt32LE(data.length, 20);
    header.writeUInt32LE(data.length, 24);
    header.writeUInt16LE(nameBytes.length, 28);
    header.writeUInt32LE(offset, 42);
    central.push(header, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const directory = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(members.size, 8);
  eocd.writeUInt16LE(members.size, 10);
  eocd.writeUInt32LE(directory.length, 12);
  eocd.writeUInt32LE(offset, 16);
  const path = join(temp("update-asset-"), name);
  writeFileSync(path, Buffer.concat([...bytes, directory, eocd]));
  return path;
}

/** `git` in `dir`, throwing when it fails — the fixtures must stand, not degrade. */
function gitIn(dir: string, args: string[]): string {
  const r = spawnSync("git", args, { cwd: dir, encoding: "utf8", env: hermeticEnv() });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout;
}

/**
 * A checkout standing in for the adopted tree: the manifest and its files
 * committed on `main`, with a bare repository as `origin` the push can reach.
 */
function fixtureRepo(
  entries: Tree,
  version: string,
  config = "base_branch: main\ndeploy: {}\n",
): { dir: string; bare: string } {
  const dir = temp("update-repo-");
  for (const [path, content] of Object.entries(entries)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  mkdirSync(dirname(join(dir, RELEASE_MANIFEST)), { recursive: true });
  writeFileSync(join(dir, RELEASE_MANIFEST), `${manifestJson(version, Object.keys(entries))}\n`);
  // The configuration the machinery reads in a real adopted tree. It is in
  // neither release, so the plan must never propose touching it -- a path in
  // neither release is invisible to the plan, and this is that property under a
  // file the run itself reads through another door.
  mkdirSync(dirname(join(dir, ".github/atomaton/config.yaml")), { recursive: true });
  writeFileSync(join(dir, ".github/atomaton/config.yaml"), config);
  gitIn(dir, ["-c", "init.defaultBranch=main", "init"]);
  gitIn(dir, ["add", "-A"]);
  gitIn(dir, ["-c", "user.name=fixture", "-c", "user.email=fixture@example.test", "commit", "-m", "seed"]);
  const bare = join(temp("update-origin-"), "origin.git");
  gitIn(dir, ["clone", "--bare", "--quiet", dir, bare]);
  gitIn(dir, ["remote", "add", "origin", bare]);
  return { dir, bare };
}

/** The branch's tip in the bare origin, or null when it was never pushed. */
function pushedTip(bare: string, branch: string): string | null {
  const r = spawnSync("git", ["--git-dir", bare, "rev-parse", `refs/heads/${branch}`], {
    encoding: "utf8",
    env: hermeticEnv(),
  });
  return r.status === 0 ? r.stdout.trim() : null;
}

/**
 * The `gh` answers an update run makes, in the order the rules must stand.
 *
 * Order is load-bearing: the run's PR body QUOTES the words its own calls are
 * matched by ("merge" appears throughout a body), so a specific rule must come
 * before a loose one — `pr create` before `pr merge`, `issue close` before
 * `issue comment` (a close carries a `--comment` flag).
 */
function rules(
  latest: string,
  options: {
    base?: Tree;
    target?: Tree;
    baseTag?: string;
    downloadFail?: "base" | "target" | "both";
    /** The number of this repository's own pull request standing OPEN on the branch. */
    openPr?: number;
    /** The number of one a person closed without merging — a declined version. */
    closedPr?: number;
    /** The number of one that was merged: applied, so not a decline. */
    mergedPr?: number;
    notice?: number;
    defaultBranch?: string;
    /** True for the one release whose default branch does not hold the entry workflow. */
    noPrEntry?: boolean;
  } = {},
): FakeGhRule[] {
  const baseTag = options.baseTag ?? "v0.1.0";
  const fail = options.downloadFail;
  const download = (tag: string, entries: Tree): FakeGhRule =>
    fail === "both" || fail === (tag === baseTag ? "base" : "target")
      ? { match: [tag, "release", "download", "-D"], code: 1, stdout: "no such asset" }
      : {
          match: [tag, "release", "download", "-D"],
          writes: [{ name: ASSET_NAME, from: zipOf(`${tag}.zip`, tag, entries) }],
        };
  return [
    { match: [`repos/${UPSTREAM_REPO}/releases/latest`], stdout: latest },
    download(baseTag, options.base ?? BASE_FILES),
    download(latest, options.target ?? TARGET_FILES),
    // Whether the default branch already holds the workflow that hands a pull request
    // to validation. Answered "yes" by default, which is every update after the release
    // that adds it; the one release it does not is its own test below. Listed before the
    // generic repository rule, whose needle this URL also contains.
    options.noPrEntry
      ? { match: [`contents/.github/workflows/${PR_ENTRY_WORKFLOW}`], code: 1, stdout: JSON.stringify({ message: "Not Found" }) }
      : { match: [`contents/.github/workflows/${PR_ENTRY_WORKFLOW}`], stdout: JSON.stringify({ type: "file" }) },
    // The merge gate's own reads, which `executeMerge` gathers on the way to the same
    // `gh pr merge` this script used to call. Listed before the generic
    // `repos/owner/repo` rule below, which every one of these URLs also contains —
    // answering that with a branch name is what a `check-runs` read chokes on — and
    // before the rollup poll, whose needle would answer them all.
    //
    // A bot-authored pull request, which is the release's shape and one of the two
    // the machinery may merge. The update's own is authored by the token's owner; the
    // identity read answers that case, and it is not reached here.
    {
      match: ["pr", "view", "isDraft,author"],
      stdout: JSON.stringify({
        isDraft: false,
        author: { is_bot: true, login: "github-actions[bot]" },
        state: "OPEN",
        headRefOid: "abc123",
        headRefName: "atomaton/update-v0.2.0",
        baseRefName: "main",
        title: "Update to v0.2.0",
        labels: [],
        body: "",
      }),
    },
    { match: ["pr", "view", "mergeStateStatus"], stdout: JSON.stringify({ mergeStateStatus: "CLEAN" }) },
    { match: ["check-runs"], stdout: JSON.stringify({ check_runs: [] }) },
    { match: ["actions/runs?head_sha="], stdout: JSON.stringify({ workflow_runs: [] }) },
    { match: ["rules/branches/"], stdout: "[]" },
    { match: ["/files"], stdout: "" },
    { match: ["graphql"], stdout: JSON.stringify({ data: { repository: { issue: { parent: null } } } }) },
    { match: [`repos/owner/repo`], stdout: options.defaultBranch ?? "main" },
    {
      match: ["pr", "list"],
      stdout: JSON.stringify(
        options.openPr
          ? [{ number: options.openPr, state: "OPEN", isCrossRepository: false }]
          : options.closedPr
            ? [{ number: options.closedPr, state: "CLOSED", isCrossRepository: false }]
            : options.mergedPr
              ? [{ number: options.mergedPr, state: "MERGED", isCrossRepository: false }]
              : [],
      ),
    },
    { match: ["pr", "create"], stdout: `https://example.test/owner/repo/pull/9` },
    { match: ["pr", "edit"], stdout: "" },
    // The rollup poll: the required check exists, so the wait ends on its first
    // attempt. The answer is the projection `readPullRequest` returns, not a
    // jq'd count -- the read goes through the one module that reads a pull
    // request, and the filter is `lib/wait-for-required-check.ts`'s.
    { match: ["pr", "view"], stdout: JSON.stringify({ statusCheckRollup: [{ name: "atomaton-check" }] }) },
    { match: ["pr", "checks"], stdout: "" },
    { match: ["pr", "merge"], stdout: "" },
    {
      match: ["issue", "list", `"Atomaton release" in:title`],
      stdout: JSON.stringify(
        options.notice
          ? [{ number: options.notice, state: "OPEN", body: `${NOTICE_MARKER}\nAtomaton release v0.1.0 is available.` }]
          : [],
      ),
    },
    { match: ["issue", "close"], stdout: "" },
    { match: ["issue", "comment"], stdout: "" },
  ];
}

/**
 * The two modes, as the trees that declare them.
 *
 * `pr-agent` names `engineer`; `pr` names nobody, because nothing would be read.
 */
const PR_AGENT = "base_branch: main\ndeploy: {}\nupdate:\n  on_new_release: pr-agent\nagents:\n  on_update_conflict: engineer\n";
const PR_ONLY = "base_branch: main\ndeploy: {}\nupdate:\n  on_new_release: pr\n";

/** The id the fake `gh` answers with where the directive comment is posted. */
const DIRECTIVE_ID = 555;

/**
 * What a run for an agent on pull request #9 asks GitHub, in the order that decides it.
 *
 * The dispatch is the runner's own machinery -- target state, then the thread read
 * that proves the directive comment is visible, then the dispatch. Written as rules
 * rather than asserted from the outside because the real thing is exercised: the
 * closed-target guard and the marker check run here, and a run that skipped them
 * would pass a shallower test.
 */
function dispatchRules(): FakeGhRule[] {
  return [
    // More specific first: the comments URL contains the issue URL, and the generic
    // `issue comment` rule in `rules()` matches both.
    {
      match: ["api", "repos/owner/repo/issues/9/comments", "POST"],
      stdout: String(DIRECTIVE_ID),
    },
    {
      match: ["api", "repos/owner/repo/issues/9/comments"],
      stdout: JSON.stringify([{ id: DIRECTIVE_ID, body: "", user: { type: "Bot" } }]),
    },
    {
      match: ["api", "repos/owner/repo/issues/9"],
      stdout: JSON.stringify({ state: "open", pull_request: {}, labels: [] }),
    },
    // The dispatch itself, matched on the workflow's name as well: `workflow` and
    // `run` are short enough to appear inside a pull request BODY, and a rule that
    // answers `pr create` with this one is a test measuring itself.
    { match: ["workflow", "run", "atomaton-runner.yml"], stdout: "" },
  ];
}

const run = (
  dir: string,
  extraArgs: string[] = [],
  env: Record<string, string> = {},
  options: { notice?: number; noPrEntry?: boolean; openPr?: number; closedPr?: number; mergedPr?: number } = {},
  // Prepended, because the rules for a dispatch are MORE specific than the ones
  // above: a `gh api .../issues/9/comments` call would otherwise match the generic
  // `issue comment` rule, whose match is two substrings that argv carries inside one
  // path segment.
  extraRules: FakeGhRule[] = [],
) =>
  runWithFakeGh(scriptPath("update-atomaton.ts"), ["--repo", "owner/repo", ...extraArgs], {
    cwd: dir,
    rules: [...extraRules, ...rules("v0.2.0", options)],
    env,
  });

describe("a run that cannot start", () => {
  test("no token is a red run that touches nothing", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("ATOMATON_UPDATE_TOKEN");
    expect(r.ghCalls.filter((call) => call[0] === "pr" || call[0] === "issue")).toEqual([]);
  });

  test("a dirty working tree is refused before anything is written", () => {
    const { dir, bare } = fixtureRepo(BASE_FILES, "v0.1.0");
    writeFileSync(join(dir, CHECK), "a person's uncommitted edit\n");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("not clean");
    expect(r.ghCalls.filter((call) => call[0] === "pr")).toEqual([]);
    expect(pushedTip(bare, updateBranchFor("v0.2.0"))).toBeNull();
  });

  test("a checkout with no manifest is refused, rather than reading as up to date", () => {
    const bare = temp("update-bare-nothing-");
    const r = run(bare, [], { ATOMATON_UPDATE_TOKEN: "tok" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("cannot say which release it came from");
  });

  test("an unreadable target release is a red run, not an empty one", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = runWithFakeGh(scriptPath("update-atomaton.ts"), ["--repo", "owner/repo"], {
      cwd: dir,
      env: { ATOMATON_UPDATE_TOKEN: "tok" },
      rules: rules("v0.2.0", { downloadFail: "target" }),
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("the target release (v0.2.0) could not be read");
    expect(r.ghCalls.filter((call) => call[0] === "pr")).toEqual([]);
  });
});

describe("a run that is already settled", () => {
  test("the tree is on the release asked for: nothing is done, nothing is called", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.2.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" });
    expect(r.status).toBe(0);
    // The one read it makes is the latest release's tag; no write follows.
    expect(r.ghCalls.filter((call) => call[0] === "pr" || call[0] === "issue")).toEqual([]);
  });
});

describe("a clean update", () => {
  test("applies the plan, pushes the branch, opens the pull request, merges after the checks", () => {
    const { dir, bare } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" });
    expect(r.status).toBe(0);

    // The tree now holds the target's content, and the dropped file is gone.
    expect(readFileSync(join(dir, CHECK), "utf8")).toBe("check: two\n");
    expect(existsSync(join(dir, GONE))).toBe(false);

    // The branch reached the origin, and its commit is the machinery's.
    expect(pushedTip(bare, updateBranchFor("v0.2.0"))).not.toBeNull();

    const created = r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "create");
    expect(created).toHaveLength(1);
    const create = created[0] ?? [];
    expect(create).toContain("--head");
    expect(create).toContain(updateBranchFor("v0.2.0"));
    expect(create).toContain(updateTitle("v0.2.0"));

    // The merge is the script's own, made after the checks it waited for: the
    // rollup was polled for the required check's existence, the checks were
    // watched, and the merge carries no `--auto` -- the script does not depend
    // on the repository having auto-merge enabled, because the wait is one it
    // can make itself.
    const viewed = r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "view");
    expect(viewed.length).toBeGreaterThan(0);
    const watched = r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "checks");
    expect(watched).toHaveLength(1);
    const merged = r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "merge");
    expect(merged).toHaveLength(1);
    expect(merged[0]).not.toContain("--auto");
    // The merge is made as the update token -- the identity that opened the pull
    // request -- so its push is real, and `deploy.on_merge` runs on its own. No
    // dispatch follows a clean update: the repository's ordinary chain does the
    // deploying, the way a person's merge would.
    expect(r.ghCalls.filter((call) => call[0] === "workflow")).toEqual([]);
  });

  /**
   * A fork holds branches of its own, and `atomaton/update-<tag>` in somebody's fork is
   * the same name as this repository's. The read that looks for an existing pull request
   * matches on that name, so before it asked whose branch it was, this run rewrote a
   * stranger's title and body and merged it. Now the fork's pull request is not an
   * answer, and the run opens its own.
   */
  test("a fork's pull request on the same branch is neither rewritten nor merged", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, {}, [
      { match: ["pr", "list"], stdout: JSON.stringify([{ number: 12, state: "OPEN", isCrossRepository: true }]) },
    ]);
    expect(r.status).toBe(0);
    expect(r.stderr, "the pull request it passed over is named").toContain("#12");

    const pr = r.ghCalls.filter((call) => call[0] === "pr");
    expect(pr.filter((call) => call[1] === "edit"), "somebody else's pull request is not rewritten").toEqual([]);
    const merges = pr.filter((call) => call[1] === "merge");
    expect(merges, "and not merged").toHaveLength(1);
    expect(merges[0]).not.toContain("12");

    const created = pr.filter((call) => call[1] === "create");
    expect(created, "its own is opened instead").toHaveLength(1);
    expect(created[0]).toContain(updateBranchFor("v0.2.0"));
  });

  /**
   * Two runs for one release is this script's ordinary case — the release applies it
   * inline and the notice dispatches the same update — so the run that reads first can
   * still be applying, committing and pushing when the other one's pull request appears
   * on the branch. The edit-or-open decision is therefore taken from a read of its own at
   * the point of use: reusing the answer from the top of the run opens a second pull
   * request, which GitHub refuses.
   */
  test("a pull request the other run opened while this one pushed is edited, not duplicated", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, {}, [
      // The first read is the declined question, answered before the other run got there.
      { match: ["pr", "list"], attempt: 1, stdout: "[]" },
      // The second is the decision itself, answered after it did.
      {
        match: ["pr", "list"],
        attempt: 2,
        stdout: JSON.stringify([{ number: 9, state: "OPEN", isCrossRepository: false }]),
      },
    ]);
    expect(r.status).toBe(0);
    expect(
      r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "create"),
      "the pull request the other run opened stands",
    ).toEqual([]);
    const edited = r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "edit");
    expect(edited).toHaveLength(1);
    expect(edited[0]).toContain("9");
  });

  /** The other half of that read: this repository's own pull request is updated in place. */
  test("the pull request this repository already has is edited, not opened again", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { openPr: 9 });
    expect(r.status).toBe(0);

    const edited = r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "edit");
    expect(edited).toHaveLength(1);
    expect(edited[0]).toContain("9");
    expect(edited[0]).toContain(updateTitle("v0.2.0"));
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "create")).toEqual([]);
  });
});

/**
 * A version a person declined by closing its pull request (#1227).
 *
 * The close is the only trace that decision leaves on GitHub, so a run that reads only
 * the OPEN pull requests sees a branch nobody has touched and takes the release again.
 * Both halves of the update lane read `prOnHead` now, which answers the close
 * separately; what these pin is that this half acts on it -- nothing is applied,
 * pushed, opened or started, and the person is told why where they will look.
 */
describe("a version whose pull request a person closed", () => {
  /** The read of the source thread that decides whether the news was already said. */
  const thread = (bodies: string[]): FakeGhRule => ({
    match: ["api", "repos/owner/repo/issues/42/comments"],
    stdout: JSON.stringify(bodies.map((body, index) => ({ id: index + 1, body, user: { type: "Bot" } }))),
  });

  /** The comment this run posted, or undefined when it posted none. */
  const comments = (calls: string[][]): string[][] => calls.filter((call) => call[0] === "issue" && call[1] === "comment");

  test("nothing is applied, pushed, opened or started", () => {
    const { dir, bare } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, ["--source", "42"], { ATOMATON_UPDATE_TOKEN: "tok" }, { closedPr: 12 }, [thread([])]);
    expect(r.status).toBe(0);

    expect(readFileSync(join(dir, CHECK), "utf8"), "the tree the person closed the pull request on is left alone").toBe(
      "check: one\n",
    );
    expect(pushedTip(bare, updateBranchFor("v0.2.0")), "and no commit is pushed onto its branch").toBeNull();
    expect(
      r.ghCalls.filter((call) => call[0] === "pr" && call[1] !== "list"),
      "no pull request is opened, rewritten or merged over a declined version",
    ).toEqual([]);
    expect(r.ghCalls.filter((call) => call[0] === "workflow"), "and no update is started").toEqual([]);
    expect(r.stderr).toContain("#12");
    expect(r.stderr).toContain("declined");
  });

  /**
   * The reason and the next step, once. The hourly notice is what would post the same
   * sentence every hour, and the marker is what the next run finds and stands down on.
   */
  test("the reason and the next step are said once on the thread that asked", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const first = run(dir, ["--source", "42"], { ATOMATON_UPDATE_TOKEN: "tok" }, { closedPr: 12 }, [thread([])]);
    expect(first.status).toBe(0);

    const said = comments(first.ghCalls);
    expect(said, "one comment, on the thread that asked").toHaveLength(1);
    expect(said[0]).toContain("42");
    const body = said[0]?.[said[0].indexOf("--body") + 1] ?? "";
    expect(body).toContain(declinedUpdateMarker("v0.2.0"));
    expect(body, "which pull request was closed").toContain("#12");
    expect(body, "and what taking it anyway looks like").toContain("reopen");

    const again = run(dir, ["--source", "42"], { ATOMATON_UPDATE_TOKEN: "tok" }, { closedPr: 12 }, [thread([body])]);
    expect(again.status).toBe(0);
    expect(comments(again.ghCalls), "the same state is not the same news twice").toEqual([]);
  });

  /** With nobody asking, the open notice is the thread the machinery already keeps. */
  test("with no thread asking, it is said on the open notice", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { closedPr: 12, notice: 7 }, [
      { match: ["api", "repos/owner/repo/issues/7/comments"], stdout: "[]" },
    ]);
    expect(r.status).toBe(0);
    const said = comments(r.ghCalls);
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("7");
    expect(said[0]?.[said[0].indexOf("--body") + 1] ?? "").toContain(declinedUpdateMarker("v0.2.0"));
  });

  /**
   * The last venue, and the one this configuration always has: `update.on_new_release:
   * pr-agent` writes no notice while a pull request stands, so an update started from
   * the Actions button (no `--source`) has nowhere else to put the reason. The pull
   * request the person closed is the thread they are looking at.
   */
  test("with neither a thread nor a notice, it is said on the pull request that was closed", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { closedPr: 12 }, [
      { match: ["api", "repos/owner/repo/issues/12/comments"], stdout: "[]" },
    ]);
    expect(r.status).toBe(0);
    const said = comments(r.ghCalls);
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("12");
    expect(said[0]?.[said[0].indexOf("--body") + 1] ?? "").toContain(declinedUpdateMarker("v0.2.0"));
  });

  /**
   * A merge is the release APPLIED, not a decline, so it decides nothing about the
   * version. The tree is still on the old release in this fixture, which is the state a
   * merged pull request whose merge did not land would leave.
   */
  test("a merged pull request is not a decline", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { mergedPr: 12 });
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "create")).toHaveLength(1);
  });

  /**
   * The way back in, with no state of its own: a reopened pull request IS an open one,
   * and the run resumes on it exactly as it does on one it never closed.
   */
  test("reopening the pull request resumes the update on it", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { openPr: 12 });
    expect(r.status).toBe(0);
    const edited = r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "edit");
    expect(edited).toHaveLength(1);
    expect(edited[0]).toContain("12");
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "create")).toEqual([]);
  });
});

describe("a clean update continued", () => {
  // The release that cannot be started by an event, and the reason `apply-to-self`
  // does not get to report success over an unmergeable pull request. `pull_request_target`
  // runs the default branch's copy of its workflow, so the release that adds that
  // workflow cannot be handed over by it -- and the same pull request removes the
  // `pull_request` trigger that used to do the job. Nothing fires, the required check
  // never registers, and the wait times out with the tree still on the old release.
  //
  // The dispatch is validation rather than the check workflow, because validation is
  // what writes the mirrored context a ruleset reads.
  test("the release that adds the entry workflow dispatches validation itself", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { noPrEntry: true });
    expect(r.status).toBe(0);

    const sent = r.ghCalls.filter((call) => call[0] === "workflow" && call[1] === "run");
    expect(sent, "one hand-off, for the pull request this run opened").toHaveLength(1);
    expect(sent[0]).toContain("atomaton-validate-pr.yml");
    expect(sent[0]).toContain("number=9");
    expect(sent[0]).toContain(`branch=${updateBranchFor("v0.2.0")}`);
    // The read that decides it, named so the test fails if the decision moves to a
    // different question -- a version number, or the pull request's own tree.
    expect(r.ghCalls.filter((call) => call.join(" ").includes(`contents/.github/workflows/${PR_ENTRY_WORKFLOW}`))).toHaveLength(1);
  });

  test("a notice standing open is closed, with the pull request named", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 });
    expect(r.status).toBe(0);
    const closed = r.ghCalls.filter((call) => call[0] === "issue" && call[1] === "close");
    expect(closed).toHaveLength(1);
    const close = closed[0] ?? [];
    expect(close).toContain("12");
    const comment = close[close.indexOf("--comment") + 1] ?? "";
    expect(comment).toContain(NOTICE_MARKER);
    expect(comment).toContain("#9");
  });

  test("the pull request body reports the plan, and the leftovers it did not touch", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" });
    expect(r.status).toBe(0);
    const body = (r.ghCalls.find((call) => call[0] === "pr" && call[1] === "create") ?? [])[
      (r.ghCalls.find((call) => call[0] === "pr" && call[1] === "create") ?? []).indexOf("--body") + 1
    ] ?? "";
    expect(body).toContain("the update applies itself");
    expect(body).toContain(`\`${GONE}\``);
  });
});

describe("a stopped update", () => {
  /**
   * The file both sides changed: the machinery applies the whole plan, commits it
   * with markers where the collision is, and opens the pull request WITHOUT asking
   * for the merge — the stop is the design, and the report is the deliverable.
   */
  test("the pull request stands, the merge is not requested, and the thread is told where", () => {
    const { dir } = fixtureRepo({ ...BASE_FILES, [CHECK]: "check: customised by the adopter\n" }, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 });
    expect(r.status).toBe(0);

    const created = r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "create");
    expect(created).toHaveLength(1);
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "merge")).toEqual([]);
    // And this tree is on the default mode, so no agent is started for the collision:
    // the pull request standing is all the run leaves behind for whoever reads it.
    expect(r.ghCalls.filter((call) => call[0] === "workflow")).toEqual([]);

    const body = (created[0] ?? [])[(created[0] ?? []).indexOf("--body") + 1] ?? "";
    expect(body).toContain("needs a decision");
    expect(body).toContain(`\`${CHECK}\``);

    // The markers live in the committed file, not in the body — that is what an
    // agent resolving on the pull request sees, named by both sides.
    const collided = readFileSync(join(dir, CHECK), "utf8");
    expect(collided).toContain("<<<<<<<");
    expect(collided).toContain("(ours)");
    expect(collided).toContain("(theirs)");

    const comments = r.ghCalls.filter((call) => call[0] === "issue" && call[1] === "comment");
    expect(comments).toHaveLength(1);
    const comment = (comments[0] ?? [])[(comments[0] ?? []).indexOf("--body") + 1] ?? "";
    expect(comment).toContain(`\`${CHECK}\``);
    expect(comment).toContain("#9");
    expect(comment).toContain("nothing merges until someone does");
  });

  test("a run that came from a thread answers that thread too", () => {
    const { dir } = fixtureRepo({ ...BASE_FILES, [CHECK]: "customised\n" }, "v0.1.0");
    const r = run(dir, ["--source", "31"], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 });
    expect(r.status).toBe(0);
    const comments = r.ghCalls.filter((call) => call[0] === "issue" && call[1] === "comment");
    // One to the notice, one to the thread that asked.
    expect(comments).toHaveLength(2);
    const toSource = (comments[1] ?? [])[(comments[1] ?? []).indexOf("--body") + 1] ?? "";
    expect(toSource).toContain("stopped at a pull request");
  });

  /**
   * A plan with `keep` entries is clean -- nothing collided, nothing of the
   * tree's was overwritten -- and the run does not get to say "this needs a
   * decision here" and then make it. Kept paths are the plan declining to act
   * without a person, so the merge gate treats them like conflicts: the pull
   * request stands with the plan applied, and the notice stays open.
   */
  test("a clean plan with kept paths stops for a person, and says which paths", () => {
    // The keep comes from upstream ADDING a file at a path the tree already
    // holds as its own -- the plan reports the collision and writes nothing:
    // an update must not clobber an adopter's file with the release's new one.
    // Zero conflicts, one keep. (A tree-deletion keep needs the fixture's base
    // zip to know the file, which it does not when the tree lacks it.)
    const tree: Tree = { ...BASE_FILES, ".github/atomaton/adopted.md": "the adopter's own file\n" };
    const target: Tree = { ...TARGET_FILES, ".github/atomaton/adopted.md": "a file upstream started shipping\n" };
    const { dir } = fixtureRepo(tree, "v0.1.0");
    const r = runWithFakeGh(scriptPath("update-atomaton.ts"), ["--repo", "owner/repo"], {
      cwd: dir,
      env: { ATOMATON_UPDATE_TOKEN: "tok" },
      rules: rules("v0.2.0", { target, notice: 12 }),
    });
    expect(r.status).toBe(0);

    const created = r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "create");
    expect(created).toHaveLength(1);
    // The stop: no merge was asked for and nothing was watched.
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "merge")).toEqual([]);
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "checks")).toEqual([]);
    // The notice is NOT closed: no merge, so its promise is unkept.
    expect(r.ghCalls.filter((call) => call[0] === "issue" && call[1] === "close")).toEqual([]);

    const body = (created[0] ?? [])[(created[0] ?? []).indexOf("--body") + 1] ?? "";
    expect(body).toContain("a decision here");
    expect(body).toContain("the plan will not touch without a person");

    // Whatever conflicted, the tree shows it, and it is not the adopted file:
    // a keep never gets markers, and the adopter's own file is still theirs.
    expect(readFileSync(join(dir, ".github/atomaton/adopted.md"), "utf8")).toBe("the adopter's own file\n");

    // The comment names the kept path and where the decision lives.
    const comments = r.ghCalls.filter((call) => call[0] === "issue" && call[1] === "comment");
    const comment = (comments[0] ?? [])[(comments[0] ?? []).indexOf("--body") + 1] ?? "";
    expect(comment).toContain("adopted.md");
    expect(comment).toContain("#9");
    expect(comment).toContain("merge by hand");
  });

  /**
   * `update.on_new_release: pr-agent`, and the collision it was configured for.
   *
   * The agent is started on the pull request itself, not on the notice: the notice is
   * where the release was announced, and the work is on the branch. Resolving markers
   * is a judgement about two edits, and the conflict is the whole input it needs.
   */
  test("`pr-agent` starts the named agent on the pull request that stopped", () => {
    const { dir } = fixtureRepo({ ...BASE_FILES, [CHECK]: "customised by the adopter\n" }, "v0.1.0", PR_AGENT);
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 }, dispatchRules());
    expect(r.status).toBe(0);

    // The stop is unchanged: nothing was merged and no check was watched.
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "merge")).toEqual([]);
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "checks")).toEqual([]);

    const sent = r.ghCalls.filter((call) => call[0] === "workflow");
    expect(sent, "one run, for the agent the config names").toHaveLength(1);
    expect(sent[0]).toContain("atomaton-runner.yml");
    expect(sent[0]).toContain("agent=engineer");
    expect(sent[0], "on the pull request, not the issue that announced it").toContain("type=pr");
    expect(sent[0]).toContain("number=9");

    // The directive is a comment on the pull request, and it is this dispatch's ask.
    const directive = r.ghCalls.find((call) => call[0] === "api" && call.includes("POST"));
    expect(directive, "the agent is told what to do on the thread it will read").toBeDefined();
    expect((directive ?? []).join(" ")).toContain("repos/owner/repo/issues/9/comments");

    // The notice reports what actually started, not what was meant to.
    const comments = r.ghCalls.filter((call) => call[0] === "issue" && call[1] === "comment");
    const toNotice = (comments[0] ?? [])[(comments[0] ?? []).indexOf("--body") + 1] ?? "";
    expect(toNotice).toContain("engineer");
    expect(toNotice).toContain("has been started");
    // #1055(b): a resolved conflict is not the end of the road for a person. The agent
    // ends its run naming `reviewer`, and the ordinary route — green checks, review, the
    // merge that follows — carries the pull request. The sentence used to say "the merge
    // itself is a person's", which contradicted the directive the same dispatch posts
    // (#1014) and left a person waiting to do a merge the machinery would offer them.
    expect(toNotice).not.toContain("the merge itself is a person's");
    expect(toNotice).toContain("the reviewer is dispatched");
  });

  /**
   * The validation-bypass state: `pr-agent` asks for a run and no agent is named.
   *
   * `configProblems` refuses the pair, so reaching a run with it means the config was
   * changed outside a pull request. What matters here is that it cannot be read as
   * "there is nothing configured, so carry on": the pull request stands, nobody is
   * started, and the thread that asked is told nothing merges until someone acts. That
   * is the same stop `pr` mode leaves -- said to a person rather than left as a branch
   * carrying markers with no account of who is coming.
   */
  test("`pr-agent` with no agent named stops at the pull request for a person", () => {
    const UNSET = "base_branch: main\ndeploy: {}\nupdate:\n  on_new_release: pr-agent\nagents:\n  on_config_finding: engineer\n  on_agent_issue: atomaton\n";
    const { dir } = fixtureRepo({ ...BASE_FILES, [CHECK]: "customised by the adopter\n" }, "v0.1.0", UNSET);
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 }, dispatchRules());
    expect(r.status).toBe(0);

    // Nothing merges itself, and no agent was started for the collision.
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "merge")).toEqual([]);
    expect(r.ghCalls.filter((call) => call[0] === "workflow")).toEqual([]);

    // The thread that asked is told where the decision is, and that nothing happens
    // without somebody acting on it.
    const comments = r.ghCalls.filter((call) => call[0] === "issue" && call[1] === "comment");
    const comment = (comments[0] ?? [])[(comments[0] ?? []).indexOf("--body") + 1] ?? "";
    expect(comment).toContain("#9");
    expect(comment).toContain("nothing merges until someone does");
  });

  /**
   * The pull request body says an agent is coming, so a reader there is not told to go find
   * one — and it says what actually happened (#1055). The body is an argument of the call
   * that OPENS the pull request, so the first wording can only be the intention; once the
   * dispatch has answered the same body is written again with the result. A refused
   * dispatch has no notice issue to report into on an Actions button or a scheduled run, so
   * this rewrite is the only thing that reaches every update.
   */
  test("`pr-agent` writes the resolution into the pull request body as well", () => {
    const { dir } = fixtureRepo({ ...BASE_FILES, [CHECK]: "customised\n" }, "v0.1.0", PR_AGENT);
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 }, dispatchRules());
    const created = r.ghCalls.find((call) => call[0] === "pr" && call[1] === "create") ?? [];
    const opened = created[created.indexOf("--body") + 1] ?? "";
    expect(opened).toContain("engineer");
    // What the pull request can say before anything was started: the intention.
    expect(opened).toContain("will be started on it to resolve them");
    expect(opened).not.toContain("has been started on it");
    // And the same body after the dispatch answered: what happened.
    const edited = r.ghCalls.find((call) => call[0] === "pr" && call[1] === "edit") ?? [];
    expect(edited, "the body is rewritten with the dispatch's answer").toContain("9");
    const rewritten = edited[edited.indexOf("--body") + 1] ?? "";
    expect(rewritten).toContain("has been started on it to resolve them");
    expect(rewritten).not.toContain("will be started on it");
  });

  /**
   * The other half of the same rewrite: a resolver that could not be started. The body said
   * it would be; the answer is that it was not, and the markers stay for whoever picks the
   * pull request up. Before #1055 the body kept "is started on it" for good, because only
   * the notice issue or the source thread was corrected.
   */
  test("a resolver that could not be started is taken back in the body too", () => {
    const { dir } = fixtureRepo({ ...BASE_FILES, [CHECK]: "customised\n" }, "v0.1.0", PR_AGENT);
    // The dispatch is refused: `gh workflow run` exits non-zero.
    const refusing = [
      ...dispatchRules().filter((rule) => !rule.match.includes("workflow")),
      // The workflow's name is part of the match: `workflow` and `run` are short enough to
      // appear inside the pull request body this same call posts.
      { match: ["workflow", "run", "atomaton-runner.yml"], code: 1, stdout: "HTTP 403: Resource not accessible by integration" },
    ];
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 }, refusing);
    expect(r.status).toBe(0);
    const edited = r.ghCalls.find((call) => call[0] === "pr" && call[1] === "edit") ?? [];
    const body = edited[edited.indexOf("--body") + 1] ?? "";
    expect(body).toContain("could not be started");
    expect(body).not.toContain("has been started on it");
    expect(body).not.toContain("will be started on it");
  });

  /**
   * The conflict the agent cannot carry through: `.github/workflows/` is a path its
   * token may not write, so resolving those markers is a push GitHub rejects. The
   * machinery does not pre-sort the list — the agent is started with the whole
   * conflict and told which part is a person's — so a pull request mixing the two
   * kinds stops half-resolved rather than not at all.
   */
  test("a workflow conflict is a person's, and a mixed pull request still starts the agent", () => {
    const ORDINARY = "docs/page.md";
    const base: Tree = { ...BASE_FILES, [ORDINARY]: "the adopter's words\n" };
    const target: Tree = { ...TARGET_FILES, [ORDINARY]: "the release's words\n" };
    const { dir } = fixtureRepo(
      { ...base, [CHECK]: "customised by the adopter\n", [ORDINARY]: "the adopter's words, edited\n" },
      "v0.1.0",
      PR_AGENT,
    );
    const r = runWithFakeGh(scriptPath("update-atomaton.ts"), ["--repo", "owner/repo"], {
      cwd: dir,
      env: { ATOMATON_UPDATE_TOKEN: "tok" },
      rules: [...dispatchRules(), ...rules("v0.2.0", { base, target, notice: 12 })],
    });
    expect(r.status).toBe(0);

    // Both sides collided: one path under `.github/workflows/`, one outside it.
    expect(readFileSync(join(dir, CHECK), "utf8")).toContain("<<<<<<<");
    expect(readFileSync(join(dir, ORDINARY), "utf8")).toContain("<<<<<<<");

    // Started anyway, on the pull request: no path is withheld from what it reads.
    const sent = r.ghCalls.filter((call) => call[0] === "workflow");
    expect(sent, "one run, for the agent the config names").toHaveLength(1);
    expect(sent[0]).toContain("agent=engineer");

    const directive = r.ghCalls.find((call) => call[0] === "api" && call.includes("POST")) ?? [];
    const told = directive.find((arg) => arg.startsWith("body=")) ?? "";
    expect(told, "the agent is told where its token stops").toContain("`.github/workflows/`");
    expect(told).toContain("a person's");

    // The pull request body and the thread that asked carry the same exception.
    const created = r.ghCalls.find((call) => call[0] === "pr" && call[1] === "create") ?? [];
    expect(created[created.indexOf("--body") + 1] ?? "").toContain("`.github/workflows/`");
    const commented = r.ghCalls.filter((call) => call[0] === "issue" && call[1] === "comment")[0] ?? [];
    expect(commented[commented.indexOf("--body") + 1] ?? "").toContain("`.github/workflows/`");
  });

  /**
   * The mode is a policy for the collision, not for the command that started the run.
   * A person's `!upgrade` on a `pr-agent` repository collides exactly like the notice's
   * dispatch does, and the repository said what should happen then.
   */
  test("`pr-agent` starts the agent however the update was started", () => {
    const { dir } = fixtureRepo({ ...BASE_FILES, [CHECK]: "customised\n" }, "v0.1.0", PR_AGENT);
    const r = run(dir, ["--source", "31"], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 }, dispatchRules());
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call[0] === "workflow")).toHaveLength(1);
  });

  /**
   * `pr` is the mode that stops at the pull request, and stopping there means starting
   * nobody: the whole difference between the two modes is this one dispatch.
   */
  test("`pr` leaves the same conflict for a person, and starts no agent", () => {
    const { dir } = fixtureRepo({ ...BASE_FILES, [CHECK]: "customised\n" }, "v0.1.0", PR_ONLY);
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 }, dispatchRules());
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call[0] === "workflow"), "no mode, no run").toEqual([]);
    expect(r.ghCalls.filter((call) => call[0] === "api" && call.includes("POST"))).toEqual([]);

    const comments = r.ghCalls.filter((call) => call[0] === "issue" && call[1] === "comment");
    const toNotice = (comments[0] ?? [])[(comments[0] ?? []).indexOf("--body") + 1] ?? "";
    expect(toNotice).toContain("nothing merges until someone does");
    expect(toNotice).not.toContain("engineer");
  });

  /**
   * A kept path and a collision on the same pull request (#1055's review). The kept path
   * stops the run before the conflict branch's dispatch, so nobody is started — and the
   * body, which said a resolver "will be started", has to say that rather than keep a
   * promise the comment beside it contradicts. Before this, the rewrite only happened on
   * the conflict branch, so this path left the promise standing for good.
   */
  test("a kept path beside a conflict starts nobody, and the body says so", () => {
    const tree: Tree = {
      ...BASE_FILES,
      [CHECK]: "customised by the adopter\n",
      ".github/atomaton/adopted.md": "the adopter's own file\n",
    };
    const target: Tree = {
      ...TARGET_FILES,
      ".github/atomaton/adopted.md": "a file upstream started shipping\n",
    };
    const { dir } = fixtureRepo(tree, "v0.1.0", PR_AGENT);
    const r = runWithFakeGh(scriptPath("update-atomaton.ts"), ["--repo", "owner/repo"], {
      cwd: dir,
      env: { ATOMATON_UPDATE_TOKEN: "tok" },
      rules: [...dispatchRules(), ...rules("v0.2.0", { target, notice: 12 })],
    });
    expect(r.status).toBe(0);
    // The kept path decides it: nobody is started, though a conflict is there too.
    expect(r.ghCalls.filter((call) => call[0] === "workflow")).toEqual([]);
    const edited = r.ghCalls.find((call) => call[0] === "pr" && call[1] === "edit") ?? [];
    const body = edited[edited.indexOf("--body") + 1] ?? "";
    expect(body, "the body says what happened to the resolver").toContain("was not started");
    expect(body).toContain("kept paths");
    expect(body).not.toContain("will be started on it");
  });

  /**
   * A kept path is the plan declining to decide -- not a collision -- and no mode
   * starts an agent for a question the plan refused to answer.
   */
  test("`pr-agent` starts nobody for a kept path", () => {
    const tree: Tree = { ...BASE_FILES, ".github/atomaton/adopted.md": "the adopter's own file\n" };
    const target: Tree = { ...TARGET_FILES, ".github/atomaton/adopted.md": "a file upstream started shipping\n" };
    const { dir } = fixtureRepo(tree, "v0.1.0", PR_AGENT);
    const r = runWithFakeGh(scriptPath("update-atomaton.ts"), ["--repo", "owner/repo"], {
      cwd: dir,
      env: { ATOMATON_UPDATE_TOKEN: "tok" },
      rules: [...dispatchRules(), ...rules("v0.2.0", { target, notice: 12 })],
    });
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call[0] === "workflow")).toEqual([]);
  });
});

/**
 * The one setting the run reads back OFF THE TREE it has just written is the
 * collision policy: it is read at the pull request, after apply, commit and push,
 * rather than carried in from whoever started the run. When that file is itself a
 * path both sides changed, what the run reads is a config.yaml carrying conflict
 * markers — and the parse used to take the run down between the push and the pull
 * request, leaving a marker-carrying branch, no pull request and nobody told (#638).
 */
describe("an update whose own config.yaml collided", () => {
  const CONFIG = ".github/atomaton/config.yaml";
  /**
   * `pr-agent`, so a policy that WAS read would dispatch `engineer`. A test tree on
   * the default mode could not tell "could not read it" from "read it, nothing to do".
   */
  const CONFIG_BASE = "base_branch: main\ndeploy: {}\nupdate:\n  on_new_release: pr-agent\nagents:\n  on_update_conflict: engineer\n";
  // Both sides change the same line, so `git merge-file` collides: the markers in
  // the tree below are a real three-way merge's, not a hand-written fixture.
  const CONFIG_TREE = CONFIG_BASE.replace("base_branch: main", "base_branch: trunk");
  const CONFIG_TARGET = CONFIG_BASE.replace("base_branch: main", "base_branch: mainline");

  test("the pull request is opened and a person is told, instead of the run dying on the parse", () => {
    const { dir } = fixtureRepo(BASE_FILES, "v0.1.0", CONFIG_TREE);
    const r = runWithFakeGh(scriptPath("update-atomaton.ts"), ["--repo", "owner/repo"], {
      cwd: dir,
      env: { ATOMATON_UPDATE_TOKEN: "tok" },
      rules: [
        ...dispatchRules(),
        ...rules("v0.2.0", {
          base: { ...BASE_FILES, [CONFIG]: CONFIG_BASE },
          target: { ...TARGET_FILES, [CONFIG]: CONFIG_TARGET },
          notice: 12,
        }),
      ],
    });
    expect(r.status).toBe(0);

    // The pull request exists and carries the collision; nothing merged itself.
    const created = r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "create");
    expect(created).toHaveLength(1);
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "merge")).toEqual([]);
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "checks")).toEqual([]);

    const body = (created[0] ?? [])[(created[0] ?? []).indexOf("--body") + 1] ?? "";
    expect(body).toContain(`\`${CONFIG}\``);
    expect(body).toContain("needs a decision");

    // The markers are in the committed file the run could not read back.
    expect(readFileSync(join(dir, CONFIG), "utf8")).toContain("<<<<<<<");

    // `pr-agent` starts `engineer` only when the policy was read; unreadable is
    // nobody started, which is what `issue` and `pr` do.
    expect(r.ghCalls.filter((call) => call[0] === "workflow")).toEqual([]);

    // The thread that asked is told where the decision is, and the notice stays
    // open: no merge happened, so its promise is still unkept.
    const comments = r.ghCalls.filter((call) => call[0] === "issue" && call[1] === "comment");
    expect(comments).toHaveLength(1);
    const comment = (comments[0] ?? [])[(comments[0] ?? []).indexOf("--body") + 1] ?? "";
    expect(comment).toContain(`\`${CONFIG}\``);
    expect(comment).toContain("#9");
    expect(comment).toContain("nothing merges until someone does");
    expect(r.ghCalls.filter((call) => call[0] === "issue" && call[1] === "close")).toEqual([]);

    // And the log says why no agent was started, rather than silently dropping it.
    expect(r.stderr).toContain("config.yaml could not be read");
  });
});

describe("an update that is nothing but a name", () => {
  test("a target whose contents match the tree's release changes nothing and opens nothing", () => {
    const { dir, bare } = fixtureRepo(BASE_FILES, "v0.1.0");
    // The target zip's manifest names the same release the tree came from, so the
    // plan is empty however the tag is spelled.
    const r = runWithFakeGh(scriptPath("update-atomaton.ts"), ["--repo", "owner/repo"], {
      cwd: dir,
      env: { ATOMATON_UPDATE_TOKEN: "tok" },
      rules: [
        { match: ["repos/yuma-seno/atomaton/releases/latest"], stdout: "v0.2.0" },
        { match: ["v0.1.0", "release", "download", "-D"], writes: [{ name: ASSET_NAME, from: zipOf("base.zip", "v0.1.0", BASE_FILES) }] },
        { match: ["v0.2.0", "release", "download", "-D"], writes: [{ name: ASSET_NAME, from: zipOf("target.zip", "v0.1.0", BASE_FILES) }] },
        { match: ["repos/owner/repo"], stdout: "main" },
      ],
    });
    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call[0] === "pr" || call[0] === "issue")).toEqual([]);
    expect(pushedTip(bare, updateBranchFor("v0.2.0"))).toBeNull();
  });
});

/**
 * The branch the push lands on, read before it is written.
 *
 * One release can be noticed twice — the release workflow applies it inline and the
 * notice dispatches the same update — and both runs commit the same tree under
 * different commits. The push is a `--force`, so without reading the branch first the
 * second run replaces the first's commit, and a resolver's commit on that branch with
 * it. That is a tree nobody can tell apart and a commit nobody can use: a run checked
 * out on the losing one has no way to publish. #1026 measured it.
 */
describe("the branch the push lands on", () => {
  const BRANCH = updateBranchFor("v0.2.0");

  /**
   * A checkout whose update branch already carries a commit this run cannot reproduce.
   *
   * A resolver's work on the branch — the one tree the plan will never produce again —
   * so every run against this fixture stands down at the remote head.
   */
  function branchHoldingAResolversCommit(): { dir: string; bare: string; tip: string } {
    const { dir, bare } = fixtureRepo(BASE_FILES, "v0.1.0");
    gitIn(dir, ["switch", "-q", "-c", BRANCH]);
    writeFileSync(join(dir, CHECK), "check: resolved by hand\n");
    gitIn(dir, [
      "-c", "user.name=resolver", "-c", "user.email=resolver@example.test",
      "commit", "-q", "-am", "resolve the collision",
    ]);
    gitIn(dir, ["push", "--quiet", "origin", BRANCH]);
    gitIn(dir, ["switch", "-q", "main"]);
    const tip = pushedTip(bare, BRANCH);
    if (tip === null) throw new Error("the fixture's resolver commit is not on the branch");
    return { dir, bare, tip };
  }

  test("a second run for the same release stands down instead of replacing the first commit", () => {
    // Two checkouts of the same tree, as the two entrances have: the trees are
    // identical and the commits that apply them are not.
    const first = fixtureRepo(BASE_FILES, "v0.1.0");
    expect(run(first.dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }).status).toBe(0);
    const tip = pushedTip(first.bare, BRANCH);
    expect(tip).not.toBeNull();

    const second = fixtureRepo(BASE_FILES, "v0.1.0");
    // The two entrances run in their own checkouts, so their base commits are never the
    // same object even when the tree is: amend keeps the tree and moves the commit.
    gitIn(second.dir, [
      "-c", "user.name=fixture", "-c", "user.email=fixture@example.test",
      "commit", "-q", "--amend", "-m", "seed, second checkout",
    ]);
    gitIn(second.dir, ["remote", "set-url", "origin", first.bare]);
    const r = run(second.dir, [], { ATOMATON_UPDATE_TOKEN: "tok" });
    expect(r.status).toBe(0);

    // The shape that made the force-push destructive: same tree, different commit.
    expect(gitIn(second.dir, ["rev-parse", "HEAD"]).trim()).not.toBe(tip ?? "");
    expect(gitIn(second.dir, ["rev-parse", "HEAD^{tree}"]).trim()).toBe(
      gitIn(first.dir, ["rev-parse", "HEAD^{tree}"]).trim(),
    );

    expect(pushedTip(first.bare, BRANCH), "the first run's commit is still the branch").toBe(tip);
    expect(r.stderr).toContain("standing down");

    // The stand-down is at the push, not at the pull request: the same tree is already
    // on its way, so this run carries on to the pull request and its checks.
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] === "create")).toHaveLength(1);
  });

  test("a branch carrying a commit this run did not make is left alone", () => {
    const { dir, bare, tip } = branchHoldingAResolversCommit();

    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" });
    expect(r.status).toBe(0);
    expect(pushedTip(bare, BRANCH), "the resolver's commit is still the branch").toBe(tip);
    expect(r.stderr).toContain("holds a tree this run did not produce");
    // Nothing describes a tree the branch does not hold: no pull request was opened
    // or rewritten from this run's plan.
    expect(r.ghCalls.filter((call) => call[0] === "pr" && (call[1] === "create" || call[1] === "edit"))).toEqual([]);
  });

  /**
   * Where a stood-down run says why (#1202).
   *
   * It pushes nothing, opens nothing and merges nothing, so the log used to be the only
   * record — and nobody watching the update reads an Actions log. The reason and the next
   * step go to the thread that asked, else the notice, else nowhere.
   */
  test("the thread that asked is told the reason and the next step", () => {
    const { dir } = branchHoldingAResolversCommit();

    // A notice stands open as well, so a run that told it instead of the thread that asked
    // is a run this test sees.
    const r = run(dir, ["--source", "31"], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 });
    expect(r.status).toBe(0);

    const writes = commentWrites(r.ghCalls);
    expect(writes.map((write) => write.number)).toEqual(["31"]);
    expect(writes[0]?.body).toContain("holds a tree this run did not produce");
    expect(writes[0]?.body, "and what a person does about it").toContain(`Deleting \`${BRANCH}\``);
    // Nothing stands on this branch, so the delete really is the clean slate the old
    // advice promised -- and the comment says which condition makes it one.
    expect(writes[0]?.body).toContain("while nothing has been opened on the branch");
  });

  test("with nobody asking, the open notice is told instead", () => {
    const { dir } = branchHoldingAResolversCommit();

    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 });
    expect(r.status).toBe(0);

    const writes = commentWrites(r.ghCalls);
    expect(writes.map((write) => write.number)).toEqual(["12"]);
    expect(writes[0]?.body).toContain("holds a tree this run did not produce");
    expect(writes[0]?.body).toContain(`Deleting \`${BRANCH}\``);
    expect(writes[0]?.body).toContain("while nothing has been opened on the branch");
  });

  /**
   * The advice and the decline rule, in the order a person follows them (#1227's review).
   *
   * A stand-down used to end with "delete the branch and run the update again". That is
   * no longer a retry when a pull request stands on the branch: deleting it closes the
   * pull request, and a close without a merge is how the update now reads "this version
   * was declined". So the advice would end the version it was trying to re-apply, and the
   * branch it sends the person to delete is one the update never creates again.
   *
   * This pins both halves: the stand-down names the way that works (finish it on the
   * branch) and says what a delete costs, and the run after the delete reads the closed
   * pull request and leaves the version alone rather than re-applying it.
   */
  test("a stood-down branch whose pull request stands is not reset by deleting it", () => {
    const { dir, bare, tip } = branchHoldingAResolversCommit();
    const standing = run(dir, ["--source", "31"], { ATOMATON_UPDATE_TOKEN: "tok" }, { openPr: 4 });
    expect(standing.status).toBe(0);
    expect(pushedTip(bare, BRANCH), "a standing pull request does not make the branch this run's").toBe(tip);

    const said = commentWrites(standing.ghCalls);
    expect(said.map((write) => write.number)).toEqual(["31"]);
    const body = said[0]?.body ?? "";
    expect(body).toContain("holds a tree this run did not produce");
    // The way that works, named: finish it on the branch and merge the pull request that
    // is standing on it, by hand.
    expect(body).toContain("merge #4");
    expect(body, "and why the delete is not a retry here").toContain(`Deleting \`${BRANCH}\` is not a reset`);
    expect(body).toContain("closes #4");
    expect(body, "the advice that would end the version is not given").not.toContain("run the update again");

    // A person does what that advice used to say. GitHub closes the pull request with the
    // branch, and the closed pull request is the answer the next run gets.
    gitIn(dir, ["push", "--quiet", "origin", "--delete", BRANCH]);
    expect(pushedTip(bare, BRANCH)).toBeNull();

    const next = fixtureRepo(BASE_FILES, "v0.1.0");
    gitIn(next.dir, ["remote", "set-url", "origin", bare]);
    const after = run(next.dir, ["--source", "31"], { ATOMATON_UPDATE_TOKEN: "tok" }, { closedPr: 4 }, [
      { match: ["api", "repos/owner/repo/issues/31/comments"], stdout: "[]" },
    ]);
    expect(after.status).toBe(0);
    expect(pushedTip(bare, BRANCH), "a declined version does not get its branch back").toBeNull();
    expect(
      after.ghCalls.filter((call) => call[0] === "pr" && call[1] !== "list"),
      "and no pull request is opened over it",
    ).toEqual([]);
    expect(after.stderr).toContain("declined");

    // The news a person gets afterwards is the decline, not another round of the same
    // stand-down: this is what the delete turned out to mean.
    const told = commentWrites(after.ghCalls);
    expect(told).toHaveLength(1);
    expect(told[0]?.body).toContain("was declined here: pull request #4 was closed without being merged");
  });

  test("with neither, nothing is posted and the log is the whole of it", () => {
    const { dir } = branchHoldingAResolversCommit();

    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" });
    expect(r.status).toBe(0);

    expect(commentWrites(r.ghCalls)).toEqual([]);
    expect(r.stderr).toContain("holds a tree this run did not produce");
  });

  /**
   * The notice re-dispatches this update hourly while the branch stands, and without a
   * check the same report lands every hour on the thread a person is already reading
   * (#1223). The thread is read before the write, and the identical words already on it
   * are the report — the second run posts nothing.
   */
  test("the same stand-down is not posted a second time onto the thread that asked", () => {
    const { dir } = branchHoldingAResolversCommit();
    // No pull request stands in this fixture, so the words are the no-pull-request ones.
    const said = branchDisagreementComment("v0.2.0", BRANCH, 0);

    const r = run(dir, ["--source", "31"], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 }, [
      {
        match: ["api", "repos/owner/repo/issues/31/comments"],
        notMatch: ["POST"],
        stdout: JSON.stringify([{ id: 1, body: said }]),
      },
    ]);
    expect(r.status).toBe(0);
    expect(commentWrites(r.ghCalls), "the report is already on #31").toEqual([]);
  });

  test("the same stand-down is not posted a second time onto the notice either", () => {
    const { dir } = branchHoldingAResolversCommit();
    // No pull request stands in this fixture, so the words are the no-pull-request ones.
    const said = branchDisagreementComment("v0.2.0", BRANCH, 0);

    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 }, [
      {
        match: ["api", "repos/owner/repo/issues/12/comments"],
        notMatch: ["POST"],
        stdout: JSON.stringify([{ id: 1, body: said }]),
      },
    ]);
    expect(r.status).toBe(0);
    expect(commentWrites(r.ghCalls), "the report is already on #12").toEqual([]);
  });

  /** The check reads the words, not the thread: different words are a different report. */
  test("a stand-down whose words are not on the thread yet is still posted", () => {
    const { dir } = branchHoldingAResolversCommit();

    const r = run(dir, ["--source", "31"], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 }, [
      {
        match: ["api", "repos/owner/repo/issues/31/comments"],
        notMatch: ["POST"],
        stdout: JSON.stringify([{ id: 1, body: "a different comment entirely" }]),
      },
    ]);
    expect(r.status).toBe(0);
    const writes = commentWrites(r.ghCalls);
    expect(writes.map((write) => write.number)).toEqual(["31"]);
    expect(writes[0]?.body).toContain("holds a tree this run did not produce");
  });

  /**
   * A thread that cannot be read is answered anyway: the report reaching a person is
   * worth more than the dedupe is, and the next hour's run still dedupes what this one
   * posts.
   */
  test("a thread that cannot be read is answered, rather than the report being dropped", () => {
    const { dir } = branchHoldingAResolversCommit();

    const r = run(dir, ["--source", "31"], { ATOMATON_UPDATE_TOKEN: "tok" }, { notice: 12 }, [
      { match: ["api", "repos/owner/repo/issues/31/comments"], code: 1, stderr: "gh: Not Found (HTTP 403)" },
    ]);
    expect(r.status).toBe(0);
    expect(commentWrites(r.ghCalls).map((write) => write.number)).toEqual(["31"]);
    expect(r.stderr).toContain("could not read #31");
  });

  test("a branch the origin does not hold yet is pushed, as it always was", () => {
    const { dir, bare } = fixtureRepo(BASE_FILES, "v0.1.0");
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" });
    expect(r.status).toBe(0);
    expect(pushedTip(bare, BRANCH)).toBe(gitIn(dir, ["rev-parse", "HEAD"]).trim());
  });

  test("an origin that cannot be read is a red run, not a push over what it holds", () => {
    const { dir, bare } = fixtureRepo(BASE_FILES, "v0.1.0");
    // Not a missing branch: the remote itself is unreadable, so what the branch holds
    // is unknown — and a ref this run could not read is not one it may replace.
    gitIn(dir, ["remote", "set-url", "origin", join(dir, "not-a-repository.git")]);
    const r = run(dir, [], { ATOMATON_UPDATE_TOKEN: "tok" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`could not read ${BRANCH} from origin`);
    expect(pushedTip(bare, BRANCH)).toBeNull();
    // The `pr list` read is the run's first question now (a declined version is not
    // applied at all), so what this pins is that no pull request was WRITTEN.
    expect(r.ghCalls.filter((call) => call[0] === "pr" && call[1] !== "list")).toEqual([]);
  });
});

/**
 * The push argv, asserted as argv.
 *
 * The fixture above pushes to a bare repository over a file path, which takes the
 * other branch of `pushArgs` and cannot see a credential at all. Which credentials
 * a push carries is decided entirely in the argv, so that is what these read:
 * a checkout's `http.https://github.com/.extraheader` is reset, or it authenticates
 * the push as the run's own token and a `contents: read` job gets a 403.
 */
describe("the push argv", () => {
  const BRANCH = "atomaton/update-v0.24.0";
  // Through the boundary, not as a literal: `pushArgs` takes the update lane's own type,
  // because a push made as the workflow's token starts no `push` event at all.
  const TOKEN = updateTokenFromEnv({ ATOMATON_UPDATE_TOKEN: "ATOMATON_TOKEN" });
  if (TOKEN === null) throw new Error("the fixture secret is empty");

  test("a GitHub https remote is pushed with the update token, the checkout's header reset", () => {
    expect(pushArgs("https://github.com/owner/repo", TOKEN, BRANCH)).toEqual([
      "-c",
      "http.extraheader=",
      "-c",
      "http.https://github.com/.extraheader=",
      "push",
      "--force",
      "https://x-access-token:ATOMATON_TOKEN@github.com/owner/repo",
      `HEAD:refs/heads/${BRANCH}`,
    ]);
  });

  test("a `.git` suffix is not carried into the URL the token is put in", () => {
    expect(pushArgs("https://github.com/owner/repo.git", TOKEN, BRANCH)).toContain(
      "https://x-access-token:ATOMATON_TOKEN@github.com/owner/repo",
    );
  });

  test("a remote that is not GitHub https keeps the checkout's own credentials", () => {
    // A test's file remote, and an SSH remote the checkout already carries: the
    // update token is not this run's to add there, and no header is reset.
    for (const url of ["/tmp/atomaton-fixture/remote.git", "git@github.com:owner/repo.git"]) {
      expect(pushArgs(url, TOKEN, BRANCH)).toEqual([
        "push",
        "--force",
        url,
        `HEAD:refs/heads/${BRANCH}`,
      ]);
    }
  });
});
