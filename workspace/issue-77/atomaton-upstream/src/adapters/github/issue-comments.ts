/**
 * issue-comments.ts — one issue's conversation, read whole rather than as one page.
 *
 * `gh issue view --json comments` is answered from a query GitHub caps at a page:
 * measured against the installed CLI, its fragment asks for `comments(first: 100)`,
 * and the exported field is those nodes — gh carries `pageInfo` and `totalCount` in
 * the same response and hands neither on. So `total_comments` was a page's length
 * (100 on any longer thread), and the default read returned comments 96-100 of an
 * issue that had 300: neither the beginning the body already covers nor the end the
 * caller asked for, with nothing saying the other 200 existed.
 *
 * This reads the connection itself. Every page carries `totalCount`, so the count is
 * GitHub's own rather than a length, and the range a caller names is reached by
 * paging — which is what lets the answer say "comment(s) 101-105 of 300" and mean it.
 */
import { ghGraphqlRead } from "./gh.ts";
import { DEFAULT_COMMENT_WINDOW, selectCommentRange, type CommentRange } from "../../domain/work/comment-range.ts";

/** How many comments one request reads: the page ceiling on an `IssueCommentConnection`. */
const PAGE = 100;

/**
 * A comment, in the fields `gh issue view --json comments` exported.
 *
 * `reactionGroups` is deliberately not among them: a reaction count is not what a
 * caller reading a conversation came for, and it is the largest part of one comment's
 * JSON.
 */
type GhComment = Record<string, unknown> & { body?: unknown };

interface GqlConnection {
  nodes?: GhComment[];
  pageInfo?: { hasNextPage?: boolean; endCursor?: string | null } | null;
  totalCount?: number;
}

type MeasuredConnection = GqlConnection & { totalCount: number };

/**
 * The comment fields every read here asks for, spelled once.
 *
 * Both kinds of node sit behind `issueOrPullRequest`, because a pull request's number
 * answers these tools too and `issue(number:)` returns null for one — see
 * `issue-links.ts`.
 */
const NODES = `nodes { id author { login } authorAssociation body createdAt includesCreatedEdit isMinimized minimizedReason url viewerDidAuthor }`;

const COMMENTS_QUERY = `
query($owner:String!, $name:String!, $number:Int!, $first:Int, $last:Int, $after:String) {
  repository(owner:$owner, name:$name) {
    issueOrPullRequest(number:$number) {
      ... on Issue { comments(first:$first, last:$last, after:$after) { ${NODES} pageInfo { hasNextPage endCursor } totalCount } }
      ... on PullRequest { comments(first:$first, last:$last, after:$after) { ${NODES} pageInfo { hasNextPage endCursor } totalCount } }
    }
  }
}`;

const COUNT_QUERY = `
query($owner:String!, $name:String!, $number:Int!) {
  repository(owner:$owner, name:$name) {
    issueOrPullRequest(number:$number) {
      ... on Issue { comments { totalCount } }
      ... on PullRequest { comments { totalCount } }
    }
  }
}`;

/**
 * One request against the connection, with its count.
 *
 * A number that resolves to nothing is an error rather than "no comments": every issue
 * and pull request has the connection, and an empty one answers `totalCount: 0`.
 */
function readConnection(
  query: string,
  repo: string,
  number: number,
  extra: Record<string, string | number> = {},
): MeasuredConnection {
  const [owner, name] = repo.split("/");
  if (!owner || !name) throw new Error(`"${repo}" is not an owner/name repository`);
  const answer = ghGraphqlRead<{ repository?: { issueOrPullRequest?: { comments?: GqlConnection | null } | null } | null }>(
    query,
    { owner, name, number, ...extra },
  );
  const connection = answer.repository?.issueOrPullRequest?.comments;
  if (!connection || typeof connection.totalCount !== "number") {
    throw new Error(`GitHub returned no comment count for #${number}`);
  }
  return connection as MeasuredConnection;
}

export interface CommentRead {
  /** The comments the range covers, each carrying its 1-based position in the conversation. */
  comments: (GhComment & { index: number })[];
  /** Which comments those were, and of how many — the one line the answer states. */
  range: CommentRange;
  /** GitHub's count of the whole conversation. */
  total: number;
}

/**
 * The comments a caller asked for, and the conversation's real length.
 *
 * With no range named, the read starts from the END in one request: that is the read
 * `get_issue_comments` defaults to, and the alternative — paging forwards through a
 * thread of any length to reach its last five — costs a request per hundred comments
 * to throw nearly all of them away. A named range is reached from the start, and paged
 * only as far as that range needs.
 */
export function readComments(
  repo: string,
  number: number,
  request: { from?: number; to?: number },
): CommentRead {
  const named = request.from !== undefined || request.to !== undefined;
  let read = named
    ? readConnection(COMMENTS_QUERY, repo, number, { first: PAGE })
    : readConnection(COMMENTS_QUERY, repo, number, { last: DEFAULT_COMMENT_WINDOW });
  const comments = [...(read.nodes ?? [])];

  // Each page's count is fresher than the last, so the range is decided from the page
  // the read ENDED on: a comment deleted mid-read shortens the conversation, and the
  // answer may not name a position GitHub no longer has.
  while (named) {
    const after = read.pageInfo?.endCursor;
    const wanted = selectCommentRange(read.totalCount, request.from, request.to).to;
    if (comments.length >= wanted || !read.pageInfo?.hasNextPage || !after) break;
    read = readConnection(COMMENTS_QUERY, repo, number, { first: PAGE, after });
    comments.push(...(read.nodes ?? []));
  }

  const total = read.totalCount;
  const range = selectCommentRange(total, request.from, request.to);
  // Where the read started, in the conversation's own numbering: page one is position
  // one, while a backwards read of a 300-comment issue started at 296.
  const offset = named ? 1 : total - comments.length + 1;
  const selected = range.count === 0 ? [] : comments.slice(range.from - offset, range.to - offset + 1);
  return {
    comments: selected.map((comment, i) => ({ ...comment, index: range.from + i })),
    range,
    total,
  };
}

/**
 * How many comments an issue has, without reading one of them.
 *
 * `get_issue` used to answer `comments.length` from the same page gh caps: a count of
 * what one read returned, dressed as how many there are. This asks for the count alone
 * — cheaper than the comment array it replaces, and GitHub's own number.
 *
 * A failed count is reported rather than thrown, like `filterCount`: the issue itself
 * was read successfully, and the count decorates it.
 */
export function commentCount(repo: string, number: number): { total: number } | { total_unavailable: string } {
  try {
    return { total: readConnection(COUNT_QUERY, repo, number).totalCount };
  } catch (error) {
    return { total_unavailable: (error as Error).message };
  }
}
