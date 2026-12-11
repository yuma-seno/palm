#!/usr/bin/env bun
/**
 * claim-turn.ts — claim the turn: which run took up which ask (#285).
 *
 * The runner records the turn at start — either by appending a claim line to the
 * ask comment when the ask is the machinery's own dispatch marker, or by writing
 * one comment when it is somebody else's:
 *
 *     <!-- atomaton:llm-context=exclude -->
 *     <!-- atomaton:took=<ask comment id> run=<run id> -->
 *     Atomaton: claimed this turn.
 *
 * That comment (or that line) is the turn's identity from the taking side. The run watch
 * compares it against the endings by run id ("did THIS run take a turn", "did THIS
 * run report"), and the guard's shaping reads it as the ball being with an agent.
 * What the claim replaces is estimation: a marker or a command inside a run's
 * lifetime used to be attributed by timestamp, and two runs close together were
 * attributed to the wrong one — #281's both halves.
 *
 * ## The race, and why it cannot happen here
 *
 * Two runs reaching for one ask is a dispatch-level failure (the ordering check or
 * the ask check should have stopped the second dispatch), so this is defence in
 * depth — but it is depth that cannot itself race, because the runner runs under
 * `atomaton-<type>-<number>` concurrency with `cancel-in-progress: false`: two runs
 * on one node are serialised, so the second claims only after the first has
 * finished. The check still runs, because queues are exactly when identity
 * mistakes are made: post the claim, wait until the listing shows it (GitHub does
 * not guarantee read-after-write — the same instrument `postDispatchMarker` runs),
 * then read the thread again and look for ANOTHER claim on the same ask with a
 * smaller comment id. Found one, this run backs off: it removes its own claim and
 * writes `claimed=false`, and the workflow steps that would take the turn are
 * gated off it. The other run — its claim is older — holds the turn, and a backed
 * off run leaves no ending, because it took no turn the thread names.
 *
 * ## The dead-claim exception (heal-on-read)
 *
 * An older claim blocks only while its RUN can still be working. A claim whose run
 * has finished and never answered is a dead claim — the state a cancelled or
 * vanished run leaves — and backing off to it would wedge the ask: no run claims
 * it, no ending answers it, and the outside sweep that used to release it is gone.
 * So the comparison consults the run (`adapters/github/run-status.ts`): a
 * `completed` run's claim is skipped, a live or unreadable one still blocks — the
 * conservative side is the one that does not release a working run's turn. On the
 * marker the same exception takes the dead line over, because a marker holds one
 * line and a dead one would keep every future dispatch out. The cancelled run's
 * own inside report (`report-cancelled-run.ts`) is what makes this rare: most
 * stopped runs close their claims themselves.
 *
 * The exception is for a claim whose run finished WITHOUT answering. A run that wrote
 * its ending did answer, and that ask is concluded: a second run reaching it — the
 * duplicate a lost dispatch response leaves behind (#1194) — backs off rather than
 * taking the claim over, because the work the first run reported is the work it would
 * otherwise repeat.
 *
 * ## Why a marker is claimed in place
 *
 * A dispatch marker is the machinery's own comment, and its id IS the ask
 * (`dispatch.ts` passes `ask = markerId`). The claim used to be a second comment
 * beside it, which left every dispatch as two comments on the same node — one
 * saying "an agent is starting" and one saying "the agent took it". Appending
 * the took line to the marker says both in one comment, and every reader of the
 * claim (`shapedThread`'s holder, `askSuperseded`'s claimed-ask set, the race
 * check below) reads it off the body exactly as before.
 *
 * The one thing that changes is how two claims on one marker are separated. A
 * separate claim had its own comment id and the smaller id held; a marker has one
 * id for both runs, so the marker can carry only one took line. Two runs on one
 * ask are already prevented by the dispatch-level checks and serialised by the
 * runner's per-node concurrency, so the second finds the marker claimed and backs
 * off there; the pre-check below is what makes that the same answer the id
 * comparison gave.
 *
 * A claim already on the marker is never taken back, whichever run id it names.
 * The separate-claim path backs off by deleting the comment it had just posted and
 * leaving every older claim standing, and that answer carries over unchanged: a
 * line of the same run id is an EARLIER ATTEMPT of this run (a re-run keeps
 * `github.run_id`), and it is the only record that a run took the ask and never
 * reported — the state `reconcile-run-ending.ts` heals. Removing it would delete
 * the claim of a dead attempt on the way in. And a line another run wrote was
 * never this run's to touch: the read-back below shows whose the marker holds, and
 * the answer is to stand down.
 *
 * ## The minted ask (#636)
 *
 * A run started by a new issue's body has no comment to claim — the body is the ask,
 * and the body is not a comment. It used to take no turn the thread could name,
 * write no claim, and stay silent on the watch: the honest shape of "the body is
 * not an ask", until #634 showed what that honesty cost. The guard's shaping reads
 * the ball from an open claim, so a body-started run was invisible to it for its
 * whole life — a person's comment mid-run arrived on the page and, worse, raced a
 * slash-command dispatch.
 *
 * So a run with no ask mints one. The claim step posts the machinery's dispatch
 * marker for the run's own agent — the same body `dispatchRunner` posts for a
 * machinery-dispatched run, `llm-context=exclude` and all — takes the marker's
 * comment id as its ask, and claims it in place like any other marker. One comment
 * says "an agent is starting on this issue", and the claim's line on it is the
 * naming what took it up. Every ending the run writes answers the marker back
 * (`ATOMATON_ASK_ID` carries the minted id from the runner), and the run watch
 * compares the pair by id exactly as it does for a claimed command.
 *
 * The agent name is required on this path. A marker read as an ask names the agent
 * the thread should route to (`parseCommentCommand` reads it off the dispatch tag),
 * so minting one without a name would put an unroutable ask on the thread; the run
 * exits non-zero instead.
 *
 * ## The exit code
 *
 * A claim GitHub refused is a machinery failure and exits non-zero: the run would
 * otherwise work without its identity on the thread, which is the state every
 * later comparison misreads. A backed-off claim is `0` — the back-off is the
 * correct outcome, not a fault — and the job goes green having done nothing,
 * which is what losing a race looks like.
 *
 * Usage:
 *   claim-turn.ts --number N --ask ID --run-id ID [--agent NAME] [--type issue|pr] [--repo R]
 * Writes `claimed=true|false` and `ask=<id>` to $GITHUB_OUTPUT.
 */
