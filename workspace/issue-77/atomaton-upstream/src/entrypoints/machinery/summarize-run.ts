#!/usr/bin/env bun
/**
 * summarize-run.ts — write the step outputs the post steps consume, from the
 * run's own artifacts.
 *
 * What is left of the ops log here is its own record of what the run did: whether
 * it merged (one grep, and the op name is a stable documented JSON field), what its
 * last merge-readiness answer said, and whether it changed anything. A refactor once
 * changed a log message's wording and a grep silently stopped matching, which is why
 * the matching lives in code rather than inline bash.
 *
 * What this file no longer reads is any of it as a fact about the NODE (#1118,
 * #1105). Whether work is open under this node, and whether a run this turn started
 * is still on its way, are facts about the thread: `read-open-under.ts` reads the
 * first and `read-chain-continues.ts` the second. A run that dispatched somewhere
 * mid-work and then handed off logged both, and the log won.
 *
 * The merge-readiness answer is read as JSON rather than grepped, because it is a
 * list of blocker kinds and the question is what the LAST answer said (#937) — and
 * because a read that failed is an entry of the same op with a different shape, which
 * a grep would file as an answer with no blockers (#947). See `lastReadiness`.
 *
 * `result` keeps the random-delimiter form — a run's report can contain any
 * string, including one that looks like a delimiter — and `directive` is empty
 * by contract when the closing message's calls were refused: nothing it named
 * is started, and the result comment says so.
 *
 * ## It runs for a run that died, too
 *
 * The step that calls this used to run it only when atoma exited with 0 or 2, so a hard
 * failure wrote none of these outputs and `changed` fell back to "no" — the result
 * comment then said `atomaton:changed=no` about a run that had pushed a commit and
 * opened a pull request before it died. The facts below are read from the run's own
 * log and output file, which exist either way, and the one that does not survive a
 * crash is the `directive`: a run that died reached no closing judgement, so the
 * message it left is a fragment (`post-result-comment.ts` says so in the comment it
 * posts) and a name found in a fragment is not a hand-off. `--exit-code` is what tells
 * the two shapes apart.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { AGENT_DEFINITIONS_DIR } from "../../domain/machinery/machinery-layout.ts";
import { machineryPath } from "../../adapters/runner/machinery.ts";
import { changedSoFar } from "./lib/agent-env.ts";
import { defineScript } from "./lib/script-ref.ts";
import { stepOutputPath, writeStepOutput } from "./lib/step-output.ts";

export interface SummarizeRunArgs {
  "run-dir": string;
  "ending-invalid": string;
  /**
   * atoma's own exit status, so this can tell a run that reached its ending from one
   * that died. Absent reads as a run that reached its ending: the caller that could not
   * say is not a caller that saw a failure.
   */
  "exit-code"?: string;
}

export const ref = defineScript<SummarizeRunArgs>(import.meta.url);

/**
 * The newest merge-readiness entry in the log, or nothing when the run never asked.
 *
 * Read as JSON lines rather than by substring, unlike the merge grep below it:
 * the blockers are a list, and a grep for a quoted literal would answer "does this
 * kind appear anywhere" — the question is what the LAST answer said, because a run
 * may ask more than once and only the last one describes the state it ended in.
 *
 * Two answers, because a read that failed is not "no blockers" (#947): `read: "failed"`
 * is what `check_merge_readiness` writes before it raises, and it says nobody could
 * tell — an empty blocker list would say the merge is ready, which is the opposite.
 * Both travel, and the ending is what decides between them.
 *
 * A line that does not parse is skipped rather than fatal: this log is appended to by
 * a process that may have been killed mid-write, and one torn line must not cost the
 * run its ending. That leaves one small window, and it is the torn line that WAS the
 * failure: skipped, the previous complete answer stands. It is the honest reading —
 * the entry was never written whole, so the log's last whole word is what it says.
 */
