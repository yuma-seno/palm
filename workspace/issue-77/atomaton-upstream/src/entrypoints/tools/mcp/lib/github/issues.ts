/**
 * issues.ts — the issue-tree family: filing an issue under the one this run is working
 * on (or as a root), reading an issue, its children and its comments, and closing one.
 *
 * `closeParentAndReport` is here rather than beside the merge that calls it because its
 * other caller is `closeIssue`: a merge's last act is an issue close, and an issue close
 * whose author must be asked instead of closed is the same handoff. Beside
 * `closeIssueAndDispatch` it is one story; in `merge.ts` the two files would have to
 * import each other.
 */

import { gh, ghGraphql } from "../../../../../adapters/github/gh.ts";
import { getLabel } from "../../../../../adapters/runner/config.ts";
import { resolveNotify } from "../../../../../adapters/github/notify.ts";
import { describeGateResult, dispatchOrchestratorIfSubIssueReady, needsAttention, type DispatchGateResult } from "../../../../../adapters/aggregation.ts";
import { logOp } from "../../../../../adapters/runner/ops-log.ts";
import { conclusionComment } from "../../../../../domain/work/close-request.ts";
import { readTargetState } from "../../../../../adapters/github/target-state.ts";
import { turnCommentBody } from "../../../../../adapters/github/turn-comment.ts";
import { withoutTags } from "../../../../../adapters/github/tags.ts";
import { endingIdentity } from "../../../lib/turn-identity.ts";
import { actorOfIsBot } from "../../../../../adapters/github/actor.ts";
import type { GhIssueAuthor } from "../../../../../adapters/github/wire-types.ts";
import { z } from "../../../../../adapters/mcp/mcp-tool.ts";
import { capText, TOOL_OUTPUT_BUDGET } from "../../../../../shared/tool-output.ts";
import { isPrRun, nodeNumber, refusePrRun } from "../../../../../adapters/runner/run-node.ts";
import { issueLinks } from "../../../../../adapters/github/issue-links.ts";
import { commentCount, readComments } from "../../../../../adapters/github/issue-comments.ts";
import { reportSubIssueToParent } from "../../../../../adapters/github/sub-issue-report.ts";
import type { LinkedChild, LinkedIssue } from "../../../../../domain/work/issue-links.ts";
import { readCommentBody } from "../../../../../domain/work/comment-body.ts";
import { commentOnDetailed } from "../../../../../adapters/github/comments.ts";
import { findOpenIssueWithTitle } from "../../../../../adapters/github/duplicate-issue.ts";
import { getAgentIssueLauncher } from "../../../../../adapters/runner/config.ts";
import { dispatchAgentOnFiledIssue, filedIssueStartNote } from "../../../../../adapters/actions/dispatch-targets.ts";
import type { DispatchOutcome } from "../../../../../adapters/actions/dispatch.ts";
import type { ReportingRun } from "../../../../../domain/work/filed-issue.ts";
import { log, REPO, mcpFail, ghJsonOrThrow, filterCount, resolveIssueId, ISSUE_NUMBER_ARG, ISSUE_NUMBER_ARG_SCHEMA, ISSUE_CONTEXT_NUMBER_ARG_SCHEMA, ISSUE_COMMENTS_SCHEMA, issueContextNumber, ISSUE_ARGS_SCHEMA, LIST_ISSUES_SCHEMA, MIN_COMMENT_BUDGET } from "./plumbing.ts";
import { notifyTagPrefix, refuseCommandLines, withCheckedMentions } from "./bodies.ts";

/**
 * The body of an issue an agent wrote, with the four checks both creating tools apply.
 *
 * One function, so `create_sub_issue` and `create_root_issue` cannot come to disagree
 * about what an agent may write into an issue body: an issue needs a body at all, and
 * `why` says what that body is for in the tool's own words; an issue body is read for a
 * command by `resolve-entry-agent.ts` when the issue is opened, so a command on a line
 * of its own would start a run nobody asked for; the notify tag decides who is told
 * about the work, so the run being reported on may not write one; and a mention has to
 * be checked before GitHub notifies a stranger.
 *
 * `instead` names the route the writer meant, and differs between the two: a child is
 * started with `launch_sub_agent`, and a root issue is not dispatched by an agent at all.
 *
 * The empty body is refused here rather than by `ISSUE_ARGS_SCHEMA`, where `body` could
 * be required outright: a schema refusal is answered before the handler, so a
 * `create_sub_issue` on a pull request run -- which has no body and is decomposing
 * nothing -- would be told its body is missing instead of being pointed at
 * `create_root_issue`. The refusal that names another tool is the one that run needs.
 */
function checkedIssueBody(body: string, instead: string, why: string): string {
  // Refused before anything is created, so the same call made complete is all it takes.
  // A child filed with only a title is the expensive case: it is linked under the
  // parent, no agent is ever started on it, and the parent's aggregation waits on a
  // child nobody will close (#960).
  if (body.trim() === "") {
    mcpFail(
      "An issue needs a body, and nothing was created: " +
        why +
        " Write the work into `body` and make the call again with the complete issue.",
    );
  }
  refuseCommandLines(body, "issue body", instead);
  return notifyTagPrefix(body, "Issue") + withCheckedMentions(body);
}

