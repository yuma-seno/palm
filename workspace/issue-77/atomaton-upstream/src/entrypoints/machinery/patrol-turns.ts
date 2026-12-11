#!/usr/bin/env bun
/**
 * patrol-turns.ts — the scheduled pass that finds a turn nobody is taking up, and
 * starts it.
 *
 * ## What it is for
 *
 * Every run in this system is started by a dispatch, and a dispatch can fail in the one
 * way nothing notices: the ask is on the thread, no run is queued or running, and no
 * process will ever look again. A marker posted before `gh workflow run` was rejected, a
 * hand-off whose dispatch step never ran, a person's command whose validation died —
 * each leaves a thread that reads "an agent was asked for" with nothing behind it. Every
 * other path in the machinery reacts to an event; nothing was watching for the absence
 * of one. This is that watch, and it reads the same thread the dispatch paths read
 * rather than any record of its own.
 *
 * ## What it does, per open node
 *
 *   1. Read the thread (`threadStandingOn`, the canonical read) and stop unless the ball
 *      is the machinery's. An agent's turn is a run's; a person's turn is nobody's to
 *      take.
 *   2. Ask the dispatch hold's own question (`standingAskVerdict`): is the thread's
 *      newest request one that nothing can still take up? Only `release` — no claim, no
 *      answer, no settlement, no live run, and older than `ASK_RUN_GRACE_MINUTES` — goes
 *      on. This is the same judgement `dispatchRunner` applies to decide whether it may
 *      dispatch past a standing request, so the patrol cannot come to a different answer
 *      than the dispatch it is about to make. That is also why the grace is not the
 *      patrol's own number: a shorter one would make every attempt in that window a
 *      dispatch that posts a marker and takes it back. A node whose own turn is parked on
 *      work under it stops here rather than dispatching — see "A node waiting on work
 *      under it" below.
 *   3. Re-dispatch the agent the ask names, through `dispatchRunner` — the guard that
 *      refuses a closed target, posts the marker before starting, verifies the ordering
 *      and writes the ops-log entry. The patrol is dispatch site number seven; writing
 *      `gh workflow run` here would be the sixth time that reasoning had to be repeated.
 *   4. Record the attempt on the thread as `atomaton:patrol=redispatched` (see
 *      `PATROL_TAG`), so the next pass — a different process with no memory of this one —
 *      can count how long this has been going on.
 *
 * ## What it does not touch, and why each one is a rule
 *
 * - **A person's node.** The holder is `person` and the pass stops. Nothing here may
 *   take a turn somebody is holding.
 * - **A node waiting on work under it.** A parent that launched a sub-issue, or opened
 *   the pull request that delivers it, holds its own turn until the last child closes —
 *   the park (`turn.ts`'s `waiting`). A request left on that parent is therefore not a
 *   turn nobody took up; it is a turn that is already held. Re-dispatching it starts the
 *   parent again, whose runs can only hand off on the parent, while the child's own
 *   request goes on being collected on the child: one piece of work runs twice and only
 *   the child-side copy can finish it (#1176). So the collection belongs to the child,
 *   and this pass reaches every open node — a stranded request under this one is judged
 *   on that node's own thread, and nothing here moves a turn between nodes. A person's
 *   own command is not this rule's: what they asked for is what they get. A link read
 *   that did not answer is not restarted either (`openUnderOf`'s `undefined`), because
 *   "no work is open here" is not something an unanswered read said.
 * - **A validation's hold.** The thread's newest event is `atomaton:hold=validation`,
 *   which means the verdict flow owns the node and is about to act on it. Inherited from
 *   `standingAskOn` rather than re-stated here, so the patrol and the dispatch hold
 *   cannot disagree about it.
 * - **Anything with a run.** `liveRunForNode` lists the three turn workflows; a queued
 *   or running run for the node is `fresh`, and the pass stops. A failed listing is
 *   `undetermined`, never `stale`: a read that did not answer is not an empty one.
 * - **A node it has just re-dispatched.** The dispatch posts a marker, which is a new ask
 *   with a new clock, so the next pass reads it as fresh. A re-dispatch whose marker
 *   never became visible is caught by the same rule from the record's side: the patrol's
 *   record is newer than the grace, and the record list is read before anything starts.
 *
 * ## When it gives up
 *
 * `PATROL_ATTEMPT_LIMIT` re-dispatches, counted from the `redispatched` records since
 * the last thing that made progress — a person's comment, a claim, or an ending. Then
 * the pass writes one notice that mentions the person `notify` resolves and moves the
 * labels to `with-person`, and the notice itself carries `atomaton:patrol=escalated` so
 * the next pass sees a person has already been told rather than telling them again every
 * half hour.
 *
 * The label move passes `handbackStands` first, the judgment every person-ward handover
 * passes (`dispatch-agent.ts`'s refusal path is the shape): the read the decision was
 * made on is seconds old by the time the notice writes, and a thread that moved under it
 * is not one to hand to a person over. That read includes the node's own state, because a
 * node can close while the pass walks the listing it took at the top: a closed node is
 * nobody's turn, so it gets no notice and no label move — rather than a thread saying "a
 * person has this" on a node `applyTurnLabels` has just stripped both labels off.
 *
 * ## When the record cannot be written
 *
 * The limit is only reachable if the attempts can be counted, and the count is the comments —
 * so a pass whose `redispatched` record did not land has counted nothing, and the next pass
 * would re-dispatch the same request from zero, every half hour, forever (#1185). An attempt
 * that began no run and could not be recorded is therefore the last one the chain gets: the
 * pass escalates at once, and `escalated` — the escalation's own record — is what stops the
 * pass after it. It gives up sooner than the limit says, which is the only bounded answer
 * available to a node whose budget cannot be written down.
 *
 * An attempt that DID start a run is not that failure. Its marker is the thread's next clock
 * and the run that claims it is what the node waits on, so handing the node to a person there
 * would be the false hand-over the section above exists to catch. The log says the count is
 * missing an attempt; nothing else changes.
 *
 * The escalation body says which of the two brought it, so a person is not told the patrol
 * tried three times when it could not count at all.
 *
 * ## The count is the records
 *
 * There is no counter field on the tag. What "three attempts" means here is three
 * `redispatched` comments with nothing that made progress between them, and the comments
 * are the count — the same reading `progress.ts` gives its counters, where a number
 * nobody can recompute is the number that goes stale. Every re-dispatch posts a fresh
 * marker, which is a new ask rather than progress, so the reset points are the person's
 * comments, the claims and the endings, and nothing the patrol wrote itself.
 *
 * ## The gap, stated rather than hidden
 *
 * The agent to start is read off the ask the way every thread reader reads it
 * (`parseCommentCommand`): a `/agent` line of its own, or a dispatch marker. A hand-off
 * directive mangled by markdown (`- /engineer`) is a real handoff — `extract-directive.ts`
 * accepts it — and this pass does not see it, so a node whose ONLY request is a mangled
 * directive is not recovered here. Reading it the tolerant way would be a second
 * definition of "a request" beside the one the fold uses, which is the drift this
 * repository spends its comments preventing; the shape is left out and named here.
 *
 * ## Usage
 *
 *   patrol-turns.ts --repo OWNER/REPO
 *
 * Exits 0 whenever the pass ran, whatever it found or refused: a patrol that failed a
 * scheduled workflow over one refused dispatch would say the patrol is broken when the
 * thread was simply not ready. A listing that cannot be read at all throws, because a
 * pass that cannot see the nodes must not read as "nothing is stranded".
 */
