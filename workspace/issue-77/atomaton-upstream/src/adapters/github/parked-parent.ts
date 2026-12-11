/**
 * parked-parent.ts — read whether a node's parent is parked on the work under it.
 *
 * The three questions are asked cheapest-first and each answers `undefined` on failure,
 * because the sentence they feed is an ADDITION to a death notice: a notice with no
 * parent context still says what a person has to act on, and one that guessed about an
 * unreadable parent would speak for a thread nobody looked at.
 *
 *   - `parentIssueOf` — GitHub's own sub-issue link, the one reader of that edge.
 *   - `readTargetState` — the parent's closure (`target-state.ts`).
 *   - `parkedOn` — the parent's newest turn event (`thread.ts`).
 */
import type { ParentWait } from "../../domain/work/parked-parent.ts";
import { parentIssueOf } from "./parent-issue.ts";
import { readTargetState } from "./target-state.ts";
import { parkedOn } from "./thread.ts";

function log(message: string): void {
  console.error(`[atomaton-parked-parent] ${message}`);
}

/**
 * What the parent of `node` is waiting on, or `undefined` when there is nothing to say.
 *
 * A root issue, a parent that closed, a parent whose newest event is not a park, and a
 * read of any of the three that failed all answer `undefined` — the same silence the
 * sentence keeps for each; see `domain/work/parked-parent.ts`.
 */
export function parkedParentOf(repo: string, node: number): ParentWait | undefined {
  const found = parentIssueOf(repo, node);
  if (!found.known) return undefined;
  if (found.parent <= 0) return undefined;
  return parkedParentAt(repo, found.parent);
}

/** The same answer for a parent the caller has already read — the second half of the walk. */
function parkedParentAt(repo: string, parent: number): ParentWait | undefined {
  const state = readTargetState(parent, repo);
  if (!state.known) {
    log(`WARN could not read #${parent}'s state (${state.why}); no parent context is added`);
    return undefined;
  }
  if (state.state !== "open") return { parent, open: false, parked: false };
  try {
    return { parent, open: true, parked: parkedOn(repo, parent) };
  } catch (error) {
    log(`WARN could not read #${parent}'s thread (${(error as Error).message}); no parent context is added`);
    return undefined;
  }
}