/**
 * The two turn labels, refused on both creating tools once the caller wrote one itself.
 *
 * `atomaton/in-progress` and `atomaton/waiting-for-person` are not vocabulary: they are
 * the two halves of one state, moved as a pair by `turn-labels.ts` between "a run holds
 * this node's turn" and "the turn came back to a person". They record that a turn
 * HAPPENED on the node, so the one node that cannot carry either is a node created
 * during a turn somewhere else -- which is every issue these two tools create. An
 * agent that applies one by hand writes a turn that never took place, and the
 * machinery reads its own state wrong for as long as that label survives.
 *
 * What an agent hands a person across is prose and the notify tag, both of which are in
 * the body by the time the issue is created; neither is a label.
 *
 * `getLabel` rather than the literal, so a project that renames the labels under
 * `chain.labels` refuses the names it actually uses.
 */
function refuseTurnLabels(labels: readonly string[], what: string): void {
  const turnLabels = [getLabel("in_progress"), getLabel("waiting_for_person")];
  const offending = labels.find((label) => turnLabels.includes(label));
  if (offending === undefined) return;
  mcpFail(
    `${what} may not be created carrying \`${offending}\`. \`${turnLabels[0]}\` and ` +
      `\`${turnLabels[1]}\` are turn labels: the machinery applies them as a pair when a run takes a node's ` +
      "turn and this node has not had one, so a new issue carries neither. Pass no turn label — the " +
      "hand-off to a person is the notify tag already written into the body — and use ordinary " +
      "project labels if this issue needs triaging.",
  );
}

export async function createSubIssue(a: z.infer<typeof ISSUE_ARGS_SCHEMA>): Promise<string> {
  const title = a.title;

  // A pull request run does not create sub-issues. It reviews or fixes one pull
  // request, and the node it sits on is that pull request -- so a sub-issue
  // created here would hang under a node that was never decomposing anything, and
  // the pull request's `atomaton/in-progress` guard would be held by a chain that
  // had moved elsewhere. Decomposition belongs to an issue run.
  //
  // A defect found on a pull request run has a route of its own: `create_root_issue`,
  // which makes no link and holds no guard. Before it existed, a pull request run had
  // nowhere at all to file one. See #192.
  if (isPrRun()) {
    refusePrRun(
      "create_sub_issue",
      "Use create_root_issue to report a defect that is nobody's child, " +
        "create_pr to hand this pull request to a reviewer, or merge_pr to merge it once its review passes.",
    );
  }

  // A sub-issue needs a parent, and the name now says so. This used to create the
  // issue anyway -- with the sub-issue label and no link -- and add a `note` saying
  // nothing would aggregate it: an issue that looked like a child, counted as a
  // sibling, and belonged to no tree. Creating an issue outside the tree is
  // `create_root_issue`'s job, so the by-product is gone rather than reported.
  const parentNum = nodeNumber();
  if (parentNum === undefined) {
    mcpFail(
      "create_sub_issue links its issue under the node this run sits on, and this run " +
        "has no node number in its environment. Use create_root_issue to file an issue that is " +
        "nobody's child.",
    );
  }

  // The route the writer meant is `launch_sub_agent`, which is also what the parent's
  // aggregation waits on.
  const body = checkedIssueBody(
    a.body ?? "",
    "Use `launch_sub_agent` to start an agent on a sub-issue.",
    "A sub-issue's body is the work order the agent started on it is given, so a child " +
      "created without one is a task nobody can pick up.",
  );
  let labels = a.labels ?? [];
  // The caller's own labels, before the sub-issue label is appended: that one is the
  // machinery's and is not a turn, so it is not what this refusal is about.
  refuseTurnLabels(labels, "A sub-issue");

  // The same title check `create_root_issue` makes, for the same reason (#653's rule):
  // two agents decomposing one parent in the same hour filed the same child twice, and
  // the second one is a task no agent will ever be started on while the first already
  // has a run — the parent's aggregation then waits on two children for one piece of
  // work. Asked BEFORE the issue exists, because an issue cannot be un-created.
  //
  // `null` is a search that could not be read, and the issue is filed anyway: losing the
  // child an agent was decomposing is worse than filing it twice, and a refusal here
  // would be a tool failure wearing the duplicate's clothes.
  const duplicate = findOpenIssueWithTitle(REPO, title);
  if (duplicate !== null && duplicate > 0) {
    return linkToExisting(duplicate, title, body, { filedBy: "create_sub_issue", start: false });
  }

  const subIssueLabel = getLabel("sub_issue");
  const ensured = gh(
    "label", "create", subIssueLabel,
    "--repo", REPO,
    "--force",
    "--color", "8250df",
    "--description", "Child delivery task managed by Atomaton",
  );
  if (ensured.code) mcpFail(`Failed to ensure sub-issue label '${subIssueLabel}': ${ensured.stderr || ensured.stdout}`);
  if (!labels.includes(subIssueLabel)) labels = [...labels, subIssueLabel];

  const cmd = ["issue", "create", "--repo", REPO, "--title", title, "--body", body];
  for (const l of labels) cmd.push("--label", l);

  const { code, stdout, stderr } = gh(...cmd);
  if (code) mcpFail(stderr || stdout);
  const num = Number(stdout.trim().split("/").pop());
  if (!Number.isFinite(num)) mcpFail(`gh issue create: unexpected output: ${stdout.slice(0, 300)}`);

  // The link IS the record now, and the issue exists by this point and cannot be
  // un-created, so a failure names it: an agent that is told only
  // "create_sub_issue failed" would file it again.
  //
  // This used to be best-effort, logged without a severity word, because the
  // `atomaton:parent` tag in the body was what aggregation read and the link was "the
  // cosmetic half". The tag is gone — it recorded the parent at creation and nothing
  // ever rewrote it, so a person re-parenting a sub-issue in the web UI left two
  // answers in the system. See `adapters/github/parent-issue.ts`.
  //
  // No branch for "no parent to link under": that is refused above, before the issue is
  // created. It used to create one anyway -- with the label and no link -- and add a
  // `note` saying nothing would aggregate it. `create_root_issue` is where an issue
  // that belongs to no tree is made now, so that outcome is asked for rather than
  // arrived at.
  try {
    const pid = await resolveIssueId(parentNum);
    const sid = await resolveIssueId(num);
    ghGraphql(
      "mutation($parent:ID!,$sub:ID!){addSubIssue(input:{issueId:$parent,subIssueId:$sub,replaceParent:true}){issue{number}}}",
      { parent: pid, sub: sid },
    );
    log(`Linked sub-issue #${num} to parent #${parentNum} via official sub-issues API`);
  } catch (e) {
    mcpFail(
      `Issue #${num} was created, but could not be linked under #${parentNum} as a sub-issue: ${e}. ` +
        `Nothing records that edge except the link, so #${num} is currently a root issue and no aggregation ` +
        `will pick it up. Do not create it again — add it under #${parentNum} in the web UI, or retry the link.`,
    );
  }

  logOp("create_sub_issue", { number: num, title, parent: parentNum });
  return JSON.stringify({
    number: num,
    url: stdout.trim(),
    parent: parentNum,
  });
}

