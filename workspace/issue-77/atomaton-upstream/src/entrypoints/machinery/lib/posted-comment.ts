/**
 * posted-comment.ts — a comment that was written, read back, and found to be there.
 *
 * ## Why `code === 0` is not the answer
 *
 * Every writer of an ending used to take the CLI's exit status for the thread's state.
 * The status is a claim about the command, not about the comment: a `--jq` the
 * subcommand does not have exits before posting anything (#143), a body GitHub refuses
 * exits non-zero with the comment nowhere, and a run that treated either as "posted"
 * leaves the thread promising an ending it does not have. `claim-turn.ts` has always
 * done the other thing — post, read the listing back, and throw when the read does not
 * show the claim — and this is that shape, once, for the writers of an ending.
 *
 * ## What is here, and what is not
 *
 * The post and its read back live in `adapters/github/comments.ts`
 * (`commentOnVerified`), where the `gh` calls live, together with the retry window
 * GitHub needs before it shows a comment it has just accepted. That helper answers a
 * report — `ok`, the id, the body it read — because a caller like `request-stop.ts` has
 * a second decision to take on the answer (whether the comment it was about to delete
 * may go). This file is the other shape over the same work: the writers of an ending
 * have nothing to do with a half-success, so it throws.
 *
 * Two implementations of one thing is what this file exists to avoid. There was a copy
 * of the loop here while this branch was first written; it is gone, and the report shape
 * is the one that stays.
 *
 * `async` though nothing here awaits, because the two writers that wrap this message
 * compose it with `.catch`; a rejection is the shape they were written for.
 *
 * ## Every failure is the caller's, loudly
 *
 * There is no return value that means "probably fine", and no retry of its own: the
 * helper behind it has already waited out the window. A caller that cannot write its
 * comment throws, and the step goes red: the thread is then empty where the machinery
 * promised something, and red is the only signal left that says so.
 */
import { commentOnVerified } from "../../../adapters/github/comments.ts";

export interface PostedComment {
  /** The new comment's id, as GitHub handed it back. */
  readonly id: string;
  /** Its body as GitHub holds it now — the answer this function judged. */
  readonly body: string;
}

export interface PostCommentArgs {
  /** `owner/name`. Required: there is no path to read the comment back on without it. */
  repo: string;
  number: number | string;
  body: string;
  /**
   * What is being written, as the failure sentence names it: "the result comment on
   * #42", "the limit notice on #42". It completes "could not post …".
   */
  what: string;
}

/**
 * Post one comment, read it back, and return it only once the thread holds it whole.
 *
 * Throws — never returns a half-success — when the post fails, when GitHub answers no
 * id (nothing to read), when the read never succeeds, and when the body that comes back
 * is not the body that went out. `what` is in every one of those sentences, so a red
 * step names the write that was lost rather than the function that lost it.
 */
export async function postCommentVerified(args: PostCommentArgs): Promise<PostedComment> {
  const repo = args.repo.trim();
  if (repo === "") {
    throw new Error(`could not post ${args.what}: no repository to post to`);
  }

  const posted = commentOnVerified(repo, args.number, args.body);
  if (posted.ok) {
    if (posted.id === null) {
      // Unreachable — `ok` means a read showed the body, which needs an id — and a
      // caller should not have to check for it. It throws rather than asserting so a
      // future edit to the adapter cannot turn it into a promise with no id on it.
      throw new Error(`could not post ${args.what}: the post answered ok with no id to read back`);
    }
    return { id: posted.id, body: posted.readBack };
  }
  if (posted.id === null) {
    throw new Error(`could not post ${args.what}: ${posted.stderr}`);
  }
  if (!posted.readOk) {
    throw new Error(
      `${args.what} never read back on #${args.number} (comment ${posted.id}): ${posted.readError}`,
    );
  }
  // The comment exists and holds a different body — a write that landed somewhere other
  // than where it was aimed, which the reader of the log can tell from a truncated or a
  // rewritten one by the line the two first disagree on.
  throw new Error(
    `${args.what} did not read back as written: comment ${posted.id} was accepted ` +
      `with a different body (${describeMismatch(args.body.trim(), posted.readBack.trim())})`,
  );
}

/**
 * Where two bodies first disagree, for the failure's own sentence.
 *
 * The body is a page; quoting it whole into an error tells the reader to compare two
 * pages in a log. A line number and the first line they differ on is enough to tell a
 * truncated write from a body GitHub rewrote.
 */
function describeMismatch(wrote: string, read: string): string {
  const want = wrote.split("\n");
  const got = read.split("\n");
  for (let line = 0; line < Math.max(want.length, got.length); line += 1) {
    if (want[line] === got[line]) continue;
    const show = (text: string | undefined) =>
      text === undefined ? "(nothing)" : JSON.stringify(text.length > 80 ? `${text.slice(0, 77)}...` : text);
    return `line ${line + 1}: wrote ${show(want[line])}, read ${show(got[line])}`;
  }
  return "the same lines, differing only in trailing whitespace";
}
