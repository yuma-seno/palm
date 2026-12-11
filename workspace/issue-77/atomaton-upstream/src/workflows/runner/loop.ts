/**
 * What happens after the agent stops: whether the work continues, the label that
 * says so, and the step that dispatches whoever is next.
 */

import { TypedOutputsStep } from "../actions/base.ts";
import { EXPORTED_MACHINERY, scriptCommandWithArgs } from "../actions/script-call.ts";
import { ref as manageTurnLabelsRef } from "../../entrypoints/machinery/manage-turn-labels.ts";
import { ref as manageDispatchLoopRef } from "../../entrypoints/machinery/manage-dispatch-loop.ts";
import { ref as decideTurnEndingRef } from "../../entrypoints/machinery/decide-turn-ending.ts";
import { ref as dispatchAgentRef } from "../../entrypoints/machinery/dispatch-agent.ts";
import { ref as dispatchPrValidationRef } from "../../entrypoints/machinery/dispatch-pr-validation.ts";
import { ref as expireChecksWaitRef } from "../../entrypoints/machinery/expire-checks-wait.ts";
import { ref as reportConfigFindingsRef } from "../../entrypoints/machinery/report-config-findings.ts";
import { ref as postLoopLimitNoticeRef } from "../../entrypoints/machinery/post-loop-limit-notice.ts";
import { RUN_DIR, RUN_DIR_EXPR } from "./paths.ts";
import { notifyStep } from "./preflight.ts";
import { resolvePrBranchStep } from "./branch.ts";
import { claimTurnStep } from "./prepare.ts";
import {
  chainContinuesStep,
  finishStep,
  openUnderStep,
  postResultCommentStep,
  reportCancelledStep,
} from "./report.ts";

export const dirtyStep = new TypedOutputsStep(
  {
    name: "Check for uncommitted changes",
    id: "dirty",
    if: `${finishStep.rawOutcome} == 'success'`,
    shell: "bash",
    run: `if [ -n "$(git status --porcelain)" ]; then
  echo "has_changes=true" >> "$GITHUB_OUTPUT"
fi
`,
  },
  ["has_changes"] as const,
);

/**
 * A defect atoma found in the tools file, opened as an issue with an agent on it.
 *
 * `atoma` checks the tools file before it starts any server and writes one
 * machine-readable line per defect to the run log, then carries on -- stopping
 * would not close a guard that has stopped guarding, it would only remove the
 * agent's ability to repair the configuration. So the line has to be read
 * afterwards, and this is where.
 *
 * `always()`, because the finding is written before the agent runs and a run that
 * failed later still reported it. The step is idempotent: an OPEN issue carrying
 * the finding's own hash is left alone, so a defect that persists across runs is
 * one issue rather than one per run.
 *
 * The agent comes from `agents.on_config_finding`, which is required -- a workflow
 * reacting to a condition has no thread to read a name from, so there is nothing to
 * fall back to. `configProblems` reports a missing key on the pull request that
 * would ship it, and the script reads the name itself so an empty one stops it before
 * an issue is opened with nobody on it.
 */
export const configFindingsStep = new TypedOutputsStep({
  name: "Report configuration findings atoma made",
  if: "always()",
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    REPO: "${{ github.repository }}",
  },
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, reportConfigFindingsRef, {
    repo: "\${REPO}",
    "logs-file": `${RUN_DIR}/atomaton_logs.txt`,
  })}\n`,
});

export const loopControlStep = new TypedOutputsStep(
  {
    name: "Manage auto-dispatch loop control",
    id: "loop-control",
    if: `${finishStep.rawOutcome} == 'success'`,
    shell: "bash",
    env: { GH_TOKEN: "${{ github.token }}" },
    // The target number and nothing else. The count is read from that object's
    // comments rather than carried in the session, so `new_event_count` and the
    // directive are not inputs -- see `domain/work/progress.ts` for why a stored
    // counter could never reach 1.
    //
    // This must stay AFTER `postResultCommentStep`: the count includes this run's
    // own result comment, so counting before it is posted is counting one short.
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, manageDispatchLoopRef, {
      number: "${{ inputs.number }}",
    })}\n`,
  },
  ["loop_limit_reached", "runs_without_change", "stop_reason"] as const,
);

