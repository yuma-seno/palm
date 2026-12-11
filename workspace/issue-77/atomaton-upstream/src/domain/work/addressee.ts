/**
 * addressee.ts — who a turn may be addressed to: a name that passed the roster.
 *
 * A **destination** -- the agent a directive hands the turn to, the agent a tool
 * call asks to review, the agent a merged pull request re-invokes -- used to travel
 * this domain as a bare `string`. Three boundaries then each answered "does this
 * name exist?" for themselves, and each answered it differently: the writers threw
 * a tool error (#820), the readers skipped the name in silence
 * (`extract-directive.ts`, `ending-calls.ts`, `latestRequestOn`), and the routing
 * fallback dropped it without a word. One fact, three failure modes, because the
 * concept had no shape.
 *
 * So the name is resolved ONCE, where it is born -- a line of text, a tool
 * argument, a comment tag -- and what travels afterwards is this type. There is no
 * second check, because there is nothing left to check.
 *
 * ## Why the name is carried under a symbol
 *
 * `Addressee` holds its name behind a symbol this module does not export, and
 * `addresseeName` is the only read. That is what makes an unresolved destination
 * *unrepresentable* rather than merely discouraged:
 *
 *   - `"reviewer" as Addressee` does not compile: a string is not comparable to it.
 *   - `{ name: "reviewer" } as Addressee` does not compile either, which is the
 *     reason the name is not a plain `name` field. A type with a readable `name`
 *     property is assignable FROM a structural twin, so TypeScript would accept the
 *     assertion as a narrowing and let any name through. With the name behind the
 *     brand, such a value has no name at all.
 *
 * A double assertion (`{} as unknown as Addressee`) still compiles, as it does for
 * every type in the language; what it produces is a value `addresseeName` reads as
 * `undefined`, so it addresses nobody. The rule this module holds is the one a type
 * can hold: no raw name, and no look-alike object, becomes a destination through
 * anything but `resolver`.
 *
 * ## Why resolution has four answers and not two
 *
 * `resolved` and `unverified` are the two that carry an `Addressee`, and `addresseeOf`
 * versus `acceptedAddressee` is the line between them: a reader acts only on what the
 * roster held, a writer also on what it could not check. The other two are the facts
 * the boundaries already act on, kept apart so each boundary keeps its own manner
 * without deciding again what "resolved" means:
 *
 *   - `nobody`     no agent was named: the caller chose a person. That is an
 *                  answer rather than a failure -- and it must not be spelled `""`
 *                  flowing on as if it were a name.
 *   - `unknown`    a name was given and the roster has no definition for it. What
 *                  each boundary does with that is its own: a writer refuses, a
 *                  reader skips.
 *   - `unverified` a name, and a roster that could not be read: nothing checked it.
 *                  A writer accepts it and says so (#823: a boundary that cannot see
 *                  the roster must not turn every hand-off away); a reader skips it,
 *                  which is what it did when it could not see the roster either.
 *                  Neither re-checks a name -- neither has one to check.
 *
 * `known` rides on `unknown` so a refusal can name what does exist without a second
 * read of the roster. The words are the adapter's (`agent-definitions.ts`), because
 * they name a directory only it knows.
 */

/**
 * The brand an `Addressee` is made of, and the only place its name is stored.
 *
 * Not exported: a value carrying this key can be written in this module and nowhere
 * else, which is what makes `resolver` the only constructor.
 */
const resolvedAgainstRoster: unique symbol = Symbol("atomaton.addressee");

/** An agent name that a roster answered for. Made by `resolver`, read by `addresseeName`. */
export interface Addressee {
  readonly [resolvedAgainstRoster]: string;
}

/**
 * What asking the roster about a name answered.
 *
 * `resolved` and `unverified` are the two that carry an `Addressee` — resolution built
 * both, and a name that never went through it is spelled by neither.
 */
export type Resolution =
  /** The roster holds this name, so a run can start for it. */
  | { readonly kind: "resolved"; readonly addressee: Addressee }
  /** No agent was named: the caller chose a person. Not a failure. */
  | { readonly kind: "nobody" }
  /** The name has no definition. `known` is the roster, so the refusal can list it. */
  | { readonly kind: "unknown"; readonly name: string; readonly known: readonly string[] }
  /**
   * A name, and no roster to hold it against. Nothing is known about it either way.
   *
   * It carries an `Addressee` because a writer has to be able to act on it — #823's
   * decision that an unreadable roster turns nothing away — and because the only other
   * shapes are a refusal or a "nobody" that is not true.
   */
  | { readonly kind: "unverified"; readonly addressee: Addressee };

/**
 * The roster, as the adapter that owns it answers: every name a run could be started
 * for.
 *
 * `[]` means "none visible" -- the same answer whether the directory is empty or
 * missing -- and it resolves nothing: every name comes back `unverified`, which is the
 * only honest thing to say about a name when there is no list to hold it against.
 */
export type AgentRoster = () => readonly string[];

/** Resolve a name. The only way to obtain an `Addressee`. */
export type AddresseeResolver = (name: string) => Resolution;

/**
 * A resolver over one roster.
 *
 * The roster is read at most once per resolver: a resolver is built where a
 * boundary starts (a script, a tool call) and may answer about many names in one
 * pass -- `latestRequestOn` asks it about every comment on a thread -- and the
 * definitions directory does not change under a run.
 */
export function resolver(roster: AgentRoster): AddresseeResolver {
  let snapshot: readonly string[] | undefined;
  return (name) => {
    const trimmed = name.trim();
    if (trimmed === "") return { kind: "nobody" };
    const known = (snapshot ??= roster());
    if (known.length === 0) return { kind: "unverified", addressee: { [resolvedAgainstRoster]: trimmed } };
    if (!known.includes(trimmed)) return { kind: "unknown", name: trimmed, known };
    return { kind: "resolved", addressee: { [resolvedAgainstRoster]: trimmed } };
  };
}

/** The name a resolved destination carries. The one reader of the brand. */
export function addresseeName(addressee: Addressee): string {
  return addressee[resolvedAgainstRoster];
}

/**
 * The destination a READER acts on: only a name the roster actually held.
 *
 * `unverified` is not one. A reader starts nothing it could not check — the behaviour
 * every reader already had when the definitions directory was unreadable — and saying
 * so here is what keeps `extract-directive.ts` and `ending-calls.ts` from having to
 * spell the rule themselves.
 */
export function addresseeOf(resolution: Resolution): Addressee | undefined {
  return resolution.kind === "resolved" ? resolution.addressee : undefined;
}

/**
 * The destination a WRITER may write or start: resolved, or accepted because the
 * roster could not be read.
 *
 * The two are not the same fact, and only a writer takes the second: it is #823's
 * tolerance, reported by `unresolvedAddresseeRefusal` so the acceptance is never quiet.
 */
export function acceptedAddressee(resolution: Resolution): Addressee | undefined {
  return resolution.kind === "resolved" || resolution.kind === "unverified" ? resolution.addressee : undefined;
}

/**
 * The name a writer puts into text: the destination's own name, or `""` for nobody.
 *
 * `unknown` is a name every writer refuses, so it never reaches here; spelling it as a
 * name would be exactly the unchecked flow this module ends.
 */
export function writtenName(resolution: Resolution): string {
  const agent = acceptedAddressee(resolution);
  return agent === undefined ? "" : addresseeName(agent);
}