import { parseArgs } from "node:util";
import { gh, mustSucceed } from "../../adapters/github/gh.ts";
import { actorOfUserType } from "../../adapters/github/actor.ts";
import { DISPATCH_TAG, ENDED_TAG, TOOK_TAG, proseOnly, withLLMContext } from "../../adapters/github/tags.ts";
import { listComments, readers } from "../../adapters/github/thread.ts";
import { readRunStatus } from "../../adapters/github/run-status.ts";
import { commandsIn } from "../../domain/work/comment-command.ts";
import { takeDownPersonCommand } from "../../adapters/github/removed-comment.ts";
import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";

export interface ClaimTurnArgs {
  number: string | number;
  /** The ask comment id this run takes up; empty when the run mints its own (see below). */
  ask?: string;
  "run-id"?: string;
  repo?: string;
  /**
   * The agent this run is, named on the marker an ask-less run mints for itself.
   *
   * Required once `--ask` is absent: the mint is a dispatch marker, and a marker
   * that names no agent would be an ask no reader could route (`parseCommentCommand`
   * reads the agent off the tag). The runner always has one; a call without it is a
   * broken dispatcher, which exits non-zero rather than claiming identity-less.
   */
  agent?: string;
  /** The node's kind, `"issue"` or `"pr"` — the marker's visible line says which. */
  type?: string;
}

export const ref = defineScript<ClaimTurnArgs>(import.meta.url);

/** Delays between reads while waiting for the listing to show the claim. */
const READ_DELAYS_MS = [1_000, 2_000, 4_000];

