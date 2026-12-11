/**
 * verify-release-archive.test.ts — the release asset is checked against its own
 * manifest before it is published.
 *
 * ## What this pins, and what it is defending against
 *
 * `src/build-dist.ts` writes `.github/atomaton-release.json` from `dist/` last, and
 * `publish-release.sh` zips `dist/.github` after it. Nothing compared the two, so the
 * only thing keeping them equal was the order the build happened to run in — and a
 * release that unpacks into something other than its own inventory fails quietly:
 * `lib/release-files.ts` reads a missing path as absent, so an adopter never learns.
 *
 * The fixtures are built the way the release builds one, not by hand: the manifest
 * comes from the real `buildManifest`, and the archive from the system `zip -qr` that
 * `publish-release.sh` runs. A hand-written zip here would test this file's idea of
 * the format rather than what `zip` actually produces — directory members, the
 * trailing-slash entries, the sizes — which is exactly what the check has to survive.
 *
 * Nothing here touches the repository's own `dist/`: the release is assembled in a
 * temp directory and thrown away with the process.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { hermeticEnv } from "../../src/entrypoints/machinery/testing/harness.ts";
import { RELEASE_MANIFEST } from "../../src/domain/machinery/machinery-layout.ts";
import { buildManifest } from "../../src/domain/machinery/release-manifest.ts";
import { zipRawEntries } from "../../src/entrypoints/machinery/lib/zip-read.ts";
import { verify } from "../../src/verify-release-archive.ts";

const TAG = "v0.33.0";

/** The system `zip`, which is what `publish-release.sh` builds the asset with. */
const ZIP = Bun.which("zip");
const NO_ZIP = ZIP === null;

/** One assembled release: where it lives, its manifest's bytes and path, its archive. */
interface Release {
  readonly dir: string;
  /** The built tree, i.e. what `bun run synth` would have left in `dist/`. */
  readonly dist: string;
  readonly manifest: Buffer;
  readonly manifestPath: string;
  readonly archive: string;
}

function temporary(): string {
  return mkdtempSync(join(tmpdir(), "verify-release-"));
}

/** Writes `files` under `dist/.github`, keyed by the path below `.github`. */
function tree(dist: string, files: Record<string, string | Uint8Array>): void {
  for (const [path, content] of Object.entries(files)) {
    const at = join(dist, ".github", path);
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, content);
  }
}

/** Every file under `dist/.github`, named as the manifest names them. */
function shipped(dir: string, prefix = ".github", out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const here = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) shipped(join(dir, entry.name), here, out);
    else out.push(here);
  }
  return out;
}

/** The manifest for exactly what is under `dist/.github`, written as `build-dist.ts` writes it. */
function writeManifest(dist: string, version = TAG): Buffer {
  const bytes = Buffer.from(`${JSON.stringify(buildManifest(version, shipped(join(dist, ".github"))), null, 2)}\n`);
  writeFileSync(join(dist, RELEASE_MANIFEST), bytes);
  return bytes;
}

/** The archive, taken exactly as `publish-release.sh` takes it: `(cd dist && zip -qr … .github)`. */
function zipDist(dir: string, dist: string): string {
  if (ZIP === null) throw new Error("no zip binary; the calling test should have skipped");
  const path = join(dir, "atomaton-delivery.zip");
  // Removed first: `zip` updates an archive in place, so a re-run after the test
  // deleted a file would keep the member and report a disagreement that is the
  // fixture's, not the build's.
  rmSync(path, { force: true });
  const zipped = Bun.spawnSync([ZIP, "-qr", path, ".github"], { cwd: dist, env: hermeticEnv() });
  if (zipped.exitCode !== 0) throw new Error(`zip failed: ${zipped.stderr.toString()}`);
  return path;
}

/** The whole release, built in the order and with the tools `publish-release.sh` uses. */
function release(files: Record<string, string | Uint8Array>, version = TAG): Release {
  const dir = temporary();
  const dist = join(dir, "dist");
  mkdirSync(dist, { recursive: true });
  tree(dist, files);
  const manifest = writeManifest(dist, version);
  return { dir, dist, manifest, manifestPath: join(dist, RELEASE_MANIFEST), archive: zipDist(dir, dist) };
}

/** The archive's entries, as the check reads them. */
function entriesOf(path: string): Map<string, Uint8Array> {
  const read = zipRawEntries(path);
  if ("why" in read) throw new Error(read.why);
  return read.entries;
}

/** The check, against one assembled release, asking for the release whose tag it is. */
function problems(r: Release): string[] {
  return verify({ tag: TAG, manifest: r.manifest, entries: entriesOf(r.archive) });
}

/** What `publish-release.sh` runs, with the arguments it passes. */
function cli(r: { manifestPath: string; archive: string }): { status: number | null; stdout: string } {
  const run = spawnSync(
    process.execPath,
    ["src/verify-release-archive.ts", "--tag", TAG, "--manifest", r.manifestPath, "--archive", r.archive],
    { encoding: "utf8", env: hermeticEnv() },
  );
  return { status: run.status, stdout: run.stdout };
}

describe("a release that is what its manifest says", () => {
  test.skipIf(NO_ZIP)("has nothing to report", () => {
    const r = release({
      "atomaton/prompt-template.md": "# the prompt\n",
      "atomaton/config.yaml": "agents:\n  on_agent_issue: on\n",
    });
    expect(problems(r)).toEqual([]);
  });
});

