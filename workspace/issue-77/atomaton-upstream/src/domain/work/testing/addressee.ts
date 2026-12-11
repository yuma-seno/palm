/**
 * `Addressee`s for tests, made the way production makes them.
 *
 * A test that wants a destination has to resolve one against a roster, because that is
 * the only way to obtain one — there is no constructor to call and no cast that
 * compiles (see `domain/work/addressee.ts`). The roster here holds the single name, so
 * `addressed("reviewer")` is the shortest honest spelling of "reviewer resolved".
 */
import { addresseeOf, resolver, type Addressee } from "../addressee.ts";

/** The destination a roster of `name` resolves `name` to. Throws on anything else. */
export function addressed(name: string): Addressee {
  const agent = addresseeOf(resolver(() => [name])(name));
  if (agent === undefined) throw new Error(`'${name}' is not a name this test can address`);
  return agent;
}
