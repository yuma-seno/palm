#!/usr/bin/env bun
/**
 * decide-turn-ending.ts — reads the signals a finished run left behind into the one
 * name for how the turn ended, and publishes what each following step needs of it.
 *
 * Four outputs, and each is exactly one step's condition:
 *
 *   should_release   the at-most-one-turn guard comes off this node
 *   dispatch_to      the agent to start now, or empty
 *   chain_over_to    the agent that WOULD have started, but the chain's limit
 *                    stopped it, or empty
 *   arm_checks       the machinery arms a wait for the checks this turn needed, and
 *                    nothing else in the run did
 *
 * They are published rather than derived in the workflow because the workflow is
 * where the previous version of `dispatch_to` lived — `DISPATCH_NEXT_GUARD`, a
 * four-term Actions expression thirty lines below the step that asked the domain
 * the neighbouring question. `docs/work/how-it-works/what-keeps-two-runs-off-one-issue.md`
 * forbids that shape, and it sat beside the paragraph forbidding it. See
 * `domain/work/turn.ts`.
 *
 * ## Why it must not fail
 *
 * This runs under `if: always()`, and `should_release` decides whether a lock comes
 * off. Exiting before writing it would leave the "Remove label" step's condition
 * evaluating against an empty output — false — and the label stuck FOREVER, with no
 * error surfaced anywhere.
 *
 * So a missing, empty or unrecognised `--outcome` is not an error here. It is
 * treated as any other non-success outcome: `succeeded` becomes false, the turn
 * `failed`, and the guard is released. That is also what the inline bash it
 * replaced (`steps.atoma.outcome != 'success'`) did with an empty string. Fail
 * toward releasing the guard, never toward holding it stuck.
 *
 * `--outcome` carries GitHub Actions' own `steps.atoma.outcome` value directly:
 * "success" | "failure" | "cancelled" | "skipped".
 *
 * Usage:
 *   decide-turn-ending.ts --outcome success
 *     [--ended-because runtime] [--loop-limit-reached true]
 *     [--chain-continues true] [--chain-continues-unread false]
 *     [--directive AGENT_NAME] [--reported true]
 *     [--open-under 2] [--open-under-unread false]
 *     [--readiness-blockers checks-pending]
 *     [--readiness-unread true] [--merged true]
 */
import { parseArgs } from "node:util";
import { addresseeName, addresseeOf } from "../../domain/work/addressee.ts";
import {
  armsChecksWait,
  endingOf,
  nextToDispatch,
  refusedByChainLimit,
  shouldReleaseGuard,
  workOpenUnder,
} from "../../domain/work/turn.ts";
import { agentResolver } from "../../adapters/runner/agent-definitions.ts";
import { isTrue } from "./lib/flags.ts";
import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";

export interface DecideTurnEndingArgs {
  outcome: string;
  "ended-because"?: string;
  "loop-limit-reached"?: string;
  /**
   * Whether a run this turn started is still on its way, as `read-chain-continues.ts`
   * read it off the threads (#1105). Absent means "nothing is coming" — the answer for
   * every caller that predates the read, and the direction that hands the node back.
   */
  "chain-continues"?: string;
  /**
   * Whether that read failed rather than answering (#1105), as `read-chain-continues.ts`
   * published it.
   *
   * Its own argument for the reason `--open-under-unread` is: `false` hands the node
   * back to a person, and "nobody could tell" is not that. The ending holds instead, and
   * the node is read again on the grace a stranded ask already gets
   * (`ASK_RUN_GRACE_MINUTES`).
   */
  "chain-continues-unread"?: string;
  directive?: string;
  /**
   * Whether the run left a report, as `read-run-ending.ts` read it off the session.
   *
   * Absent means not reported, and that is the safe direction rather than the
   * convenient one: the ending it produces mentions a person, and being told about a
   * run that did report is a smaller harm than a run that reported nothing being
   * filed as a success — which is the state this argument exists to end.
   */
  reported?: string;
  /**
   * How much work is open under this node, as `read-open-under.ts` read it off the
   * thread (#1118). Absent means nothing known is open — the answer for every caller
   * that predates the park concept, and the direction that cannot leave a guard held.
   */
  "open-under"?: string;
  /**
   * Whether that read failed rather than answering (#1118), as `read-open-under.ts`
   * published it.
   *
   * Its own argument for the reason `--readiness-unread` is: no count and a count of
   * zero are the same number and opposite answers, and a park is the one ending that
   * keeps the label on.
   */
  "open-under-unread"?: string;
  /**
   * The blockers the run's own merge-readiness answer reported, comma-separated, as
   * `summarize-run.ts` read them off the ops log (#937).
   *
   * The kinds, not prose: whether a turn ended waiting for a required check is a
   * comparison of kinds, and `domain/work/turn.ts` owns it.
   */
  "readiness-blockers"?: string;
  /**
   * Whether that readiness read FAILED rather than answering (#947), as
   * `summarize-run.ts` read the ops log's `read: "failed"` entry.
   *
   * Its own argument, not an empty blocker list: an empty list says the merge is ready,
   * and the two facts decide the same ending from opposite premises.
   */
  "readiness-unread"?: string;
  /** Whether the run merged — a judgement delivered, whatever an earlier answer said. */
  merged?: string;
}

