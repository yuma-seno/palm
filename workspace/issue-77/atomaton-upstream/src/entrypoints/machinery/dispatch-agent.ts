#!/usr/bin/env bun
/**
 * dispatch-agent.ts — hand work to the next agent, from a workflow step.
 *
 * A workflow step that needs to start an agent used to write its own `gh workflow
 * run atomaton-runner.yml` in bash. Two did — the runner's hand-off to the agent a
 * directive named, and the validation workflow's hand-off to whoever the result
 * called for — and both were invisible to `adapters/actions/dispatch.ts`, which exists to make
 * exactly that impossible. Its header says so:
 *
 * > a guard that each of them has to remember is one the fifth will not have.
 *
 * Those two were the fifth and the sixth. Neither refused a closed target (#827: an
 * atomaton dispatched onto an issue closed eighteen seconds earlier, ran for five
 * minutes and opened a pull request nobody was waiting for), neither wrote the
 * ops-log dispatch entry the trail keeps, and
 * neither sent `reload_count`, which `dispatchRunner` documents as "always sent, so
 * the input has a value on every path". A workflow step cannot import TypeScript, so
 * this script is how it reaches the one dispatcher.
 *
 * ## What each exit code means
 *
 * - `0` — the run was dispatched, or a dispatch that answers no request was refused:
 *   the target is not open, or it already has an agent asked for on it. A refusal is
 *   not a fault: nothing is running, and a person who needs telling has been told on
 *   the target itself. Failing the step here would report the refusal as a broken
 *   workflow.
 *
 *   A dispatch that DOES answer a request never exits 0 without a run (#1230). Its
 *   caller was a verdict that named the next agent, so "nothing was started" is a
 *   promise broken, whatever the reason: `superseded` stays quiet on the thread (the
 *   thread already holds the judgement, #283) and `unidentified` posts a notice, and
 *   both fail the step. The workflow's hold is taken down on the way out, or the guard
 *   keeps removing people's comments for a run that is not coming.
 * - `1` — GitHub rejected the dispatch, or the arguments were not usable. Nothing is
 *   running and nothing will retry, which is worth failing the job over. A refusal that
 *   a retry can clear — a rate limit, a 5xx — is tried again inside `dispatchRunner`'s
 *   bound before this is reached, and what is left a refusal then is quoted to a person
 *   on the target (#938).
 *
 * Usage:
 *   dispatch-agent.ts --agent reviewer --number 12 --type pr \
 *     --context "CI passed on #12, so reviewer was to review it"
 */
import { parseArgs } from "node:util";
import { isAgentName } from "../../domain/work/agent-name.ts";
import { isNodeType } from "../../domain/work/node-type.ts";
import { dispatchRunner } from "../../adapters/actions/dispatch.ts";
import { readRunWatchThread } from "../../adapters/github/thread.ts";
import type { WatchComment } from "../../domain/work/run-report.ts";
import { ENDED_TAG, HANDOVER_TAG } from "../../adapters/github/tags.ts";
import { handbackStands, type HandoverAnchor } from "../../domain/work/handback.ts";
import { applyTurnLabels } from "./lib/turn-labels.ts";
import { isTrue } from "./lib/flags.ts";
import { takeDownUnclaimedHoldMarkers } from "../../adapters/github/removed-comment.ts";
import type { RequestClaim } from "../../domain/work/thread.ts";
import { defineScript } from "./lib/script-ref.ts";
import { threadStandingOn } from "./lib/thread-standing.ts";