describe("an archive that disagrees with the manifest", () => {
  /**
   * The file that was built and not packaged — or packaged and then lost. Whatever the
   * cause, the manifest is the inventory an adopter is handed, so the path missing from
   * the asset has to be named rather than tolerated here.
   */
  test.skipIf(NO_ZIP)("names a path the archive does not carry", () => {
    const r = release({
      "atomaton/config.yaml": "model: x\n",
      "atomaton/agent-definitions/engineer.md": "# engineer\n",
    });
    unlinkSync(join(r.dist, ".github/atomaton/agent-definitions/engineer.md"));
    return expect(problems({ ...r, archive: zipDist(r.dir, r.dist) })).toEqual([
      `.github/atomaton/agent-definitions/engineer.md is in ${RELEASE_MANIFEST} and not in the archive`,
    ]);
  });

  /** A file packaged after the manifest was written: the manifest never listed it. */
  test.skipIf(NO_ZIP)("names a path the manifest does not list", () => {
    const r = release({ "atomaton/config.yaml": "model: x\n" });
    writeFileSync(join(r.dist, ".github/atomaton/unlisted.md"), "# added after the manifest\n");
    return expect(problems({ ...r, archive: zipDist(r.dir, r.dist) })).toEqual([
      `.github/atomaton/unlisted.md is in the archive and not in ${RELEASE_MANIFEST}`,
    ]);
  });

  /**
   * The archive's own copy of the manifest is the one a consumer reads, so it has to be
   * the copy this check was given. The set comparison cannot stand in for this — here
   * the paths agree exactly — which is why the two checks are separate.
   */
  test.skipIf(NO_ZIP)("names a manifest inside the archive that is not the one checked", () => {
    const r = release({ "atomaton/config.yaml": "model: x\n" });
    const rewritten = Buffer.concat([r.manifest, Buffer.from("\n")]);
    return expect(verify({ tag: TAG, manifest: rewritten, entries: entriesOf(r.archive) })).toEqual([
      `${RELEASE_MANIFEST} inside the archive is not the manifest checked here: the archive was taken before the manifest it ships was written`,
    ]);
  });

  test.skipIf(NO_ZIP)("names a manifest for another version", () => {
    const r = release({ "atomaton/config.yaml": "model: x\n" }, "v0.32.0");
    return expect(problems(r)).toEqual([`${RELEASE_MANIFEST} names v0.32.0 and this release is ${TAG}`]);
  });
});

describe("an archive that is not all UTF-8 text", () => {
  /**
   * The deliverable is text an adopter diffs and merges, and this is the only place the
   * property is asserted: the consumer's reader decodes lossily, so a binary there
   * arrives as text with U+FFFD in it and nothing fails.
   */
  test.skipIf(NO_ZIP)("names an entry that is not UTF-8", () => {
    const r = release({ "atomaton/config.yaml": "model: x\n", "atomaton/blob.bin": Buffer.from([0xff, 0xfe]) });
    return expect(problems(r)).toEqual([".github/atomaton/blob.bin is not UTF-8 text"]);
  });

  /** A NUL is valid UTF-8, so it passes the decoder above and still is not text. */
  test.skipIf(NO_ZIP)("names an entry that carries a NUL", () => {
    const r = release({ "atomaton/config.yaml": "model: x\n", "atomaton/odd.md": Buffer.from("a\u0000b") });
    return expect(problems(r)).toEqual([".github/atomaton/odd.md contains a NUL byte"]);
  });
});

describe("the script publish-release.sh runs", () => {
  /**
   * The exit code and the annotation, not only the findings: `publish-release.sh` is
   * `set -e`, so a check that reported a problem and returned 0 would publish anyway,
   * and one that exited non-zero without a `::error::` line would fail the release with
   * nothing to read.
   */
  test.skipIf(NO_ZIP)("exits 0 silently, and 1 with an annotation naming the path", () => {
    const r = release({ "atomaton/config.yaml": "model: x\n" });

    const pass = cli(r);
    expect(pass.status, pass.stdout).toBe(0);
    expect(pass.stdout, "a clean asset prints nothing: the absence of output is the pass").toBe("");

    writeFileSync(join(r.dist, ".github/atomaton/unlisted.md"), "# added after the manifest\n");
    const fail = cli({ ...r, archive: zipDist(r.dir, r.dist) });
    expect(fail.status).toBe(1);
    expect(fail.stdout).toContain(`::error::.github/atomaton/unlisted.md is in the archive and not in ${RELEASE_MANIFEST}`);
  });

  /**
   * Where it is wired, which is the half a passing unit test does not prove: the check
   * has to run after the archive exists and before the release does, or the failure can
   * withhold nothing.
   */
  test("publish-release.sh verifies the archive between taking it and publishing it", () => {
    const source = readFileSync(".github/atomaton/scripts/publish-release.sh", "utf8");
    const zipped = source.indexOf("zip -qr");
    const checked = source.indexOf("verify-release-archive.ts");
    const published = source.indexOf("gh release create");

    expect(zipped, "publish-release.sh no longer builds the archive").toBeGreaterThan(-1);
    expect(checked, "publish-release.sh does not verify the archive, so nothing does").toBeGreaterThan(-1);
    expect(published, "publish-release.sh no longer publishes a release").toBeGreaterThan(-1);

    expect(zipped, "there is no archive to check before it is taken").toBeLessThan(checked);
    expect(checked, "a failure after the publish withholds nothing").toBeLessThan(published);

    // And it is given the three things the check cannot derive: the tag it is claiming
    // to be, the manifest to compare against, and the archive to compare it with.
    expect(source).toContain('--tag "$TAG"');
    expect(source).toContain(`--manifest dist/${RELEASE_MANIFEST}`);
    expect(source).toContain("--archive atomaton-delivery.zip");
  });
});
