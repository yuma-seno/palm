/**
 * actor.ts — whether the actor behind an event is a person or the machinery.
 *
 * ## The rule
 *
 * **A person is anything that has not declared itself the machinery.** A missing or
 * unrecognised value reads as a person, because the alternative — reading a person as
 * the machinery — is the failure that hides a runaway chain, and a value nobody could
 * read is not evidence of a machine.
 *
 * ## Where the words are
 *
 * GitHub answers "who did this" in two encodings — `user.type` on a comment, issue or
 * pull request, and `author.is_bot` on `gh issue view --json author` — and both mean
 * the same thing. Which value of either one declares the machinery is therefore a wire
 * detail, answered in one place at the boundary that reads it:
 * `adapters/github/actor.ts`. What arrives here is already the answer.
 *
 * That split is not tidiness. The reading used to be nine copies, and two had drifted:
 * `thread.ts` read `user.type !== "Bot"` (so `Organization` was a person) while the
 * old handoff tally read `user.type === "User"` (so it was not). Two readers of one
 * thread, two answers — an `Organization`'s comment was deleted as a person's by the
 * guard and did not end the tally.
 *
 * The login-suffix form (`login.endsWith("[bot]")`) is deliberately NOT read anywhere:
 * the suffix is part of a name anyone can choose, and `user.type` is what the API
 * decides.
 */

/** Who an actor is: a person, or the machinery acting on somebody's behalf. */
export type ActorKind = "person" | "machinery";

/**
 * The rule above, for a reader that has already worked out whether the wire declared
 * machinery.
 *
 * `undefined` is not "no answer": it reads as a person, in the direction the header
 * explains. `adapters/github/actor.ts` is the only caller that has wire values to
 * translate; everything else passes the answer along.
 */
export function actorFrom(declaresMachinery: boolean | undefined): ActorKind {
  return declaresMachinery ? "machinery" : "person";
}
