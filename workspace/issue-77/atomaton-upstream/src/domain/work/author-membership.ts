/**
 * author-membership.ts — whether the person behind a comment has write access here.
 *
 * ## The rule, and the one boundary that needs it in code
 *
 * A repository member is `OWNER`, `MEMBER` or `COLLABORATOR`. `CONTRIBUTOR`,
 * `FIRST_TIME_CONTRIBUTOR`, `FIRST_TIMER`, `MANNEQUIN` and `NONE` are outside
 * contributors, and a rope they can pull that starts a run is a rope that spends the
 * repository's model budget and hands an agent instructions from somebody who cannot
 * write to the repository.
 *
 * ## Where this used to live, and why it moved
 *
 * `workflows/actions/github-context.ts` spells the list into a job's `if:` on the two
 * event-driven entry points (`atomaton-entry`, `atomaton-manual-comment`), and its own
 * doc calls that "the whole trust boundary for event-driven entry points ... sufficient
 * because it is the only way an untrusted actor can reach one". The scheduled patrol is
 * a third way in, and it reaches the same dispatch from a comment — so the vocabulary
 * belongs where both layers can read it rather than in the layer that cannot be imported
 * from a script.
 *
 * ## Which direction an unreadable value falls
 *
 * "Not a member". `domain/work/actor.ts` reads an unrecognised `user.type` as a person,
 * because a person mistakenly read as machinery hides a runaway chain. This goes the
 * other way on purpose: a request whose author cannot be established as a member starts
 * nothing, and the cost of that mistake is one turn a person may ask for again — where
 * the cost of the opposite mistake is a run anybody could start.
 */

/** The author associations that imply write access to the repository. */
export const MEMBER_ASSOCIATIONS = ["OWNER", "MEMBER", "COLLABORATOR"] as const;

/**
 * Whether a GitHub `author_association` value is one of them.
 *
 * Absent (a payload that did not carry it), empty and unrecognised are all `false`: see
 * the direction note above. Case and whitespace are normalised, because a REST field is
 * whatever GitHub's JSON says and a GraphQL enum is the same word in another case.
 */
export function isMemberAssociation(value: unknown): boolean {
  if (typeof value !== "string") return false;
  return (MEMBER_ASSOCIATIONS as readonly string[]).includes(value.trim().toUpperCase());
}