export const ref = defineScript<DecideTurnEndingArgs>(import.meta.url);

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      outcome: { type: "string" },
      "ended-because": { type: "string" },
      "loop-limit-reached": { type: "string" },
      "chain-continues": { type: "string" },
      "chain-continues-unread": { type: "string" },
      "open-under": { type: "string" },
      "open-under-unread": { type: "string" },
      "readiness-blockers": { type: "string" },
      "readiness-unread": { type: "string" },
      merged: { type: "string" },
      directive: { type: "string" },
      reported: { type: "string" },
    },
  });
  if (!values.outcome) {
    console.error("decide-turn-ending: --outcome missing/empty -- treating as a failed turn (releases the guard)");
  }

  // `--directive` is the name `extract-directive.ts` resolved and wrote to a step
  // output: a process boundary cannot carry an `Addressee`, so the value is born again
  // here, against the same roster. This is not the reader re-checking what a writer
  // checked -- it is the one place this process turns a name into a destination, and
  // it cannot drop a hand-off: the step that produced the name only emits one that
  // resolved against the same definitions directory.
  const directive = addresseeOf(agentResolver()(values.directive ?? ""));

  // The count `read-open-under.ts` published, or nothing when it could not read the
  // links — which travels as `openUnderUnread` beside it, never as a zero. An absent
  // argument is a caller that predates the park, and both absences fall out as
  // "nothing known open": the direction that cannot leave a guard held forever.
  const parsedOpenUnder = Number.parseInt(values["open-under"] ?? "", 10);
  const openUnder = Number.isFinite(parsedOpenUnder) ? parsedOpenUnder : undefined;
  const openUnderUnread = isTrue(values["open-under-unread"]);

  const ending = endingOf({
    succeeded: values.outcome === "success",
    endedBecause: values["ended-because"] ?? "",
    loopLimitReached: isTrue(values["loop-limit-reached"]),
    chainContinues: isTrue(values["chain-continues"]),
    chainContinuesUnread: isTrue(values["chain-continues-unread"]),
    openUnder,
    openUnderUnread,
    directive,
    reported: isTrue(values.reported),
    readinessBlockers: (values["readiness-blockers"] ?? "").split(",").map((kind) => kind.trim()).filter(Boolean),
    readinessUnread: isTrue(values["readiness-unread"]),
    merged: isTrue(values.merged),
  });

  const dispatched = nextToDispatch(ending);
  const refused = refusedByChainLimit(ending);
  const published = {
    ended: ending.ended,
    should_release: String(shouldReleaseGuard(ending)),
    dispatch_to: dispatched === undefined ? "" : addresseeName(dispatched.agent),
    chain_over_to: refused === undefined ? "" : addresseeName(refused.agent),
    arm_checks: String(armsChecksWait(ending)),
    // Read from the signals rather than from the ending's word, because the chain limit
    // is decided ABOVE the park (#1118): the word says the hand-off was refused, and
    // this says the node is not a person's to take because a child is still working
    // under it. The limit's notice reads it before it invites anybody to resume.
    held_by_open_work: String(workOpenUnder({ openUnder, openUnderUnread })),
  };

  writeStepOutput(published);
  console.error(
    `decide-turn-ending: outcome=${values.outcome ?? "(missing)"} -> ` +
      Object.entries(published).map(([key, value]) => `${key}=${value || "(none)"}`).join(" "),
  );
}

if (import.meta.main) main();
