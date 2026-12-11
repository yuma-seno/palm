/**
 * agent-definitions.test.ts — the roster a name has to be on, and what it answers when
 * there is no roster to read.
 *
 * The boundaries no longer ask this adapter a yes/no question: it hands them a
 * `Resolution` (`domain/work/addressee.ts`), and the two things every caller depends on
 * are tested here — a name the roster holds resolves, and a directory that cannot be
 * read is an EMPTY roster rather than an error or a made-up name. That emptiness is what
 * lets a writer accept a name unchecked instead of refusing every hand-off, and it is
 * the one case where the resolution carries an `Addressee` nothing verified.
 *
 * The roster is the deployed one, resolved through `ATOMATON_MACHINERY_ROOT`, so these
 * tests point that variable at a directory they made instead of taking it apart.
 */
import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addresseeName, addresseeOf, acceptedAddressee } from "../../domain/work/addressee.ts";
import { agentResolver, definedAgents, unresolvedAddresseeRefusal } from "./agent-definitions.ts";

/** A machinery root holding `files` as `.github/atomaton/agent-definitions/<file>`. */
function machineryRootOf(files: string[]): string {
  const root = mkdtempSync(join(tmpdir(), "atomaton-defroot-"));
  const dir = join(root, ".github/atomaton/agent-definitions");
  mkdirSync(dir, { recursive: true });
  for (const file of files) writeFileSync(join(dir, file), "---\nname: x\n---\n");
  return root;
}

function defDirOf(files: string[]): string {
  return join(machineryRootOf(files), ".github/atomaton/agent-definitions");
}

/** Run `body` with `ATOMATON_MACHINERY_ROOT` pointing at `root`, restoring it after. */
function withMachineryRoot<T>(root: string, body: () => T): T {
  const previous = process.env.ATOMATON_MACHINERY_ROOT;
  process.env.ATOMATON_MACHINERY_ROOT = root;
  try {
    return body();
  } finally {
    if (previous === undefined) delete process.env.ATOMATON_MACHINERY_ROOT;
    else process.env.ATOMATON_MACHINERY_ROOT = previous;
  }
}

describe("agentResolver", () => {
  test("resolves a name the roster holds", () => {
    const resolution = agentResolver(defDirOf(["reviewer.md"]))("reviewer");
    expect(resolution.kind).toBe("resolved");
    expect(addresseeName(addresseeOf(resolution)!)).toBe("reviewer");
  });

  test("does not resolve a name the roster does not hold, and says what it does hold", () => {
    expect(agentResolver(defDirOf(["reviewer.md"]))("engineer")).toEqual({
      kind: "unknown",
      name: "engineer",
      known: ["reviewer"],
    });
  });

  test("the empty name is nobody, not an unknown name", () => {
    expect(agentResolver(defDirOf(["reviewer.md"]))("")).toEqual({ kind: "nobody" });
  });

  /**
   * An unset `ATOMATON_MACHINERY_ROOT` in a process outside the machinery tree is the
   * case this exists for: nothing can be judged, which is not the same as nothing being
   * allowed. The name comes back `unverified` — a destination a WRITER may act on and a
   * reader may not.
   */
  test("an unreadable roster leaves the name unverified, and only a writer acts on it", () => {
    const root = machineryRootOf([]);
    rmSync(join(root, ".github"), { recursive: true, force: true });
    const resolution = withMachineryRoot(root, () => agentResolver()("yuma-seno"));
    expect(resolution.kind).toBe("unverified");
    expect(addresseeOf(resolution)).toBeUndefined();
    expect(addresseeName(acceptedAddressee(resolution)!)).toBe("yuma-seno");
  });
});

describe("definedAgents", () => {
  test("lists every definition by its bare name, sorted", () => {
    expect(definedAgents(defDirOf(["reviewer.md", "engineer.md", "atomaton.md"]))).toEqual([
      "atomaton",
      "engineer",
      "reviewer",
    ]);
  });

  test("leaves out what is not a definition", () => {
    expect(definedAgents(defDirOf(["reviewer.md", "notes.txt", "README"]))).toEqual(["reviewer"]);
  });

  test("answers an empty list for a directory that is not there", () => {
    expect(definedAgents(join(tmpdir(), "atomaton-defdir-does-not-exist"))).toEqual([]);
  });
});

/**
 * What a WRITER answers: the refusal sentence, or nothing when the name may be written.
 *
 * The asymmetry is the one this file pins: a name the roster does not hold is refused,
 * and a roster that cannot be read is not — it is reported and let through, so an
 * environment that cannot see its definitions does not refuse every hand-off (#823).
 */
describe("unresolvedAddresseeRefusal", () => {
  test("names the roster a refused name is not on", () => {
    const root = machineryRootOf(["reviewer.md", "engineer.md"]);
    const resolution = withMachineryRoot(root, () => agentResolver()("yuma-seno"));
    const refusal = unresolvedAddresseeRefusal(resolution)!;
    // The name as it arrived, and the names that would have worked: the caller's next
    // turn is the only thing that can fix it, and this message is all it gets.
    expect(refusal).toContain("`yuma-seno`");
    expect(refusal).toContain("Agents that do have a definition: engineer, reviewer.");
  });

  test("refuses nothing about a name that resolved", () => {
    const root = machineryRootOf(["reviewer.md", "engineer.md"]);
    expect(withMachineryRoot(root, () => unresolvedAddresseeRefusal(agentResolver()("engineer")))).toBeUndefined();
  });

  test("refuses nothing about the empty name, which is nobody", () => {
    expect(unresolvedAddresseeRefusal(agentResolver(defDirOf(["reviewer.md"]))(""))).toBeUndefined();
  });

  test("accepts unchecked when no roster can be read, and says so", () => {
    const root = machineryRootOf([]);
    rmSync(join(root, ".github"), { recursive: true, force: true });
    const logged: string[] = [];
    const original = console.error;
    console.error = (line: string) => logged.push(line);
    try {
      expect(withMachineryRoot(root, () => unresolvedAddresseeRefusal(agentResolver()("yuma-seno")))).toBeUndefined();
    } finally {
      console.error = original;
    }
    expect(logged.join("\n")).toContain("accepting it unchecked");
  });
});