/**
 * Whether the run behind a claim has finished and can no longer write its ending.
 *
 * The heal-on-read lookup `raceOutcome` and the marker takeover ask. A run that
 * cannot be read is NOT finished — releasing a live run's claim is the harm the
 * conservative answer avoids, the same rule `domain/work/stale-lock.ts` states —
 * so an unreadable read lands on "the claim may be live" and blocks.
 */
function runFinishedOn(repo: string, run: number): boolean {
  const read = readRunStatus(repo, run);
  return read.read && read.finished;
}

/**
 * Whether a run has already answered the ask — its own ending on the thread (#1194).
 *
 * The ending (`ENDED_TAG`) names the ask it answers and the run that wrote it, so the
 * pair is the record that this ask was taken up and concluded. It is read from the
 * listing the caller already holds rather than from a second read of the thread, on the
 * path a run takes before it does any work. `answers=0` — a run that answered an issue's
 * body rather than a comment — matches no ask here, which is the honest answer for it.
 */
function answeredOn(comments: readonly { body: string }[], ask: number, run: number): boolean {
  return comments.some((comment) => {
    const ended = ENDED_TAG.readProse(comment.body);
    return ended !== undefined && ended.answers === ask && ended.run === run;
  });
}

/**
 * Every comment on the node, oldest first, as the claim reads them.
 *
 * The read is the shared `listComments`; the projection to ids, bodies and
 * authorship is this caller's, and a failed read THROWS here: the claim is the
 * turn's identity, and a run that could not see the older claims must not decide
 * it holds the turn.
 */
function readComments(repo: string, number: number): { id: number; body: string; human: boolean }[] {
  return listComments(repo, number).map((comment) => ({
    id: comment.id,
    body: comment.body ?? "",
    human: actorOfUserType(comment.user?.type) === "person",
  }));
}

/**
 * Take down the older commands this claim proves nobody will act on (#822).
 *
 * A claim is the moment the machinery knows which request the turn went to, and every
 * person's command OLDER than the ask just claimed is now behind it — a newer request
 * took the turn, or the thread moved on past it, both `askStanding`'s
 * (`domain/work/thread.ts`), so the same judgement the other take-down sites use and
 * not a second one.
 *
 * This is the site that heals the residue nothing else can see. A validation cancelled
 * by `cancel-in-progress` — a second command arriving while the first still waited for
 * CI — writes no verdict and posts nothing, so no other site ever runs for the command
 * it was going to dispatch. The claim of the run that DID start is what proves the
 * older command was left behind.
 *
 * The ask being claimed is never touched (the walk stops at it), and the take-down
 * keeps anything claimed or answered itself, which is what stops a command another run
 * is working from being deleted under it.
 *
 * This is also the one site that RECORDS the replacement (#827): it passes the ask it
 * just claimed and this run's id, and the take-down's notice then carries
 * `atomaton:supersede=<removed ask> by=<claimed ask> run=<run>`. That tag is how the
 * closing survives past the comment: `askStanding` reads it back as `superseded`
 * instead of deriving the same thing from what came after the (now deleted) command.
 *
 * ## The command this run IS the execution of (#1207)
 *
 * The premise here is that the claim proves nobody will take the older command up, and
 * for a command asking for the agent this run IS, the claim proves the opposite: the run
 * starting is what that command asked for. It is skipped — no removal, and none of the
 * "will never be run" notice a removal writes. `dispatch.ts`'s `refuseOutstandingRequest`
 * reaches the same answer one step earlier, for the request the dispatch is about to
 * execute; a command can be stranded by a dispatch that never fired, so the run's own
 * claim has to know it too.
 */
