#!/usr/bin/env bun
/**
 * atoma.ts — MCP server exposing Atomaton orchestration tools.
 *
 * Transport: stdio, via the official @modelcontextprotocol/sdk.
 *
 * Tools:
 *   - launch_sub_agent: Launch Atomaton agents on sub-issues and end the
 *     atomaton session.
 *   - request_close_issue: Conclude work on the current issue.
 *   - reload_environment: Re-run the project's setup as a workflow step and start
 *     a new run, for the things an agent cannot do to its own environment.
 *
 * Both tool responses include `_meta.session_ends: true` so the Atoma core
 * can detect that the session should terminate.
 *
 * IMPORTANT: this process's `process.stdout` IS the JSON-RPC transport --
 * never `console.log()` anywhere in this file or in anything it calls
 * in-process (dispatchSubAgent/concludeIssue and whatever they import);
 * always `console.error()` (stderr) for logging.
 */
import { gh } from "../../../adapters/github/gh.ts";
import { dispatchSubAgent } from "../lib/dispatch-sub-agent.ts";
import { acceptedAddressee } from "../../../domain/work/addressee.ts";
import { agentResolver, unresolvedAddresseeRefusal } from "../../../adapters/runner/agent-definitions.ts";
import { parentIssueOf } from "../../../adapters/github/parent-issue.ts";
import { LLM_CONTEXT_TAG } from "../../../adapters/github/tags.ts";
import { turnCommentBody, turnHeader } from "../../../adapters/github/turn-comment.ts";
import { endingIdentity, runAgent } from "../lib/turn-identity.ts";
import { postTurnComment, recordEndingComment } from "../../../adapters/github/ending-comment.ts";
import { concludeIssue, type ConcludeIssueResult } from "../lib/conclude-issue.ts";
import { describeGateResult, needsAttention } from "../../../adapters/aggregation.ts";
import { buildMcpTools, defineMcpTool, positiveInt, serveMcpServer, z, type McpToolResult } from "../../../adapters/mcp/mcp-tool.ts";
import { hardenCredentialHolder } from "../lib/harden.ts";
import { dispatchRunner } from "../../../adapters/actions/dispatch.ts";
import { getReloadLimit } from "../../../adapters/runner/config.ts";
import { isPrRun, nodeNumber, nodeType, refusePrRun } from "../../../adapters/runner/run-node.ts";
import {
  reloadAccepted,
  reloadRefusal,
  reloadsSoFar,
  resolveReloadLimit,
} from "../../../domain/work/environment-reload.ts";

function log(msg: string): void {
  console.error(`[atomaton-mcp] ${msg}`);
}

// On the trusted OS user: this process holds a credential, and the shell and every
// third-party server run as a different one, so neither can read its environment.
// Within this class it still makes itself unreadable to its peers and drops
// writable directories from its PATH. See `../lib/harden.ts` for what that closes,
// what it costs, and what it deliberately leaves open.
hardenCredentialHolder(log);

const LAUNCH_SUB_AGENT_SCHEMA = z.object({
  tasks: z
    .array(
      z.object({
        // `positiveInt`, not a bare `z.number()`. This was the only numeric
        // argument in the tool tree skipping the helper whose docstring records
        // the production failures that motivated it — models sending `"185"` for
        // 185. Once per atomaton run is where an avoidable rejection costs
        // the most, since the whole plan is in that one call.
        issue: positiveInt("The sub-issue number."),
        agent: z
          .string()
          .min(1)
          .describe(
            "The agent to dispatch (e.g., 'engineer'). A name with no agent definition is refused, and the " +
              "error lists the agents that have one.",
          ),
      }),
    )
    .min(1, "tasks must be a non-empty list of {issue, agent} objects")
    .describe("List of {issue, agent} pairs to dispatch."),
});

const REQUEST_CLOSE_ISSUE_SCHEMA = z.object({
  summary: z
    .string()
    .min(1)
    .describe(
      "The body of the comment this call posts: what you concluded, and why the issue's work is " +
        "complete. The parent's aggregation reads this too, so it is the one place the conclusion " +
        "is written.",
    ),
  force: z
    .boolean()
    .optional()
    .describe(
      "Set it only when the branch still holds work you know is unwanted or has landed another way. " +
        "The tool checks the issue's branch and refuses the close while a merged pull request has " +
        "not landed its tip; force does not close either — it warns a person on the issue and asks " +
        "them to decide.",
    ),
});