import { parseArgs } from "node:util";
import { ghPaginated } from "../../adapters/github/gh.ts";
import { openUnderOf } from "../../adapters/github/issue-links.ts";
import { askingRunId, standingAskVerdict } from "../../adapters/github/node-lock.ts";
import { commentOnDetailed } from "../../adapters/github/comments.ts";
import { resolveNotify } from "../../adapters/github/notify.ts";
import {
  PATROL_ESCALATED,
  PATROL_REDISPATCHED,
  PATROL_TAG,
  withLLMContext,
} from "../../adapters/github/tags.ts";
import { readers } from "../../adapters/github/thread.ts";
import { dispatchRunner, type DispatchOutcome } from "../../adapters/actions/dispatch.ts";
import { getPatrolMode } from "../../adapters/runner/config.ts";
import { PATROL_OFF } from "../../domain/delivery/declared-config.ts";
import { handbackStands } from "../../domain/work/handback.ts";
import type { IdentifiedComment } from "../../domain/work/thread.ts";
import { defineScript } from "./lib/script-ref.ts";
import { threadStandingOn } from "./lib/thread-standing.ts";
import { applyTurnLabels } from "./lib/turn-labels.ts";

/** CLI contract for this script, used by `atomaton-patrol.wac.ts` to build a typed argv. */
export interface PatrolTurnsArgs {
  repo: string;
}