/**
 * Create an issue that is nobody's child.
 *
 * The tree is Issue -> sub-issue -> pull request, and every creating tool above lines
 * its issue up under the run's own. That leaves no route at all for the one kind of
 * issue that belongs to no node: a defect in the machinery itself, which is nobody's
 * child, or a decision somebody has to make before any work exists to decompose. A
 * pull request run -- which refuses `create_sub_issue` because it is not decomposing
 * anything -- is where such a report most often originates, and before this tool it had
 * nowhere to put one.
 *
 * What it deliberately does NOT do:
 *
 *   - no `atomaton/sub-issue` label, and no `gh label create` to provision it. That
 *     label is what `countOpenSiblings` counts, so a root issue wearing it would be
 *     counted as a sibling of a parent it does not have.
 *   - no `addSubIssue` mutation. The absence of a parent is the point, not a failure.
 *
 * Nor is it a by-product of `create_sub_issue` any more. That tool used to make one
 * when the run had no issue number, label and no link included, and warn in a `note`
 * that nothing would aggregate it -- an issue that looked like a child and belonged to
 * no tree. Refusing there and creating here is the same behaviour with the destination
 * named.
 */
export async function createRootIssue(a: z.infer<typeof ISSUE_ARGS_SCHEMA>): Promise<string> {
  const title = a.title;
  const labels = a.labels ?? [];

  // `create_root_issue` is allowed on a pull request run, unlike `create_sub_issue`.
  // The reasons for that refusal do not apply here: nothing is linked under the pull
  // request's own node, and holding `atomaton/in-progress` on it is a question about
  // the chain, not about an issue with no parent. What does apply is that a defect in
  // a tool is found while reviewing a pull request more often than anywhere else.
  const body = checkedIssueBody(
    a.body ?? "",
    "A root issue is filed for a person to triage rather than dispatched from here, " +
      "so describe the work in prose.",
    "A root issue's body is what the person triaging it reads, and what an agent started " +
      "on it is given.",
  );

  // Asked for rather than merely not added. A caller passing the label by hand would
  // otherwise get the one outcome this tool exists to make impossible: an issue that
  // `countOpenSiblings` counts among a parent's children while GitHub holds no edge
  // to that parent.
  const subIssueLabel = getLabel("sub_issue");
  if (labels.includes(subIssueLabel)) {
    mcpFail(
      `create_root_issue creates an issue with no parent, so \`${subIssueLabel}\` -- the label a ` +
        "parent's aggregation counts its children by -- may not be applied to it. Call " +
        "create_sub_issue to file a child under this run's issue, or drop the label.",
    );
  }

  refuseTurnLabels(labels, "A root issue");

  // Before anything is created. Two agents finding one defect used to file it twice,
  // and each filing now starts a run — so the duplicate check is what keeps that one
  // defect and one run. `null` is a search that could not be read, and the report is
  // filed anyway: losing a defect an agent found is worse than filing it twice, and a
  // refusal here would be a tool failure wearing the second one's clothes.
  const duplicate = findOpenIssueWithTitle(REPO, title);

  if (duplicate !== null && duplicate > 0) {
    return linkToExisting(duplicate, title, body, { filedBy: "create_root_issue", start: true });
  }

  const cmd = ["issue", "create", "--repo", REPO, "--title", title, "--body", body];
  for (const l of labels) cmd.push("--label", l);

  const { code, stdout, stderr } = gh(...cmd);
  if (code) mcpFail(stderr || stdout);
  const num = Number(stdout.trim().split("/").pop());
  if (!Number.isFinite(num)) mcpFail(`gh issue create: unexpected output: ${stdout.slice(0, 300)}`);

  const autoStart = startAgentOn(num);

  logOp("create_root_issue", {
    number: num,
    title,
    duplicate_check: duplicate === null ? "unreadable" : "clear",
    ...(autoStart === undefined ? {} : { auto_started: autoStart }),
  });
  // `root: true` and `parent: null` both say the same thing, because the reader of a
  // result JSON should not have to infer "created as a root" from a missing field --
  // and the one-line note says it in words, since having no parent is what was asked
  // for rather than a link that failed.
  return JSON.stringify({
    number: num,
    url: stdout.trim(),
    parent: null,
    root: true,
    ...(duplicate === null ? { duplicate_check: "unreadable" as const } : {}),
    ...(autoStart === undefined ? {} : { auto_start: autoStart }),
    note: "Created as a root issue: it has no parent, by design rather than because a link failed.",
  });
}