function mcpFail(message: string): never {
  throw new Error(message);
}

function handleLaunchSubAgent(args: z.infer<typeof LAUNCH_SUB_AGENT_SCHEMA>): McpToolResult {
  const validTasks = args.tasks;

  log(`Dispatching ${validTasks.length} sub-issue(s): ${JSON.stringify(validTasks)}`);

  // A pull request run does not decompose work. It reviews or fixes one pull
  // request, and the node it sits on is that pull request -- so there is no parent
  // issue for a sub-issue to hang under. Dispatching from it created sub-issues
  // under a node that was never decomposing anything, and left the pull request's
  // `atomaton/in-progress` guard held by a chain that had moved to a different
  // node entirely.
  //
  // Decomposition belongs to an issue run; the refusal names the routes a pull
  // request run has.
  if (isPrRun()) {
    refusePrRun(
      "launch_sub_agent",
      "Use create_pr to hand this pull request to a reviewer, or merge_pr to merge it once its review passes.",
    );
  }

  // The atomaton's OWN current issue (the parent, from the sub-issues'
  // point of view). This run is an issue run — the refusal above turns a pull
  // request run away first — so the node is the issue the sub-issues hang under.
  const parentIssue = nodeNumber();
  const notify = (process.env.NOTIFY ?? "").trim();

  const dispatched: string[] = [];
  const errors: string[] = [];

  // Every task must name an issue that is actually UNDER this one.
  //
  // `launch_sub_agent` used to dispatch whatever number it was handed, and the
  // dispatch comment says "sub-task" whatever the truth is — so a number that was
  // never a child of this issue was announced as one, counted as one, and waited on
  // as one: the parent's aggregation then waited for a child GitHub does not record
  // it as having. Every sub-issue closed and the parent still never woke (#29).
  //
  // Also catches the converse, which is the louder half: an issue that is a child of
  // SOME OTHER issue would be pulled into this subtree by a dispatch it does not
  // belong to.
  //
  // Checked here rather than in `dispatchSubAgent`, because it needs to know WHICH
  // node this run is on — and that is this run's own node number (`run-node.ts`),
  // not something `dispatchSubAgent` can see. It reads the parent rather than a
  // label: GitHub's sub-issue link is the edge the aggregation counts, so it is
  // the edge this has to agree with (`adapters/github/parent-issue.ts`).
  //
  // Skipped entirely when this run does not know its own number: an absent node is
  // not a parent of zero, and refusing every dispatch on a run whose environment is
  // broken would replace a wrong dispatch with no dispatch at all.
  const repo = process.env.GITHUB_REPOSITORY ?? "";
  const parentNum = parentIssue ?? 0;
  const unrelated: string[] = [];
  const tasks = parentNum === 0 ? validTasks : validTasks.filter(({ issue }) => {
    const found = parentIssueOf(repo, issue);
    if (!found.known) {
      // A parent that could not be read is not a parent that is absent. Dispatching
      // on a guess would be the defect this check exists for, so it is refused and
      // the atomaton is told why — it can retry, or create the link first.
      errors.push(`#${issue}: could not read its parent (${found.why}), so nothing was dispatched onto it`);
      return false;
    }
    if (found.parent === parentNum) return true;
    unrelated.push(found.parent === 0 ? `#${issue} (a root issue)` : `#${issue} (a child of #${found.parent})`);
    return false;
  });
  if (unrelated.length) {
    // Named individually and together, because the atomaton has to act on each one
    // and the shape of the mistake is what tells it what to do: create the link, or
    // stop treating the number as its own.
    errors.push(
      `not a child of #${parentIssue ?? "(unknown)"}, so nothing was dispatched onto: ${unrelated.join(", ")}. ` +
        "A sub-agent runs on a sub-issue, and the aggregation that wakes this issue counts GitHub's " +
        "sub-issue links — an issue not linked under this one is never counted, so a dispatch onto " +
        "it would leave this issue waiting forever. `create_sub_issue` links a child under the issue its " +
        "run is on, so create it from a run on this issue.",
    );
  }

  // One resolver for the whole call: every task's `agent` is a name the model wrote,
  // and it becomes a destination here or not at all. A task that is refused does not
  // stop the rest — each is dispatched on its own line, and a batch half launched is
  // reported as what actually ran.
  const resolveAgent = agentResolver();
  for (const { issue, agent } of tasks) {
    try {
      const resolution = resolveAgent(agent);
      const refusal = unresolvedAddresseeRefusal(resolution);
      if (refusal) throw new Error(`${refusal} Pass one of those as \`agent\`.`);
      const addressee = acceptedAddressee(resolution);
      if (addressee === undefined) throw new Error(`agent must be a valid lowercase agent name, got: ${agent}`);
      dispatchSubAgent(issue, addressee, notify);
      dispatched.push(`#${issue}→${agent}`);
    } catch (e) {
      const message = (e as Error).message ?? String(e);
      log(`dispatchSubAgent failed for #${issue}: ${message}`);
      errors.push(`#${issue}/${agent}: ${message}`);
    }
  }

  // One comment on the PARENT issue, and only when something was dispatched: the
  // machine's list of what it started.
  //
  // It used to fold the run's own report in behind a `<details>`, which is what the
  // `summary` argument carried. That argument is gone (#15): a report belongs in the
  // message the run ends with, and an argument of a call that starts work is not
  // where a reader should have to look for one. The trade-off was decided and is
  // recorded on #15 -- a run that ends on a complete dispatch leaves this list as its
  // footprint, and the sub-issues' titles and `tasks` say what was divided.
  //
  // Posted even on a partial dispatch: the session stays open there, and the agent
  // writes its report on the next turn.
  //
  // NOT posted when nothing was dispatched (#231). The tool refuses below and the
  // session stays open, so the report still reaches the thread -- as the agent's own
  // result comment on the next turn. Posted here it landed BEFORE that comment, as a
  // summary with no dispatch line above it, and read as a conclusion the next comment
  // then contradicted.
  // The session ends only when every task was dispatched -- see below. Written here
  // because the `waiting` tag means exactly that: the run is over and a child carries
  // it. A partial dispatch keeps the session OPEN, so it is not waiting and must not
  // carry the tag.
  const complete = errors.length === 0;
  if (parentIssue && dispatched.length) {
    // The ending goes on through `turnHeader`, and only when the session really ends.
    // `launch_sub_agent` ends the session on a COMPLETE dispatch and posts no result
    // comment then, so without `waiting` the node's last event reverts to the `asked`
    // that started the run — and the aggregation gate reads that as a request nobody
    // took up, refusing to re-invoke the parent with `parent-busy`. `waiting` says the
    // request was taken up and the next work is on a child. See `domain/work/thread.ts`.
    //
    // A partial dispatch keeps the session OPEN, so it is not waiting and must not carry
    // the tag, which is why the header is built from `complete` and the tags are not
    // baked into the body below.
    //
    // The agent goes on with the ending (#354): this comment is the only footprint a
    // parked run leaves, and the aggregation that collects the park reads the parent's
    // agent off this thread. Without it, a parent whose run was started by a manual
    // `workflow_dispatch` — a route that writes no dispatch marker — had no name to
    // re-invoke.
    const bodyLines = complete
      ? turnHeader({ ended: "waiting", audience: "person", agent: runAgent(), ...endingIdentity() })
      : [LLM_CONTEXT_TAG.write("exclude")];
    if (dispatched.length) {
      bodyLines.push("Atomaton: Launched sub-agent(s):", ...dispatched.map((d) => `- ${d}`));
    }
    // Posted and recorded through the one helper. `complete` is also whether the
    // session ends here: a partial dispatch keeps it open, and a run that goes on
    // must not leave a comment behind for the machinery to append the footer onto.
    postTurnComment({ number: String(parentIssue!), body: bodyLines.join("\n"), sessionEnds: complete });
  }

  if (errors.length && !dispatched.length) {
    mcpFail(`All dispatches failed: ${errors.join("; ")}`);
  }

  // The session ends only when every task was dispatched.
  //
  // A partial failure used to end it too, mentioning the failures in prose. By
  // this tool's own contract the atomaton is re-invoked when ALL sub-issues
  // are closed — and a sub-issue nobody was dispatched onto is never closed, so
  // the parent waited forever. The atomaton is the one caller that can still
  // fix a partial dispatch, and it was the one being told to stop.
  //
  // `complete` is computed above, beside the `waiting` tag it also decides.

  // Structured, because the prose was wrong in both directions. "Agents will be
  // dispatched automatically" described neither group: the successful ones were
  // dispatched synchronously, in the loop above, and the failed ones never will
  // be. "Dispatch comments posted for N sub-issue(s)" described the comment
  // rather than the dispatch, which is the part the reader cares about.
  return {
    text: JSON.stringify({
      dispatched,
      failed: errors,
      complete,
      note: complete
        ? "Every sub-agent is running. This session ends here, and resumes when all sub-issues are closed."
        : "Some sub-agents were NOT dispatched, and nothing will retry them. This session stays open: " +
          "re-dispatch the failures with launch_sub_agent, or the parent waits forever for sub-issues " +
          "nobody is working on.",
    }),
    meta: complete ? { session_ends: true } : {},
  };
}