export interface DispatchAgentArgs {
  /** The agent to start. Validated here, because it usually comes from another agent's output. */
  agent: string;
  /** The issue or pull request number to start it on. */
  number: string | number;
  /** `issue` or `pr`. */
  type: string;
  /** Who to mention; empty when nobody asked for this run. */
  notify?: string;
  /** `owner/name`, when the step's checkout is not the target repository. */
  repo?: string;
  /**
   * How the thread carries the request this dispatch answers (#1230).
   *
   * Validation sets both: the run it starts fulfils the request the pull request
   * carries, and which request that is depends on where it lives — a comment with an
   * id (a person's command, the push comment a re-validation was armed with, the run's
   * own `awaiting-checks` result), or the pull request's own body, whose `/<agent>` line
   * is not a comment and has no id. The claim is verified in `dispatchRunner` (#283):
   * the dispatch goes out only while the request still waits.
   *
   * `comment` with `--claim-id`, or `body` with the agent the body names. Omitted by a
   * hand-off, which is not answering a request but making one. This replaced
   * `--answers-request true` beside an optional `--ask`: that pair let a dispatch claim
   * to answer a request while naming none, and the dispatcher's answer to it was one
   * log line and no run (#1230).
   */
  "claim-kind"?: string;
  /** The request comment's id, when `--claim-kind comment`. */
  "claim-id"?: string;
  /**
   * This run's own id, when the dispatch continues its chain (#194).
   *
   * The runner's hand-off step passes `github.run_id`. With it, a refusal that ends the
   * chain releases the node, so the thread's newest word stops being "a hand-off", which
   * `runInFlight` reads as a run working or coming, forever, and the labels move to a
   * person. Which record that is depends on the refusal: a closed target and an
   * unconfirmable marker write `ended=refused answers=<ask> run=<this run>` on the
   * notice, and GitHub rejecting the call settles a handover that never completed —
   * `atomaton:handover=wrapped-up ask=<ask> run=<this run>` (#938). Without this id the
   * refusal stays a plain notice and the thread keeps whatever state it had.
   */
  "run-id"?: string;
  /**
   * The ask comment this dispatch's run should claim, when the dispatch is NOT
   * answering a request (#285).
   *
   * The runner's hand-off names its own result comment — the comment carrying the
   * directive, which is also the ask the successor answers back. A marker dispatch
   * omits it and the marker it posts becomes the ask. Ignored when `--claim-kind` is
   * given: the claim lives on its own comment, and that comment is the ask.
   */
  ask?: string;
  /**
   * Whether the verdict this dispatch rides on judged the work `passed` — for
   * validation, of the verdict its check runs were written from.
   *
   * Read only by the claim's verification, and only when the thread's last event is
   * a `returned` verdict of the agent being dispatched: a passed verdict confirms
   * that verdict (so the dispatch would re-deliver a judgement the thread already
   * holds, and is refused), a failed one refutes it (the engineer's "done" was wrong
   * about its own push, and the retry must go). Validation always passes it, in both
   * directions; left off, the standing verdict is treated as unrefuted.
   */
  "verdict-passed"?: string;
  /**
   * What was about to happen, in the caller's words.
   *
   * Not decoration: it is the sentence a person reads in the refusal notice when the
   * target turns out to be closed (`dispatchRefusedNotice`), and the prefix on both
   * log lines. Written at the call site because only the call site knows why.
   */
  context: string;
}

export const ref = defineScript<DispatchAgentArgs>(import.meta.url);

/**
 * This dispatch's own refusal record, named as the anchor the shared handover
 * judgment checks against (#998).
 *
 * The refusal record — `ended=refused` answering the chain identity, or the
 * `wrapped-up` handover record GitHub's rejection settles with (#194, #938) — is
 * written inside `dispatchRunner`, on a comment whose id the outcome does not carry.
 * The thread read below is where the id comes from: the last comment carrying the
 * record with THESE ids is the handover's word, and `newest` is what "no newer event
 * may have moved the turn" is judged against. `undefined` there means the record is
 * not in the listing yet — a read behind the write the notice just made — or that no
 * record was written; both are handed to the judgment as an anchor without `newest`,
 * which is its own answer (it stands down), rather than a guess about which.
 */
export function refusalAnchor(
  comments: readonly WatchComment[],
  refusal: { answers: number; run: number },
): HandoverAnchor {
  let newest: number | undefined;
  for (const comment of comments) {
    if (comment.quoted) continue;
    const ended = ENDED_TAG.readProse(comment.body);
    if (ended !== undefined && ended.verb === "refused" && ended.answers === refusal.answers && ended.run === refusal.run) {
      newest = comment.id;
      continue;
    }
    const handover = HANDOVER_TAG.readProse(comment.body);
    if (handover !== undefined && handover.ask === refusal.answers && handover.run === refusal.run) newest = comment.id;
  }
  return {
    ...(newest !== undefined ? { newest } : {}),
    ask: refusal.answers,
    run: refusal.run,
  };
}

/** How long to wait before each re-read of the listing, for the record to show. */
const READ_DELAYS_MS = [1_000, 2_000];

/**
 * This dispatch's own refusal record, re-read until the listing shows it — the anchor
 * the shared judgment checks (#998), and nothing more.
 *
 * GitHub does not guarantee read-after-write, and the notice was written moments ago —
 * the same instrument `dispatchRunner`'s marker check and `claim-turn`'s minted-marker
 * poll run, bounded so a record that is never coming (the notice could not post, or the
 * ask was taken and no record was owed) costs two seconds and one answer: the anchor
 * names no `newest`, and the judgment stands the handover down.
 *
 * The listing this poll read is not the judgment's input: the poll can take two seconds,
 * and the judgment reads the thread again at the call (`threadStandingOn`, #1066). What
 * the poll buys is the record's id — the caller's identity — not the state it was read in.
 */
