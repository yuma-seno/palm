/**
 * issue-branches.ts — lists an issue's branches as they exist on the remote.
 *
 * The I/O half of `domain/work/issue-branch.ts`: that module decides which branch to
 * resume and what to call a new one, this one goes and asks GitHub. Both callers
 * need it — the runner, to resume a branch before the agent starts, and the
 * GitHub MCP server, to name a branch at the first commit — and shared code
 * belongs here rather than in either of them, since a bundled script cannot
 * import another script's entry point.
 */
import { gh } from "./gh.ts";
import { matchingRefsPath, ordinalOfBranch } from "./branch-names.ts";
import { ordinalToResume, type OwnedBranch } from "../../domain/work/issue-branch.ts";

/**
 * A branch that exists on the remote, with the two things a caller needs of it.
 *
 * `ordinal` comes from the name, through the module that owns the convention, and
 * every branch here has one above zero: a ref this issue does not own is dropped
 * before anything asks GitHub whether it merged.
 */
export interface IssueBranch extends OwnedBranch {
  name: string;
  /**
   * Why the `merged` flag could not be read, when it could not be.
   *
   * `collectIssueBranches` collapses a failed read into `merged: false`, which is
   * the safe direction for the resume rule it feeds — but a caller that must not
   * act on a guess (`branch-delivery.ts`, which gates the close on it) needs the
   * failure named rather than flattened.
   */
  unreadable?: string;
}

function log(message: string): void {
  console.error(`[atomaton-issue-branch] ${message}`);
}

/**
 * The remote branches that could belong to this issue, each marked with whether
 * its work merged.
 *
 * Scoped to one issue rather than listing every `atomaton/issue-*` branch, because
 * the merged flag has to be asked for per branch and a repository accumulates
 * hundreds. The prefix over-collects even so — `atomaton/issue-12` matches
 * `atomaton/issue-120` — and `branch-names.ts` settles ownership below, before
 * anything asks whether a branch merged.
 *
 * Merged is read from the pull requests rather than from git ancestry: neither of
 * the two rewritten merge methods leaves ancestry to follow — a squash collapses the
 * branch into one new commit and a rebase re-creates each commit with a new SHA — so
 * a branch whose work is in the base would still look unmerged, and a run that
 * believed that would resume a branch whose commits are already released. Reading
 * `merged_at` holds whatever method was used, which is why it is the question asked
 * here rather than an ancestry walk.
 *
 * "Merged" is about the commit the branch points at NOW, not about the name: a name
 * outlives the pull requests from it, and `tipDelivered` below is where that is
 * drawn and why it matters.
 *
 * ## Why it says whether it knows
 *
 * It used to return `[]` for both "this issue has no branches" and "the list could
 * not be read", and the two callers want opposite things from that.
 *
 * `resolve-issue-branch.ts` picks a branch to RESUME, and an unread list is safely
 * "start from the base branch" — which is what the empty answer gave it, correctly
 * and by accident.
 *
 * `branch-placement.ts` picks a name to CREATE, through `nextOrdinal`, and there
 * an unread list means the first name: `atomaton/issue-7`, even when `-2` and `-3`
 * already exist. The push is not forced, so git rejects the divergence and the run
 * fails — loudly, but reporting a non-fast-forward rather than the failed read three
 * steps earlier.
 *
 * So the answer carries whether it is one. Each caller decides what an unknown means
 * to it, which is the only place that question can be answered.
 */
export type IssueBranchesRead =
  | { readonly known: true; readonly branches: IssueBranch[] }
  | { readonly known: false; readonly why: string };

/**
 * The remote branches this issue owns, with the tip each points at — the listing
 * and the ownership, and nothing about delivery.
 *
 * Split out of `collectIssueBranches` so a caller that asks the delivery
 * question differently (`branch-delivery.ts` filters the pull requests by the
 * branch the work merges into, where this one asks only whether a tip landed
 * anywhere) reads the same list once rather than keeping two copies of the
 * listing and the ownership.
 */
