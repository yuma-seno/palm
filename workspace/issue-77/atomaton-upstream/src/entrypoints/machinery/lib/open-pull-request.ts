/**
 * open-pull-request.ts — the pull request standing on a head branch, as both halves of
 * the update lane ask it.
 *
 * The update run asks before it opens one, so a second run edits the pull request it
 * already made instead of failing on a duplicate. The notice asks before it dispatches
 * an update at all, so an hourly cron does not start a run per hour for a release that
 * is still waiting on one pull request.
 *
 * The answer is which of three things the branch holds — an open pull request, one a
 * person closed without merging it, or none — and never an exception: a read that fails
 * is not evidence that no pull request exists, so each caller gets to decide -- the
 * update opens or edits as though none is there (which is recoverable), and the notice
 * dispatches rather than silently skipping a release.
 *
 * ## Why a closed pull request is a separate answer
 *
 * Closing a pull request without merging it is the one thing a person can do to an
 * update that leaves no trace the machinery can act on: the branch still holds the
 * plan, and the next run's question — "is there a pull request open?" — is answered
 * no. So the run reopened the same branch and merged it as soon as its checks were
 * green, which is how a declined version came back (#1227). Answering `closed`
 * separately is what lets both callers read the close as the decision it is; how they
 * say so is theirs (`lib/declined-update.ts` is the sentence once, for both).
 *
 * A MERGED pull request is not that decision: it is the release already applied, and
 * the tree being on the target is what ends the run long before this is asked. It is
 * excluded rather than answered, because a merged pull request is not something to
 * redo OR to decline.
 *
 * ## Why the token is required, and why it is this token
 *
 * The read is made as the update lane's credential, and it takes an `UpdateToken`
 * rather than a `string`. A workflow that declares `permissions` gets `none` for every
 * scope it does not list, and `atomaton-new-release.yml` declares no `pull-requests`:
 * on a private repository its own token cannot list pull requests at all. The refusal
 * would come back as this function's `none` -- "no pull request is on the branch" -- and
 * the cron would dispatch the same update every hour for as long as the release is
 * waiting.
 *
 * That is why there is no default and no fallback: `token = ""` reading as the ambient
 * identity meant a caller who forgot the argument, or a repository whose secret was
 * empty, got an answer that looked like a clean "none" and was a refused question. The
 * type makes the missing argument a compile error, and the caller that has no secret
 * decides what to do about it in its own words (`update-atomaton.ts` exits, the notice
 * warns and writes its notice).
 *
 * ## Whose pull request it is
 *
 * `gh pr list --head <branch>` matches a branch NAME, and a branch name is not unique
 * across a repository and its forks: every fork can hold `atomaton/update-<tag>`
 * (`update-branch.ts`), and a pull request opened from it lands in this repository's
 * list. The update would then rewrite that pull request's title and body with
 * `gh pr edit` and merge it, which is somebody else's work. So the answer says whose
 * branch each pull request's head is -- `isCrossRepository` is false exactly when the
 * head branch lives in this repository, the same fact `lib/pr-head-branch.ts` refuses a
 * checkout on -- and only that one counts. A fork's pull request is answered as "none",
 * so the caller opens its own rather than editing that one.
 */
import { ghReadAs } from "../../../adapters/github/gh.ts";
import type { UpdateToken } from "../../../adapters/github/update-token.ts";

/** One entry of `gh pr list --json number,isCrossRepository,state`, as GitHub sent it. */
interface ListedPullRequest {
  number?: unknown;
  isCrossRepository?: unknown;
  state?: unknown;
}

/** What a head branch holds, as the update lane has to tell it apart. */
export type PrOnHead =
  | { readonly kind: "open"; readonly number: number }
  | { readonly kind: "closed"; readonly number: number }
  | { readonly kind: "none" };

/** The answer for a branch with neither: also the answer to a read that failed. */
const NONE: PrOnHead = { kind: "none" };

export function prOnHead(repo: string, branch: string, token: UpdateToken): PrOnHead {
  const argv = [
    // `all`, not `open`: a closed pull request is the answer that stops a declined
    // version from being opened again, and an open-only read cannot see it (#1227).
    "pr", "list", "--repo", repo, "--head", branch, "--state", "all",
    "--json", "number,isCrossRepository,state",
  ];
  const result = ghReadAs(token, ...argv);
  if (result.code !== 0) {
    // Named rather than swallowed: "none" is the answer that dispatches an update (or
    // opens a pull request), so the reason it was given belongs in the log of the run
    // that acted on it.
    const why = (result.stderr || result.stdout).split("\n")[0] ?? "";
    console.error(`WARN could not list pull requests on ${branch}: ${why || `gh exited ${result.code}`}`);
    return NONE;
  }
  let parsed: ListedPullRequest[];
  try {
    const decoded: unknown = JSON.parse(result.stdout || "[]");
    if (!Array.isArray(decoded)) return NONE;
    parsed = decoded as ListedPullRequest[];
  } catch {
    return NONE;
  }
  let open = 0;
  let closed = 0;
  for (const pr of parsed) {
    const number = Number(pr.number ?? 0);
    if (!Number.isInteger(number) || number <= 0) continue;
    // `!== false` skips a field GitHub did not send as well as a fork's: a pull request
    // this read cannot place in this repository is not one it may hand to a caller that
    // edits it -- or one whose close may stand for this repository's decision.
    if (pr.isCrossRepository !== false) {
      // Named, because a run that opens a pull request over somebody else's same-named
      // branch looks like a duplicate-avoidance failure otherwise.
      console.error(
        `WARN ignoring pull request #${number} on ${branch}: its head branch is not in ${repo}`,
      );
      continue;
    }
    // Applied, not declined, and the tree being on the target is what ends an update
    // before this is asked. `MERGED` is `gh`'s word for it; GitHub's own API leaves a
    // merged pull request's state at `CLOSED`, and the CLI is what maps that.
    if (pr.state === "MERGED") continue;
    if (pr.state === "OPEN") {
      if (open === 0) open = number;
    } else if (pr.state === "CLOSED") {
      if (closed === 0) closed = number;
    }
    // A state this read cannot place is evidence of neither, and the listing is
    // ordered newest first: an entry it cannot read is skipped rather than letting a
    // guess at it decide that a version was declined.
  }
  // An open pull request outranks a closed one on the same branch: it is the one a
  // person reopened, and it is where the update resumes.
  if (open > 0) return { kind: "open", number: open };
  if (closed > 0) return { kind: "closed", number: closed };
  return NONE;
}
