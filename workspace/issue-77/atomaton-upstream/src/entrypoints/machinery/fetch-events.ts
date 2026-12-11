#!/usr/bin/env bun
/**
 * fetch-events.ts — Fetch all GitHub events for an Issue or PR as a JSON
 * array (sorted by created_at), written to --out.
 *
 * Each event has: {id, event_type, content, author, created_at, sha?}
 *
 * Event types:
 *   issue_opened           — Issue body
 *   issue_comment          — Issue comment
 *   pr_opened               — PR body
 *   pr_diff                 — PR current diff (stable ID: "pr-{number}-diff")
 *   pr_comment               — PR conversation comment
 *   pr_review                — PR review submission (state + body)
 *   pr_review_comment        — PR inline review comment
 *
 * Usage:
 *   fetch-events.ts --type issue|pr --number N [--max-diff-chars N] --out events.json
 *
 * Requires GITHUB_REPOSITORY (owner/repo) in the environment.
 * Writes `session_type` / `session_number` to $GITHUB_OUTPUT: the node of the
 * CONVERSATION this run joins. A PR linked via `<!-- atomaton:parent-issue=N -->`
 * resolves to that canonical issue so issue and PR runs share one serial
 * conversation/session; a sub-issue resolves to itself. That resolution is
 * deliberate, and it is deliberately NOT the node the run sits on — the runner
 * puts the run's own node in the agent's `NUMBER` / `TYPE` (see
 * `adapters/runner/run-node.ts`). One env name carrying both meanings was what
 * #248 was.
 *
 * An issue with a parent carries `**Sub-issue of:** #N` on its body event —
 * the issue-side counterpart of the PR body's `**Linked Issue:** #N` — so a
 * child run can see where it sits in the tree without a lookup of its own.
 */
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parentIssueOf } from "../../adapters/github/parent-issue.ts";
import { ghJson, ghPaginated, ghRead } from "../../adapters/github/gh.ts";
import { readPullRequestDiff, readPullRequestObject } from "../../adapters/github/pull-request.ts";
import { AGENT_TAG, LLM_CONTEXT_TAG, PARENT_ISSUE_TAG, withoutTags } from "../../adapters/github/tags.ts";
import { keptCommentIds, listComments, type Comment } from "../../adapters/github/thread.ts";
import { isNodeType } from "../../domain/work/node-type.ts";
import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";

export interface FetchEventsArgs {
  type: string;
  number: string | number;
  "max-diff-chars"?: string | number;
  out: string;
}

export const ref = defineScript<FetchEventsArgs>(import.meta.url);

export interface GithubEvent {
  id: string | number;
  event_type: string;
  content: string;
  author: string;
  /**
   * `user.type` from the API: `"User"`, `"Bot"`, `"Organization"`, ...
   *
   * Carried so a reader can tell a person from the machinery by the rule the API
   * decides (`domain/work/actor.ts`) rather than by a `[bot]` suffix on the login,
   * which is part of a name anyone can choose. Absent for events the API does not
   * attribute to a user (the diff), which read as a person -- the cautious side.
   */
  author_type?: string;
  /**
   * The `llm-context` tag's value, read from the RAW body before `withoutTags` strips
   * it.
   *
   * It has to be carried rather than re-read downstream: `withoutTags` removes every
   * tag on the way out, so a reader that looked for `llm-context=exclude` in the
   * written file would never find it and the exclusion would silently never fire.
   * That is exactly what happened -- the filter in `reconcile-github-session.ts` was
   * dead, and every operational notice reached the model.
   */
  llm_context?: string;
  /**
   * The `atomaton:agent` tag's value, read from the RAW body before `withoutTags`
   * strips it. Same reason as `llm_context`: it names which agent wrote a result
   * comment, and the tag is gone by the time the file is read.
   */
  agent?: string;
  created_at: string;
  sha?: string;
}

interface GhIssueApi {
  number: number;
  title: string;
  body: string | null;
  labels: { name: string }[];
  user: { login: string; type?: string };
  created_at: string;
}

interface GhPrApi {
  number: number;
  title: string;
  body: string | null;
  user: { login: string; type?: string };
  created_at: string;
  updated_at: string;
  labels: { name: string }[];
  head: { sha: string };
}

interface GhReviewApi {
  id: number;
  body: string | null;
  state: string;
  user: { login: string; type?: string };
  submitted_at: string | null;
}

interface GhReviewCommentApi {
  id: number;
  path: string;
  line: number | null;
  original_line: number | null;
  body: string;
  user: { login: string; type?: string };
  created_at: string;
}