// How this turn ended is a domain decision -- see `domain/work/turn.ts` for the
// eight endings and what each one means -- and not something to express as
// hand-built GitHub Actions `if:` expressions. This step reads the signals once,
// through the shared and unit-tested function, and publishes one output per
// question the steps below ask.
//
// It was two decisions taken two ways. This step computed `should_release`
// through the domain; `DISPATCH_NEXT_GUARD`, thirty lines down, computed "does the
// chain continue" from four of the same six signals as a four-term expression, in
// the syntax `docs/work/how-it-works/what-keeps-two-runs-off-one-issue.md` forbids,
// beside the paragraph forbidding it.
//
// `always()`, because the first thing it decides is whether a lock comes off, and
// that has to be decided even when "Run agent" failed or was skipped entirely.
export const turnEndingStep = new TypedOutputsStep(
  {
    name: "Decide how this turn ended",
    id: "turn-ending",
    if: "always()",
    shell: "bash",
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, decideTurnEndingRef, {
      outcome: finishStep.outcome,
      "ended-because": finishStep.outputs.ended_because,
      "loop-limit-reached": loopControlStep.outputs.loop_limit_reached,
      // Whether a run this turn started is still on its way, read off the thread before
      // the result comment was written — the same value that comment's tag used (#1105).
      // It used to be the ops log's `"op":"dispatch"`, which a run that dispatched
      // elsewhere mid-work also wrote.
      "chain-continues": chainContinuesStep.outputs.chain_continues,
      "chain-continues-unread": chainContinuesStep.outputs.chain_continues_unread,
      // The park (#1118): how much work is open under this node, read off the thread
      // before this step and before the result comment, so the label this decides and
      // the tag that comment wrote are one answer. It used to be `--parked`, derived
      // from a `dispatch-elsewhere` entry in this run's own ops log — a run that
      // dispatched elsewhere mid-work and then handed off was filed as parked and its
      // dispatch was dropped (#1105).
      "open-under": openUnderStep.outputs.open_under,
      "open-under-unread": openUnderStep.outputs.open_under_unread,
      directive: finishStep.outputs.directive,
      reported: finishStep.outputs.reported,
      // Whether this turn ended waiting for a required check, or for a readiness answer
      // nobody could read (#937, #947). The step below is the one that arms the wait.
      "readiness-blockers": finishStep.outputs.readiness_blockers,
      "readiness-unread": finishStep.outputs.readiness_unread,
      merged: finishStep.outputs.merged,
    })}\n`,
  },
  ["ended", "should_release", "dispatch_to", "chain_over_to", "arm_checks", "held_by_open_work"] as const,
);

export const removeLabelStep = new TypedOutputsStep({
  name: "Move the turn labels: the work hands back to a person",
  // `claimed`, because only a run that TOOK the turn may move the labels: the
  // release condition's `should_release` is true for every failed ending too, and
  // a run that lost the claim race or did nothing (agent step skipped) would
  // otherwise strip the in-progress label another run — a parked parent included
  // — is still holding, and stamp waiting-for-person over it (#223's review).
  if: `always() && ${turnEndingStep.rawOutputs.should_release} == 'true' && ${claimTurnStep.rawOutputs.claimed} == 'true'`,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    NUMBER: "${{ inputs.number }}",
    // The run's own #285 identity, the judgment's anchor: the ask this run claimed
    // and the run beside it. A release whose turn something newer took — a newer
    // claim, a newer dispatch, a newer command — moves no label at all (#998): the
    // dead run must not stamp waiting-for-person over the state a live holder
    // left. The ending THIS run wrote is the thread word the move rides behind:
    // the result step's comment on the ordinary endings, the cancellation report's
    // on a cancelled run — both publish `comment_id`, and the anchor takes whichever
    // wrote. When both are empty the writer stood down and the claim is the word.
    ASK: claimTurnStep.outputs.ask,
    RUN_ID: "${{ github.run_id }}",
    ENDING_COMMENT: `\${{ ${postResultCommentStep.rawOutputs.comment_id} || ${reportCancelledStep.rawOutputs.comment_id} }}`,
  },
  // One call moves both labels, because they are complements: the in-progress guard
  // comes off and the waiting-for-person label goes on (#223). The exceptions that
  // also release — a failure, a run that said nothing — end with a person being
  // mentioned, so the person-ball label is true in every case this step runs for.
  // The judgment the script passes first reads the thread and stands the move down
  // on a takeover; this step's gate above only says a run that claimed may ASK.
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, manageTurnLabelsRef, {
    phase: "with-person",
    number: "\${NUMBER}",
    ask: "\${ASK}",
    "run-id": "\${RUN_ID}",
    "ending-comment-id": "\${ENDING_COMMENT}",
  })}
`,
});