function refusalHandover(repo: string, number: number, refusal: { answers: number; run: number }): HandoverAnchor {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const anchor = refusalAnchor(readRunWatchThread(repo, number).entries, refusal);
      if (anchor.newest !== undefined) return anchor;
    } catch (error) {
      console.error(`::warning::could not read the thread on #${number}: ${(error as Error).message}`);
    }
    const delay = READ_DELAYS_MS[attempt];
    if (delay === undefined) return { ask: refusal.answers, run: refusal.run };
    Bun.sleepSync(delay);
  }
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      agent: { type: "string" },
      number: { type: "string" },
      type: { type: "string" },
      notify: { type: "string" },
      repo: { type: "string" },
      ask: { type: "string" },
      "run-id": { type: "string" },
      "claim-kind": { type: "string" },
      "claim-id": { type: "string" },
      "verdict-passed": { type: "string" },
      context: { type: "string" },
    },
  });

  const agent = (values.agent ?? "").trim();
  const number = Number((values.number ?? "").trim());
  const type = (values.type ?? "").trim();
  const context = (values.context ?? "").trim();

  // Checked here rather than in the step's bash, where it was a copy of
  // `AGENT_NAME_PATTERN` spliced into a regex. A name that is not one cannot start a
  // run, and saying which of the three is wrong is cheaper than a dispatch that
  // fails at GitHub with "workflow not found".
  if (!isAgentName(agent)) {
    console.error(`::error::dispatch-agent: '${agent}' is not an agent name, so nothing was dispatched.`);
    process.exit(1);
  }
  if (!isNodeType(type)) {
    console.error(`::error::dispatch-agent: --type must be 'issue' or 'pr', not '${type}'.`);
    process.exit(1);
  }
  if (!Number.isInteger(number) || number <= 0) {
    console.error(`::error::dispatch-agent: --number must be a positive number, not '${values.number ?? ""}'.`);
    process.exit(1);
  }
  if (!context) {
    console.error("::error::dispatch-agent: --context is required; it is what a person reads if this is refused.");
    process.exit(1);
  }

  // The request this dispatch answers (#1230), as the two arguments that cannot be
  // written apart: a comment's id, the body that names the agent, or nothing at all for
  // a hand-off that is making a request rather than taking one up. An unusable pair is
  // refused here rather than dispatched as "answers nothing", which is the state #1230
  // exists to remove.
  const claimKind = (values["claim-kind"] ?? "").trim();
  const claimId = Number((values["claim-id"] ?? "").trim());
  const claim: RequestClaim | undefined =
    claimKind === "comment" && Number.isInteger(claimId) && claimId > 0
      ? { kind: "comment", id: claimId }
      : claimKind === "body" && agent !== ""
        ? { kind: "body", agent }
        : undefined;
  if (claimKind !== "" && claim === undefined) {
    console.error(
      `::error::dispatch-agent: --claim-kind ${claimKind} needs the request it names ` +
        (claimKind === "comment"
          ? `(--claim-id must be the comment's id, not '${values["claim-id"] ?? ""}'), `
          : `(an agent to name in the body), `) +
        "so nothing was dispatched.",
    );
    process.exit(1);
  }

  // The chain identity this dispatch carries (#194): `--ask` names the ask the
  // successor was to claim, and `--run-id` names the run that made the promise —
  // the runner's hand-off names its result comment, validation names the request
  // the pull request carries. Both must be known for a refusal to record an honest
  // settlement; a caller that names neither — the aggregation, whose re-invocation
  // of a parent holds no promise open — gets the plain refusal notice, the right
  // shape for a thread this dispatch does not hold open. A body claim has no id to
  // answer, so its refusal is the plain notice: nothing on the thread can be closed
  // for a request that lives in the body.
  const runId = Number(values["run-id"]);
  const chainAsk = Number(values.ask);
  const answeredAsk = claim?.kind === "comment" ? claim.id : chainAsk;
  const refusalEnding =
    Number.isInteger(runId) && runId > 0 && Number.isInteger(answeredAsk) && answeredAsk > 0
      ? { answers: answeredAsk, run: runId }
      : undefined;

  const outcome = dispatchRunner({
    context,
    agent,
    type,
    number,
    notify: values.notify ?? "",
    repo: (values.repo ?? "").trim() || undefined,
    // One or the other, never both: a claim names its own ask (a comment's id, or
    // nothing for a body, whose run mints a marker at claim time), and a marker dispatch
    // is content to let the marker it just posted be the ask (#285, #636).
    ...(claim === undefined
      ? { ask: (values.ask ?? "").trim() || undefined }
      : { claim }),
    verdictPassed: values["verdict-passed"] === undefined ? undefined : isTrue(values["verdict-passed"]),
    // The chain identity a hand-off carries (#194): the refusal that ends the chain
    // records it against the ask the successor was to claim, with this run's id on it —
    // `ended=refused` for a closed target or an unconfirmable marker, the `wrapped-up`
    // handover record for GitHub rejecting the call (#938). Both ids must be known for
    // the settlement to be honest; a caller that names neither (the aggregation, which
    // holds no promise open) gets the plain refusal notice, which is the right shape for
    // a thread that is not held open by this promise.
    refusalEnding,
  });

  // The chain is over: the record on the thread says the ball came back, and the labels
  // move with it — the in-progress guard comes off and the waiting-for-person label goes
  // on (#223). Nothing else removes them: the run's own release step ran before the
  // dispatch and held the label because the turn said `handoff`.
  //
  // ## The label move passes the handover judgment first (#998)
  //
  // The refusal is decided, but the LABELS are a handover of their own: `unconfirmed`
  // and `failed` both say "nobody is coming" on a thread whose newest word may say
  // otherwise — a racing dispatch's run may have claimed the ask the successor was to
  // claim, or a newer dispatch may have landed after the refusal was recorded. Both
  // pass `handbackStands` first, anchored on this refusal's own record; a stand-down
  // moves no labels, and the node's thread — not the label — is what a later reader
  // goes by.
  //
  // `nodeClosed` is read by nobody here, with a reason: the closed case is the label
  // phase's own bend (#352) — `applyTurnLabels` re-reads the state and takes both labels
  // off a closed target, which is the cleanup a closed node needs. Standing this move
  // down over closure would leave the guard on a node nobody will ever work; for the same
  // reason `refused-closed` is not gated at all — its refusal IS the target having
  // closed, its notice is already on the thread, and its label move is that cleanup,
  // not a handover to a person.
  //
  // The checks are not read: nothing machinery-side stands behind them for a refusal's
  // label move — a verdict flow's own dispatch decision is what brought this refusal
  // about, so a check that has its answer cannot own this hand-off.
  const refusalLabelMove = refusalEnding !== undefined && (outcome === "refused-closed" || outcome === "unconfirmed" || outcome === "failed");
  if (refusalLabelMove) {
    if (outcome === "refused-closed") {
      applyTurnLabels("with-person", values.repo ?? "", String(number));
    } else {
      const repo = values.repo ?? "{owner}/{repo}";
      const anchor = refusalHandover(repo, number, refusalEnding);
      // Read after the poll, at the judgment: closure is the label phase's own bend
      // here (#352), so it is not read as this handover's stand-down.
      const standing = threadStandingOn({ repo, number, nodeClosed: false });
      const verdict = handbackStands({ standing, checksScope: "none", anchor });
      if (verdict.stands) {
        applyTurnLabels("with-person", values.repo ?? "", String(number));
      } else {
        console.error(`the label move on #${number} stands down: ${verdict.why}`);
      }
    }
  }

  // A verdict that named an agent and started nobody leaves the machine's own hold on
  // the turn standing (#1230). The hold markers say a validation is running and its
  // verdict decides what happens next; the verdict is in, so the wait has to come down —
  // otherwise the next event on the thread is that `asked` for good, and the guard keeps
  // removing every comment a person writes there (`!stop`, `/reviewer`) for a run that
  // was refused. Claimed markers are kept by the take-down itself: they are the record of
  // a run that did start.
  if (claim !== undefined && outcome !== "dispatched") {
    takeDownUnclaimedHoldMarkers({
      repo: values.repo ?? "{owner}/{repo}",
      number,
      log: (message) => console.error(message),
    });
  }
  if (outcome === "failed") {
    console.error(`::error::Could not dispatch ${agent} on ${type} #${number}.`);
    process.exit(1);
  }
  if (outcome === "unconfirmed") {
    console.error(
      `::error::Could not confirm the dispatch of ${agent} on ${type} #${number}, so it was not started: ` +
        "the comment that records a dispatch could not be posted or was not visible in the thread. Retry shortly.",
    );
    process.exit(1);
  }
  // The verdict promised a run and delivered none. This used to exit 0 — the job green,
  // the log line the only account — for a pull request whose own body named the reviewer
  // that never started (#1230). A quiet `superseded` is still quiet on the THREAD: the
  // notice is what #283 says must not be posted, and the red job is a different channel.
  if (claim !== undefined && outcome !== "dispatched") {
    const why =
      outcome === "unidentified"
        ? "the request it answers could not be identified, and a notice says so on the thread"
        : outcome === "refused-closed"
          ? "the target is no longer open"
          : "the thread it answers has already resolved, so the turn did not need this run";
    console.error(
      `::error::${agent} was named by the verdict on ${type} #${number} but no run was started (${outcome}): ${why}. ` +
        "Nothing else will start it.",
    );
    process.exit(1);
  }
}

if (import.meta.main) main();
