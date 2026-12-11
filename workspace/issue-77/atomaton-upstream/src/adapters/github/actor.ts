/**
 * actor.ts — GitHub's two encodings of "who did this", translated into the answer
 * `domain/work/actor.ts` states the rule for.
 *
 * The two encodings are one fact:
 *
 *   - `user.type` on a comment, issue or pull request: `"User"`, `"Bot"`,
 *     `"Organization"`, `"Mannequin"`, ...
 *   - `author.is_bot` on `gh issue view --json author` / `gh pr view --json author`:
 *     a boolean.
 *
 * Only `"Bot"` declares the machinery. Every other word, no word at all, and every
 * boolean but `true` declares a person, which is the rule in the domain module —
 * including the unreadable case, which is the direction that interrupts rather than
 * the one that hides.
 *
 * The word is compared case-insensitively and trimmed, because the REST API
 * capitalises (`"User"`) and a caller that lowercased on the way in must not get a
 * different answer.
 *
 * Both encodings live in this one module for the reason `domain/work/actor.ts` gives:
 * nine copies of the reading existed, and two had already drifted.
 */
import { actorFrom, type ActorKind } from "../../domain/work/actor.ts";

/** Who wrote this, from a `user.type`. */
export function actorOfUserType(type: string | undefined): ActorKind {
  return actorFrom((type ?? "").trim().toLowerCase() === "bot");
}

/** Who wrote this, from an `author.is_bot`. The boolean encoding of the same fact. */
export function actorOfIsBot(isBot: boolean | undefined): ActorKind {
  return actorFrom(isBot);
}
