/**
 * delegate-tool-sets.test.ts — the delegate tools files, held to the properties their
 * sub-runs' promise rests on.
 *
 * ## What this file used to be, and why it is not
 *
 * It compared each `tools.yaml` against `EXACT_DELEGATE_TOOL_SETS` item by item: the
 * servers named, and every tool the sub-run ends up holding. Both are statements of the
 * configuration as it is today, so a delegate gaining a tool was a test edit, and the
 * table they compared against is already held to the running programs by
 * `delegate-live-tools.test.ts`, which asks each server what it offers.
 *
 * What is left is what no count of names can hold: the read-only pair cannot write, and
 * the flag each entry passes is the one its promised set comes from. The other
 * direction — a reading tool deleted from a program, which narrows a sub-run that was
 * promised it — is not held here: the delegate tools files are not among the servers
 * `check-live-tools.ts` asks at release time, so the loss shows up as a sub-run that
 * cannot reach what its caller described.
 *
 * ## Why the mode is the property
 *
 * `files` and `files_readonly` are one program, so what separates a sub-run that may
 * write from one that may not is the `--mode` in the entry that starts it. It used to be
 * a `tool_allowlist`, and a list is a statement kept in step with the program by whoever
 * edits either: an entry added back left no dead pattern behind, and the sub-run simply
 * gained the ability to write. The mode is the program's own answer, so the only way to
 * get it wrong is to pass the wrong flag — which is what the tests below are about, and
 * what the program itself refuses to run without.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXACT_DELEGATE_TOOL_SETS, type DelegateToolSet } from "../../src/domain/machinery/delegates.ts";

const DELEGATES_DIR = join(process.cwd(), "src/content/delegates");

interface ShippedServer {
  command?: string;
  args?: string[];
  unprefixed?: boolean;
  hooks?: { tool_allowlist?: string[] };
}

function delegateServers(delegate: string): Record<string, ShippedServer> {
  const path = join(DELEGATES_DIR, delegate, "tools.yaml");
  const parsed = Bun.YAML.parse(readFileSync(path, "utf8").replaceAll("\r\n", "\n")) as {
    watch?: Record<string, unknown>;
    servers?: Record<string, ShippedServer>;
  };
  return parsed.servers ?? {};
}

/** Every delegate folder the roster offers, which is what decides a sub-run can exist. */
function offeredDelegates(): string[] {
  const roster = Bun.YAML.parse(readFileSync(join(DELEGATES_DIR, "delegates.yaml"), "utf8")) as Record<
    string,
    string[]
  >;
  return [...new Set(Object.values(roster).flat())].sort();
}

/** The value that follows `--mode` in an entry's `args`, or undefined. */
function modeOf(entry: ShippedServer | undefined): string | undefined {
  const args = entry?.args ?? [];
  const at = args.indexOf("--mode");
  return at === -1 ? undefined : args[at + 1];
}

/** An entry's `args` with the mode removed, so two modes of one program compare equal. */
function withoutMode(entry: ShippedServer | undefined): string[] {
  const args = entry?.args ?? [];
  const at = args.indexOf("--mode");
  return at === -1 ? [...args] : [...args.slice(0, at), ...args.slice(at + 2)];
}

describe("the tool sets the delegates hand their sub-runs", () => {
  /**
   * A server promised a tool that writes is started in the mode that offers it.
   *
   * `--mode readonly` on the writing delegate is a sub-run told it can change the tree
   * that cannot: not a dead pattern and not a missing tool, but two statements about the
   * same server disagreeing, which nothing else here compares. The other direction — a
   * read-only entry started `readwrite` — is the test below, which walks the folders
   * that carry one.
   */
  for (const expected of EXACT_DELEGATE_TOOL_SETS) {
    describe(expected.delegate, () => {
      const servers = delegateServers(expected.delegate);

      test("a server promised a writing tool is started readwrite", () => {
        for (const one of expected.servers) {
          if (!one.provides.some((tool) => tool === "edit" || tool === "write")) continue;
          expect(
            modeOf(servers[one.server]),
            `${expected.delegate}/tools.yaml: ${one.server} promises [${one.provides.join(", ")}], ` +
              "so nothing in it withholds a tool that writes. Start it `--mode readwrite`.",
          ).toBe("readwrite");
        }
      });
    });
  }

  /**
   * The promise the read-only folders make, read from the folders themselves.
   *
   * Read-only is not the folder's name here but what its tools file does: a delegate
   * handed `files_readonly` is one its caller was told cannot change anything. A `shell`
   * is the same capability by another route, which is why these files carry none.
   */
  test("a delegate handed files_readonly cannot write", () => {
    let readOnly = 0;
    for (const delegate of offeredDelegates()) {
      const servers = delegateServers(delegate);
      const entry = servers.files_readonly;
      if (entry === undefined) continue;
      readOnly += 1;

      // Without this a tool arrives as `files_readonly__read`, and the caller's
      // description — "its own `grep`, `glob` and `read`" — names nothing that exists.
      expect(
        entry.unprefixed,
        `${delegate}/tools.yaml: files_readonly is not unprefixed, so every tool arrives as ` +
          "`files_readonly__<name>`, and the names its caller was promised do not exist.",
      ).toBe(true);
      expect(
        modeOf(entry),
        `${delegate}/tools.yaml: files_readonly with no \`--mode readonly\` offers \`edit\` and ` +
          "`write`, which is the whole of what makes this delegate read-only.",
      ).toBe("readonly");
      expect(
        entry.hooks?.tool_allowlist,
        `${delegate}/tools.yaml: files_readonly carries a tool_allowlist as well as its mode. The ` +
          "flag is the promise now; a list beside it can only disagree with it.",
      ).toBeUndefined();
      expect(
        Object.keys(servers),
        `${delegate} hands its sub-run a shell, which is a way to write.`,
      ).not.toContain("shell");
    }

    // A walk that found no read-only delegate would pass every check above.
    expect(
      readOnly,
      "no delegate is handed files_readonly; check the walk's starting directory",
    ).toBeGreaterThan(0);
  });

  /**
   * The premise the read-only delegates rest on, in the files themselves.
   *
   * One program, two modes: the argv differs only in the value after `--mode`. If the
   * two ever stop pointing at the same program, the mode stops being the thing that
   * makes the read-only delegate read-only, and the promise table needs rewriting rather
   * than adjusting.
   */
  test("delegate_readonly's files_readonly is the same program as delegate's files, in the other mode", () => {
    const writing = delegateServers("delegate");
    const reading = delegateServers("delegate_readonly");
    expect(reading.files_readonly?.command).toBe(writing.files?.command);
    expect(withoutMode(reading.files_readonly)).toEqual(withoutMode(writing.files));
    expect(modeOf(reading.files_readonly)).toBe("readonly");
    expect(modeOf(writing.files)).toBe("readwrite");
  });

  /**
   * The set a delegate hands its sub-run is what its caller is told it gets: the
   * tool descriptions promise bare names ("its own `grep`, `glob` and `read`"), and
   * every delegate in the table must deliver the names those sentences were written
   * against. A delegate absent from the table is a promise nobody holds — the table
   * is the only statement of the set, so a folder that skips it ships unchecked.
   */
  test("every delegate the roster offers is in the table", () => {
    const held = EXACT_DELEGATE_TOOL_SETS.map((one: DelegateToolSet) => one.delegate).sort();
    expect(
      offeredDelegates(),
      "delegates.yaml offers a folder the promise table does not hold. Add it to " +
        "EXACT_DELEGATE_TOOL_SETS, or its sub-run's tools ship unchecked.",
    ).toEqual(held);
  });
});