export const ref = defineScript<PatrolTurnsArgs>(import.meta.url);

/**
 * How many times one stranded chain is re-dispatched before a person is told.
 *
 * Three, which is the same "a few, then stop" `environment.max_reloads` ships: enough
 * for a GitHub blip or a token that had not propagated, few enough that a node whose
 * dispatch is broken in some other way reaches a person inside a couple of hours instead
 * of being retried every half hour forever.
 */
export const PATROL_ATTEMPT_LIMIT = 3;

/** One open node, as the issues listing returns it. A pull request is an issue with this key. */
interface OpenNode {
  number: number;
  pull_request?: unknown;
}

/** What the thread's patrol records say about this chain, oldest first. */
export interface PatrolRecords {
  /** `redispatched` records since the last thing that made progress. */
  readonly attempts: number;
  /** Whose turn it is not: a person has already been told about this chain. */
  readonly escalated: boolean;
}

/**
 * The patrol's own record of its attempts, reset by anything that made progress.
 *
 * A reset point is a person's comment (they have spoken, so the budget is theirs again),
 * a claim (a run took a turn up), or an ending (a run finished). None of them is the
 * patrol's, and a fresh dispatch marker is NOT one by design: it is the same stranded
 * chain one attempt further on, and counting it as progress is what would let the patrol
 * try forever.
 */
export function patrolRecords(comments: readonly IdentifiedComment[]): PatrolRecords {
  let attempts = 0;
  let escalated = false;
  for (const entry of comments) {
    const record = entry.quoted === true ? undefined : PATROL_TAG.readProse(entry.body);
    if (record === PATROL_REDISPATCHED) {
      attempts += 1;
      escalated = false;
      continue;
    }
    if (record === PATROL_ESCALATED) {
      escalated = true;
      continue;
    }
    const progressed =
      entry.isHuman || readers.claim(entry.body) !== undefined || readers.ending(entry.body) !== "";
    if (progressed) {
      attempts = 0;
      escalated = false;
    }
  }
  return { attempts, escalated };
}

function log(message: string): void {
  console.log(`[patrol-turns] ${message}`);
}

/** Every open node, issues and pull requests alike. */
function openNodes(repo: string): OpenNode[] {
  return ghPaginated<OpenNode>("api", `repos/${repo}/issues?state=open&per_page=100`);
}

/**
 * The comment the patrol leaves after a re-dispatch: the record the next pass counts.
 *
 * The shape is load-bearing, and the tests hold it: a tag, a blank line, and prose. No
 * line of it is a `/agent` command or a dispatch marker, so the fold reads it as no turn
 * event at all — which is the only way the patrol can write into the thread it judges.
 * See `PATROL_TAG`.
 *
 * `llm-context=exclude` for the reason every notice carries it: a run reading its context
 * does not need the bookkeeping of the pass that started it, and a run that keeps
 * appending notices to its own context fails faster each time.
 */
export function redispatchRecordBody(agent: string, attempt: number): string {
  return withLLMContext(
    "exclude",
    [
      PATROL_TAG.write(PATROL_REDISPATCHED),
      "",
      `Atomaton: nothing was going to start \`${agent}\` from the request above, so the patrol started it ` +
        `(attempt ${attempt} of ${PATROL_ATTEMPT_LIMIT}).`,
    ].join("\n"),
  );
}

/**
 * The comment that tells a person the patrol has stopped trying.
 *
 * The same rule as above, and one more: the mention resolves through `notify`, so the
 * person who asked for the work is the person pinged rather than a reader of their own
 * issue finding out later.
 */
