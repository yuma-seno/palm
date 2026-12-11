/**
 * merge-execution.ts — the one place a merge is made.
 *
 * ## Why one place
 *
 * There were three, and one of them asked whether the merge was allowed. `merge_pr`
 * gathered the signals and called `decideMergeReadiness` before it merged; the update
 * machinery waited for a check of its own and then ran `gh pr merge`; the release
 * workflow waited for the same check in bash and ran `gh pr merge` from a step. The
 * gate is what stops an agent merging a change to the machinery it runs on, and two of
 * the three paths went around it — not by deciding against it, but by never asking.
 *
 * So the call itself lives here, and this function asks. Not "the callers must
 * remember": the merge API is invoked in this file and nowhere else, which
 * `tests/contract/merge-sites.test.ts` enforces across `src/**` and every workflow.
 * A fourth path is now a call to `executeMerge`, and `executeMerge` cannot reach the
 * API without a verdict.
 *
 * ## The two actors, and what the second one may do
 *
 * `actor` is who is merging. An agent's merge is bounded by `merge.policy`, by
 * `merge.governed_paths` and by the project's `merge.gates`; the machinery's is the
 * update and the release, which change governed paths by design — see the `merge`
 * paragraph in `.github/atomaton/config.yaml`.
 *
 * That exemption is bounded by the pull request instead: the machinery merges only
 * one it could have opened itself. See `machineryMayMerge`.
 *
 * ## What is deliberately not here
 *
 * The post-merge handoff — which issue the merged pull request delivers, whether to
 * close it or re-invoke the agent that started the work. That is `merge_pr`'s alone
 * (`domain/work/handoff.ts`), and it is about the tree rather than about the merge.
 */

import { gh, ghAs, ghRead, ghReadAs } from "./gh.ts";
import type { UpdateToken } from "./update-token.ts";
import { gatherMergeSignals, type PullRequestRefs } from "./merge-signals.ts";
import { dispatchCd } from "../actions/dispatch-targets.ts";
import {
  decideMergeReadiness,
  formatBlockers,
  type MergeActor,
  type MergeReadiness,
  type MergeSignals,
} from "../../domain/delivery/merge-readiness.ts";

function log(message: string): void {
  console.error(`[atomaton-merge] ${message}`);
}

export interface MergeRequest {
  repo: string;
  number: number;
  /** Who is asking. See `MergeActor` for what the two answers change. */
  actor: MergeActor;
  /**
   * The identity to merge as, for a caller that must act as one the workflow does not
   * hold — the update machinery's token. Absent means the ambient `GH_TOKEN`.
   *
   * `UpdateToken` and not `string`: this is one of the update lane's four writes, and
   * swapping the workflow's own token in — which merges without starting the check or
   * the deploy — is a type error rather than a silent no-event merge.
   */
  token?: UpdateToken;
  /**
   * What to do when a read fails hard enough that no verdict is possible. Injected
   * rather than imported so each caller keeps ownership: an MCP server turns it into a
   * tool error, a workflow step into a red step.
   */
  throwOnFailure: (message: string) => never;
}

/**
 * What happened, in the terms the callers act on.
 *
 * `not-ready` is the gate's answer, with the blockers to report; `refused` is a merge
 * that was allowed and did not happen — the machinery's identity check, or the API
 * itself. The difference is what `merge_pr` must do with it: a `not-ready` answer is
 * the tool result an agent reads, and a `refused` one is the error it must not see as
 * a verdict.
 */
export interface MergeExecution {
  signals: MergeSignals;
  refs: PullRequestRefs;
  readiness: MergeReadiness;
  stage: "not-ready" | "refused" | "merged";
  /** Why it did not merge: the blockers numbered, or one sentence. Empty when merged. */
  detail: string;
}

/**
 * Merge one pull request, through the gate, or do not merge it.
 *
 * The order is the invariant: signals, then the verdict, then — only on `ready` — the
 * call. Nothing here can merge first and report afterwards, and nothing outside this
 * module can merge at all.
 */
export function executeMerge(request: MergeRequest): MergeExecution {
  const { repo, number, actor, token } = request;

  const { signals, refs } = gatherMergeSignals(repo, number, request.throwOnFailure);
  const readiness = decideMergeReadiness(signals, actor);
  if (!readiness.ready) {
    log(`refusing #${number} (as ${actor}): ${readiness.blockers.map((b) => b.kind).join(", ")}`);
    return { signals, refs, readiness, stage: "not-ready", detail: formatBlockers(readiness.blockers) };
  }

  if (actor === "machinery") {
    const permission = machineryMayMerge(signals, refs, () => mergeIdentity(token));
    if (!permission.ok) {
      log(`refusing #${number} for the machinery: ${permission.detail}`);
      return { signals, refs, readiness, stage: "refused", detail: permission.detail };
    }
  }

  // A merge commit, so the commit that is released is the commit that was reviewed.
  // Squashing and rebasing both write a NEW commit, and a tag on one of them would not
  // deploy (docs/pipeline/how-it-works.md). The ruleset pins the method as well
  // (`allowed_merge_methods`), so this flag and that file say the same thing; passing it
  // is what keeps them saying it from both ends.
  const argv = ["pr", "merge", String(number), "--repo", repo, "--merge"];
  const result = token === undefined ? gh(...argv) : ghAs(token, ...argv);
  log(`merge #${number}: rc=${result.code}, out=${JSON.stringify(result.stdout)}, err=${JSON.stringify(result.stderr)}`);
  if (result.code) {
    return {
      signals,
      refs,
      readiness,
      stage: "refused",
      detail: `gh pr merge failed (rc=${result.code}): ${result.stderr || result.stdout}`,
    };
  }

  // Only an agent's. The machinery's branches are its own bookkeeping — the release
  // branch and the update branch are pushed again by the next run of the same job —
  // while an issue's branch is what the next piece of work on that issue wants the
  // plain name of. See `deleteMergedBranch`.
  if (actor === "agent") {
    deleteMergedBranch(repo, refs.headRefName);
    // Nothing else will: this merge produced no `push` event, because GitHub starts no
    // workflow run for events the run's own token triggered.
    //
    // The machinery's bridge stays with the machinery, because only the caller knows
    // which token it merged with: `release.yml` merges with `GITHUB_TOKEN` and
    // dispatches the deploy itself a line later, while the update merges with a
    // personal access token whose merge IS a push and needs no bridge at all.
    dispatchCd(refs.baseRefName);
  }

  return { signals, refs, readiness, stage: "merged", detail: "" };
}