// A closed node carries neither turn label (#352) — and this is the one strip the
// runner can make that the release step above cannot reach: the endings that keep
// the guard (`handed-off`, `parked`) skip that step by design, so a run that closed
// its own node inside one of them — `merge_pr` merging the pull request it is
// reviewing, `request_close_issue` closing the issue it is concluding — would
// otherwise leave `in-progress` on work that is over (#348 wore it for exactly that
// reason). `always()` and unconditional on the ending, because "is the node closed"
// is the script's question to read, not this step's to guess: it strips only a node
// the read says is closed, and on a node the read says is open — the ordinary
// hand-back whose release above just applied `waiting-for-person`, the park whose
// skipped release left `in-progress` holding — it writes nothing.
export const stripClosedLabelsStep = new TypedOutputsStep({
  name: "Take the turn labels off the node if it closed (#352)",
  if: "always()",
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    NUMBER: "${{ inputs.number }}",
  },
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, manageTurnLabelsRef, { phase: "closed", number: "\${NUMBER}" })
}`,
});

/**
 * Hand this run's work to the agent its directive named.
 *
 * Through `scripts/dispatch-agent.ts`, and so through `adapters/actions/dispatch.ts`, rather than
 * the `gh workflow run atomaton-runner.yml` this step used to write itself. That copy
 * refused no closed target, wrote no ops-log entry and sent no `reload_count` -- the
 * three things `dispatchRunner` exists to make unforgettable, missing from the
 * busiest hand-off in the system. It also carried its own copy of
 * `AGENT_NAME_PATTERN`, spliced into bash; the script validates the name instead.
 *
 * `GH_TOKEN` still carries the CALLER's token (an `issue_comment` event's, say), so
 * the dispatched run keeps the permissions the trigger had. That was the reason this
 * step used `gh` rather than a `workflow_call`, and it is unchanged: the script shells
 * out to the same `gh` with the same environment.
 *
 * `ATOMATON_OPS_LOG` is set so the dispatch entry lands in this run's own log rather
 * than in `/tmp`, where `adapters/runner/ops-log.ts` puts it when nobody says otherwise.
 */
export const dispatchNextAgentStep = new TypedOutputsStep({
  name: "Dispatch next agent",
  if: `${turnEndingStep.rawOutputs.dispatch_to} != ''`,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    ATOMATON_OPS_LOG: `${RUN_DIR_EXPR}/atomaton_ops.log`,
    // The agent the ENDING names, not the raw directive. The two agreed, because
    // the condition above re-derived the ending from the same directive -- which is
    // the arrangement this replaces. One decision, one source.
    DIRECTIVE: turnEndingStep.outputs.dispatch_to,
    NUMBER: "${{ inputs.number }}",
    TYPE: "${{ inputs.type }}",
    NOTIFY: notifyStep.outputs.notify,
  },
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, dispatchAgentRef, {
    agent: "\${DIRECTIVE}",
    number: "\${NUMBER}",
    type: "\${TYPE}",
    notify: "\${NOTIFY}",
    context: "the agent on \${TYPE} #\${NUMBER} handed off to \${DIRECTIVE}",
    // The hand-off directive IS the ask the next run claims (#285): this run's own
    // result comment carries it, and its id is what the claim names and the ending
    // answers back. The marker the dispatch also posts stays the ordering check's
    // instrument; the claim names the directive.
    ask: postResultCommentStep.outputs.comment_id,
    // This run's id, so a REFUSED hand-off can record the settlement honestly (#194):
    // a closed target or an unconfirmable marker writes
    // `ended=refused answers=<this ask> run=<this run>`, and a call GitHub refuses
    // settles a handover that never completed (`atomaton:handover=wrapped-up`); either
    // way the label is released, instead of leaving the thread's newest word at "a
    // hand-off" with no run coming. See #938.
    "run-id": "${{ github.run_id }}",
  })}
`,
});

