#!/usr/bin/env bun
/**
 * manage-turn-labels.ts — move a node's turn labels to the phase the run reached.
 *
 * Two labels say whose ball the node's turn is, and they are complements:
 *
 *   - `running` — a run took the turn: `atomaton/in-progress` on,
 *     `atomaton/waiting-for-person` off.
 *   - `with-person` — the turn came back to a person: `in-progress` off,
 *     `waiting-for-person` on.
 *   - `closed` — the node closed (#352): both come off, neither goes on. The state
 *     read the other two phases make gates this one too: a node the read says is
 *     open gets no write at all — the runner's end-of-run strip fires on every
 *     ending, open nodes included, and must not strip the labels a live turn is
 *     wearing — while a node the read says is closed (or one the read could not
 *     answer) is stripped of what it wears.
 *
 * One script, because the labels are moved at the same moments by the same
 * callers (the runner's start and release steps, a refused hand-off, a stop that
 * ends a park, the strips that follow a close) and a caller that moved one without
 * the other would leave a node wearing both or neither. The names come from
 * `chain.labels` in config.yaml, with defaults in `adapters/runner/config.ts`; see
 * `lib/turn-labels.ts` for the rule.
 *
 * The move is verified, not attempted (#1125): `lib/turn-labels.ts` fails the step when
 * an edit GitHub refuses, when the read-back does not show the phase's labels, and when
 * the node cannot be read back at all. The previous `2>/dev/null || true` shape made a
 * node wearing the wrong labels a green run.
 *
 * ## The judgment before the release move (#998)
 *
 * `with-person` is a person-ward handover, so the move passes the shared handover
 * judgment (`domain/work/handback.ts`) before it writes — the same wiring every
 * person-ward writer took (#1000, #1001, #1016). The gate is the anchor: a caller
 * that names no `--ask` asks for nothing (the claimless shapes — a strip, a run
 * that never claimed — are not handovers this script can check), so the judgment
 * runs only when the phase is `with-person` and an ask is named. A stand-down
 * moves no labels and logs the why: the newer flow that took the turn left the
 * state it wants, and that state is what stays.
 *
 * What is NOT read, and why the caller's shape makes it so:
 *
 *   - The node's state. `applyTurnLabels` reads it for the #352 bend anyway, and a
 *     closed node is exactly the state that bend serves: the release that lands on
 *     a closed node has its labels taken off, which standing down would only
 *     prevent — the in-progress guard would stay on work nobody will touch. So
 *     `nodeClosed` is passed `false` and closure stays this phase's own cleanup,
 *     the same shape the refusal's label move took (`dispatch-agent.ts`).
 *   - The head's checks. Nothing machinery-side stands behind them for a release
 *     ending (`checksScope: "none"`): a verdict flow's own word on the thread — the
 *     dispatch its verdict makes, the claim that took the ask — is a newer thread
 *     event the judgment already reads, and the `with-person` hand-off validation
 *     below runs precisely on a head whose checks have NOT concluded (#632). A
 *     concluded check beside this move is the ordinary hand-back of a PR whose
 *     mirror is green, not a race.
 *
 * Usage:
 *   manage-turn-labels.ts --phase running|with-person|closed --number N [--repo OWNER/REPO]
 *     [--ask ID] [--run-id ID] [--ending-comment-id ID]
 */
import { parseArgs } from "node:util";
import { applyTurnLabels } from "./lib/turn-labels.ts";
import { threadStandingOn } from "./lib/thread-standing.ts";
import { handbackStands } from "../../domain/work/handback.ts";
import { defineScript } from "./lib/script-ref.ts";

export interface ManageTurnLabelsArgs {
  phase: "running" | "with-person" | "closed";
  number: string | number;
  repo?: string;
  /**
   * The ask this run claimed (#285), the value the claim step published. The
   * judgment's anchor: the turn's identity, without which nothing this run holds
   * can be checked against the thread. Absent or zero, the judgment is not asked.
   */
  ask?: string;
  /** The run id beside the ask, the other half of the claim's identity. */
  "run-id"?: string;
  /**
   * The ending comment THIS run's writer wrote moments ago, when it wrote one: the
   * result step's on the ordinary endings, the cancellation report's on a cancelled
   * run. Present, it is the thread word this move rides behind; absent, the claim
   * is — a claim is not a turn event, but the ask it claims is the word after which
   * nothing may have moved the turn.
   */
  "ending-comment-id"?: string;
}

export const ref = defineScript<ManageTurnLabelsArgs>(import.meta.url);

const PHASES = ["running", "with-person", "closed"] as const;

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      phase: { type: "string" },
      number: { type: "string" },
      repo: { type: "string" },
      ask: { type: "string" },
      "run-id": { type: "string" },
      "ending-comment-id": { type: "string" },
    },
  });

  if (!PHASES.includes(values.phase as (typeof PHASES)[number])) {
    console.error(`usage: manage-turn-labels.ts --phase ${PHASES.join("|")} --number N [--repo OWNER/REPO]`);
    process.exit(2);
  }
  if (!values.number) {
    console.error(`usage: manage-turn-labels.ts --phase ${PHASES.join("|")} --number N [--repo OWNER/REPO]`);
    process.exit(2);
  }

  // The judgment before the release move (#998), in the shape the refusal's label
  // move wired: the thread is read at the judgment through the canonical read, a
  // stand-down moves nothing and says why, and the gate is the anchor — a caller that
  // names no ask is not handing the turn over, and the phase moves as it always did.
  const askId = Number(values.ask ?? 0) || 0;
  if (values.phase === "with-person" && askId > 0) {
    const repo = values.repo ?? process.env.GITHUB_REPOSITORY ?? "";
    const runId = Number(values["run-id"] ?? 0) || 0;
    const endingId = Number(values["ending-comment-id"] ?? 0) || 0;
    const verdict = handbackStands({
      // Neither extra read is this handover's question: nothing machinery-side stands
      // behind the head's checks for a release ending (#632's hand-off validation is
      // what runs when they have not concluded), and the closed case is the #352 bend
      // below, which takes the labels off a closed node — the cleanup a closed node
      // needs, not a handover stood down.
      standing: threadStandingOn({ repo, number: values.number, nodeClosed: false }),
      checksScope: "none",
      anchor: { newest: endingId > 0 ? endingId : askId, ask: askId, ...(runId > 0 ? { run: runId } : {}) },
    });
    if (!verdict.stands) {
      console.error(`the label move on #${values.number} stands down: ${verdict.why}`);
      console.error("something newer holds the turn, and the state it left stays");
      return;
    }
  }

  applyTurnLabels(values.phase as (typeof PHASES)[number], values.repo ?? "", String(values.number));
}

if (import.meta.main) main();
