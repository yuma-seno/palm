/**
 * session-append.ts — one `role: "user"` message appended to a run's `session.json`.
 *
 * The skeleton is the same in each of the six `inject_*` scripts: check the file is
 * there, parse it, push one message, write it back indented by two. What differs is
 * the arguments that are missing, whether there is anything to say at all, and the
 * line each prints once it is written.
 *
 * Those stay with the script. A usage error and the "nothing to say" rule are that
 * script's own, and both lines it prints are its own words — a shared one would be a
 * shared thing to keep in sync for no gain, since no two of them read alike.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Session } from "../../../domain/work/session.ts";

/** What a script decided to append, and what it says after appending it. */
export interface SessionAppend {
  /** The `role: "user"` message to append. */
  content: string;
  /** What is printed after `<script>: ` once it is in the file. */
  done: string;
}

/**
 * Append the message `decide` returns to the session at `path`.
 *
 * `decide` is handed the parsed session, so a script whose "nothing to say" depends on
 * what the session holds answers it there. Returning `undefined` appends nothing and
 * prints nothing: a script that stops for its own reason has already said why, in its
 * own words, because only it knows what it looked for.
 */
export function appendSessionMessage(
  script: string,
  path: string,
  decide: (session: Session) => SessionAppend | undefined,
): void {
  if (!existsSync(path)) {
    // A session that was never written is a normal outcome for a run that failed
    // before its first turn; there is no model to tell.
    console.error(`${script}: ${path} does not exist; nothing to do`);
    return;
  }
  const session = JSON.parse(readFileSync(path, "utf8")) as Session;
  const append = decide(session);
  if (append === undefined) return;
  session.messages = [...(session.messages ?? []), { role: "user", content: append.content }];
  const serialized = JSON.stringify(session, null, 2);
  writeFileSync(path, serialized);
  // Read back before this calls itself done. `writeFileSync` returning is not the same
  // claim as the file holding the message: every later step of the run -- and the save
  // at the end of it -- reads the file rather than this call's result, so a step whose
  // message is not there has told the model nothing while the run continues as if it
  // had. Lengths rather than contents: this error reaches a run log, and the session it
  // is about does not belong there.
  const readBack = readFileSync(path, "utf8");
  if (readBack !== serialized) {
    throw new Error(
      `${script}: ${path} does not hold the message just appended (wrote ${serialized.length} bytes, read back ${readBack.length})`,
    );
  }
  console.error(`${script}: ${append.done}`);
}