/**
 * What to tell the caller when an open issue already carries this title.
 *
 * The second report is not thrown away. Its body goes onto the issue that already
 * exists, ahead of the run that issue may start, because the run is the reader that
 * would otherwise never see it — and a report an agent took the trouble to write is
 * the one thing this path could lose.
 *
 * The comment says only what happened: the search, the decision not to file, and the
 * body it is posting. It used to end "the run on this issue will read it", written
 * before the dispatch was even attempted and never corrected when the dispatch failed
 * — so a person reading the thread was told about a run that never started (#1054).
 * Whether a run starts is `filedIssueStartNote`'s to say, on the issue, from the
 * attempt's own outcome.
 *
 * The body is stripped of tags where it is re-posted (#972). It is an agent's text,
 * and this comment is the machinery's: a report that quotes the wire form inline — as
 * #969's two did — would otherwise put a `took` marker on the thread in prose, where
 * the guard reads it as a claim and the node reads as an agent's until somebody closes
 * it by hand. `sub-issue-report.ts` gives a report the same treatment, and a fenced
 * sample survives it, which is where a sample usually is.
 *
 * Both creating tools come through here — `create_root_issue`, which files a defect
 * nobody's child, and `create_sub_issue`, which files a child of the run's own issue —
 * because "an open issue already carries this title" is one answer to one question.
 * What differs is only what follows: a root issue starts an agent on itself
 * (`agents.on_agent_issue`), and a sub-issue starts nobody, since a child is dispatched
 * by `launch_sub_agent`. `filedBy` is the tool's name, which the comment names so the
 * reader knows which search found it.
 *
 * `root` and `parent` are absent rather than `true`/`null`: this is an existing issue
 * that may well be somebody's child — the second filing happening under a different
 * parent is exactly how two agents came to file the same child twice — and answering
 * `root: true` or `parent: <this run's issue>` about it would be a claim about a node
 * this tool did not create and did not move.
 *
 * The post is checked here, and a failed one is reported as failed with GitHub's own
 * words. It used to go through `commentOnWithId`, which answers only with a comment id
 * and says nothing when it fails: the id was never used, and the note beside it claimed
 * the report "was put on that issue as a comment" whatever happened. A caller told that
 * had no reason to try again, and the report reached nobody.
 */
function linkToExisting(
  number: number,
  title: string,
  body: string,
  found: { filedBy: string; start: boolean },
): string {
  const comment = [
    `Filed again by an agent, under a title this issue already carries.`,
    "",
    `\`${found.filedBy}\` searched the open issues for this title, found this one, and opened`,
    "nothing new — a second issue would have been a second run on one report. The body the",
    "second filing would have carried is below.",
    ...(body ? ["", "---", "", withoutTags(body)] : []),
  ].join("\n");
  const posted = commentOnDetailed(REPO, number, comment);
  if (!posted.ok) {
    logOp(`${found.filedBy}_duplicate_link_failed`, { number, title });
  }

  // One attempt, on the issue that will carry the work. `dispatchRunner` refuses when a
  // request is already outstanding there, which is the ordinary case for a defect some
  // earlier filing already started a run on -- and that refusal is reported, not worked
  // around.
  const autoStart = found.start ? startAgentOn(number) : undefined;

  logOp(found.filedBy, {
    number,
    title,
    duplicate_of: number,
    ...(autoStart === undefined ? {} : { auto_started: autoStart }),
  });
  return JSON.stringify({
    number,
    url: `https://github.com/${REPO}/issues/${number}`,
    created: false,
    duplicate_of: number,
    linked: posted.ok,
    ...(autoStart === undefined ? {} : { auto_start: autoStart }),
    note: posted.ok
      ? `#${number} already carries this title and is still open, so nothing new was filed: the ` +
        "report was put on that issue as a comment. Do not file it again."
      : `#${number} already carries this title and is still open, so nothing new was filed — but the ` +
        `report could NOT be posted on it as a comment (${(posted.stderr || posted.stdout).trim().slice(0, 300) || "gh exited non-zero and said nothing"}), ` +
        "so it reached nobody. Call this again with the same title and body to retry the comment; the " +
        "issue is not filed twice.",
  });
}