async function handleRequestCloseIssue(args: z.infer<typeof REQUEST_CLOSE_ISSUE_SCHEMA>): Promise<McpToolResult> {
  // A pull request run has no issue to conclude, and this is the first thing the
  // call checks — before its arguments, because the refusal is about the node the
  // run sits on, not about what the caller passed.
  if (isPrRun()) {
    refusePrRun(
      "request_close_issue",
      "A pull request has no issue to conclude: its outcomes are the review it posts, a fix pushed with " +
        "commit_and_push, and merge_pr — and the issue it delivers is concluded by a run on that issue, " +
        "which merge_pr's post-merge dispatch starts.",
    );
  }

  const summary = args.summary.trim();

  if (!summary) mcpFail("summary must be a non-empty string");

  const issueNumber = nodeNumber();
  if (issueNumber === undefined) {
    mcpFail("request_close_issue could not read this run's own issue number (the environment's NUMBER is unset or not a positive integer)");
  }

  log(`Concluding issue #${issueNumber}`);

  // The module's own type, not a copy of its shape. The copy had already fallen
  // behind: `concludeIssue` gained the aggregation outcome and this annotation
  // hid it.
  let result: ConcludeIssueResult;
  try {
    result = await concludeIssue(issueNumber, summary, args.force === true);
  } catch (e) {
    const message = (e as Error).message ?? String(e);
    log(`concludeIssue failed for #${issueNumber}: ${message}`);
    mcpFail(`Failed to conclude issue #${issueNumber}: ${message}`);
  }

  // The branch gate's refusal, returned to the agent rather than thrown. It is a
  // refusal to act on — deliver the branch, then ask again — not a failure to
  // conclude, so it carries none of the "Failed to conclude" wrapping a thrown
  // error gets. The session stays open: the agent is the one caller that can
  // open the delivery pull request.
  if (result.outcome === "blocked") {
    mcpFail(result.message ?? "the close was blocked, and no reason was written down");
  }

  // One sentence for both outcomes, because the difference between them is not
  // the agent's to act on or to relay. The human-authored branch used to answer
  // "it has NOT been closed automatically", and the agent — handed that as the
  // last thing it heard before ending — wrote it into its report, so a person
  // asking for work got a paragraph about which tool declined to do what (#933).
  // Who may close the issue is decided here; what the reader sees is the comment.
  const concluded = `Issue #${issueNumber} is concluded: your conclusion is on the issue.`;

  if (result.outcome !== "closed") {
    // The close request is the comment this run ends on: the session ends here
    // whatever the person decides, so the machinery's footer goes onto it.
    recordEndingComment(result.commentId, String(issueNumber));
    return { text: `${concluded} Nothing else is yours to do here.`, meta: { session_ends: true } };
  }

  // What the aggregation gate actually did, not merely that it ran. The old
  // wording -- "Phase-gating/aggregation for its parent has been checked" -- was
  // true of all six outcomes, including the two where nothing was dispatched and
  // nothing will retry.
  const aggregation = result.aggregation;
  const stalled = aggregation !== undefined && needsAttention(aggregation);
  // The one answer, used twice: whether this call ends the session. Recorded from
  // here rather than inside `concludeIssue`, because a stalled gate keeps the
  // session open — the run goes on, and a comment recorded as its ending would put
  // the footer on a comment that is not the ending.
  const ends = !stalled;
  // Recorded on exactly the paths whose meta carries `session_ends` below: the
  // comment `concludeIssue` posted is this run's ending one only when the session
  // ends here, and the footer plus the metrics token line go on it only then.
  if (ends) recordEndingComment(result.commentId, String(issueNumber));

  return {
    text: [
      concluded,
      aggregation ? describeGateResult(aggregation, issueNumber) : "",
      stalled
        ? "The parent was not re-invoked, and that is not yours to fix from here: what you found is " +
          "already on the parent's thread as a report, and this issue's own report is posted. The reason " +
          "is in the run log. End your turn without repeating it."
        : "Nothing else is yours to do here.",
    ]
      .filter(Boolean)
      .join(" "),
    // Ends only when something is going to happen next, matching create_pr and
    // launch_sub_agent.
    //
    // ## Why `stalled` keeps the session open, and what it does NOT do
    //
    // Keeping it open gives the model one more turn, and that is the whole of what it
    // does. The turn used to be justified as "you are the last thing able to act on
    // that: report it on the parent issue" -- and there is no such tool.
    // `request_close_issue` acts on the issue the run is already on; nothing in this
    // server comments on an arbitrary one. The instruction asked for something the
    // tool set cannot do, and
    // the run that closed #109 did the only thing left to it: posted a second comment
    // on its own thread saying the parent was out of reach (#143).
    //
    // So the message says what is true instead. `session_ends: true` on every outcome
    // would also be defensible -- nothing is waiting on this node, and the human-facing
    // sentence is already in the tool result for whoever reads the log -- but that is a
    // control-flow change rather than a wording one, and the failing path is now the
    // one thing #143 removed: the marker write cannot report `undetermined` on a
    // transient failure without also failing its own take-back.
    meta: ends ? { session_ends: true } : {},
  };
}

