/**
 * comments.ts — the one place a comment is posted onto an issue or a pull request.
 *
 * Every script and MCP server in this repository posts through here. The argv is a fact
 * about how this repository talks to GitHub, and a dozen hand-written spellings of it is
 * how one of them came to carry `--jq` — see `commentOnWithId`, which is the one that has
 * to go through `gh api` rather than `gh issue comment` and says why.
 *
 * ## Four answers, one call
 *
 * `commentOn` answers "did it land", which is enough for an action the thread can see
 * either way. `commentOnDetailed` is the same call keeping what GitHub said, for a caller
 * whose comment IS the action and has to describe a failure. `commentOnVerified` is the
 * same call again with the body read back, for a caller whose comment gates another write.
 * `commentOnWithId` is for a comment the caller may have to take back.
 * `updateCommentDetailed` is the same answer for a comment the caller is EDITING rather
 * than posting. A caller picks the answer it needs; none of them picks the argv.
 *
 * ## What it does not cover
 *
 * A caller that posts with no `--repo`, resolving the repository from the environment
 * instead, stays hand-written in its own file: one site in `request-stop.ts` deliberately
 * posts without naming one, and says so where it stands. An optional `repo` here would put
 * an argument every other caller must supply behind one every caller would have to check.
 * `notify-limit-reached.ts` and `report-cancelled-run.ts` used to be the other two: they
 * read the repository from `GITHUB_REPOSITORY` and pass it, because a writer that reads its
 * own write back needs a path to read (`machinery/lib/posted-comment.ts`).
 *
 * It lives outside `work-tree.ts`, where the three were first written, because the tree
 * walk brings `thread.ts`, `issue-links.ts` and the domain with it — and the scripts that
 * only want to post a comment were pulling that whole graph into their bundle.
 */
import { gh, ghRead, type RunResult } from "./gh.ts";

/** Post one comment, and say whether it landed. Used by every subtree-wide action. */
export function commentOn(repo: string, number: number | string, body: string): boolean {
  return gh("issue", "comment", String(number), "--repo", repo, "--body", body).code === 0;
}

/**
 * What GitHub answered, and the one thing its exit code means at every call site.
 *
 * Both channels kept as well as the verdict: stderr is where the real CLI writes its
 * errors, and the fake under the tests writes its fixture text to stdout — a caller that
 * reported only one of them would lose GitHub's own words on whichever half it dropped.
 * `code` rides along for the callers that hand the result to `mustSucceed`.
 */
export interface CommentPost extends RunResult {
  /** Whether the comment landed — `code === 0`, named for the callers that only ask that. */
  ok: boolean;
}

/**
 * Post one comment and keep what GitHub said when it did not land.
 *
 * `commentOn` answers "did it land", which is enough for an action the thread can see
 * either way. A caller whose comment IS the action — the stop request, which a run polls
 * for and nothing else delivers — needs the failure's text, or its error message names a
 * failure it cannot describe.
 */
export function commentOnDetailed(repo: string, number: number | string, body: string): CommentPost {
  const result = gh("issue", "comment", String(number), "--repo", repo, "--body", body);
  return { ...result, ok: result.code === 0 };
}

/**
 * Post one comment and return the new comment's id, or null when it did not land.
 *
 * Through `gh api --method POST /issues/{n}/comments`, and NOT `gh issue comment`,
 * because the id is the whole point: a caller that writes a comment it may have to take
 * back needs to know which one to delete, and `gh issue comment` prints the comment's URL
 * and nothing else.
 *
 * It used to be `gh issue comment ... --jq .id`, which cannot work. `--jq` belongs to
 * `gh api` and the list commands; `gh issue comment` has no such flag and exits before
 * posting:
 *
 *     unknown flag: --jq
 *     Usage: gh issue comment {<number> | <url>} [flags]
 *
 * Measured on the sub-issue close that filed this (#143): the comment was never written,
 * so the aggregation marker gating every later caller was missing from a parent whose
 * work was already done.
 *
 * The call is spelled the same way as `adapters/actions/dispatch.ts`'s
 * `postDispatchMarker`, which has returned an id this way since it was written — the two
 * write the same kind of marker for the same reason, and the aggregation one was the only
 * place that tried to get an id out of `gh issue comment`.
 */
export function commentOnWithId(repo: string, number: number | string, body: string): string | null {
  return commentOnWithIdDetailed(repo, number, body).id;
}

/** What a comment posted for its id came back as: the id, and everything `gh` said. */
export interface CommentPostWithId extends CommentPost {
  /** The new comment's id, or null when the call did not land or printed none. */
  id: string | null;
}

/**
 * The same call as `commentOnWithId`, keeping what GitHub said.
 *
 * One argv, two answers, because the read-back below needs both: the id to read, and the
 * failure's own words when there is no id to read.
 */
export function commentOnWithIdDetailed(repo: string, number: number | string, body: string): CommentPostWithId {
  const result = gh(
    "api",
    `repos/${repo}/issues/${number}/comments`,
    "--method",
    "POST",
    "-f",
    `body=${body}`,
    "--jq",
    ".id",
  );
  const id = result.code === 0 ? result.stdout.trim() || null : null;
  return { ...result, ok: result.code === 0, id };
}