export interface FetchEventsResult {
  events: GithubEvent[];
  sessionType: "issue" | "pr";
  sessionNumber: number;
  /**
   * Whether every read this snapshot needed answered.
   *
   * The difference between "this comment is not on the thread" and "this comment was
   * not in the list I could read" is the whole value of the events file to
   * `reconcile-github-session.ts`: it takes an event's absence for a deletion and
   * writes a tombstone into the session, so an incomplete snapshot would record the
   * comments of a transient GitHub failure as deleted. Absence from a complete read is
   * the read-back that establishes a deletion; absence from a partial one establishes
   * nothing, and the flag is how that reaches the reconciler.
   */
  complete: boolean;
}

function repoParts(): [string, string] {
  const repo = process.env.GITHUB_REPOSITORY ?? "";
  const [owner, name] = repo.split("/", 2);
  if (!owner || !name) throw new Error(`GITHUB_REPOSITORY is not set or malformed: "${repo}"`);
  return [owner, name];
}

/**
 * Fetch a list that adds context, tolerating a GitHub that cannot supply it.
 *
 * On 2026-08-17 `pulls/{n}/reviews` returned 404 for every pull request in this
 * repository while every other endpoint answered normally — a GitHub-side
 * failure, not ours. `ghPaginated` throws on any non-zero exit, so one degraded
 * endpoint took down every agent run at this step, and the surfaced error
 * ("Fetch GitHub events" failed) gave nobody a reason to suspect GitHub.
 *
 * A missing review list is not a reason to abandon a run. The engineer can still
 * implement, the reviewer can still read the diff and the comments. So the ones
 * that only enrich degrade to empty and say so, and only what the run cannot
 * have a subject without — the issue or the pull request itself — still fails.
 *
 * `unread` is what keeps the degradation from becoming a false statement about the
 * thread: a list that did not answer is not a list that answered "nothing", and the
 * reconciler is told which one this was (`FetchEventsResult.complete`).
 *
 * The diff already worked this way — `readPullRequestDiff` answers `known: false` and
 * this carries on with no diff — and this applies the same judgement to the rest.
 */
function contextList<T>(unread: string[], what: string, ...args: string[]): T[] {
  try {
    return ghPaginated<T>(...args);
  } catch (error) {
    unread.push(what);
    console.error(
      `::warning::Could not fetch ${what}: ${(error as Error).message}. Continuing without it — the run has less context than usual.`,
    );
    return [];
  }
}

/**
 * The node's whole thread, through `listComments` — the one reader of "every comment
 * on this node", so the pages past the first are split there instead of by whichever
 * caller remembered.
 *
 * A failed read is a warning and an empty list, the policy `contextList` had for the
 * same reads: this is enrichment, and a run whose thread could not be read still
 * works, with less context than usual. It is recorded as unread for the same reason
 * as there: an empty list here is not a thread without comments.
 */
function threadComments(unread: string[], what: string, repo: string, number: number): Comment[] {
  try {
    return listComments(repo, number);
  } catch (error) {
    unread.push(what);
    console.error(
      `::warning::Could not fetch ${what}: ${(error as Error).message}. Continuing without it — the run has less context than usual.`,
    );
    return [];
  }
}

/**
 * Fetch something the run cannot proceed without.
 *
 * Fails, but says why. `JSON.parse` on the empty stdout of a failed call throws
 * about unexpected input, which reads as a bug here rather than as the API call
 * that actually failed.
 */
function requiredJson<T>(what: string, ...args: string[]): T {
  // `ghRead`, because this is the call that has to succeed for the run to exist at
  // all, and one HTTP 504 on a pull request lookup ended a run that had nothing wrong
  // with it. Every caller here is a plain GET.
  const { code, stdout, stderr } = ghRead(...args);
  if (code !== 0) {
    throw new Error(`Could not fetch ${what}, which a run cannot proceed without: ${stderr || stdout}`);
  }
  return JSON.parse(stdout) as T;
}