const RELOAD_ENVIRONMENT_SCHEMA = z.object({
  reason: z
    .string()
    .min(1)
    .describe(
      "What you need the environment to have that it does not, in one sentence. Recorded on the issue so a " +
        "person reading it later can see why the run restarted.",
    ),
});

/**
 * Take back the reload's hand-off comment when the dispatch did not happen (#1045).
 *
 * The comment is posted before the dispatch because it IS the ask the new run claims and
 * the probe the answers-request check reads — a dispatch with no ask to name is refused,
 * not sent. So a dispatch that never happened has to remove it: the comment says the
 * environment is being rebuilt and this agent restarted, and no run is coming to make
 * either true. The same shape `create_pr` uses for a refused validation
 * (`pr-write.ts`'s failure path): the wait comes down, then the tool result says what
 * happened.
 *
 * `{owner}/{repo}` is gh's own placeholder for the repository this process runs in — the
 * same spelling `adapters/actions/dispatch.ts` uses for the marker it takes back. A delete
 * that fails is logged and not raised: the tool result already tells the agent the restart
 * is not coming, and the leftover comment costs the thread's tidiness rather than the run.
 */
function takeBackReloadHandOff(commentId: string | undefined, number: number | string): void {
  // No id: the post itself failed, so there is nothing on the thread to take back.
  if (!commentId) return;
  const removed = gh("api", "--method", "DELETE", `repos/{owner}/{repo}/issues/comments/${commentId}`);
  if (removed.code !== 0) {
    log(
      `could not take the reload hand-off #${commentId} back from #${number}, so a comment there claims a restart ` +
        `that is not coming: ${removed.stderr.trim() || `gh exited ${removed.code}`}`,
    );
  }
}

