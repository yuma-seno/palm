#!/usr/bin/env bun
/**
 * scan-secrets.ts — scan this branch's own commits for leaked credentials.
 *
 * Shipped as a default check, and it is the one kind of verification a template
 * can hand every adopter: a credential is a credential in every language, so
 * this needs to know nothing about what the project is written in. The commands
 * beside it in `checks.jobs` are the project's own and only the project can
 * write them.
 *
 * ## Why this branch's commits and not the history
 *
 * An old finding is not something this pull request can fix, and failing every
 * pull request over one teaches people to ignore the check — which costs more
 * than the check was ever worth. Scan history deliberately, by hand, when you
 * want to know. This exists to stop a credential being added today.
 *
 * That is also what makes it safe to turn on by default in a repository that
 * already has years of commits behind it. It cannot fire on anything that was
 * already there.
 *
 * ## Why the latest gitleaks rather than a pinned one
 *
 * The value of a secret scanner is its rule set, and pinning freezes it at
 * whatever was current the day someone wrote the number down. A project that
 * would rather review each update can pin it here.
 *
 * ## When it cannot run, it fails
 *
 * A required check is read as a verdict: green means this branch was looked at and
 * had nothing in it. So every way of not looking ends in `::error::` and a non-zero
 * exit — no base to compare against, a fetch that failed, no merge base, gitleaks
 * itself unreachable. The reason the old shape gave for passing is right and is kept:
 * "GitHub was busy" is not "this pull request added a credential". It is carried
 * inside the failure line rather than used to avoid one, so the reader of a red check
 * is told that nothing was scanned instead of being told nothing at all.
 *
 * "Nothing to scan" is a different answer, and it is measured rather than assumed: a
 * range that adds no commit passes, with the count in the log. That is what keeps a
 * dispatch on the base branch green while an unmeasurable range stays red
 * (`adapters/github/branch-reads.ts` states the rule — not finding and not being able
 * to look are different answers, and only one of them means go ahead).
 *
 * Usage:
 *   scan-secrets.ts
 */
import { gh, gitRun, type RunResult } from "../../adapters/github/gh.ts";
import { baseBranch as repositoryBaseBranch } from "../../adapters/github/branch-reads.ts";
import { defineScript } from "./lib/script-ref.ts";

export const ref = defineScript(import.meta.url);

/** The branch this work is measured against, or the reason nobody could name one. */
export type BaseRead =
  | { readonly known: true; readonly branch: string }
  | { readonly known: false; readonly why: string };

/**
 * The commits this branch adds, or the reason they could not be worked out.
 *
 * `known: false` is a measurement that did not happen, never a range that turned out
 * to be empty. An empty branch — a dispatch on the base itself — is `known: true`
 * with a range whose commit count is zero, and only the count tells the two apart.
 */
export type RangeRead =
  | { readonly known: true; readonly range: string }
  | { readonly known: false; readonly why: string };

/**
 * What the scan reaches, so its decisions can be replayed without a checkout, a
 * `git` history or a network.
 *
 * The defaults are the real ones; a test hands in answers for one failure path and
 * leaves every other behaviour untouched.
 */
export interface ScanDeps {
  /** `git`, run in the checkout being scanned. */
  readonly git: (...args: string[]) => RunResult;
  /** `gh`, asked for the latest gitleaks release. */
  readonly gh: (...args: string[]) => RunResult;
  /** A command with stdout and stderr inherited; its exit code. */
  readonly run: (cmd: string[]) => number;
  /** Where `GITHUB_BASE_REF` is read. */
  readonly env: NodeJS.ProcessEnv;
  /** The project's own base, when the event named none. */
  readonly projectBase: () => BaseRead;
  /** One line of the log the check leaves behind. */
  readonly out: (line: string) => void;
  /** One workflow command (`::error::…`) or diagnostic. */
  readonly err: (line: string) => void;
}

/**
 * The branch this work is measured against, or the reason nobody could say.
 *
 * The pull request's own base when the event carried one — that is the fact this
 * particular run is about, and it outranks any setting. Then the project's base
 * (`repositoryBaseBranch`): `base_branch` from config.yaml, or origin's default
 * branch when nobody set one, which is the relationship read in one place for every
 * caller.
 */
export function baseBranch(env: NodeJS.ProcessEnv, projectBase: () => BaseRead): BaseRead {
  const fromEvent = (env.GITHUB_BASE_REF ?? "").trim();
  if (fromEvent) return { known: true, branch: fromEvent };
  return projectBase();
}

