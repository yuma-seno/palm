/**
 * issue-links.ts — reads an issue's relationships out of GitHub.
 *
 * One GraphQL request per issue covers all of it: the parent and children come
 * from GitHub's sub-issues, which `create_sub_issue` establishes through
 * `addSubIssue` and which a person gets for free by using the sub-issue control
 * in the web UI; the pull requests come from two places that have to be unioned,
 * for the reason the comment at that union explains.
 *
 * The second of those two places reads `PARENT_ISSUE_TAG`, not a closing keyword.
 * That is the one relationship here that IS an Atomaton marker, and it is read
 * because GitHub offers nothing else: a sub-issue's stacked pull request gets no
 * native closing link, so the tag is what says the two belong together. A cross-
 * referenced event, filtered to the pull requests whose tag names this issue, is
 * the only way such a pull request appears at all.
 */
import { ghGraphqlRead } from "./gh.ts";
import { PARENT_ISSUE_TAG } from "./tags.ts";
import { issueOutcome, pullRequestOutcome, saysOpen } from "./outcome.ts";
import {
  dedupeByNumber,
  type IssueLinks,
  type LinkedChild,
  type LinkedIssue,
  type LinkedPr,
} from "../../domain/work/issue-links.ts";

/**
 * Open work under a node — sub-issues AND pull requests — or `undefined` when the
 * links could not be read.
 *
 * Two lists folded into one count, because a parked turn can be waiting on either and
 * only one of them is a sub-issue:
 *
 *   - `children` — `launch_sub_agent` starts an issue under this node and parks on it;
 *     the aggregation resumes the parent when the last one closes.
 *   - `pullRequests` — `create_pr` parks on the PULL REQUEST it just opened
 *     (`entrypoints/tools/mcp/github.ts` posts `ended=waiting` on the issue and
 *     dispatches validation for the PR). A leaf issue has no sub-issues at all, so
 *     counting only children would read that park as "nothing is open under this node"
 *     while a reviewer was working its pull request — and release it mid-review.
 *
 * `issueLinks` reports an unreadable relationship as `unavailable` rather than throwing,
 * and that distinction is load-bearing here: no open work and no knowledge of it must not
 * both read as "nothing is left under this node".
 *
 * Lives beside the read it folds rather than in `node-lock.ts`, which used to own it:
 * the heal-on-read path in `thread.ts` needs the same count, and importing it from
 * `node-lock` would run an adapter arrow straight back into the thread reader
 * `node-lock` itself imports — the cycle the layering test exists to catch.
 */
export function openUnderOf(repo: string, number: string | number): number | undefined {
  const links = issueLinks(repo, Number(number));
  if (links.unavailable !== undefined) return undefined;
  const open = (nodes: readonly { state: string }[]) => nodes.filter((node) => node.state === "open").length;
  return open(links.children) + open(links.pullRequests);
}

/** How many children and pull requests to ask for. Past this the reader is not reading, they are scrolling. */
const LINK_LIMIT = 50;

/**
 * How many labels to read per sub-issue.
 *
 * Only three are ever asked about — the sub-issue, launched and in-progress labels —
 * but they arrive in whatever order GitHub holds them, so this has to be a bound on
 * the issue rather than on what the caller wants. Twenty is far past what an issue in
 * this system carries and still one page.
 */
const LABEL_LIMIT = 20;

interface GqlIssue {
  number: number;
  title: string;
  state: string;
  /** Why a closed issue is closed: `COMPLETED`, `NOT_PLANNED`, `DUPLICATE`, or absent. */
  stateReason?: string | null;
}

interface GqlChild extends GqlIssue {
  labels?: { nodes: { name: string }[] };
}

interface GqlPr extends GqlIssue {
  merged: boolean;
  body: string;
}

interface GqlIssueLinks {
  __typename: string;
  parent?: GqlIssue | null;
  subIssues?: { nodes: GqlChild[] };
  closedByPullRequestsReferences?: { nodes: GqlPr[] };
  timelineItems?: { nodes: { source?: GqlPr }[] };
  /** A pull request's own link: the issues it says it closes. */
  closingIssuesReferences?: { nodes: GqlIssue[] };
}

interface GqlResponse {
  repository?: { issueOrPullRequest?: GqlIssueLinks | null } | null;
}

/**
 * `issueOrPullRequest`, because `issue(number:)` answers only for an issue.
 *
 * Given a pull request's number it returns null and a NOT_FOUND error -- measured:
 * "Could not resolve to an Issue with the number of 826" for a pull request that
 * exists. Every caller passing one therefore got empty links and a message that read
 * like GitHub being unwell, when the number was fine and the question was wrong.
 *
 * The two kinds are asked different things because they ARE different, not to be
 * thorough. An issue has a parent and sub-issues; a pull request has neither, and
 * what it has instead is the issue it closes -- which is its parent in the same
 * sense (see `domain/work/work-tree.ts`). A pull request is a leaf.
 */