function fetchIssueEvents(
  unread: string[],
  owner: string,
  repo: string,
  issueNum: number,
  openedType: string,
  commentType: string,
  idPrefix: string,
): GithubEvent[] {
  const issue = requiredJson<GhIssueApi>(`issue #${issueNum}`, "api", `repos/${owner}/${repo}/issues/${issueNum}`);

  // The parent, in the body event itself, because a sub-issue's run otherwise never
  // sees its parent anywhere: it would have to know to call `get_issue` and read the
  // native link for itself before it could learn there was anyone above it. The pull
  // request half of this is `**Linked Issue:** #N` below; this is the issue half,
  // and the pair is what makes the tree visible from inside a run's context.
  //
  // `known` is the distinction the read exists for: `parent: 0` is a root, and a
  // read that failed is neither answer. A failed read adds no line either -- adding
  // nothing is the honest "we do not know" here, and `parentIssueOf` has already
  // logged why. This is enrichment, so it never fails the run the way the issue
  // fetch above does.
  const found = parentIssueOf(`${owner}/${repo}`, issueNum);
  const parentLine = found.known && found.parent > 0 ? `**Sub-issue of:** #${found.parent}\n` : "";
  const labelsLine = issue.labels.length > 0 ? `**Labels:** ${issue.labels.map((l) => l.name).join(", ")}\n` : "";
  const openedEvent: GithubEvent = {
    id: `${idPrefix}-${issue.number}`,
    event_type: openedType,
    content: `Issue #${issue.number}: ${issue.title}\n${labelsLine}${parentLine}\n${issue.body ?? ""}`,
    author: issue.user.login,
    author_type: issue.user.type,
    created_at: issue.created_at,
  };

  const comments = threadComments(unread, `comments on #${issueNum}`, `${owner}/${repo}`, issueNum);
  // The guard deletes a person's comment made while an agent is working, and the
  // deletion is not instant. The model's context is built from this list, so it has
  // to see the thread the guard is producing -- otherwise the agent reads a comment
  // the guard told its author would not be acted on. Same rule as every other reader:
  // `keptCommentIds` is `shapedThread`'s.
  const kept = keptCommentIds(comments);
  const commentEvents: GithubEvent[] = comments
    .filter((c) => kept.has(c.id))
    .map((c) => ({
      id: c.id,
      event_type: commentType,
      content: c.body ?? "",
      author: c.user?.login ?? "",
      author_type: c.user?.type,
      created_at: c.created_at ?? "",
    }));

  return [openedEvent, ...commentEvents];
}

function fetchPrEvents(
  unread: string[],
  owner: string,
  repo: string,
  number: number,
  maxDiffChars: number,
): { events: GithubEvent[]; parentIssue?: number } {
  // The whole REST object rather than a `--json` projection: this is the model's
  // context for the pull request, so it wants every field the object carries --
  // including ones nothing here reads yet. `readPullRequestObject` exists for exactly
  // that answer; see its comment for why "everything" has no enumerated projection.
  const read = readPullRequestObject<GhPrApi>(`${owner}/${repo}`, number);
  if (!read.known) {
    throw new Error(`Could not fetch pull request #${number}, which a run cannot proceed without: ${read.why}`);
  }
  const pr = read.value;
  const prBody = pr.body ?? "";
  const parentIssue = PARENT_ISSUE_TAG.readProse(prBody);
  const headSha = pr.head.sha.slice(0, 8);
  const events: GithubEvent[] = [];

  const labelsLine = pr.labels.length > 0 ? `**Labels:** ${pr.labels.map((label) => label.name).join(", ")}` : "";
  const linkedLine = parentIssue ? `**Linked Issue:** #${parentIssue}` : "";
  const prContentLines = [`PR #${number}: ${pr.title}`, labelsLine, linkedLine].filter(Boolean);
  prContentLines.push("", prBody);
  events.push({
    id: `pr-${number}`,
    event_type: "pr_opened",
    content: prContentLines.join("\n"),
    author: pr.user.login,
    author_type: pr.user.type,
    created_at: pr.created_at,
  });

  const diffRead = readPullRequestDiff(`${owner}/${repo}`, number);
  if (!diffRead.known) unread.push(`diff of #${number}`);
  const diff = diffRead.known ? diffRead.diff : "";
  if (diff) {
    const truncated = diff.slice(0, maxDiffChars);
    let diffContent = "```diff\n" + truncated + "\n```";
    if (diff.length > maxDiffChars) diffContent += `\n\n*[Diff truncated at ${maxDiffChars} characters due to size]*`;
    events.push({
      id: `pr-${number}-diff`,
      event_type: "pr_diff",
      content: diffContent,
      sha: headSha,
      author: "github",
      created_at: pr.updated_at,
    });
  }

  const prComments = threadComments(unread, `comments on #${number}`, `${owner}/${repo}`, number);
  // Same shaping as the issue path: the model must not read a comment the guard is
  // removing. See `keptCommentIds`.
  const keptPrComments = keptCommentIds(prComments);
  events.push(...prComments
    .filter((comment) => keptPrComments.has(comment.id))
    .map((comment) => ({
      id: comment.id,
      event_type: "pr_comment",
      content: comment.body ?? "",
      author: comment.user?.login ?? "",
      author_type: comment.user?.type,
      created_at: comment.created_at ?? "",
    })));

  // The endpoint that failed on 2026-08-17. See `contextList`.
  //
  // Both reads below are lists of review objects under the pull request's endpoint, not
  // the pull request, so neither is `pull-request.ts`'s: a review carries a state, a
  // body and a submitter, an inline comment a path and a line, and the model's context
  // needs the objects themselves. They also degrade where the pull request's own read
  // throws — `contextList` logs and answers an empty list — because a run with the pull
  // request and no reviews is still a run.
  const reviews = contextList<GhReviewApi>(
    unread,
    `reviews on #${number}`,
    "api",
    `repos/${owner}/${repo}/pulls/${number}/reviews`,
  );
  events.push(...reviews.filter((review) => review.submitted_at != null).map((review) => ({
    id: `pr-review-${review.id}`,
    event_type: "pr_review",
    content: `Review state: ${review.state}\n\n${review.body ?? ""}`,
    author: review.user.login,
    author_type: review.user.type,
    created_at: review.submitted_at!,
  })));

  // Same question as `list_pr_review_comments` in `mcp/github.ts` — the review comments a
  // pull request carries — read here for the model rather than for a reviewer. Two
  // projections of one list, each exercised by a different caller; see that tool's
  // comment for why it is not a second read of the pull request either.
  const inlineComments = contextList<GhReviewCommentApi>(
    unread,
    `inline review comments on #${number}`,
    "api",
    `repos/${owner}/${repo}/pulls/${number}/comments`,
  );
  events.push(...inlineComments.map((comment) => ({
    id: comment.id,
    event_type: "pr_review_comment",
    content: `On \`${comment.path}\` line ${comment.line ?? comment.original_line ?? "?"}:\n\n${comment.body}`,
    author: comment.user.login,
    author_type: comment.user.type,
    created_at: comment.created_at,
  })));

  return { events, parentIssue };
}