/**
 * Start the configured agent on `number`, if `agents.on_agent_issue` asks for one.
 *
 * The dispatch is direct rather than a `/agent` comment, because a comment this
 * process writes carries no event for any workflow to read — see
 * `adapters/actions/dispatch-targets.ts`. It never throws: the issue exists by the
 * time this runs, and a failure to start a run is a fact to report, not a reason to
 * claim the filing failed.
 */
function startAgentOn(
  number: number,
): { agent: string; outcome: DispatchOutcome; note?: string } | undefined {
  const setting = getAgentIssueLauncher();
  if (setting.problem !== undefined) {
    // A value the pull request's own check refuses, which means the config was changed
    // outside one. Said once, where this run's log will carry it: the issue is filed
    // and nothing will start, and this line is the only account of why.
    log(`create_root_issue filed #${number}, but ${setting.problem}, so no agent was started`);
    logOp("auto_start_skipped", { number, problem: setting.problem });
  }
  if (setting.agent === "") return undefined;

  const node = nodeNumber();
  const report: ReportingRun = {
    ...(node === undefined ? {} : { node }),
    runUrl: (process.env.ATOMATON_RUN_URL ?? "").trim(),
    agent: (process.env.AGENT ?? "").trim(),
  };
  const outcome = dispatchAgentOnFiledIssue(REPO, number, setting.agent, {
    notify: (process.env.NOTIFY ?? "").trim(),
    report,
  });
  if (outcome !== "dispatched") {
    // Every other outcome has already been said on the issue where it belongs — the
    // refusal notice names the person, and `unconfirmed` is the one a person can retry
    // with `/agent`. Logged rather than thrown, for the reason above.
    log(`create_root_issue filed #${number}, but ${setting.agent} was not started on it (${outcome})`);
  }
  const note = filedIssueStartNote(outcome, setting.agent);
  return { agent: setting.agent, outcome, ...(note === "" ? {} : { note }) };
}

/**
 * A sub-issue as a reader wants it: without the labels the gates judge it by.
 *
 * `issueLinks` fetches those in the same request, because `sibling-check.ts` and the
 * work tree need them and a second read per child would be the alternative. Nothing a
 * model is shown asks "which labels does each child carry", so they are dropped here
 * rather than not fetched — the cost of carrying them is one array per child in a
 * response, and the cost of not fetching them is a round trip each.
 */
function shownChildren(children: readonly LinkedChild[]): LinkedIssue[] {
  return children.map(({ labels: _judgedBy, ...shown }) => shown);
}

/**
 * The issue itself, and what it is attached to — without the conversation.
 *
 * The comments used to come back here too, which made every lookup of an
 * issue's state or labels drag its whole discussion in with it. The runner
 * already puts the current issue's comments in the prompt, so for the common
 * case that payload was a second copy; for any other issue it was an unbounded
 * read nobody asked for. `get_issue_comments` returns them, in a range.
 */
export function getIssue(a: z.infer<typeof ISSUE_CONTEXT_NUMBER_ARG_SCHEMA>): string {
  const number = issueContextNumber(a);
  const issue = ghJsonOrThrow<{ body?: unknown }>(
    "issue", "view", String(number), "--repo", REPO,
    "--json", "number,title,body,state,labels,createdAt,closedAt",
  );
  const { body, ...rest } = issue ?? {};
  const links = issueLinks(REPO, number);
  // Counted on its own rather than asked for with the issue. `--json comments` returns
  // the page GitHub answers and gh hands on nothing else, so its length was how many
  // one read held -- 100 on any longer thread -- reported as how many there are. The
  // count alone is one small request, and cheaper than the comment bodies it replaces.
  const count = commentCount(REPO, number);
  return JSON.stringify({
    // `issue` or `pull_request`: issues and pull requests share one number space,
    // so a read pointed at the other kind resolves and the caller has to be told
    // which it got. Absent only when the links could not be read — `links_unavailable`
    // below then says so.
    ...(links.kind ? { kind: links.kind } : {}),
    ...rest,
    // An issue body is text a person wrote and has no bound. Most are short; the
    // ones that are not tend to be the ones with a log or a table pasted in, and
    // that arrives once per lookup and then stays in the session forever.
    body: typeof body === "string" ? capText(body).text : body,
    // GitHub's own count, or the reason there is none — never a page's length under
    // the same name, which is what made comments past the first hundred read as absent.
    ...("total" in count ? { total_comments: count.total } : { total_comments_unavailable: count.total_unavailable }),
    parent: links.parent,
    children: shownChildren(links.children),
    pull_requests: links.pullRequests,
    // Empty because there are none, or empty because nobody could look? The
    // three fields above cannot say, and the difference decides whether
    // "no open pull request" means the work landed or means nothing is known.
    ...(links.unavailable ? { links_unavailable: links.unavailable } : {}),
  });
}

/** The state names `gh issue list` takes, in GitHub's own vocabulary. */
const ISSUE_STATES: Record<string, string[]> = {
  open: ["OPEN"],
  closed: ["CLOSED"],
  all: ["OPEN", "CLOSED"],
};

/**
 * Issue summaries, with the filters actually applied and how many there are in all.
 *
 * The state, the limit and the labels are arguments this tool defaults silently, and the
 * old answer carried none of them: the result was a bare array, so a caller who left
 * `state` out got open issues with nothing saying `closed` was never searched, and one
 * who left `limit` out got 30 with nothing saying the repository held more. `returned`
 * beside `total` is what makes a capped answer readable as one.
 */
