/**
 * validate-deliverable.test.ts — the two pieces of that script that are decisions
 * rather than plumbing: reading a verdict out of `atoma validate`'s output, and
 * choosing whose release's rules judge the tree under review.
 *
 * The rest of the script is filesystem and a subprocess, and the rules themselves
 * are tested in `domain/deliverable-integrity.test.ts`.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  DECLARATION_IN_RELEASE,
  declarationFor,
  declarationFromRelease,
  treeVersion,
  validatorProblems,
} from "./validate-deliverable.ts";
import { DEPLOYED_CONFIG_DECLARATION, configDeclaration } from "../../domain/delivery/deliverable-integrity.ts";

describe("validatorProblems", () => {
  // Shaped like the real thing: `application/validator.rs` prints a ✓ line per
  // thing that was fine to stdout, then a header and one ✗ line per error to
  // stderr.
  const output = [
    "✓ Agent definition parsed: engineer",
    "✓ Tools file parsed: 6 server(s) defined",
    "  ✓ mcp_servers 'acme' found in tools file",
    "",
    "Validation failed with 2 error(s):",
    "  ✗ mcp_servers 'shell': not found in tools file \"tools.yaml\"",
    "  ✗ knows_about 'reviewer': definition file not found at \"reviewer.md\"",
  ].join("\n");

  test("takes the errors and nothing else", () => {
    expect(validatorProblems(output)).toEqual([
      "mcp_servers 'shell': not found in tools file \"tools.yaml\"",
      "knows_about 'reviewer': definition file not found at \"reviewer.md\"",
    ]);
  });

  // A passing run says so and lists what it checked. None of that is a problem.
  test("a successful validation yields nothing", () => {
    expect(validatorProblems("✓ Agent definition parsed: engineer\n\nValidation passed.")).toEqual([]);
  });

  test("output with no errors at all yields nothing", () => {
    expect(validatorProblems("")).toEqual([]);
  });

  // Windows line endings, because the file this reads is a subprocess's output and
  // nothing guarantees which the host produced.
  test("reads CRLF output", () => {
    expect(validatorProblems("  ✗ one\r\n  ✗ two\r\n")).toEqual(["one", "two"]);
  });
});

/** Temp trees this file made, removed in one place rather than at every call site. */
const MADE: string[] = [];
afterAll(() => {
  for (const dir of MADE) rmSync(dir, { recursive: true, force: true });
});

/** A tree that says which release it is — or one that says nothing, or says nonsense. */
function tree(manifest: string | undefined): string {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-tree-version-"));
  MADE.push(dir);
  if (manifest !== undefined) {
    const path = join(dir, ".github", "atomaton-release.json");
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, manifest);
  }
  return dir;
}

/** A release asset as `releaseFiles` hands it over: its manifest and its members. */
function asset(tag: string, declaration?: unknown, manifestVersion = tag) {
  const files = new Map<string, string>();
  if (declaration !== undefined) {
    files.set(DECLARATION_IN_RELEASE, typeof declaration === "string" ? declaration : JSON.stringify(declaration));
  }
  return { manifest: { version: manifestVersion }, files };
}

/**
 * Which release's rules judge the tree, and how that is decided.
 *
 * The whole point of the mechanism is that the tree's own word is only which version it
 * is: these are the ways a tree or an asset can say something the release it names does
 * not, and each has to end in "cannot check" rather than in a verdict.
 */