export function escalationBody(args: {
  agent: string;
  type: "issue" | "pr";
  attempts: number;
  notify: string;
  /**
   * The attempt's record could not be posted, so `attempts` is what this pass could see
   * rather than a count the thread holds (#1185).
   *
   * It changes the sentence and not the hand-over: what a person has to know either way is
   * that nothing is coming, and this one also has to know the patrol stopped early because
   * it could not keep the count — otherwise "1 time" reads as a patrol that gave up
   * immediately.
   */
  recordFailed?: boolean;
}): string {
  const what = args.type === "pr" ? "pull request" : "issue";
  const tried =
    args.recordFailed === true
      ? `Atomaton: the patrol tried to start \`${args.agent}\` on this ${what} and could not record the ` +
        "attempt, so it stopped there rather than start a run it could not keep count of."
      : `Atomaton: the patrol re-dispatched \`${args.agent}\` on this ${what} ${args.attempts} ` +
        `time${args.attempts === 1 ? "" : "s"} and nothing started.`;
  return withLLMContext(
    "exclude",
    [
      PATROL_TAG.write(PATROL_ESCALATED),
      "",
      tried,
      "",
      `@${args.notify} — nothing is running here, and the patrol has stopped trying. Start it by hand, ` +
        `or close this ${what} if the work is no longer wanted.`,
    ].join("\n"),
  );
}

/**
 * Post one comment on the node, through the one place this repository posts comments.
 *
 * A failure is logged with GitHub's own words and does not fail the pass: the dispatch
 * either happened or did not, and the record is bookkeeping about a run that is already
 * under way.
 */
function postBody(repo: string, number: number, body: string): boolean {
  const posted = commentOnDetailed(repo, number, body);
  if (!posted.ok) {
    console.error(
      `[patrol-turns] could not record on #${number}: ${(posted.stderr || posted.stdout).trim().split("\n")[0]}`,
    );
  }
  return posted.ok;
}

/**
 * Tell a person the patrol has stopped trying, and move the turn to them.
 *
 * The judgment comes first and the write after it, in the shape every person-ward
 * handover takes: the pass decided what to say from a read that is seconds old by now,
 * and a thread that moved under it — a run that claimed the ask after all — is one where
 * the sentence "nothing is coming" is false. The anchor is the stranded ask's own id,
 * the word this handover rides behind.
 */
function escalate(args: {
  repo: string;
  number: number;
  type: "issue" | "pr";
  agent: string;
  attempts: number;
  ask: number;
  /** This escalation is the pass's last resort after an attempt it could not record. */
  recordFailed?: boolean;
}): boolean {
  const { repo, number, type, agent, attempts, ask } = args;
  // The node's closure is read here, at the handover, and not at the top of the pass: a node
  // can close while the pass walks the listing (#1208), and `handbackStands`' rule 2 stands a
  // closed node's handover down. Reading `nodeClosed: false` here instead would leave the
  // notice's words on a node nobody can work, with both labels stripped off it (#352), which
  // is the one state a reader cannot tell from a person holding the turn.
  const standing = threadStandingOn({ repo, number });
  // The word this handover rides behind: the thread's newest turn event, which after a
  // re-dispatch is the machinery's own settle of the ask before this one, not the ask.
  // The ask is named too, so a claim on it — or a sweep record superseding it — stands
  // the notice down.
  const newest = standing.readable && standing.newestTurnEvent !== undefined ? standing.newestTurnEvent.id : ask;
  const verdict = handbackStands({ standing, checksScope: "none", anchor: { newest, ask } });
  if (!verdict.stands) {
    log(`#${number}: the escalation stands down — ${verdict.why}`);
    return false;
  }
  const posted = postBody(
    repo,
    number,
    escalationBody({
      agent,
      type,
      attempts,
      notify: resolveNotify(repo, number),
      recordFailed: args.recordFailed === true,
    }),
  );
  // Nothing is written as a fallback when the notice does not land, and the label is not moved
  // either: `atomaton:patrol=escalated` IS the record telling the next pass that a person has
  // been told, so anything the fold does not read would be a claim nobody received.
  //
  // In the ordinary case that costs nothing — the count is on the thread, so the next pass
  // escalates again rather than dispatching. Where the escalation came from an attempt nothing
  // could record, the retry is all there is, and the log is where that is stated: a node nothing
  // may write a comment to cannot be told anything, which is a permission to fix rather than a
  // state to work around here.
  if (!posted) return false;
  applyTurnLabels("with-person", repo, String(number));
  return true;
}

