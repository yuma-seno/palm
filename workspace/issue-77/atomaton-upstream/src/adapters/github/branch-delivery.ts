/**
 * branch-delivery.ts — whether an issue's branch has been taken in by the branch
 * its work merges into, asked at the moment an issue is about to close as
 * complete (#1156).
 *
 * A sub-issue's branch is delivered when a pull request from it has merged into
 * the parent's branch; a root issue's, when one has merged into the base. What
 * the close used to ask was nothing: `request_close_issue` closed on the agent's
 * say-so, and #1069 closed that way with six children's pull requests merged into
 * `atomaton/issue-1069` and none out of it — the parent issue, its branch, and
 * the aggregation it promised were all done, and main had none of it.
 *
 * #1156 asks the judgment to read the issue's branch AND the destination's
 * actual state, so the delivery question is asked with the destination named:
 * `tipDelivered` filters the pull requests by the base being the destination,
 * and a pull request from the branch merged into some other branch does not
 * deliver the work here. The question the resume rule asks — delivered
 * anywhere — stays the unfiltered one in `collectIssueBranches`.
 *
 * Fail-closed throughout: a branch, a pull-request list or a destination that
 * cannot be read stops the close, because closing an issue on a guess about
 * whether its work landed is the failure this exists for, in the one direction
 * that loses work.
 */
import { branchOfIssue } from "./branch-names.ts";
import { listedIssueBranches, tipDelivered } from "./issue-branches.ts";
import { parentIssueOf } from "./parent-issue.ts";
import { getBaseBranch } from "../runner/config.ts";
import { gh } from "./gh.ts";

/**
 * The branch an issue's work merges into: the parent's branch for a sub-issue,
 * the base branch for a root.
 *
 * Where a delivery pull request aims, in other words — the same resolution
 * `branch-placement.ts` cuts a branch from and `create_pr` opens one against.
 * Read for the verdict as well as the words: the delivery question is asked
 * with this branch as the filter, so an unread answer stops the close rather
 * than costing the message its name.
 */
export type DestinationBranchRead =
  | { readonly known: true; readonly branch: string }
  | { readonly known: false; readonly why: string };

/** Where the work on #issue has to land to be delivered. */
export function readDestinationBranch(repo: string, issue: number): DestinationBranchRead {
  const parent = parentIssueOf(repo, issue);
  if (!parent.known) return { known: false, why: parent.why };
  if (parent.parent !== 0) return { known: true, branch: branchOfIssue(parent.parent) };
  // A root issue aims where `create_pr` aims: the configured base branch when
  // one is set, the repository's default branch when not. Asked of GitHub
  // rather than of the remote's HEAD symref, because the fact that decides a
  // close is GitHub's answer and it is a read the fake can answer; the git
  // reader in `branch-reads.ts` answers a push's destination, which is a
  // different question about the same branch.
  const configured = getBaseBranch().trim();
  if (configured) return { known: true, branch: configured };
  const read = gh("api", `repos/${repo}`, "--jq", ".default_branch");
  if (read.code !== 0) {
    const why = `could not read the repository's default branch: ${(read.stderr || read.stdout).trim()}`;
    console.error(`[atomaton-branch-delivery] WARN ${why}`);
    return { known: false, why };
  }
  const branch = read.stdout.trim();
  if (!branch) {
    const why = "GitHub named no default branch for the repository";
    console.error(`[atomaton-branch-delivery] WARN ${why}`);
    return { known: false, why };
  }
  return { known: true, branch };
}

/**
 * Where the work on #issue has to land, and which of its own branches has not
 * landed there.
 *
 * `destination` is read only when the issue owns branches — an issue with no
 * branches (an investigation, a report, a branch deleted on landing) is
 * closeable and asks nothing else, which is why the field is optional: it is
 * absent exactly where no blocked verdict can arise. Every per-branch read
 * must answer for the whole to: one branch whose delivery cannot be read is
 * not "the branches I could read are delivered", it is a guess.
 */
export type BranchDeliveryRead =
  | { readonly known: true; readonly destination?: string; readonly undelivered: string[] }
  | { readonly known: false; readonly why: string };

/** The delivery state of #issue's own branches, read against the branch their work merges into. */
export function readBranchDelivery(repo: string, issue: number): BranchDeliveryRead {
  const listed = listedIssueBranches(repo, issue);
  if (!listed.known) return { known: false, why: listed.why };
  if (listed.branches.length === 0) return { known: true, undelivered: [] };

  const destination = readDestinationBranch(repo, issue);
  if (!destination.known) return { known: false, why: destination.why };

  const owner = repo.split("/", 1)[0] ?? "";
  const undelivered: string[] = [];
  for (const branch of listed.branches) {
    const read = tipDelivered(repo, owner, branch.name, branch.tip, destination.branch);
    if (!read.known) return { known: false, why: read.why };
    if (!read.delivered) undelivered.push(branch.name);
  }
  return { known: true, destination: destination.branch, undelivered };
}