export function listIssues(a: z.infer<typeof LIST_ISSUES_SCHEMA>): string {
  const state = a.state ?? "open";
  const limit = a.limit ?? 30;
  const labels = a.labels ?? [];
  const cmd = ["issue", "list", "--repo", REPO, "--state", state, "--limit", String(limit), "--json", "number,title,state,labels"];
  for (const l of labels) cmd.push("--label", l);
  const issues = ghJsonOrThrow<unknown[]>(...cmd) ?? [];
  // A page short of `limit` is the whole set -- `gh` fetches up to `limit` and stops --
  // so there is nothing left to count, and a second request would only confirm it.
  const counts = issues.length < limit ? { total: issues.length } : filterCount("issues", ISSUE_STATES[state]!, labels);
  return JSON.stringify({ state, ...(labels.length ? { labels } : {}), limit, returned: issues.length, ...counts, issues });
}

/**
 * A range of one issue's comments, carrying enough of the issue to be read
 * alone.
 *
 * The header is not redundancy. This tool is reached from a search result that
 * named a comment number, so it is entirely normal for it to be the only call
 * made about that issue — and a comment read without knowing which issue it
 * belongs to, whether that issue is still open, whether it is part of something
 * larger, and whether the work has actually landed is a comment that can be
 * read to mean the opposite of what it says. "Implemented it" on a sub-issue
 * whose pull request is still open is a proposal, not a fact. Making the result
 * carry that costs a few dozen tokens and removes a whole class of confident
 * wrong answers; requiring a prior `get_issue` call instead would only work
 * when the caller happens to make it.
 *
 * Labels are deliberately not here. What a repository's labels mean is up to
 * whoever adopted this, so no claim can be made that knowing them changes how
 * the words are read.
 */
export function getIssueComments(a: z.infer<typeof ISSUE_COMMENTS_SCHEMA>): string {
  const number = issueContextNumber(a);
  const issue = ghJsonOrThrow<{ title?: string; state?: string }>(
    "issue", "view", String(number), "--repo", REPO, "--json", "title,state",
  );
  // Read from the connection rather than from `--json comments`, which is one page
  // GitHub caps at 100 in gh's own query: every comment past it was invisible, and the
  // page's length was what the answer reported as the conversation's length. See
  // `issue-comments.ts`.
  const read = readComments(REPO, number, { from: a.from, to: a.to });
  // The four interacting defaults, the clamping and the sentence are
  // `domain/work/comment-range.ts`'s truth table. The read decides the range from the
  // count it measured and hands it back, so what was fetched and what the answer says
  // about it cannot come apart.
  const range = read.range;

  // A continuation names ONE comment, because a character offset has no meaning
  // across several. Refused rather than silently applied to each: the caller would
  // get every comment in the range cut at an offset taken from one of them, and
  // nothing would say so.
  if (a.body_offset !== undefined && range.count !== 1) {
    mcpFail(
      "`body_offset` continues ONE comment, so the range has to name exactly one: " +
        (range.count === 0
          ? `${range.showing}.`
          : `this read selects comment(s) ${range.from}-${range.to} of ${read.total}.`) +
        " Pass `from` naming the comment whose cut marker gave the offset.",
    );
  }

  // The budget is divided among the comments this read selects, so a read of one
  // comment -- the shape a search hit leads to -- gets all of it. `PER_ITEM_BUDGET`'s
  // fixed fifth is what came back cut at 1,600 characters on #149, with the tail --
  // the decision being looked for -- the part that never arrived.
  const perCommentBudget = Math.max(
    MIN_COMMENT_BUDGET,
    Math.floor(TOOL_OUTPUT_BUDGET / Math.max(1, range.count)),
  );

  const selected = read.comments.map((comment) => {
    const body = (comment as { body?: unknown }).body;
    if (typeof body !== "string") return comment;
    const index = (comment as { index: number }).index;
    // Only a one-comment range can carry an offset, so no comment in a wider range
    // is ever read mid-body.
    const offset = range.count === 1 ? (a.body_offset ?? 0) : 0;
    if (offset > 0 && offset >= body.length) {
      mcpFail(
        `Comment ${index} is ${body.length} characters long; \`body_offset\` ${offset} is past its end. ` +
          "Pass the offset its cut marker named, or omit it to read from the beginning.",
      );
    }
    const segment = readCommentBody(body, { index, budget: perCommentBudget, offset });
    return { ...comment, body: segment.text };
  });

  const links = issueLinks(REPO, number);
  return JSON.stringify({
    issue: {
      number,
      // See `get_issue`: what the number resolved to, since a pull request's
      // number answers this read too.
      ...(links.kind ? { kind: links.kind } : {}),
      title: issue?.title,
      state: issue?.state,
      total_comments: read.total,
      parent: links.parent,
      // `children` was the one of the three this header did not carry, and nothing
      // said why: the same `issueLinks` call already has it, so it cost nothing to
      // leave out and nothing to put back. What it costs to omit is the question a
      // reviewer asks most often of a parent — "is anything under this still open"
      // — answered by the comments alone, which cannot answer it.
      children: shownChildren(links.children),
      pull_requests: links.pullRequests,
      // See `get_issue`: an unread link list is not an empty one, and this
      // header exists precisely so a comment is not read as settled work.
      ...(links.unavailable ? { links_unavailable: links.unavailable } : {}),
    },
    // Always stated, never implied. A truncated read that looks complete is how
    // a caller concludes something is absent when it was merely not shown -- and
    // an empty one has to say why it is empty, or it reads as "nothing is there".
    showing: range.showing,
    comments: selected,
  });
}

