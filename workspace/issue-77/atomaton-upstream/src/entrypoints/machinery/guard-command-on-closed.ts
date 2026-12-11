#!/usr/bin/env bun
/**
 * guard-command-on-closed.ts — a slash command on a closed issue or pull request does
 * not start an agent.
 *
 * Starting work on something somebody has closed is the machinery disagreeing with a
 * decision rather than acting on one, and until now it did that quietly: `/engineer`
 * on a closed issue dispatched a run exactly as it would on an open one.
 *
 * ## Why the comment is left alone
 *
 * `guard-comment-during-run.ts` deletes the comment it catches, because that comment
 * would otherwise race a running agent and end up in its context. Nothing is running
 * here and nothing is racing, so deleting somebody's words would cost something and
 * buy nothing. The command does not run; the comment stays.
 *
 * ## Why `/stop` is exempt
 *
 * An agent can close the issue it is working on and keep going — that is a normal
 * path — so a closed issue can still have a run on it. Refusing `/stop` there would
 * take away the only way to stop that run, which is the one moment the command exists
 * for. The in-progress guard carves out the same exception for the same reason.
 *
 * Usage:
 *   guard-command-on-closed.ts --number N --commenter LOGIN --command /engineer
 * Writes `blocked=true|false` to $GITHUB_OUTPUT.
 */
import { parseArgs } from "node:util";
import { commentOnDetailed } from "../../adapters/github/comments.ts";
import { withLLMContext } from "../../adapters/github/tags.ts";
import { readTargetState } from "../../adapters/github/target-state.ts";
import { commandOnClosedNotice, mayStartWorkOn } from "../../domain/work/closed-target.ts";
import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";

export interface GuardCommandOnClosedArgs {
  number: string | number;
  commenter: string;
  command: string;
}

export const ref = defineScript<GuardCommandOnClosedArgs>(import.meta.url);

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      number: { type: "string" },
      commenter: { type: "string" },
      command: { type: "string" },
    },
  });

  if (!values.number) {
    console.error("usage: guard-command-on-closed.ts --number N --commenter LOGIN --command /agent");
    process.exit(2);
  }

  const repo = process.env.GITHUB_REPOSITORY ?? "";
  const number = Number(values.number);
  const command = (values.command ?? "").trim() || "the command";

  const state = readTargetState(number, repo);
  if (mayStartWorkOn(state)) {
    writeStepOutput({ blocked: false });
    return;
  }

  // Tagged out of the model's context like every other notice addressed to a person.
  // A run may still be going on a closed issue — an agent can close its own — and an
  // untagged copy would be read by that agent as an instruction, when what it says is
  // that somebody else's command was refused.
  const posted = commentOnDetailed(
    repo,
    number,
    withLLMContext("exclude", commandOnClosedNotice(values.commenter ?? "", command, state, number)),
  );
  if (!posted.ok) {
    console.error(`Warning: could not post the refusal on #${number}: ${posted.stderr || posted.stdout}`);
  }

  writeStepOutput({ blocked: true });
  console.error(
    `Refused '${command}' on #${number}: ${!state.known ? `state unreadable (${state.why})` : "not open"}.`,
  );
}

if (import.meta.main) main();
