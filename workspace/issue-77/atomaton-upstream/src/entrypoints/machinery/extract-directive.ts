#!/usr/bin/env bun
/**
 * extract-directive.ts — Extract the next-agent directive from the first
 * command-like line of the agent's final text output.
 *
 * Accepts a standalone "/engineer" line and the common
 * markdown-mangled form "/`engineer`". A candidate is only accepted if it
 * RESOLVES against the roster in --def-dir -- this guards against false positives
 * like a model writing "/agent reviewer" (matching "agent", not a real agent name)
 * instead of the expected "/reviewer", which would otherwise dispatch a
 * doomed-to-fail run for a non-existent agent definition.
 *
 * The name leaves this script as the resolved one, and that is not a re-check: the
 * line is TEXT becoming a value, so this is where `domain/work/addressee.ts` resolves
 * it. Downstream steps read the name back as a serial step output and resolve it
 * again at the point it becomes an `Addressee` — a process boundary cannot carry the
 * type, and a textual output that could claim "already resolved" would be the
 * unchecked string this replaced.
 *
 * That tolerance stays even though the prompt now states the line must be bare.
 * It was considered for removal on the theory that a strict reader would force
 * the prompt to be obeyed, but the two failures fix nothing in common: a
 * backtick makes a real handoff disappear, while the failure worth preventing
 * was a directive written alongside a conclusion that needed none. Only
 * the exclusivity of the outcome prevents that one, and it is stated where the
 * agent decides. Strictness here would cost handoffs and buy nothing.
 *
 * Usage: extract-directive.ts --output-file atomaton_output.txt --def-dir DIR
 * Writes `directive=<name-or-empty>` to $GITHUB_OUTPUT.
 */
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { AGENT_NAME_PATTERN } from "../../domain/work/agent-name.ts";
import { lineForms } from "../../domain/work/comment-command.ts";
import { addresseeName, addresseeOf } from "../../domain/work/addressee.ts";
import { agentResolver } from "../../adapters/runner/agent-definitions.ts";
import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";

export interface ExtractDirectiveArgs {
  "output-file": string;
  "def-dir": string;
}

export const ref = defineScript<ExtractDirectiveArgs>(import.meta.url);

const COMMAND_RE = new RegExp(`^\\/(${AGENT_NAME_PATTERN})$`);

export function extractDirective(output: string, defDir: string): string {
  const resolve = agentResolver(defDir);
  for (const rawLine of output.split("\n")) {
    for (const candidate of lineForms(rawLine)) {
      const match = COMMAND_RE.exec(candidate);
      if (!match) continue;
      const agent = addresseeOf(resolve(match[1]!));
      if (agent) return addresseeName(agent);
    }
  }
  return "";
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      "output-file": { type: "string" },
      "def-dir": { type: "string" },
    },
  });
  if (!values["output-file"] || !values["def-dir"]) {
    console.error("usage: extract-directive.ts --output-file FILE --def-dir DIR");
    process.exit(2);
  }

  const output = existsSync(values["output-file"]) ? readFileSync(values["output-file"], "utf8") : "";
  const directive = extractDirective(output, values["def-dir"]);

  writeStepOutput({ directive });
}

if (import.meta.main) main();