/**
 * Re-run the project's setup and start a new run.
 *
 * The decision half is `domain/work/environment-reload.ts`. Here is the I/O: read the
 * tally this run arrived with, refuse or dispatch, and say which on the issue.
 *
 * Refusing is a tool ERROR rather than a session end, and that is the point. The
 * agent keeps its turn and can switch to reporting what it found, which is the
 * useful thing left to do. A run that died here would take the reason with it.
 */
function handleReloadEnvironment(args: z.infer<typeof RELOAD_ENVIRONMENT_SCHEMA>): McpToolResult {
  const number = nodeNumber();
  const agent = (process.env.AGENT ?? "").trim();
  if (!number || !agent) {
    mcpFail("Cannot reload: this run does not know its own node number or agent name.");
  }

  const limit = resolveReloadLimit(getReloadLimit());
  const soFar = reloadsSoFar(process.env.ATOMATON_RELOAD_COUNT);
  const refusal = reloadRefusal(soFar, limit);
  if (refusal) {
    log(`reload refused: ${soFar}/${limit}`);
    // `mcpFail` throws, and the wrapper turns that into `isError: true` -- which is
    // what keeps the agent's turn. Returning text would read as a successful
    // reload, and returning `session_ends` would end the run with the reason inside
    // it. Neither leaves the agent able to report.
    mcpFail(refusal);
  }

  const next = soFar + 1;
  // Posted before the dispatch, and addressed to a person reading the issue later: the
  // agent about to be started is told the same thing by the tool result, and this run's
  // session ends here.
  //
  // `handoff`, not `waiting`: the new run is on THIS node and continues this turn — the
  // dispatch carries the comment as its claim, which is the same fact in the thread's
  // terms. A comment with no ending would leave the node's last event as the `asked`
  // this run is fulfilling, which is indistinguishable from a request nobody took up.
  // See `turn-comment.ts` for why the ending is a required argument.
  // Posted through the one helper, and recorded only once the dispatch has
  // actually succeeded: whether this call ends the session is known after
  // `dispatchRunner` answers, not before — a comment recorded as this run's
  // ending while the reload then failed to dispatch would put the result footer
  // on a comment claiming a restart that never happened.
  const endingCommentId = postTurnComment({
    number: String(number),
    body: turnCommentBody({
      ended: "handoff",
      audience: "person",
      body:
        `Atomaton: rebuilding the environment and restarting \`${agent}\` ` +
        `(reload ${next} of ${limit}). Reason: ${args.reason}`,
      ...endingIdentity(),
    }),
  });
  // The reload ANSWERS a request — the hand-off comment above, which this run put there
  // moments ago — so the dispatch carries it as a claim rather than as a loose ask
  // (#1230). The comment is the turn's identity twice: the next run claims it, and the
  // ending this run records is its footer. No id means the post failed, and there is
  // nothing to answer or to claim.
  const handOffId = Number(endingCommentId);
  if (!Number.isInteger(handOffId) || handOffId <= 0) {
    mcpFail(
      "Could not dispatch the new run: the hand-off comment this restart is recorded on was not posted, " +
        "so nothing was rebuilt. Report what you found rather than retrying.",
    );
  }
  const outcome = dispatchRunner({
    context: `${agent} was to be restarted on #${number} after an environment rebuild`,
    agent,
    type: nodeType() ?? "issue",
    number,
    notify: (process.env.NOTIFY ?? "").trim(),
    reloadCount: next,
    // The same turn, continued: the handoff comment above is both the ask the next
    // run claims (the claim's own comment, and the identity the ending closes) and the
    // freshness probe (`freshnessProbeId`), which is how the claim is verified against a
    // read that has caught up with it. Without the probe, read-after-write lag would
    // show the command that started this run and refuse the restart it is itself.
    claim: { kind: "comment", id: handOffId },
    freshnessProbeId: handOffId,
    log,
  });
  if (outcome === "refused-closed") {
    // Closed underneath this run -- merged, or closed by a person while it worked.
    // A rebuild is not worth restarting into, and the agent is told why rather than
    // being sent to read a workflow log that contains no error.
    takeBackReloadHandOff(endingCommentId, number);
    mcpFail(
      `#${number} is no longer open, so the environment was not rebuilt and nothing was restarted. ` +
        "Report what you found rather than retrying.",
    );
  }
  if (outcome !== "dispatched") {
    // The hand-off above says a rebuild is happening and this agent will continue; nothing
    // was started, so no run will ever claim it (#1045). Taking it back is the same shape
    // `create_pr` uses for a refused validation (`pr-write.ts`): delete the wait, then say
    // what happened. Left standing it is a thread claiming a restart that is not coming,
    // and the comment is the ask the next run would have been dispatched for.
    takeBackReloadHandOff(endingCommentId, number);
    mcpFail(
      "Could not dispatch the new run; the environment was not rebuilt. See the workflow log. " +
        "Report what you found rather than retrying.",
    );
  }

  recordEndingComment(endingCommentId, String(number));
  return { text: reloadAccepted(next, limit), meta: { session_ends: true } };
}