/** The commits this branch adds, as a range gitleaks can be pointed at. */
export function branchRange(base: BaseRead, git: ScanDeps["git"]): RangeRead {
  // `atomaton-check.yml` checks out shallow, and a merge base cannot be computed
  // from one commit. Tolerated rather than required: a repository that is
  // already complete refuses to unshallow, which is not a failure.
  git("fetch", "--quiet", "--unshallow", "origin");

  // A pull request sets GITHUB_BASE_REF; a dispatch -- the agent path -- does not,
  // and the branches start from what this project calls its base.
  //
  // This used to read `GITHUB_BASE_REF || ATOMATON_BASE_BRANCH || "main"`. Nothing
  // sets `ATOMATON_BASE_BRANCH` and nothing documents it: it was `ATOMA_BASE_BRANCH`
  // before the rename and survived the audit as a name with no writer. And `"main"`
  // was a guess standing in for a value this repository already holds -- on a project
  // whose base is `develop`, every dispatched scan computed its range against a branch
  // the work does not come from, and either found nothing or scanned the wrong commits.
  if (!base.known) return { known: false, why: base.why };

  if (git("fetch", "--quiet", "origin", base.branch).code !== 0) {
    return { known: false, why: `could not fetch '${base.branch}' from origin, so there is no range to scan` };
  }
  const mergeBase = git("merge-base", "FETCH_HEAD", "HEAD");
  if (mergeBase.code !== 0 || !mergeBase.stdout.trim()) {
    return { known: false, why: `git found no merge base with '${base.branch}', so there is no range to scan` };
  }
  return { known: true, range: `${mergeBase.stdout.trim()}..HEAD` };
}

function run(cmd: string[]): number {
  return Bun.spawnSync({ cmd, stdout: "inherit", stderr: "inherit" }).exitCode ?? 1;
}

/**
 * The one line a scan that did not run leaves: what did not happen, that it is not a
 * verdict on this branch, and what would let it run. The distinction is carried inside
 * the failure rather than used to avoid one — a required check that stays green when
 * it never looked is the shape this check exists to refuse.
 */
function didNotRun(deps: ScanDeps, cause: string): number {
  deps.err(
    `::error::${cause}; the scan did not run, so nothing was looked at and nothing was found — ` +
      "this is not a credential in this branch. Re-run this check to scan the branch.",
  );
  return 1;
}

/** Scan the branch and answer the exit code the job should end with. */
export function scanSecrets(deps: ScanDeps): number {
  const range = branchRange(baseBranch(deps.env, deps.projectBase), deps.git);
  if (!range.known) return didNotRun(deps, range.why);

  deps.out(`Scanning ${range.range}`);
  const counted = deps.git("rev-list", "--count", range.range);
  const commits = counted.code === 0 ? Number.parseInt(counted.stdout, 10) : Number.NaN;
  if (!Number.isInteger(commits)) return didNotRun(deps, "could not count the commits this branch adds");
  if (commits === 0) {
    deps.out("0 commits: nothing this branch adds");
    return 0;
  }

  const release = deps.gh("api", "repos/gitleaks/gitleaks/releases/latest", "--jq", ".tag_name");
  if (release.code !== 0 || !release.stdout.trim()) {
    return didNotRun(deps, `could not resolve the latest gitleaks release (gh exited ${release.code})`);
  }
  const tag = release.stdout.trim();
  const url = `https://github.com/gitleaks/gitleaks/releases/download/${tag}/gitleaks_${tag.replace(/^v/, "")}_linux_x64.tar.gz`;

  // `pipefail` is what makes a failed `curl` fail the download: without it the pipeline
  // reports `tar`'s exit code, so a body that never arrived unpacks to nothing and a
  // half-downloaded binary reads as a success.
  if (deps.run(["bash", "-c", `set -o pipefail; curl -sSfL "${url}" | tar -xz -C /tmp gitleaks`]) !== 0) {
    return didNotRun(deps, `could not download gitleaks ${tag}`);
  }

  const found = deps.run(["/tmp/gitleaks", "git", `--log-opts=${range.range}`, "--redact", "--verbose", "--no-banner", "."]);
  if (found !== 0) {
    deps.err("::error::gitleaks found a credential in this branch's commits. The output above says where.");
    return found;
  }
  return 0;
}

function main(): void {
  const status = scanSecrets({
    git: gitRun,
    gh,
    run,
    env: process.env,
    projectBase: repositoryBaseBranch,
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  });
  if (status !== 0) process.exit(status);
}

if (import.meta.main) main();