function takeDownOlderCommands(
  repo: string,
  number: number,
  ask: number,
  run: number,
  /** The agent this run is — the command it is the execution of names this. */
  agent: string,
  comments: readonly { id: number; body: string; human: boolean }[],
  log: (message: string) => void,
): void {
  for (const comment of comments) {
    if (comment.id >= ask) break;
    // The cheap half of the take-down's own checks, from the listing this run already
    // has: a comment carrying no command is never a candidate. The take-down repeats
    // them on a fresh read, because this listing is already seconds old.
    if (!comment.human || commandsIn(proseOnly(comment.body)).length === 0) continue;
    // A command naming no agent (a control command) is nobody's execution, and a run that
    // named no agent of its own makes no claim about which command it is.
    if (agent !== "" && readers.requestedAgent(comment.body) === agent) continue;
    try {
      takeDownPersonCommand({ repo, number, askId: comment.id, supersededBy: { ask, run }, log });
    } catch (e) {
      // The claim is the turn's identity and the sweep is housekeeping: a removal that
      // threw must not cost the run its claim, which would leave a claim no ending ever
      // closes. Half a sweep is logged and the claim goes ahead.
      log(`taking down comment #${comment.id} failed, and the claim goes ahead: ${e}`);
    }
  }
}

/**
 * The line a person reads under the two tags.
 *
 * GitHub renders neither tag, so a body of tags alone reaches the page as an empty
 * comment — a run announcing itself looked like a comment somebody had posted and
 * left blank (#349). The tags are the record and must stay; this is the part a
 * person sees, written in the shape the dispatch marker uses for the same reason.
 * It carries no tag and no `/agent` command: prose that read as either would move
 * the turn this comment exists to name.
 */
const CLAIM_NOTICE = "Atomaton: claimed this turn.";

export function claimCommentBody(args: { ask: number; run: number }): string {
  return withLLMContext("exclude", [TOOK_TAG.write(args), CLAIM_NOTICE].join("\n"));
}

/**
 * The claim line appended to a dispatch marker, which is this run's ask.
 *
 * Only the took line is added, and nothing else is rewritten: the marker's own
 * `llm-context` tag stays exactly as its writer set it. Turning a marker
 * `include` (the post-merge and rejection directives, which are the first user
 * message the re-invoked run reads) into `exclude` here would remove that
 * directive from the run's context — the claim would delete the instruction it
 * exists to let the run take up.
 */
export function claimOnMarkerBody(original: string, args: { ask: number; run: number }): string {
  return `${original.replace(/\s+$/, "")}\n${TOOK_TAG.write(args)}`;
}

/** Write a comment's body in place, as the footer append does. */
function patchCommentBody(repo: string, commentId: number, body: string): { code: number; stdout: string; stderr: string } {
  return gh("api", `repos/${repo}/issues/comments/${commentId}`, "--method", "PATCH", "-f", `body=${body}`);
}

/**
 * The marker an ask-less run mints for itself (#636), and its comment id.
 *
 * The body is the one `postDispatchMarker` writes for a machinery-dispatched run —
 * audience tag, dispatch tag with the agent, and the visible line — byte for byte,
 * because every reader treats the two as the same kind of comment: an ask named
 * `atomaton:dispatch=<agent>` that a run claims at start and answers with its
 * ending. Only who wrote it differs (the runner itself, at claim time, rather than
 * the dispatcher), and no reader asks for the author.
 *
 * Exits non-zero when GitHub refuses the POST: an ask that was not minted is a run
 * that cannot claim its turn, the same failure a refused claim is.
 */
export function markerBody(agent: string, type: string): string {
  const noun = type === "pr" ? "pull request" : "issue";
  return withLLMContext("exclude", `${DISPATCH_TAG.write(agent)}\nAtomaton: \`${agent}\` starting on this ${noun}.`);
}

async function mintMarker(repo: string, number: number, agent: string, type: string): Promise<number> {
  if (!agent) {
    // A marker read as an ask names the agent the thread routes to
    // (`parseCommentCommand` reads it off the dispatch tag). Minting one without a
    // name would leave an unroutable ask on the thread — refused, as `dispatchRunner`
    // refuses an empty agent.
    throw new Error("--agent is required when --ask is absent: an ask-less run mints its ask from a marker that names the agent");
  }
  const posted = gh(
    "api", `repos/${repo}/issues/${number}/comments`, "--method", "POST",
    "-f", `body=${markerBody(agent, type)}`, "--jq", ".id",
  );
  mustSucceed(posted, `mint the dispatch marker on #${number}`);
  const markerId = Number(posted.stdout.trim());
  if (!Number.isInteger(markerId) || markerId <= 0) throw new Error(`the minted marker's id came back unreadable: ${posted.stdout.trim()}`);
  return markerId;
}