/**
 * What `closeIssue` answers: the issue is closed, a person was asked to close it, or
 * nobody could read whether either was needed.
 *
 * `"already-closed"` is not one of them, and that is the difference from the domain's
 * `CloseAsk`: an issue found closed is closed, so it is answered `"closed"` and the
 * caller goes on to tell the parent. The comment is simply not written.
 */
type CloseOutcome = "closed" | "asked" | "state-unreadable";

/**
 * Close the issue, or ask the person who opened it to.
 *
 * The github server's close used to answer a person-opened issue with a tool
 * ERROR -- "Refusing to close issue #N: opened by a human, not a bot" -- and
 * post nothing. Two things were wrong with that, and
 * `domain/work/close-request.ts` holds the measurement: the error arrived at the
 * moment the agent had decided it was finished, so it went into the report as a
 * paragraph about tools; and because an error posts no comment, nobody was ever
 * asked to close anything. The issue just stayed open with a merged pull request
 * against it.
 *
 * `request_close_issue` settled the shape for the same question, and this
 * internal path follows it: the close decides, it does not fail, and it leaves
 * the request where a person will read it. Its only caller is `merge_pr`,
 * through `closeParentAndReport` -- an agent concludes its own issue with
 * `request_close_issue`, which this tool surface no longer duplicates.
 *
 * It reads the issue's state before writing anything, the way `concludeIssue` does,
 * and for the same reason (#1054): a merge can land against an issue a person closed
 * themselves, and asking them to close it then is a sentence about a state nobody
 * looked at. Already closed is the one outcome with no comment at all -- the comment
 * here exists only to ask for a close, and there is nothing to ask.
 */
function closeIssue(a: z.infer<typeof ISSUE_NUMBER_ARG_SCHEMA>): CloseOutcome {
  const num = a[ISSUE_NUMBER_ARG];
  log(`closeIssue: #${num}`);
  // NOTE: `gh issue view --json author` returns {id, is_bot, login, name} --
  // there is NO `.type` field (that only exists on the REST
  // `gh api repos/OWNER/REPO/issues/N` endpoint, as `.user.type`). Use the
  // reliable `.author.is_bot` boolean instead.
  const d = ghJsonOrThrow<GhIssueAuthor>("issue", "view", String(num), "--repo", REPO, "--json", "author");
  const isBot = actorOfIsBot(d?.author?.is_bot) === "machinery";
  log(`closeIssue: author.is_bot=${isBot}`);
  if (!isBot) {
    const { comment, ask } = conclusionComment({
      notify: resolveNotify(REPO, num),
      body: "Atomaton: an agent finished the work on this issue and asked for it to be closed.",
      state: readTargetState(num, REPO),
    });
    if (ask === "already-closed") {
      // Nothing is posted. On this path the comment is the request and nothing else,
      // and a request for something done is what #1054 reported.
      log(`closeIssue: #${num} is already closed, nothing to ask`);
      logOp("close_issue", { number: num, closed: true });
      return "closed";
    }
    // `ended: "done"`, `audience: "person"`: this is the turn ending (the run is over and
    // the issue stays open for the person who was just asked, or nobody could tell it was
    // not), and it is addressed to that person rather than to the model. Both used to be
    // missing — the `exclude` tag was written by hand and the ending was not written at
    // all — and the missing ending is what let the guard delete the person's agreement to
    // close the issue. See `conclude-issue.ts`, which has the same bug, and
    // `turn-comment.ts`.
    const posted = commentOnDetailed(
      REPO, num,
      turnCommentBody({ ended: "done", audience: "person", body: comment, ...endingIdentity() }),
    );
    // The one failure still worth an error. Saying nothing here would leave an
    // issue that nobody has been asked to close and an agent that believes
    // somebody has -- which is the defect above with the comment removed.
    if (!posted.ok) mcpFail(`Could not ask for issue #${num} to be closed: ${posted.stderr || posted.stdout}`);
    logOp("close_issue", { number: num, closed: false, close_request: ask });
    return ask;
  }
  const { code, stdout, stderr } = gh("issue", "close", String(num), "--repo", REPO);
  if (code) mcpFail(stderr || stdout);
  logOp("close_issue", { number: num, closed: true });
  return "closed";
}

/**
 * Runs closeIssue()'s own logic, then -- whether this is a sub-issue closed
 * via the normal merge_pr path or via an origin-agent re-invocation
 * confirming its own work -- checks phase-gating/aggregation for its
 * parent, so it fires regardless of which path closed the issue.
 * dispatchOrchestratorIfSubIssueReady no-ops harmlessly if GitHub has #num under
 * nothing. Awaited by every caller (matching the original
 * Bun.spawnSync-based blocking behavior) so the tool response isn't
 * returned before phase-gating has actually run.
 *
 * The gate is skipped entirely when the close was only requested, or when nobody
 * could read whether it was needed. Aggregation asks whether every sibling is
 * closed, and on those two paths this one is not known to be -- running it would
 * either answer "not yet" pointlessly or, worse, re-invoke a parent on the strength
 * of an issue that is still open.
 */