/**
 * Rewrite one existing comment in place, keeping what GitHub said when it did not land.
 *
 * `PATCH /issues/comments/{id}`, which is the same endpoint `commentOnWithId` posts to one
 * level up: a comment's body is replaced, and its place on the thread — and every reader
 * that already found it — is kept.
 *
 * For a caller that must keep ONE comment per fact rather than adding a second. That is
 * not the same decision as `commentOn`'s "is it worth saying"; the caller has already
 * decided the comment exists, and this is how it moves to the new answer. See
 * `REPORT_HEAD_TAG` for the one caller today.
 *
 * The id is taken either way round — the thread listing carries a number and
 * `commentOnWithId` returns a string — so neither caller converts it.
 */
export function updateCommentDetailed(repo: string, commentId: number | string, body: string): CommentPost {
  const result = gh("api", `repos/${repo}/issues/comments/${commentId}`, "--method", "PATCH", "-f", `body=${body}`);
  return { ...result, ok: result.code === 0 };
}

/**
 * How long to wait between read-back attempts, and the reason they are not immediate.
 *
 * GitHub does not guarantee read-after-write: a comment can be posted and still be absent
 * from the next read, which is the same window `claim-turn.ts` retries through before it
 * trusts what the listing says about a claim.
 */
const READ_BACK_DELAYS_MS = [500, 1_000, 2_000];

/** What a verified post answered: the post's own result, its id, and the body read back. */
export interface VerifiedCommentPost extends CommentPost {
  /** The new comment's id, or null when the post returned none. */
  id: string | null;
  /** The body GitHub answered with — "" when no read succeeded. */
  readBack: string;
  /**
   * Whether any read answered at all.
   *
   * `readBack === ""` covers two different things — GitHub never let us read the comment,
   * and the comment really is empty — and a caller that must fail loudly says a different
   * sentence for each ("never appeared" is a lost write; "holds something else" is a write
   * that landed somewhere the caller did not intend). Bodies this machinery writes are
   * never empty, so the distinction is worth one flag rather than a guess.
   */
  readOk: boolean;
  /** What the last read said when it failed — a red step's only account of why. */
  readError: string;
}

/**
 * Post one comment and read it back, so "it landed" is something this saw.
 *
 * `commentOn` answers GitHub's exit code, which is enough for a comment the thread can see
 * either way. It is not enough for the root stop receipt, which is the write that gates
 * another: the person's `/stop` is deleted only once its text is preserved on that
 * receipt, and the receipt's prose names the runs a stop reached. A post that answered
 * zero and never appeared would take the person's own words away with the copy that was
 * supposed to survive them never having been written.
 *
 * So the body is read back by the id the post returned, and compared. A read that does not
 * answer with the body written — a failed read, an older body, a comment that is not there
 * yet — is retried for the short window GitHub needs, and then reported as `ok: false`.
 * The comparison trims both sides because `gh`'s stdout is trimmed here.
 *
 * The id comes from `commentOnWithId` rather than from `gh issue comment`'s printed URL:
 * the URL is the only thing that command prints, and an id parsed out of a URL is a second
 * spelling of the endpoint this file already names.
 */
export function commentOnVerified(repo: string, number: number | string, body: string): VerifiedCommentPost {
  // The detailed post, so a refusal carries `gh`'s own words: the sentence below is what a
  // person reads in the log when the thread got nothing, and "was not posted" alone says
  // neither why nor what to do.
  const posted = commentOnWithIdDetailed(repo, number, body);
  const id = posted.id;
  if (id === null) {
    const why = posted.stderr.trim() || posted.stdout.trim();
    return {
      code: 1,
      stdout: "",
      stderr: `the comment on #${number} was not posted${why === "" ? "" : `: ${why}`}`,
      ok: false,
      id: null,
      readBack: "",
      readOk: false,
      readError: why,
    };
  }
  const wanted = body.trim();
  let readBack = "";
  let readOk = false;
  let readError = "";
  for (let attempt = 0; ; attempt += 1) {
    const read = ghRead("api", `repos/${repo}/issues/comments/${id}`, "--jq", ".body");
    readOk = read.code === 0;
    readBack = read.code === 0 ? read.stdout : "";
    readError = read.code === 0 ? "" : read.stderr.trim() || read.stdout.trim() || `exit ${read.code}`;
    if (read.code === 0 && readBack.trim() === wanted) {
      return { code: 0, stdout: id, stderr: "", ok: true, id, readBack, readOk: true, readError: "" };
    }
    const delay = READ_BACK_DELAYS_MS[attempt];
    if (delay === undefined) break;
    Bun.sleepSync(delay);
  }
  return {
    code: 1,
    stdout: id,
    stderr: `the comment on #${number} did not read back as it was written`,
    ok: false,
    id,
    readBack,
    readOk,
    readError,
  };
}