describe("whose rules judge the tree", () => {
  test("a tree's version comes from its own release manifest", () => {
    expect(treeVersion(tree(JSON.stringify({ version: "v1.2.3", files: [] })))).toEqual({ version: "v1.2.3" });
  });

  test("a tree with no manifest cannot say which release it is", () => {
    const read = treeVersion(tree(undefined));
    expect("why" in read && read.why).toContain("is missing");
  });

  test("a manifest that is not JSON, or names no version, is refused", () => {
    for (const manifest of ["{", JSON.stringify({ files: [] }), JSON.stringify({ version: "  " })]) {
      expect("why" in treeVersion(tree(manifest)), manifest).toBe(true);
    }
  });

  // The ordinary pull request: the tree is this release, so the rules are this code's
  // and nothing is downloaded. The fetch throws to prove it was not reached.
  test("a tree of the deployed version is judged by this script's own rules, unfetched", () => {
    const judged = declarationFor(tree(JSON.stringify({ version: "v0.0.0" })), "v0.0.0", () => {
      throw new Error("the same-version path must not reach the network");
    });
    expect(judged).toEqual({ declaration: DEPLOYED_CONFIG_DECLARATION });
  });

  // The update pull request: another version's tree gets that version's declaration.
  test("a tree of another version is judged by that release's declaration", () => {
    const fetched: string[] = [];
    const judged = declarationFor(
      tree(JSON.stringify({ version: "v99.0.0" })),
      "v0.38.0",
      (tag) => {
        fetched.push(tag);
        return { declaration: { ...configDeclaration(tag), version: tag } };
      },
    );
    expect(fetched).toEqual(["v99.0.0"]);
    expect("declaration" in judged && judged.declaration.version).toBe("v99.0.0");
  });

  test("a tree that cannot say which release it is cannot be checked, and fetches nothing", () => {
    const judged = declarationFor(tree(undefined), "v0.38.0", () => {
      throw new Error("a tree with no version must not reach the network");
    });
    expect("why" in judged && judged.why).toContain("is missing");
  });

  test("an asset whose manifest is not the tag it was downloaded by is refused", () => {
    const read = declarationFromRelease("v99.0.0", asset("v99.0.0", configDeclaration("v99.0.0"), "v98.0.0"));
    expect("why" in read && read.why).toContain("says it is v98.0.0");
  });

  // Every release before the mechanism existed is this case: the asset is real, the
  // declaration is not in it, and the honest answer is that the rules are unknown.
  test("an asset that carries no declaration is refused", () => {
    for (const read of [
      declarationFromRelease("v99.0.0", asset("v99.0.0")),
      declarationFromRelease("v99.0.0", { why: "no such release" }),
    ]) {
      expect("why" in read).toBe(true);
    }
  });

  test("a declaration that is not one, or names another release, is refused", () => {
    for (const declaration of ["{", "{}", JSON.stringify({ version: "v99.0.0" }), configDeclaration("v98.0.0")]) {
      expect("why" in declarationFromRelease("v99.0.0", asset("v99.0.0", declaration)), String(declaration)).toBe(true);
    }
  });

  test("an asset that is the tag's own declaration is used", () => {
    const declaration = { ...configDeclaration("v99.0.0"), version: "v99.0.0" };
    const read = declarationFromRelease("v99.0.0", asset("v99.0.0", declaration));
    expect(read).toEqual({ declaration });
  });
});

/**
 * The download itself: a tag whose asset cannot be got is "cannot check".
 *
 * `declarationFor` with no injected fetch goes through `lib/release-files.ts` to `gh`,
 * which is the one step between "the tree names a version" and "the rules for it". A
 * release that is not there — an update pull request against a tag this repository has
 * not published, or a typo in the tree's manifest — must not fall back to this script's
 * own rules, which is what the fake answers here.
 */
describe("a release that cannot be downloaded", () => {
  test("ends the check rather than judging by the wrong rules", () => {
    const dir = tree(JSON.stringify({ version: "v99.0.0" }));
    const fake = join(dir, "fake-gh.ts");
    writeFileSync(fake, 'console.error("release not found");\nprocess.exit(1);\n');
    const before = process.env.ATOMATON_FAKE_GH;
    process.env.ATOMATON_FAKE_GH = fake;
    try {
      const judged = declarationFor(dir, "v0.38.0");
      expect("why" in judged && judged.why).toBeTruthy();
    } finally {
      if (before === undefined) delete process.env.ATOMATON_FAKE_GH;
      else process.env.ATOMATON_FAKE_GH = before;
    }
  });
});
