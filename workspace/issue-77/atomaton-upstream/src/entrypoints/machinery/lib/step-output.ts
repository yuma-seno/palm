/**
 * step-output.ts — the one place a machinery script writes `$GITHUB_OUTPUT`.
 *
 * A script's answer reaches the next workflow step through `$GITHUB_OUTPUT`, and every
 * script here was reading the variable and calling `appendFileSync` itself. The copies
 * had already begun to differ: two planning scripts also wrote the line to stdout so a
 * person could run them outside a workflow, and the rest wrote nothing when the
 * variable was unset.
 *
 * So what differs between the callers is an argument, and the writing is here. The
 * pre-check a script may do before any of this — refusing to start when there is
 * nowhere to write the answer — stays in that script, because the message and the exit
 * code are its own; `stepOutputPath` is the one call it needs for it.
 *
 * The bytes are the contract with the workflow: one `name=value` line per output, in
 * the order given.
 */
import { appendFileSync } from "node:fs";

/** A value `name=value` carries as it stands. */
export type StepOutputValue = string | number | boolean;

/**
 * A value that has to travel in the heredoc form: `name<<DELIM`, the value, `DELIM`.
 *
 * For an answer that can contain any string at all — `summarize-run`'s report — so the
 * delimiter is drawn fresh rather than fixed, and a report carrying a
 * delimiter-looking line cannot close the block early.
 */
export interface MultilineOutput {
  readonly multiline: string;
}

export interface StepOutputOptions {
  /**
   * Write the lines to stdout when `$GITHUB_OUTPUT` is unset, rather than dropping
   * them.
   *
   * For a planning script, which a person runs by hand as well as from a workflow: the
   * value is then the answer to the question they asked, and printing it is the only
   * way they see it.
   */
  readonly stdout?: boolean;
}

/** The file `$GITHUB_OUTPUT` names, or undefined outside a workflow. */
export function stepOutputPath(): string | undefined {
  return process.env.GITHUB_OUTPUT;
}

/**
 * Append the outputs, in the order given, as this step's outputs.
 *
 * Nothing is written when `$GITHUB_OUTPUT` is unset unless `stdout` says so: a script
 * run outside a workflow has no step to hand anything to.
 */
export function writeStepOutput(
  outputs: Readonly<Record<string, StepOutputValue | MultilineOutput>>,
  options: StepOutputOptions = {},
): void {
  let text = "";
  for (const [name, value] of Object.entries(outputs)) {
    text += typeof value === "object" ? block(name, value.multiline) : `${name}=${value}\n`;
  }
  const path = stepOutputPath();
  if (path) appendFileSync(path, text);
  else if (options.stdout) process.stdout.write(text);
}

/** `name<<DELIM`, the value, `DELIM` — the form GitHub reads back whole. */
function block(name: string, value: string): string {
  const delimiter = Array.from(crypto.getRandomValues(new Uint8Array(15)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  // A value already ending in a newline would otherwise put a blank line before the
  // delimiter; GitHub strips the newline it is given and keeps the rest.
  const body = value === "" || value.endsWith("\n") ? value : `${value}\n`;
  return `${name}<<${delimiter}\n${body}${delimiter}\n`;
}