const QUERY = `
query($owner:String!, $name:String!, $number:Int!, $limit:Int!, $labelLimit:Int!) {
  repository(owner:$owner, name:$name) {
    issueOrPullRequest(number:$number) {
      __typename
      ... on Issue {
        parent { number title state stateReason }
        subIssues(first:$limit) { nodes { number title state stateReason labels(first:$labelLimit) { nodes { name } } } }
        closedByPullRequestsReferences(first:$limit, includeClosedPrs:true) {
          nodes { number title state merged body }
        }
        timelineItems(last:$limit, itemTypes:[CROSS_REFERENCED_EVENT]) {
          nodes { ... on CrossReferencedEvent { source { ... on PullRequest { number title state merged body } } } }
        }
      }
      ... on PullRequest {
        closingIssuesReferences(first:$limit) { nodes { number title state stateReason } }
      }
    }
  }
}`;

/**
 * An issue, read into the tree's vocabulary.
 *
 * `stateReason` is asked for in the query above and was not before. Without it a
 * closed issue could only be reported as closed, which is the ambiguity
 * `NodeState` exists to remove: an issue somebody finished and one somebody
 * decided against are opposite outcomes wearing the same word.
 */
function normalise(node: GqlIssue): LinkedIssue {
  return {
    number: node.number,
    title: node.title,
    state: saysOpen(node.state) ? "open" : issueOutcome(node.stateReason),
  };
}

function asChild(node: GqlChild): LinkedChild {
  return { ...normalise(node), labels: (node.labels?.nodes ?? []).map((label) => label.name) };
}

/**
 * A pull request, whose outcome is `merged` rather than a reason.
 *
 * Not `normalise`, because that would read a closed pull request's absent
 * `stateReason` as `done` and call every abandoned one delivered. The two kinds
 * end differently and GitHub says so differently; this is the whole of it.
 */
function asPr(node: GqlPr): LinkedPr {
  return {
    number: node.number,
    title: node.title,
    state: saysOpen(node.state) ? "open" : pullRequestOutcome(Boolean(node.merged)),
  };
}

/**
 * One issue's parent, children and pull requests.
 *
 * Returns empty links rather than throwing when GitHub cannot be reached: this
 * decorates a read that has already succeeded, and failing the whole read
 * because the decoration failed would be a poor trade.
 */
export function issueLinks(repo: string, number: number): IssueLinks {
  const [owner, name] = repo.split("/");
  if (!owner || !name) {
    return { children: [], pullRequests: [], unavailable: `"${repo}" is not an owner/name repository` };
  }

  let issue: GqlIssueLinks | null = null;
  try {
    issue = ghGraphqlRead<GqlResponse>(QUERY, { owner, name, number, limit: LINK_LIMIT, labelLimit: LABEL_LIMIT })
      .repository?.issueOrPullRequest ?? null;
  } catch (error) {
    const why = (error as Error).message;
    console.error(`[atomaton-github] WARN could not read links for #${number}: ${why}`);
    return { children: [], pullRequests: [], unavailable: `GitHub could not be reached: ${why}` };
  }
  // A null issue is not a failure: the number may simply not exist. Said as
  // itself rather than as empty links.
  if (!issue) return { children: [], pullRequests: [], unavailable: `#${number} was not found` };

  // A pull request is a leaf, and the issue it closes is its parent. Nothing else
  // it could answer is a link in the sense the caller means: its own number is not
  // one of its pull requests, and it has no children.
  if (issue.__typename === "PullRequest") {
    const closes = issue.closingIssuesReferences?.nodes ?? [];
    return {
      kind: "pull_request",
      parent: closes[0] ? normalise(closes[0]) : undefined,
      children: [],
      pullRequests: [],
    };
  }

  // GitHub's own closing links first — where they exist they are authoritative.
  // Then the cross-reference timeline, filtered to the pull requests whose body
  // tag names this issue, which is the only way a sub-issue's stacked pull request
  // appears at all: GitHub forms a closing link only for a pull request aimed at
  // the default branch, and those are aimed at their parent's branch.
  //
  // This filter used to be `claimsToClose`, and it had to change with the line
  // that fed it: `create_pr` writes `Part of #N` now, not `Closes #N` (#171), so a
  // keyword is no longer there to match. The tag it reads instead is the same one
  // `parse-pr-metadata.ts` and `parent-issue.ts` read, which is the point — one
  // fact, one spelling.
  const declared = (issue.closedByPullRequestsReferences?.nodes ?? []).map(asPr);
  const referenced = (issue.timelineItems?.nodes ?? [])
    .map((node) => node.source)
    .filter(
      (source): source is GqlPr =>
        // Prose only: a pull request body quoting the tag in a fenced sample is not
        // linked by it — the same rule `fetch-events.ts` applies to its own search
        // results (#304).
        Boolean(source?.number) && PARENT_ISSUE_TAG.readProse(source?.body ?? "") === number,
    )
    .map(asPr);

  return {
    kind: "issue",
    parent: issue.parent ? normalise(issue.parent) : undefined,
    children: (issue.subIssues?.nodes ?? []).map(asChild),
    pullRequests: dedupeByNumber(declared, referenced),
  };
}
