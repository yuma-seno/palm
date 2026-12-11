/**
 * declined-update.ts — the version a person closed a pull request on, and the one
 * sentence both halves of the update lane leave behind for it.
 *
 * A close without a merge is read as "not this version" (#1227, and the decision on
 * #1193): the update is not started again, no second pull request is opened for the
 * same branch, and the next release gets its own. The way back in needs no state of
 * its own — reopening the pull request puts an open one back on the branch, which is
 * what both callers resume on. A branch deleted along with the close has to be back
 * first: a declined version is one the update no longer creates the branch for.
 *
 * ## Where the sentence goes, and why there are three places
 *
 * The route starts the way `update-atomaton.ts`'s `reportBranchDisagreement` does — the
 * thread that asked, otherwise the open notice — and it lives here so the two callers
 * cannot drift into two spellings of the same decision.
 *
 * The third is the closed pull request itself, and it is not a curiosity: a notice is
 * written only where the update was NOT taken automatically, so the modes that open an
 * update pull request at all (`pr`, `pr-agent`) normally have none — the pull request is
 * what those modes have instead of a notice. With only the first two, the ordinary
 * declined version would leave its reason in an Actions log, which is exactly the place
 * a person does not read. So the pull request that was closed is the fallback, and it is
 * the thread the person who closed it is looking at.
 *
 * ## Why it is posted once
 *
 * The notice runs hourly, and the state does not change between two of its runs, so a
 * comment posted per run is one comment per hour for as long as the version stays
 * declined. The marker in the body is what the next run finds and stands down on: it
 * names the release, so a later release's decline is its own news on the same thread.
 */
import { commentOnDetailed } from "../../../adapters/github/comments.ts";
import { commentBodies } from "../../../adapters/github/thread.ts";
import { withLLMContext } from "../../../adapters/github/tags.ts";
import { findOpenNotice } from "./notice-issue.ts";

/** The marker that keeps one declined version's news to one comment on a thread. */
export function declinedUpdateMarker(tag: string): string {
  return `<!-- atomaton:update-declined:${tag} -->`;
}

/**
 * What a person reads: which version was declined, why, and what taking it anyway
 * would look like.
 *
 * `exclude`-tagged, like the disagreement comment beside it: this is addressed to the
 * person watching the update, and the next run reading that thread acts on the command
 * in it rather than on this.
 */
export function declinedUpdateComment(tag: string, branch: string, pr: number): string {
  return withLLMContext(
    "exclude",
    [
      declinedUpdateMarker(tag),
      `${tag} was declined here: pull request #${pr} was closed without being merged.`,
      "",
      `So \`${branch}\` is not taken again: no second pull request is opened for it and no update is started — ` +
        "a newer release gets a branch and a pull request of its own.",
      "",
      `To take ${tag} after all, reopen #${pr} — with \`${branch}\` restored first, if it was deleted with the ` +
        "close. An open pull request on the branch is what the update resumes on, and it re-applies the plan " +
        "there as long as the branch holds nothing else.",
    ].join("\n"),
  );
}

export interface DeclinedUpdate {
  /** The release whose pull request was closed. */
  readonly tag: string;
  /** The branch that pull request was on — the one nothing is done with now. */
  readonly branch: string;
  /** The closed pull request, named so the person knows what to reopen. */
  readonly pr: number;
  /** The thread that asked (`--source`), or `0` when nobody did. */
  readonly source: number;
}

/**
 * Say it where a person will read it — the thread that asked first, the open notice
 * second, the closed pull request last — and say it only if that thread does not already
 * carry this version's marker.
 *
 * A `--source` thread with no marker left by a previous run is a fresh ask on a thread
 * of its own, so each ask is answered; the hourly notice is the one thread that would
 * otherwise collect the same sentence once an hour.
 */
export function reportDeclinedUpdate(repo: string, declined: DeclinedUpdate): void {
  // The notice is searched for only when nobody asked: it is the slower question, and
  // an ask already names the thread.
  const notice = declined.source > 0 ? 0 : (findOpenNotice(repo) ?? 0);
  const target = declined.source > 0 ? declined.source : notice > 0 ? notice : declined.pr;
  const marker = declinedUpdateMarker(declined.tag);
  if (alreadySaid(repo, target, marker)) {
    log(`#${target} already carries the news that ${declined.tag} was declined; nothing was posted`);
    return;
  }
  const said = commentOnDetailed(repo, target, declinedUpdateComment(declined.tag, declined.branch, declined.pr));
  if (!said.ok) log(`WARN could not report the decline of ${declined.tag} in #${target}: ${said.stderr.trim()}`);
}

/**
 * Whether that thread already carries this version's marker.
 *
 * A read that fails answers "yes", which is the direction that keeps a broken read from
 * posting the same comment every hour — the failure this dedupe exists to prevent. The
 * cost is that the thread stays silent while the read is broken, and the WARN is what
 * says so rather than leaving it invisible.
 */
function alreadySaid(repo: string, number: number, marker: string): boolean {
  try {
    return commentBodies(repo, number).some((body) => body.includes(marker));
  } catch (error) {
    log(
      `WARN could not read #${number}'s comments to check whether the decline was already reported ` +
        `(${(error as Error).message}); nothing was posted`,
    );
    return true;
  }
}

function log(message: string): void {
  console.error(`[declined-update] ${message}`);
}