/**
 * Arm the wait for the checks a turn ended needing (#937).
 *
 * A reviewer told by `check_merge_readiness` that a required check has not landed
 * reports that and ends, and its turn ends `awaiting-checks`: the merge decision is
 * outstanding and the ball is the machinery's. The same ending follows a readiness read
 * that FAILED (#947): nobody knows whether a check is missing, so there is no verdict
 * to act on, and the validation armed here is what reads the answer again. This is the
 * machinery holding it —
 * one Validate PR for this pull request, whose run is where the waiting happens: it
 * dispatches CI, waits for it, writes the verdict the ruleset reads, and dispatches
 * whoever the verdict calls for. On green that is the same reviewer, called back as a
 * new turn (#282's refusal cannot fire: an `awaiting-checks` turn delivered no verdict
 * to re-deliver). Red and no-conclusion are the paths they already are.
 *
 * One arm per ending, and `arm_checks` is that rule: a step runs once per run, so the
 * arming is a property of the shape rather than of a flag. It is deliberately NOT
 * suppressed by a dispatch that already happened. `check_merge_readiness` starts a
 * validation itself for a required check that has never run (`needsCiDispatch`), and
 * that dispatch names no ask of its own — the verdict's dispatch takes its request from
 * the pull request's thread instead (#1230), which is the reviewer again while the turn
 * is free. Two runs in `atomaton-validate-<number>` cancel each other on that group, so
 * arming over the earlier one costs a cancelled start and is the only way the wait ends
 * with a dispatch that can actually deliver.
 *
 * The ask is this run's result comment (`postResultCommentStep`), the same identity a
 * hand-off uses: the comment the reviewer's own report landed on, and what the run
 * this validation eventually dispatches claims (`#285`). It is a machinery comment, so
 * the person-command take-down (#822) does not apply — nothing of a person's comes
 * down while the node is held.
 */
export const armChecksWaitStep = new TypedOutputsStep({
  name: "Arm the wait for the required checks",
  id: "arm-checks-wait",
  if: `${turnEndingStep.rawOutputs.arm_checks} == 'true'`,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    ATOMATON_OPS_LOG: `${RUN_DIR_EXPR}/atomaton_ops.log`,
    REPO: "${{ github.repository }}",
    NUMBER: "${{ inputs.number }}",
    // The head branch this run already resolved for the pull request it is on. Passing
    // it keeps the dispatch off `dispatch-pr-validation.ts`'s other entrance — the one
    // for a person's command, which resolves the branch itself and, when it cannot,
    // posts a notice addressed to whoever asked. Nobody asked here.
    BRANCH: resolvePrBranchStep.outputs.branch,
    ASK: postResultCommentStep.outputs.comment_id,
  },
  // The ask is the guard, not an assumption (#933 review): the result comment's POST
  // can fail, and an arm without an ask dispatches a validation whose green verdict
  // starts nobody — the answers-request check refuses an ask-less dispatch silently
  // (`dispatch.ts`), `next_agent` is still set so the no-conclusion expiry does not
  // fire, and the node sits held with nothing running. Failing HERE is what hands the
  // node back: the expiry below fires on `outcome == 'failure'`, and a step skipped
  // by an `if` on the same fact never reaches an outcome at all.
  run: `if [ -z "$ASK" ]; then
  echo "::error::the result comment was not posted, so the wait has no ask to carry: handing the node back"
  exit 1
fi
${scriptCommandWithArgs(EXPORTED_MACHINERY, dispatchPrValidationRef, {
  repo: "\${REPO}",
  number: "\${NUMBER}",
  branch: "\${BRANCH}",
  ask: "\${ASK}",
})}
`,
});

