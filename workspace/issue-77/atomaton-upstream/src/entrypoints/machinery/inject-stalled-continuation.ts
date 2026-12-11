#!/usr/bin/env bun
/**
 * inject-stalled-continuation.ts — tell a run, in its own session, that it stopped
 * on a sentence having changed nothing, and may take one more turn.
 *
 * Usage: inject-stalled-continuation.ts --session PATH
 *
 * `domain/work/stalled-continuation.ts` decides when this is asked and writes the
 * note; this is the machinery that puts it where the next turn will read it. A user
 * turn in the saved session, the same shape `inject-ending-rejection.ts` uses and for
 * the same reason: atoma continues from the session when no prompt is given, so the
 * run sees the message it wrote and the note after it, then carries on by the
 * documented path.
 *
 * A session that was never written is a normal outcome for a run that failed before
 * its first turn. There is nobody to ask and nothing to append, so this says so and
 * leaves the caller to its ending.
 */
import { parseArgs } from "node:util";
import { stalledContinuationMessage } from "../../domain/work/stalled-continuation.ts";
import { defineScript } from "./lib/script-ref.ts";
import { appendSessionMessage } from "./lib/session-append.ts";

export interface InjectStalledContinuationArgs {
  session: string;
}

export const ref = defineScript<InjectStalledContinuationArgs>(import.meta.url);

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: { session: { type: "string" } },
  });
  const path = values.session;
  if (!path) {
    console.error("usage: inject-stalled-continuation.ts --session PATH");
    process.exit(2);
  }
  appendSessionMessage("inject-stalled-continuation", path, () => ({
    content: stalledContinuationMessage(),
    done: `appended the continuation to ${path}`,
  }));
}

if (import.meta.main) main();