async function closeIssueAndDispatch(
  a: z.infer<typeof ISSUE_NUMBER_ARG_SCHEMA>,
  options: { continuesChain?: boolean } = {},
): Promise<string> {
  const closed = closeIssue(a);
  const num = a[ISSUE_NUMBER_ARG];

  if (closed !== "closed") {
    // Success, stated as what happened rather than as what was declined. It says
    // the close was requested because an agent that believed it had closed the
    // issue would go on to tell a person so -- the honest half of the old refusal,
    // kept, with the part that read as a failure to work around removed.
    //
    // The unread state is its own sentence, because "asked to close it" would be a
    // claim about an issue nobody read: the comment on the thread says the read
    // failed, and so does this.
    return JSON.stringify({
      ok: true,
      close_requested: num,
      close_request_state: closed,
      note:
        closed === "asked"
          ? "The issue's author was asked on the thread to close it."
          : "Whether the issue is still open could not be read; the comment on the thread says so.",
    });
  }

  // The parent's thread is where the agent about to be re-invoked reads what happened
  // here, and this path has no summary to carry: `merge_pr` closed the issue itself
  // because no origin agent was tagged on the pull request, so no run wrote one down.
  // What the report carries instead is what GitHub links to the issue -- above all the
  // pull request that delivered it -- read through `issueLinks` rather than searched
  // for.
  reportSubIssueToParent(REPO, num, "");

  // The aggregation outcome is part of what happened, so it goes in the result.
  // This used to be awaited and discarded, and `{ok: true}` was returned whether
  // the parent's atomaton had been re-invoked, had been left waiting, or had
  // been skipped because something could not be read. The last of those leaves a
  // parent that nothing will ever come back to -- and the agent that closed the
  // issue is the last thing in a position to notice.
  let aggregation: DispatchGateResult;
  try {
    aggregation = await dispatchOrchestratorIfSubIssueReady(REPO, num, options);
  } catch (e) {
    const why = (e as Error).message ?? String(e);
    log(`closeIssueAndDispatch: aggregation check failed for #${num}: ${why}`);
    aggregation = { kind: "undetermined", why };
  }

  return JSON.stringify({
    ok: true,
    closed: num,
    aggregation: aggregation.kind,
    ...(needsAttention(aggregation)
      ? { note: describeGateResult(aggregation, num) }
      : {}),
  });
}

/** closeIssueAndDispatch also triggers phase-gating/aggregation itself. Shared by mergePr()'s "close-directly" case and its "reinvoke failed" fallback. */
export async function closeParentAndReport(
  parentIssue: number,
  /** `stackedMergeFields`' answer, carried through to the merge's own output. */
  extra: Record<string, unknown> = {},
): Promise<string> {
  try {
    // Read, not discarded. `closeIssueAndDispatch` stopped throwing when the author
    // is a person: it asks them on the thread and reports success. A caller that
    // ignores the answer therefore reports a parent as closed while it is open --
    // which is the failure this change exists to remove, and discarding the return
    // value here would have moved it rather than fixed it.
    //
    // `continuesChain`, because this fallback is the same conclusion as the
    // re-invocation it replaces: the merge closed this run's own issue, and the
    // aggregation dispatch that may follow is that conclusion continuing -- not work
    // started under the pull request. See `RunnerDispatch.continuesChain`.
    const outcome = JSON.parse(
      await closeIssueAndDispatch({ [ISSUE_NUMBER_ARG]: parentIssue }, { continuesChain: true }),
    ) as {
      close_requested?: number;
      close_request_state?: Exclude<CloseOutcome, "closed">;
    };
    if (outcome.close_requested !== undefined) {
      // Which of the two the thread says, not one sentence for both: the author was
      // asked only when the issue was read as open, and on the other path nobody
      // knows whether there was anything to close (#1054).
      const asked = outcome.close_request_state !== "state-unreadable";
      return JSON.stringify({
        merged: true,
        closed_issue: null,
        parent_issue: parentIssue,
        parent_outcome: "close-requested",
        ...extra,
        note: `The pull request merged. Issue #${parentIssue} was opened by a person, so it was not closed -- ${
          asked
            ? "they have been asked on the thread to close it"
            : "whether it is still open could not be read, and the comment on the thread says so"
        }. Nothing further is needed from you.`,
      });
    }
    return JSON.stringify({
      merged: true,
      closed_issue: parentIssue,
      parent_issue: parentIssue,
      parent_outcome: "closed",
      ...extra,
    });
  } catch (e) {
    const why = (e as Error).message ?? String(e);
    log(`mergePr: could not close parent issue #${parentIssue}: ${why}`);
    // The one outcome that leaves work undone. The merge happened, the parent
    // is still open, and nothing is scheduled to close it -- so the caller is
    // told, rather than being handed the same shape as "there was no parent".
    return JSON.stringify({
      merged: true,
      closed_issue: null,
      parent_issue: parentIssue,
      parent_outcome: "close-failed",
      ...extra,
      note: `The pull request merged, but issue #${parentIssue} could not be closed: ${why}. It is still open and nothing will retry. Close it with request_close_issue, or report it.`,
    });
  }
}