/**
 * Hand the node back when the wait could not be armed (#937).
 *
 * `dispatch-pr-validation.ts` exits non-zero when its dispatch failed, and the ending
 * has already written `waiting` and held the guard: no validation is coming, so nothing
 * will ever conclude the wait. Left alone the node wears `atomaton/in-progress` for a
 * run that does not exist, which is the shape this ending was added to remove rather
 * than to create.
 *
 * `expire-checks-wait.ts` is where that hand-back lives, because the validation's own
 * `no-conclusion` path needs the same one (see `atomaton-validate-pr.wac.ts`): the
 * notice naming a person, and the two labels moved together. The ask is this run's own
 * result comment — the comment carrying the `waiting` ending — and it is what the
 * expiry re-reads the thread against before it says the turn is a person's (#961): a
 * wait that went stale behind a newer dispatch or claim stands down instead.
 */
export const expireChecksWaitStep = new TypedOutputsStep({
  name: "Hand the node back: the wait for the required checks could not be armed",
  if: `always() && steps.arm-checks-wait.outcome == 'failure'`,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    REPO: "${{ github.repository }}",
    NUMBER: "${{ inputs.number }}",
    ASK: postResultCommentStep.outputs.comment_id,
  },
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, expireChecksWaitRef, {
    repo: "\${REPO}",
    number: "\${NUMBER}",
    why: "not-armed",
    ask: "\${ASK}",
  })}\n`,
});

export const loopLimitCommentStep = new TypedOutputsStep({
  name: "Comment on loop limit reached",
  // The hand-off the limit refused, and nothing else: this notice exists to withdraw a
  // promise, so it fires on the runs that made one. `chain_over_to` is
  // `refusedByChainLimit`'s answer — non-empty only when the ending was `chain-over`
  // AND it named a next agent.
  if: `${turnEndingStep.rawOutputs.chain_over_to} != ''`,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    NUMBER: "${{ inputs.number }}",
    // Who WOULD have run. The ending carries it for exactly this sentence.
    DIRECTIVE: turnEndingStep.outputs.chain_over_to,
    NOTIFY: notifyStep.outputs.notify,
    RUN_URL: "${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}",
    // The whole sentence, from the step that decided, rather than assembled here.
    // This step knows the refusal and who would have run; why the chain stopped is
    // the count's answer, and a second telling of it here is how the message once
    // came to name a number that was not the limit in force.
    REASON: loopControlStep.outputs.stop_reason,
    // The refusal's identity (#194): the hand-off the limit refused is the ask the
    // successor would have claimed -- this run's own result comment -- and this run
    // is the one withdrawing the promise.
    ASK_COMMENT: postResultCommentStep.outputs.comment_id,
    RUN_ID: "${{ github.run_id }}",
    // Whether work is open under this node (#1118). The limit is decided above the
    // park, so a chain-over with a child running is both: the hand-off is refused AND
    // the node is not a person's to restart. The notice still withdraws the promise
    // (`ended=refused`), and withholds the invitation while this is true.
    HELD: turnEndingStep.outputs.held_by_open_work,
  },
  // The body and the post are `post-loop-limit-notice.ts` now: the tags come from
  // `adapters/github/tags.ts` rather than from `printf`s, and the comment is read back
  // before this step claims it wrote an ending. Inline bash could do neither — and its
  // failure was judged by `gh`'s exit status alone, which is the shape every writer of
  // an ending here stopped using.
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, postLoopLimitNoticeRef, {
    number: "\${NUMBER}",
    directive: "\${DIRECTIVE}",
    reason: "\${REASON}",
    notify: "\${NOTIFY}",
    held: "\${HELD}",
    "ask-comment": "\${ASK_COMMENT}",
    "run-id": "\${RUN_ID}",
    "run-url": "\${RUN_URL}",
  })}\n`,
});