/** What the pass did about one node, for the log line at the end. */
type Verdict = "skipped" | "redispatched" | "escalated" | "waiting-on-children" | "refused";

function patrolNode(repo: string, node: OpenNode, ownRunId: number | undefined): Verdict {
  const number = node.number;
  const type: "issue" | "pr" = node.pull_request === undefined ? "issue" : "pr";

  const standing = threadStandingOn({ repo, number, nodeClosed: false });
  if (!standing.readable) return "skipped";

  // Whose turn the thread says it is, decided before anything is spent on the node. A
  // node whose last word gave the ball back to a person is nobody's to start: it is not a
  // `release` the pass may act on, and asking the hold's judgement first would read a
  // run-listing it has no business paying for.
  //
  // The one state the fold answers `person` and the machinery does hold is one
  // `dispatchRunner` writes itself. A dispatch that goes past a dead ask posts its marker
  // FIRST and settles that ask after (`settleDeadAsk`), so the newest turn event is the
  // machinery's own `wrapped-up` receipt while the marker it supersedes — unclaimed, and
  // the request this pass must keep acting on — sits one comment below. Reading the
  // receipt as a person is how the pass would stop after one attempt and tell nobody;
  // re-dispatching past it is the whole job.
  //
  // A `wrapped-up` newest event is not on its own enough to act on, and `release` is what
  // finishes the thought: a receipt for the ask that is standing reads as `settled`,
  // which is `fresh`, so an ask the hold released under a receipt is always one a receipt
  // settled some OTHER ask beneath.
  const settledPast = standing.newestTurnEvent?.event === "wrapped-up";
  if (standing.holder === "person" && !settledPast) return "skipped";

  // The dispatch hold's own judgement, from its own read: `release` means nothing can
  // still take this ask up. It owns the rest of the rules on its own — an unclaimed,
  // answered or settled ask is `fresh`, a live run is `fresh`, a claimed ask is `fresh`, a
  // machinery hold leaves no standing ask at all, and a run listing that failed is
  // `undetermined` rather than stale.
  const judgement = standingAskVerdict(repo, number, ownRunId);
  if (judgement.standing === undefined || judgement.verdict !== "release") return "skipped";
  const ask = judgement.standing.ask;

  // The ask the judgement named, as the read above saw it. Missing means the thread moved
  // between two reads, and a node whose state cannot be pinned down is not one to start.
  const entry = standing.comments.find((comment) => comment.id === ask);
  if (entry === undefined) return "skipped";
  const agent = readers.requestedAgent(entry.body);
  if (!agent) return "skipped";
  // A request starts a run only from the machinery or from somebody with write access
  // here. The entry points gate the same question in a job's `if:`
  // (`atomaton-manual-comment.wac.ts`); this pass is a third way into the same dispatch,
  // and a comment on a thread is the one way an outside contributor could reach it —
  // they may open and comment freely, and nothing of theirs may spend this repository's
  // budget or hand an agent instructions. See `domain/work/author-membership.ts`.
  if (entry.isHuman && entry.authorIsMember !== true) return "skipped";

  // A node whose own turn is parked on the work under it is WAITING, not stranded
  // (#1176). Its request is already somebody's: the park it holds until the last child
  // closes, and the child's turn is what the collection belongs to. Restarting the
  // parent puts a second turn on it, whose runs can only hand off on the parent, while
  // the child's own request is collected on the child — the same work twice, and only
  // the child-side copy can finish it.
  //
  // A person's own command is not judged here: it is theirs to spend, and what they
  // asked for is what they get.
  if (!entry.isHuman) {
    const openUnder = openUnderOf(repo, number);
    if (openUnder === undefined) {
      log(`#${number}: the work under this node could not be read, so its turn is not one to restart`);
      return "skipped";
    }
    if (openUnder > 0) {
      log(`#${number}: ${openUnder} open item(s) under this node, so its turn waits on them — not restarted here`);
      return "waiting-on-children";
    }
  }

  const records = patrolRecords(standing.comments);
  if (records.escalated) return "skipped";
  if (records.attempts >= PATROL_ATTEMPT_LIMIT) {
    const told = escalate({ repo, number, type, agent, attempts: records.attempts, ask });
    log(
      `#${number}: ${records.attempts} re-dispatches and nothing started, so ` +
        `${told ? "a person was told" : "nothing was written"}`,
    );
    return told ? "escalated" : "skipped";
  }

  const outcome: DispatchOutcome = dispatchRunner({
    context: `patrol #${number}`,
    agent,
    type,
    number,
    repo,
    notify: resolveNotify(repo, number),
  });

  // `dispatched` is the attempt the record is for. `unconfirmed` and `failed` are
  // attempts too — the patrol tried and nothing started, which is exactly the fact a
  // person has to be told about once there have been three. The other three are the
  // thread having moved under the decision (`superseded`, `refused-outstanding`) or the
  // node having closed, and none of them is this chain failing again.
  if (outcome === "superseded" || outcome === "refused-outstanding" || outcome === "refused-closed") {
    log(`#${number}: ${agent} was not started — ${outcome}`);
    return "refused";
  }
  // The count IS those records, so an attempt that could not be recorded is an attempt the
  // next pass cannot see — and what that costs depends on whether anything started (#1185).
  //
  // When nothing did (`failed`, `unconfirmed`: the two the comment above counts as attempts)
  // the lost count is the whole failure. The next pass would read zero and try the same thing
  // again, every half hour, and the limit above would never be reached: that is the residue
  // the reporter measured on two pull requests whose marker the patrol could not post. So
  // this attempt is the last one the chain gets, and the escalation's own record —
  // `escalated` — is what stops the next pass.
  //
  // When the run did start, a person is NOT told: the marker the dispatch posted is the
  // thread's next clock and the run that claims it is what the node waits on, so "nothing is
  // running here" would be the false hand-over `handbackStands` exists to catch (#998). What
  // is lost there is the count, which the log says.
  const attempt = records.attempts + 1;
  if (!postBody(repo, number, redispatchRecordBody(agent, attempt))) {
    if (outcome === "dispatched") {
      log(
        `#${number}: ${agent} was re-dispatched and the attempt could not be recorded — the marker it posted is ` +
          "what the next pass reads, and this attempt is missing from the count",
      );
      return "redispatched";
    }
    const told = escalate({ repo, number, type, agent, attempts: attempt, ask, recordFailed: true });
    if (told) {
      log(`#${number}: ${agent} was attempted and the attempt could not be recorded, so a person was told instead`);
      return "escalated";
    }
    log(
      `#${number}: ${agent} was attempted and neither its record nor the escalation could be written — ` +
        "nothing on this thread will stop the next pass",
    );
    return "redispatched";
  }
  log(`#${number}: ${agent} ${outcome === "dispatched" ? "re-dispatched" : `attempted and ${outcome}`}`);
  return "redispatched";
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: { repo: { type: "string" } },
  });
  const repo = (values.repo ?? process.env.REPO ?? "").trim();
  if (!repo) {
    console.error("usage: patrol-turns.ts --repo OWNER/REPO");
    process.exit(2);
  }

  if (getPatrolMode() === PATROL_OFF) {
    log("`patrol.mode` is off, so this pass started nothing.");
    return;
  }

  const nodes = openNodes(repo);
  const ownRunId = askingRunId();
  const tally: Record<Verdict, number> = {
    skipped: 0,
    redispatched: 0,
    escalated: 0,
    "waiting-on-children": 0,
    refused: 0,
  };
  for (const node of nodes) {
    try {
      tally[patrolNode(repo, node, ownRunId)] += 1;
    } catch (error) {
      // One node that could not be read is not the pass: the next node may be the one
      // that needed starting, and a patrol that stopped at the first flaky read would
      // never finish a sweep on a large repository.
      console.error(`[patrol-turns] #${node.number}: ${(error as Error).message}`);
    }
  }
  log(
    `${nodes.length} open node(s): ${tally.skipped} left alone, ` +
      `${tally["waiting-on-children"]} waiting on their children, ` +
      `${tally.redispatched} re-dispatched, ${tally.escalated} escalated, ${tally.refused} refused.`,
  );
}

if (import.meta.main) main();