const { tools: TOOLS, dispatch } = buildMcpTools([
  defineMcpTool({
    name: "launch_sub_agent",
    description:
      "Dispatch Atomaton agents onto sub-issues and immediately end the atomaton session. " +
      "Call this ONCE after creating all sub-issues via GitHub MCP. " +
      "Each sub-issue can be assigned a different agent. " +
      "Each sub-issue's body is the hand-off: write there how the work divides among its siblings, " +
      "any interface they share, and what has already been decided — the child starts from its own " +
      "issue's thread, not from this one's. " +
      "It carries no report: the comment this call posts on the issue you are on is the record of " +
      "what was dispatched, and the session ends when every dispatch succeeds. " +
      "The atomaton will be automatically re-invoked when ALL sub-issues are closed.",
    schema: LAUNCH_SUB_AGENT_SCHEMA,
    handler: handleLaunchSubAgent,
    // `summary` was retired (#15). A run restored from an older session still holds
    // the call it was about to make, and the strict schema turns that into an error —
    // so the error has to say what became of the text, not merely that the key is
    // unknown.
    guidance: (args) =>
      "summary" in args
        ? "`summary` is no longer an argument of launch_sub_agent: this call carries the dispatch " +
          "and nothing else, and the comment it posts on this issue is the record. Call it again " +
          "without `summary`; put anything the next run needs in the sub-issues' bodies."
        : undefined,
  }),
  defineMcpTool({
    name: "request_close_issue",
    // Scoped to the issue whose work has been delivered, not to every issue a run
    // ends on (#209). It used to claim this was the ONLY way to finish a run, which
    // is exactly the reading a run asked for an opinion or an investigation acted on:
    // with the report having no exit of its own, the close was the only one left. The
    // exit it must not crowd out is the plain one the machinery already posts -- the
    // closing message becomes the comment -- so the description names it rather than
    // warning against silence.
    description:
      "Conclude work on YOUR CURRENT issue and end your session. Use it for an issue whose " +
      "work has been delivered -- a merged pull request, a published document, a child's " +
      "report on its way back to its parent. Not for a question a person asked or an " +
      "investigation they are waiting on: end those by posting the report as your closing " +
      "message, leaving the issue open for them. Your summary is posted " +
      "as the comment this call ends on; a sub-issue's close fires its parent's " +
      "phase-gating. The branch is checked first: a close is refused while work is " +
      "undelivered, and a refusal keeps the turn. A conclusion -- closed or author asked -- " +
      "ends the session when the call returns. Refused on a pull request run, whose " +
      "outcome is merge_pr and the post-merge dispatch.",
    schema: REQUEST_CLOSE_ISSUE_SCHEMA,
    handler: handleRequestCloseIssue,
    // `reason` was retired (#15): it was the same judgement `summary` carries, printed
    // one line above it. A run restored from an older session still holds the call, so
    // the refusal says where that sentence belongs rather than only that the key is
    // unknown.
    guidance: (args) =>
      "reason" in args
        ? "`reason` is no longer an argument of request_close_issue. Put that sentence at the top " +
          "of `summary` — the comment this call posts — and call it again."
        : undefined,
  }),
  defineMcpTool({
    name: "reload_environment",
    description:
      "Rebuild this project's environment and restart your run. Use it when something you need is missing " +
      "and you cannot install it yourself: a system package (you have no sudo), a globally installed CLI, or " +
      "a work tree you broke. YOUR SESSION ENDS IMMEDIATELY and a new run starts, so finish anything you were " +
      "part-way through first -- commit what is worth keeping and leave notes in /tmp/atomaton-workspace, which " +
      "survives into the next run. " +
      "What it does: re-runs `environment.setup_commands` as a privileged workflow step, against the CURRENT " +
      "work tree. So a dependency you added to package.json, Cargo.toml or requirements.txt gets installed by " +
      "the project's own trusted command -- you do not edit that command, and cannot. " +
      "What it does NOT do: install a system package the setup does not already ask for. Those commands come " +
      "from the default branch, so a package you decided you need is not in them yet; add it to " +
      "`environment.setup_commands` in .github/atomaton/config.yaml, say so in your report, and a person merges " +
      "it. Reloading first will hand you the same environment back and cost a run. " +
      "There is a limit on how many times one piece of work may do this, because each reload starts a new run " +
      "and resets the run's time budget. The tool tells you where you stand.",
    schema: RELOAD_ENVIRONMENT_SCHEMA,
    handler: handleReloadEnvironment,
  }),
]);

async function main(): Promise<void> {
  log("Starting atomaton-mcp-server (stdio transport)");
  await serveMcpServer({ name: "atomaton-mcp-server", version: "1.0.0", tools: TOOLS, dispatch, log });
}

if (import.meta.main) void main();
