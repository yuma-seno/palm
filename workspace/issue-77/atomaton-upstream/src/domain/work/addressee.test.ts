import { describe, expect, test } from "bun:test";
import {
  acceptedAddressee,
  addresseeName,
  addresseeOf,
  resolver,
  type Addressee,
} from "./addressee.ts";

/**
 * The two lines below are the rule this module exists for, and they are checked by
 * `bun run typecheck` rather than by an assertion: `@ts-expect-error` fails as
 * "unused" the moment the type starts accepting either one. A type that only the
 * reviewer's eye protects is the convention this replaced.
 */
// @ts-expect-error — a raw name is not a destination.
const fromString: Addressee = "reviewer";
// @ts-expect-error — nor is an object shaped like one: the name lives behind the brand.
const fromShape: Addressee = { name: "reviewer" };

const roster = (...names: string[]) => resolver(() => names);

describe("resolving a name against the roster", () => {
  test("a name the roster holds becomes a destination", () => {
    const resolution = roster("reviewer", "engineer")("reviewer");
    expect(resolution.kind).toBe("resolved");
    expect(addresseeOf(resolution)).toBeDefined();
    expect(addresseeName(addresseeOf(resolution)!)).toBe("reviewer");
  });

  test("a name the roster does not hold is unknown, and the roster rides along", () => {
    expect(roster("reviewer")("ghost")).toEqual({ kind: "unknown", name: "ghost", known: ["reviewer"] });
  });

  test("no name is nobody, not an unknown name", () => {
    // The distinction the boundaries act on: an absent `reviewer` is a valid answer,
    // and `""` travelling on as if it were a name is the bug this names apart.
    expect(roster("reviewer")("")).toEqual({ kind: "nobody" });
    expect(roster("reviewer")("   ")).toEqual({ kind: "nobody" });
  });

  test("an unreadable roster leaves the name unverified, which is not an unknown name", () => {
    // #823: a boundary that cannot see the roster must not turn every hand-off away,
    // which it cannot decide from `unknown`. The destination comes back anyway, and
    // `addresseeOf` refuses it to a reader while `acceptedAddressee` gives it to a
    // writer -- the fact that nobody could check stays separate from the name.
    const resolution = roster()("reviewer");
    expect(resolution.kind).toBe("unverified");
    expect(addresseeOf(resolution)).toBeUndefined();
    expect(addresseeName(acceptedAddressee(resolution)!)).toBe("reviewer");
  });

  test("the name is trimmed the way a writer's argument is", () => {
    expect(addresseeName(addresseeOf(roster("reviewer")(" reviewer "))!)).toBe("reviewer");
  });

  test("the roster is read once per resolver", () => {
    let reads = 0;
    const resolve = resolver(() => {
      reads += 1;
      return ["reviewer"];
    });
    resolve("reviewer");
    resolve("ghost");
    resolve("engineer");
    expect(reads).toBe(1);
  });

  test("a value smuggled past the type addresses nobody", () => {
    // `as unknown as` is not preventable in any type system. What it produces carries
    // no name, so it cannot start a run: the escape hatch leads nowhere rather than
    // somewhere unchecked.
    expect(addresseeName("reviewer" as unknown as Addressee)).toBeUndefined();
    expect(addresseeName(fromString)).toBeUndefined();
    expect(addresseeName(fromShape)).toBeUndefined();
  });
});
