/**
 * handover-record.ts — the one way a handover that did not complete is put on the thread.
 *
 * Written by the run that died before claiming, from inside, and composed here rather
 * than in that script so that any other writer of the same fact cannot spell it another
 * way: one fact with two reachable writers is exactly the shape that produced two
 * vocabularies for one death before (#791's notice and the watch's notice said the same
 * thing in two different spellings). It is the rule `turn-comment.ts` holds for the
 * turn's own comment, one record along.
 *
 * It is not a turn comment and does not go through `turnCommentBody`: that function
 * requires an ending, and there is no turn to end. What it shares with every comment the
 * machinery posts is the audience decision, which is why `llm-context` is written here
 * rather than left to each caller — the record is for the person reading the issue, and
 * the next model's context must not read a failure it did not cause as a directive.
 */
import { HANDOVER_TAG, LLM_CONTEXT_TAG } from "./tags.ts";
import type { WrappedUpHandover } from "../../domain/work/handover.ts";

/** `record`'s tag (with the audience tag above it) over `body`'s lines. */
export function handoverRecordBody(record: WrappedUpHandover, body: string): string {
  return [LLM_CONTEXT_TAG.write("exclude"), HANDOVER_TAG.write(record), body].join("\n");
}