/**
 * Whether the machinery may merge this pull request at all.
 *
 * The machinery's merges skip the person-merger half of the gate on purpose (see
 * `decideMergeReadiness`), so what bounds them is not a path list but the pull request
 * itself: only one the machinery could have opened. Two ways to be one, because the two
 * callers merge under different kinds of token:
 *
 *   - **A bot-authored pull request.** The release workflow opens its pull request with
 *     `GITHUB_TOKEN`, so it is the Actions bot's. That identity cannot read itself back
 *     (`GET /user` is a user endpoint), so this is answered from the pull request's own
 *     author, which is the same fact from the other side.
 *   - **A pull request authored by the identity the merge is made as.** The update
 *     machinery opens and merges with `ATOMATON_UPDATE_TOKEN`, a personal access token,
 *     so its pull request is authored by that token's owner — a person, by design. That
 *     token CAN read itself, so the comparison is exact.
 *
 * Anything else is refused. A machinery merge whose identity cannot be read is refused
 * too: the one thing this must never become is a way to merge somebody else's change
 * without the gate, and an unreadable answer is not a yes.
 *
 * `identity` is injected so this is decidable without a token in the loop.
 */
export function machineryMayMerge(
  signals: MergeSignals,
  refs: PullRequestRefs,
  identity: () => string,
): { ok: true } | { ok: false; detail: string } {
  if (signals.authoredByAgent) return { ok: true };
  const mine = identity();
  if (!mine) {
    return {
      ok: false,
      detail:
        "the machinery merges only the pull requests it opened itself, and the identity this merge is made as " +
        "could not be read — so whether this pull request is one of them is unknown",
    };
  }
  if (refs.authorLogin !== "" && refs.authorLogin === mine) return { ok: true };
  return {
    ok: false,
    detail:
      `the machinery merges only the pull requests it opened itself: this one was opened by ` +
      `"${refs.authorLogin || "(an author that could not be read)"}" and the merge is made as "${mine}"`,
  };
}

/**
 * The login the merge will act as, or "" when it could not be read.
 *
 * Read through the retrying pair rather than through `gh`/`ghAs`: this is a read, and
 * a 504 here came back as "the identity could not be read", which refuses a merge the
 * machinery was entitled to make. Which identity is asked is the opposite choice, and
 * the pair keeps both halves of that visible in one line.
 */
function mergeIdentity(token?: UpdateToken): string {
  const read = token === undefined ? ghRead("api", "user") : ghReadAs(token, "api", "user");
  if (read.code) {
    log(`WARN could not read the identity this merge is made as: ${read.stderr || read.stdout}`);
    return "";
  }
  try {
    return (JSON.parse(read.stdout) as { login?: string }).login ?? "";
  } catch {
    log("WARN the identity this merge is made as was not JSON");
    return "";
  }
}

/**
 * Deletes the branch a merged pull request came from.
 *
 * A branch now appears only when a run commits, but an implemented issue still
 * leaves one behind for good, and they accumulate one per issue. Every CHANGE the
 * branch introduced is in the base by the time this runs — not in the form of the
 * branch's own commits, because the merge commits them under `--merge` and the merge
 * commit's tree is what the base holds, but nothing the branch carried is left out
 * of it.
 *
 * Deleting it is also what lets the next piece of work on the same issue take
 * the plain `atomaton/issue-N` name again: with the merged branch gone, nothing is
 * left to count up from, and the new branch is cut from the base rather than
 * from released history — the same outcome the suffix exists to produce.
 *
 * Never fails the merge. The merge is the outcome the agent was asked for, and a
 * branch that outlives it is untidy, not broken.
 */
function deleteMergedBranch(repo: string, branch: string): void {
  if (!branch) return;
  const { code, stderr, stdout } = gh("api", "-X", "DELETE", `repos/${repo}/git/refs/heads/${branch}`);
  if (code) {
    // The merge is done and this does not undo it, but a token that cannot delete
    // a ref is an environment fault -- and this repository accumulated 72 stray
    // branches once already.
    log(`WARN merged, but could not delete the branch ${branch}: ${stderr || stdout}`);
    return;
  }
  log(`deleted merged branch ${branch}`);
}