/**
 * The pull requests whose body carries `atomaton:parent-issue=N` for THIS issue.
 *
 * The search only enumerates candidates. GitHub tokenizes a query, so the bare
 * term matched every PR that merely mentions the number: PR #269's body says
 * "Version 0.21.21 — 0.21.20 is held by #263's PR", that `#263` was enough, and
 * #269's body, diff and comments joined #266's run — whose reviewer then reviewed
 * #269 instead of #266 (#270). Two guards, because they fail differently: the
 * quoted phrase is the candidate cut (measured on this repository — the quoted
 * form returned only the tagged PR where the bare term returned both), and the
 * `read` below decides on each candidate's CURRENT body whether it is linked at
 * all, so a stale index or a tag a person has since removed costs a candidate,
 * never a wrong PR. The same search is confirmed the same way in `readChildren`
 * (`adapters/github/work-tree.ts`) — `tags.ts`'s contract for `search`:
 * enumeration by search, confirmation by the tag on the body.
 */
function linkedPrNumbers(owner: string, repo: string, issueNumber: number): number[] {
  const prs = ghJson<{ number: number; body: string | null }[]>(
    "pr", "list", "--repo", `${owner}/${repo}`, "--state", "all",
    "--search", `"${PARENT_ISSUE_TAG.search(issueNumber)}" in:body`,
    "--limit", "1000", "--json", "number,body",
  ) ?? [];
  if (prs.length === 1000) {
    console.error(`::warning::Linked PR search for Issue #${issueNumber} reached GitHub's 1000-result search limit.`);
  }
  return prs
    // A body can quote the tag inside a fenced sample, and a link is a decision:
    // reading the prose is what keeps a quoted example from joining a run (#293,
    // and the shared `readProse` entry point since #304).
    .filter((pr) => PARENT_ISSUE_TAG.readProse(pr.body ?? "") === issueNumber)
    .map((pr) => pr.number);
}

function tryLinkedPrNumbers(unread: string[], owner: string, repo: string, issueNumber: number): number[] {
  try {
    return linkedPrNumbers(owner, repo, issueNumber);
  } catch {
    // A search that failed finds no linked PR, and their events are then missing from
    // the snapshot for a reason that has nothing to do with the thread.
    unread.push(`linked PR search for Issue #${issueNumber}`);
    console.error(`::warning::Could not search linked PRs for Issue #${issueNumber}; using the available context.`);
    return [];
  }
}

function appendPrEvents(
  events: GithubEvent[],
  unread: string[],
  owner: string,
  repo: string,
  prNumber: number,
  maxDiffChars: number,
): void {
  try {
    events.push(...fetchPrEvents(unread, owner, repo, prNumber, maxDiffChars).events);
  } catch {
    // The pull request's whole set of events is now missing; whatever a failed fetch
    // of ANY of them left behind is not the thread.
    unread.push(`linked PR #${prNumber}`);
    console.error(`::warning::Could not fetch linked PR #${prNumber}; skipping it.`);
  }
}