export interface ListedBranch {
  name: string;
  ordinal: number;
  tip: string;
}

export type ListedBranchesRead =
  | { readonly known: true; readonly branches: ListedBranch[] }
  | { readonly known: false; readonly why: string };

export function listedIssueBranches(repo: string, issueNumber: number): ListedBranchesRead {
  const refs = gh("api", matchingRefsPath(repo, issueNumber));
  if (refs.code) {
    const why = `could not list the branches of #${issueNumber}: ${(refs.stderr || refs.stdout).trim()}`;
    log(`WARN ${why}`);
    return { known: false, why };
  }

  let listed: { name: string; tip: string }[];
  try {
    const parsed = JSON.parse(refs.stdout || "[]") as { ref: string; object?: { sha?: string } }[];
    listed = parsed.map((entry) => ({
      name: entry.ref.replace(/^refs\/heads\//, ""),
      tip: entry.object?.sha ?? "",
    }));
  } catch {
    const why = `the branch list for #${issueNumber} was not valid JSON`;
    log(`WARN ${why}`);
    return { known: false, why };
  }

  // Ownership is settled before anything asks whether a branch merged. The
  // `matching-refs` prefix over-collects — `atomaton/issue-12` matches
  // `atomaton/issue-120` — and each survivor costs a request, so dropping the ones
  // this issue does not own here is both the correct place and the cheap one.
  return {
    known: true,
    branches: listed
      .map((entry) => ({ ...entry, ordinal: ordinalOfBranch(entry.name, issueNumber) }))
      .filter((entry) => entry.ordinal > 0),
  };
}

export function collectIssueBranches(repo: string, issueNumber: number): IssueBranchesRead {
  const listed = listedIssueBranches(repo, issueNumber);
  if (!listed.known) return listed;
  const owner = repo.split("/", 1)[0] ?? "";
  const branches = listed.branches.map((entry) => {
    const read = tipDelivered(repo, owner, entry.name, entry.tip);
    // A failed read stays "unmerged": resuming a branch that turned out to have
    // nothing new costs a run that starts one branch too early, and reporting a
    // branch with undelivered work as landed loses it. The failure is carried so a
    // caller that cannot act on a guess does not have to (`branch-delivery.ts`).
    return {
      name: entry.name,
      ordinal: entry.ordinal,
      merged: read.known ? read.delivered : false,
      ...(read.known ? {} : { unreadable: read.why }),
    };
  });
  return { known: true, branches };
}

/**
 * Whether the commit this branch now points at is one a pull request FROM this
 * branch landing produced.
 *
 * Asks by head branch instead of scanning the repository's pull requests: that
 * list is paginated newest-first, so a branch whose pull request has since
 * fallen off the first page would read as unmerged. The number of branches one
 * issue owns is small, and this is only reached for those.
 *
 * ## Why the tip is part of the question
 *
 * "A pull request from this branch merged" and "this branch's work is in the base"
 * are different facts, and the name makes them look like one. A branch name is
 * reused: a parent issue's branch exists for as long as its children keep merging
 * into it, and a merge to the base can land part of it while the branch goes on
 * receiving work. Asking the first question answered *merged* for a tip carrying
 * undelivered work, so the parent's aggregation run found nothing to resume and
 * started on the base branch — where `create_pr` then had a head equal to its base
 * and could not open the pull request that delivers the branch (#441, #476).
 *
 * So the branch is merged when the commit it points at NOW is one a landing of this
 * branch produced. A merged pull request from this branch whose `head.sha` is some
 * earlier commit says only that the branch has moved on since.
 *
 * ## Two commits, one landing
 *
 * A landing leaves two: `head.sha`, the commit delivered from the branch, and
 * `merge_commit_sha`, where the landing left the base. Either can be the tip. They
 * are not interchangeable guesses — the merge commit's parents are the base and
 * `head.sha`, so an advance from the one to the other is a fast-forward, and a ref
 * can be found on it without any pull request having been made from that tip.
 *
 * `atomaton/issue-418` was found that way: at `7f6ce012`, the merge commit PR #419
 * created for it, delivered from `87e54a9`. Reading that tip as undelivered resumes
 * a branch with nothing left to deliver, and the run then finds no pull request it
 * can open. The same dead end as #476 from the other side, which is why both
 * comparisons are one answer.
 *
 * ## What this query cannot see, and must not be widened to see
 *
 * `head=` filters to pull requests FROM this branch, so a child's landing INTO it —
 * the child's pull request lists the child as head and this branch as base — never
 * appears here. That is what keeps a parent branch with undelivered work resumable,
 * which is #476 itself. Reading a parent as merged because its children have landed
 * needs a base-side query, and that is a different rule with the opposite answer.
 *
 * ## Why it says whether it knows
 *
 * A read that failed is not a branch that failed to deliver, and the two callers
 * want opposite things from that: the resume rule degrades to "unmerged" — a run
 * that starts one branch too early is recoverable, while a branch reported
 * delivered when it is not loses work — and the close gate refuses on it, because
 * an issue is not closed as complete on a guess about whether its work landed.
 * Collapsing both into one `false` is what let a transient GitHub failure look
 * like an answer; the caller now decides.
 */
export type TipDelivered =
  | { readonly known: true; readonly delivered: boolean }
  | { readonly known: false; readonly why: string };

/**
 * `into` asks the question the close gate asks rather than the resume rule's:
 * with it, "delivered" means a merged pull request from this branch whose BASE
 * is that branch — the work reached the branch it merges into, not just some
 * branch. Without it the answer is the resume rule's, delivered anywhere, and
 * the two must not be confused: a pull request from the branch merged into a
 * branch other than its destination is exactly the shape #1156 holds a close
 * on, and it is "delivered" to the resume rule.
 */
export function tipDelivered(
  repo: string,
  owner: string,
  branch: string,
  tip: string,
  into?: string,
): TipDelivered {
  // No tip to compare against, so the pull requests answer nothing. "Undelivered"
  // is the direction that resumes a branch which may have been delivered; the
  // other loses one that has not been.
  if (!tip) return { known: true, delivered: false };
  const prs = gh("api", `repos/${repo}/pulls?state=all&per_page=100&head=${owner}:${branch}`);
  if (prs.code) {
    const why = `could not read pull requests for ${branch}: ${(prs.stderr || prs.stdout).trim()}`;
    log(`WARN ${why}`);
    return { known: false, why };
  }
  try {
    const parsed = JSON.parse(prs.stdout || "[]") as {
      merged_at?: string | null;
      head?: { sha?: string };
      merge_commit_sha?: string | null;
      base?: { ref?: string };
    }[];
    return {
      known: true,
      delivered: parsed.some(
        (pr) =>
          Boolean(pr.merged_at) &&
          (into === undefined || pr.base?.ref === into) &&
          (pr.head?.sha === tip || pr.merge_commit_sha === tip),
      ),
    };
  } catch {
    const why = `pull request list for ${branch} was not valid JSON`;
    log(`WARN ${why}`);
    return { known: false, why };
  }
}

/**
 * The name of the branch a run should continue, or `""` to stay on the base.
 *
 * The rule is `ordinalToResume`; this turns its answer back into the name the
 * caller checks out. `""` rather than `undefined` because the one caller writes it
 * straight to `$GITHUB_OUTPUT`, where an absent value and an empty one are the same
 * thing and the empty one is what the step's condition reads.
 */
export function resumableBranch(branches: readonly IssueBranch[]): string {
  const ordinal = ordinalToResume(branches);
  return branches.find((branch) => branch.ordinal === ordinal)?.name ?? "";
}