/**
 * Whether this run holds the turn for its ask: the claim is posted, visible, and
 * no older claim on the same ask exists.
 *
 * Split out of `main` so the read-after-write and the id comparison are testable
 * without GitHub: the caller hands in the comments as they stand and the id the
 * run's own claim carries.
 *
 * `runFinished` is the heal-on-read half (see the module comment on the marker
 * takeover): an older claim whose RUN has finished and never answered is a dead
 * claim, not a live holder, so it does not back this run off. A finished run that DID
 * answer is not dead — its ending says the ask is concluded, and this run must leave it
 * alone (#1194). The lookup is the caller's — pure here, I/O in `main` — and a claim that
 * names no run, or a run that could not be read, stays the conservative answer: it blocks.
 */
export function raceOutcome(
  comments: readonly { id: number; body: string }[],
  mine: { id: number; ask: number },
  runFinished?: (run: number) => boolean,
): "held" | "backed-off" {
  for (const comment of comments) {
    if (comment.id >= mine.id) break; // oldest first; nothing newer can have claimed first
    // Prose only: a comment quoting a took tag in a fenced sample has not claimed
    // anything (#304).
    const claim = TOOK_TAG.readProse(comment.body);
    if (claim === undefined || claim.ask !== mine.ask) continue;
    if (runFinished !== undefined && claim.run > 0 && runFinished(claim.run)) {
      // Dead only when the run wrote no ending: an ending answering this ask under that
      // run is the work already done, and taking the claim over would do it again
      // (#1194). It is looked for anywhere on the thread — an answer's record does not
      // depend on how many comments sit between it and this claim.
      if (!answeredOn(comments, claim.ask, claim.run)) continue;
    }
    return "backed-off";
  }
  return "held";
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      number: { type: "string" },
      ask: { type: "string" },
      "run-id": { type: "string" },
      repo: { type: "string" },
      agent: { type: "string" },
      type: { type: "string" },
    },
  });

  const repo = values.repo ?? process.env.GITHUB_REPOSITORY ?? "";
  const number = Number(values.number);
  const runId = Number(values["run-id"] ?? process.env.GITHUB_RUN_ID ?? 0);
  let ask = Number(values.ask ?? 0) || 0;

  const record = (claimed: boolean, askId: number): void => {
    // The ask the run holds travels beside the claim, minted when it had none. The
    // runner passes it on to every ending writer (`ATOMATON_ASK_ID` and the two
    // machinery reports), so the ending answers the ask the claim opened even when the
    // ask was minted here rather than arriving in `--ask`.
    writeStepOutput({ claimed, ask: askId });
    console.error(`claim-turn: claimed=${claimed ? "true" : "false"} (ask=${askId}, run=${runId})`);
  };

  /**
   * Claim held: the sweep of older commands, then the output the runner carries.
   *
   * One wrapper rather than a call at each of the three paths that reach it, so a
   * fourth cannot claim the turn without sweeping — the residue this removes is
   * exactly what a forgotten call would leave. It takes the listing the race check has
   * just read: a second read of the same thread would be one round trip spent on the
   * same question, on the path a run takes before it does any work.
   */
  const claimHeld = (thread: readonly { id: number; body: string; human: boolean }[]): void => {
    takeDownOlderCommands(repo, number, ask, runId, (values.agent ?? "").trim(), thread, (message) =>
      console.error(`claim-turn: ${message}`),
    );
    record(true, ask);
  };

  if (!Number.isInteger(number) || number <= 0) throw new Error("--number must be a positive number");
  // Whether the ask was minted here rather than arriving in `--ask` — the only
  // arrival that needs the visibility poll above.
  let minted = false;
  if (ask <= 0) {
    // No ask comment to claim: a run started by a new issue's body, or by anything
    // else that is not a comment. It mints the ask it needs — the dispatch marker a
    // machinery-dispatched run would have had — and claims that. See "The minted
    // ask" in the module comment.
    ask = await mintMarker(repo, number, (values.agent ?? "").trim(), values.type ?? "");
    minted = true;
  }
  if (!Number.isInteger(runId) || runId <= 0) throw new Error("--run-id must be a positive number");
  if (minted) {
    // GitHub does not guarantee read-after-write: until the listing shows the
    // marker this run just POSTed, the read below has not caught up, and an
    // invisible marker would drop the claim to the separate-comment path — a
    // second comment beside a marker that exists. Poll the same way the posted
    // claim does; one that never becomes visible is a read the race check cannot
    // be trusted on.
    for (let attempt = 0; attempt <= READ_DELAYS_MS.length; attempt += 1) {
      if (readComments(repo, number).some((comment) => comment.id === ask)) break;
      const delay = READ_DELAYS_MS[attempt];
      if (delay === undefined) {
        throw new Error(`the minted marker on #${number} never became visible, so the race check cannot be trusted`);
      }
      await Bun.sleep(delay);
    }
  }

  const comments = readComments(repo, number);
  const askComment = comments.find((comment) => comment.id === ask);
  // The machinery's own dispatch marker: it is not a person's comment, and its
  // body carries the dispatch tag that makes it the ask. Edited in place rather
  // than answered with a second comment — see the module comment.
  const isMarker = askComment !== undefined && !askComment.human && DISPATCH_TAG.hasProse(askComment.body);
  if (askComment !== undefined && isMarker) {
    const original = askComment.body;
    const existing = TOOK_TAG.readProse(original);
    if (existing !== undefined) {
      // The marker already carries a claim, and only one can (the marker has one id,
      // so the older-id comparison the separate claim used cannot apply here). This
      // run backs off and leaves the line alone, whoever wrote it.
      //
      // Including a claim of the SAME run id, which is an earlier attempt of this
      // run: a re-run keeps `github.run_id`, and the line is then the only record
      // that a run took this ask and never reported. The watch heals exactly that
      // (`reconcile-run-ending.ts`), so removing it here would drop a dead attempt's
      // claim on the thread — the states the claim exists to make readable. The
      // separate-claim path below never had this problem: it deleted the comment IT
      // had just posted and left every older one standing.
      //
      // THE EXCEPTION is the heal-on-read half: a claim whose RUN has finished and
      // never answered is a dead claim, not a live holder — the marker would wedge
      // the ask forever (no run claims it, no ending answers it), which is the state
      // the outside sweep used to release. A completed run cannot be about to write
      // its ending, so taking the line over here is not a race; the fresh claim
      // carries the same ask and the same obligation. Same read the guard makes
      // (`lockAbandoned`): an unreadable run stays the conservative answer.
      //
      // An answered ask is the other side of it (#1194): the run took this ask and
      // wrote its ending, so the work a duplicate dispatch would do here is the work
      // already reported. Neither the line nor the ask is this run's to take.
      if (answeredOn(comments, ask, existing.run) || !runFinishedOn(repo, existing.run)) {
        record(false, ask);
        return;
      }
      // Strip the dead claim's line and write this run's in its place — one line,
      // as the marker has always held.
      const stripped = original
        .split("\n")
        .filter((line) => !TOOK_TAG.hasProse(line))
        .join("\n");
      const takenOver = patchCommentBody(repo, ask, claimOnMarkerBody(stripped, { ask, run: runId }));
      mustSucceed(takenOver, `claim the dispatch marker on #${number}`);
      const readBack = readComments(repo, number).find((comment) => comment.id === ask);
      const nowOurs = readBack === undefined ? undefined : TOOK_TAG.readProse(readBack.body);
      if (nowOurs === undefined || nowOurs.run !== runId) {
        throw new Error(`the takeover of the claim on #${number} did not read back as this run's`);
      }
      const thread = readComments(repo, number);
      const outcome = raceOutcome(thread, { id: ask, ask }, (run) => runFinishedOn(repo, run));
      if (outcome === "held") {
        claimHeld(thread);
        return;
      }
      const restored = patchCommentBody(repo, ask, original);
      mustSucceed(restored, `take back the claim on #${number}`);
      record(false, ask);
      return;
    }

    const edited = patchCommentBody(repo, ask, claimOnMarkerBody(original, { ask, run: runId }));
    mustSucceed(edited, `claim the dispatch marker on #${number}`);

    // GitHub does not guarantee read-after-write, and that now applies to the
    // EDIT: until the listing shows this run's took line, the read may predate
    // it. A claim that never appeared is the same untrustworthy read the posted
    // claim refuses to judge a race on.
    let held: boolean | undefined;
    for (let attempt = 0; attempt <= READ_DELAYS_MS.length; attempt += 1) {
      const current = readComments(repo, number).find((comment) => comment.id === ask);
      const claim = current === undefined ? undefined : TOOK_TAG.readProse(current.body);
      if (claim !== undefined) {
        // Somebody else's claim overwrote this run's between the PATCH and this
        // read: the marker holds one claim, and it is not this run's.
        held = claim.run === runId;
        break;
      }
      const delay = READ_DELAYS_MS[attempt];
      if (delay === undefined) break;
      await Bun.sleep(delay);
    }
    if (held === undefined) throw new Error(`the claim on #${number} never became visible, so the race check cannot be trusted`);
    if (!held) {
      record(false, ask);
      return;
    }

    // The separate-claim comparison still runs: a claim posted on this ask
    // BEFORE the marker could carry one (the shape this replaced, or a claim
    // somebody wrote) is older and holds, and this run takes its line back —
    // unless that older claim's run is finished and never answered, which the
    // heal inside `raceOutcome` ignores.
    const thread = readComments(repo, number);
    const outcome = raceOutcome(thread, { id: ask, ask }, (run) => runFinishedOn(repo, run));
    if (outcome === "held") {
      claimHeld(thread);
      return;
    }
    const restored = patchCommentBody(repo, ask, original);
    // Leaving the line would name a run that never worked the ask — the
    // open-claim state the watch reads as an unanswered request. A failed
    // restore is the one back-off that cannot stay quiet: red, so it is
    // re-run, and the re-run's own claim either holds or is taken back by the
    // comparison above.
    mustSucceed(restored, `take back the claim on #${number}`);
    record(false, ask);
    return;
  }

  const posted = gh("api", `repos/${repo}/issues/${number}/comments`, "--method", "POST", "-f", `body=${claimCommentBody({ ask, run: runId })}`, "--jq", ".id");
  mustSucceed(posted, `post the claim on #${number}`);
  const claimId = Number(posted.stdout.trim());
  if (!Number.isInteger(claimId) || claimId <= 0) throw new Error(`the claim's id came back unreadable: ${posted.stdout.trim()}`);

  // GitHub does not guarantee read-after-write. Until the listing shows THIS
  // comment, the read may still predate it, and a race judged on that read would
  // judge a thread that has not caught up — the same instrument the dispatch
  // marker runs before its ordering check is trusted.
  let visible = false;
  for (let attempt = 0; attempt <= READ_DELAYS_MS.length; attempt += 1) {
    if (readComments(repo, number).some((comment) => comment.id === claimId)) {
      visible = true;
      break;
    }
    const delay = READ_DELAYS_MS[attempt];
    if (delay === undefined) break;
    await Bun.sleep(delay);
  }
  if (!visible) throw new Error(`the claim on #${number} never became visible, so the race check cannot be trusted`);

  const thread = readComments(repo, number);
  const outcome = raceOutcome(thread, { id: claimId, ask }, (run) => runFinishedOn(repo, run));
  if (outcome === "held") {
    claimHeld(thread);
    return;
  }

  // Another run's claim is older: it holds the turn. Take this one back.
  const removed = gh("api", `repos/${repo}/issues/comments/${claimId}`, "--method", "DELETE");
  // The claim staying up would name a run that never worked the ask — the
  // open-claim state the watch reads as an unanswered request. A failed delete
  // is the one back-off that cannot stay quiet: red, so it is re-run, and the
  // re-run's own claim either holds or deletes this one by the same comparison.
  mustSucceed(removed, `take back the claim on #${number}`);
  record(false, ask);
}

if (import.meta.main) void main();