export function fetchEvents(
  type: "issue" | "pr",
  number: number,
  maxDiffChars: number,
): FetchEventsResult {
  const [owner, repo] = repoParts();
  /** The reads that did not answer; empty means this snapshot is the whole thread. */
  const unread: string[] = [];

  if (type === "issue") {
    const events = fetchIssueEvents(unread, owner, repo, number, "issue_opened", "issue_comment", "issue");
    for (const prNumber of tryLinkedPrNumbers(unread, owner, repo, number)) {
      appendPrEvents(events, unread, owner, repo, prNumber, maxDiffChars);
    }
    events.sort((a, b) => a.created_at.localeCompare(b.created_at));
    return { events, sessionType: "issue", sessionNumber: number, complete: unread.length === 0 };
  }

  const prResult = fetchPrEvents(unread, owner, repo, number, maxDiffChars);
  let events = [...prResult.events];
  if (prResult.parentIssue) {
    try {
      events = fetchIssueEvents(unread, owner, repo, prResult.parentIssue, "issue_opened", "issue_comment", "issue");
      const relatedPrNumbers = new Set([number, ...tryLinkedPrNumbers(unread, owner, repo, prResult.parentIssue)]);
      for (const relatedPrNumber of relatedPrNumbers) {
        if (relatedPrNumber === number) events.push(...prResult.events);
        else appendPrEvents(events, unread, owner, repo, relatedPrNumber, maxDiffChars);
      }
    } catch {
      // The linked issue's body and comments are the conversation this PR joins, and
      // they are now absent from the snapshot.
      unread.push(`linked Issue #${prResult.parentIssue}`);
      console.error(`::warning::Linked Issue #${prResult.parentIssue} not found or inaccessible — using PR-local context.`);
      events.sort((a, b) => a.created_at.localeCompare(b.created_at));
      return { events, sessionType: "pr", sessionNumber: number, complete: unread.length === 0 };
    }
  }

  events.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return {
    events,
    sessionType: prResult.parentIssue ? "issue" : "pr",
    sessionNumber: prResult.parentIssue ?? number,
    complete: unread.length === 0,
  };
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      type: { type: "string" },
      number: { type: "string" },
      "max-diff-chars": { type: "string" },
      out: { type: "string" },
    },
  });

  if (!isNodeType(values.type) || !values.number || !values.out) {
    console.error("usage: fetch-events.ts --type issue|pr --number N [--max-diff-chars N] --out events.json");
    process.exit(2);
  }

  const maxDiffChars = Number(values["max-diff-chars"] ?? 30000);
  const { events, sessionType, sessionNumber, complete } = fetchEvents(values.type, Number(values.number), maxDiffChars);

  // One place, because there are six kinds of body above -- issue, pull request,
  // their comments, reviews, inline review comments -- and a seventh added later
  // would have to remember. Everything this file produces leaves through here.
  //
  // The two tags a downstream reader needs are read from the RAW body first, because
  // `withoutTags` is about to remove them. `llm_context` decides whether the event
  // reaches the model at all, and `agent` names which agent wrote a result comment --
  // both are decisions made on the raw text, and both were silently broken while the
  // reader looked for a tag that had already been stripped. "Raw" here means prose:
  // both readers skip fenced code, where a tag is a sample rather than a record.
  //
  // A diff leaves unshaped. It is not a body about the machinery but the change
  // under review: stripping a tag-shaped literal out of one handed a reviewer
  // `commandsIn("")` for a committed `commandsIn("<!-- atomaton:dispatch=reviewer -->")`
  // and it reviewed code that did not exist (#293). The event type is what knows a
  // diff from prose, so no fence heuristics and no tag reading are involved.
  const withoutBookkeeping = events.map((event) => {
    if (event.event_type === "pr_diff") return event;
    return {
      ...event,
      llm_context: LLM_CONTEXT_TAG.readProse(event.content),
      agent: AGENT_TAG.readProse(event.content),
      content: withoutTags(event.content),
    };
  });
  writeFileSync(values.out, JSON.stringify(withoutBookkeeping, null, 2));

  // `context_complete` is what tells `reconcile-github-session.ts` whether an event's
  // absence from this file is a deletion or an unread list.
  writeStepOutput({ session_type: sessionType, session_number: sessionNumber, context_complete: String(complete) });

  console.error(`Fetched ${events.length} events → ${values.out}`);
}

if (import.meta.main) main();