function lastReadiness(opsContent: string): { blockers: readonly string[]; failed: boolean } | undefined {
  let found: { blockers: readonly string[]; failed: boolean } | undefined;
  for (const line of opsContent.split("\n")) {
    if (!line.includes('"op":"merge-readiness"')) continue;
    try {
      const entry = JSON.parse(line) as { blockers?: unknown; read?: unknown };
      found = {
        failed: entry.read === "failed",
        blockers: Array.isArray(entry.blockers) ? entry.blockers.filter((b): b is string => typeof b === "string") : [],
      };
    } catch {
      console.error(`summarize-run: ignoring an unreadable merge-readiness line: ${line.slice(0, 200)}`);
    }
  }
  return found;
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      "run-dir": { type: "string" },
      "ending-invalid": { type: "string" },
      "exit-code": { type: "string" },
    },
  });
  const runDir = values["run-dir"];
  if (!runDir) {
    console.error("summarize-run: --run-dir is required");
    process.exit(2);
  }
  if (!stepOutputPath()) {
    console.error("summarize-run: GITHUB_OUTPUT is not set; there is nowhere to write the run's outputs");
    process.exit(2);
  }

  const endingInvalid = values["ending-invalid"] === "true";

  const outputFile = join(runDir, "atomaton_output.txt");
  const result = existsSync(outputFile) ? readFileSync(outputFile, "utf8") : "";
  // Store multiline result as a step output under a delimiter the agent's own output
  // cannot close; `writeStepOutput` draws it fresh each run.
  writeStepOutput({ result: { multiline: result } });

  // Neither exit status atoma handles itself: the run died mid-work, so nothing it
  // left is a closing judgement — see "It runs for a run that died, too".
  const exitCode = values["exit-code"] ?? "";
  const crashed = exitCode !== "" && exitCode !== "0" && exitCode !== "2";

  if (endingInvalid || crashed) {
    if (crashed) {
      console.error(`summarize-run: the run died (exit ${exitCode}); its text is a fragment, so no directive is read from it`);
    }
    writeStepOutput({ directive: "" });
  } else {
    const directive = spawnSync("bun", [
      "run",
      join(import.meta.dir, "extract-directive.ts"),
      "--output-file", outputFile,
      "--def-dir", machineryPath(AGENT_DEFINITIONS_DIR),
    ], { encoding: "utf8", stdio: ["ignore", "inherit", "inherit"] });
    if (directive.status !== 0) {
      console.error(`summarize-run: extract-directive exited ${directive.status}`);
      process.exit(1);
    }
  }
  writeStepOutput({ ending_invalid: endingInvalid });

  const opsLog = join(runDir, "atomaton_ops.log");
  const opsContent = existsSync(opsLog) ? readFileSync(opsLog, "utf8") : "";

  // What the run's last `check_merge_readiness` answer was waiting for (#937).
  //
  // A merge decision is the one fact about a turn that is not on the thread: the
  // reviewer asks, is told a required check has not landed, and reports that and
  // stops. What the answer SAID is what decides whether the turn ended waiting for a
  // check or gave the node back, so the tool records its verdict as a structured op
  // and this reads the last one — the state at the moment the turn ended, not an
  // earlier ask the turn has since acted on.
  const readiness = lastReadiness(opsContent);
  writeStepOutput({ readiness_blockers: readiness?.blockers.join(",") ?? "" });
  // Whether that last ask was a read that failed rather than an answer (#947). Its own
  // output, beside the blockers rather than folded into them: an empty blocker list
  // says the merge is ready, and nobody could tell is not that. The ending waits for a
  // validation to read it again, so this turn does not fall out as `finished`.
  writeStepOutput({ readiness_unread: readiness?.failed === true });
  // Whether the turn merged. A merge is a delivered judgement, and it wins over an
  // earlier answer that said a check had not landed yet.
  writeStepOutput({ merged: opsContent.includes('"op":"merge_pr"') });

  // Whether this run changed anything: the most direct signal of a chain that is
  // not getting anywhere. The earlier read, before any second turn, was for the
  // stalled check; this is the final answer, and the second turn appended to the
  // same log.
  writeStepOutput({ changed: changedSoFar(opsLog) });
}

if (import.meta.main) main();
