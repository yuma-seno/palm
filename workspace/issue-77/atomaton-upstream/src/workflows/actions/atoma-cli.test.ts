/**
 * atoma-cli.test.ts — the install step's download, run rather than read.
 *
 * ## Why this spawns the generated script
 *
 * The promise is about what happens when GitHub answers a transient failure: the
 * step asks again instead of failing the run, it stops asking when the answer is
 * permanent, and it does not keep asking forever. None of that is visible in the
 * generated YAML -- it is the shell's behaviour -- and an assertion that the script
 * "contains a while loop" would pass on a loop that never ends.
 *
 * So the script `installAtomaCliStep` emits is run here by `bash -eo pipefail`, the
 * way a `shell: bash` step runs, with `curl`, `sleep`, `cargo` and `atoma` replaced by
 * stubs on PATH (#806). The one edit made to the script is the destination: it writes
 * to `/usr/local/bin/atoma`, which this test must not touch, so that path is replaced
 * with one in the sandbox and the test asserts it was there to replace.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { installAtomaCliStep } from "./atoma-cli.ts";

const DEST = "/usr/local/bin/atoma";

/** The `run:` script the generator emits for this version. */
function scriptFor(version: string): string {
  const step = installAtomaCliStep(version) as unknown as { step: { run: string } };
  return step.step.run;
}

/** Writes an executable stub. `body` is bash, and gets `"$@"` as it was called. */
function stub(dir: string, name: string, body: string): void {
  const path = join(dir, name);
  writeFileSync(path, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(path, 0o755);
}

type Outcome = {
  readonly exitCode: number | null;
  readonly output: string;
  readonly downloads: readonly string[];
  readonly waits: readonly string[];
  readonly installed: boolean;
};

/**
 * Runs the install step in a sandbox.
 *
 * `statuses` is what the fake `curl` answers, one per call, and `exits` is the status
 * it exits with for the same calls (0 when unspecified) -- a real `curl` without `-f`
 * exits 0 on an HTTP error status and writes that status through `-w`, while a
 * transfer that broke part-way exits 18 having already named its code.
 */
function install(version: string, statuses: readonly string[], exits: readonly number[] = []): Outcome {
  const root = mkdtempSync(join(tmpdir(), "atoma-cli-"));
  try {
    const bin = join(root, "bin");
    mkdirSync(bin);
    const downloads = join(root, "downloads.log");
    const waits = join(root, "waits.log");
    const answer = join(root, "statuses");
    const issued = join(root, "exits");
    writeFileSync(downloads, "");
    writeFileSync(waits, "");
    writeFileSync(answer, `${statuses.join("\n")}\n`);
    writeFileSync(issued, `${exits.join("\n")}\n`);

    stub(
      bin,
      "curl",
      [
        `echo "$*" >> ${JSON.stringify(downloads)}`,
        'destination=""',
        'while [ "$#" -gt 0 ]; do case "$1" in -o) destination="$2"; shift 2 ;; *) shift ;; esac; done',
        `count=$(( $(wc -l < ${JSON.stringify(downloads)}) ))`,
        `status="$(sed -n "\${count}p" ${JSON.stringify(answer)})"`,
        `code="$(sed -n "\${count}p" ${JSON.stringify(issued)})"`,
        '[ -n "$destination" ] && printf binary > "$destination"',
        'printf "%s" "$status"',
        'exit "${code:-0}"',
      ].join("\n"),
    );
    // Logged rather than slept: the schedule is asserted, the clock is not spent.
    stub(bin, "sleep", `echo "$*" >> ${JSON.stringify(waits)}`);
    stub(bin, "cargo", "exit 0");
    stub(bin, "atoma", 'echo "atoma test"');

    const generated = scriptFor(version);
    expect(generated, `the step installs into ${DEST}`).toContain(DEST);
    const script = join(root, "step.sh");
    writeFileSync(script, generated.replaceAll(DEST, join(root, "atoma")));

    const result = spawnSync("bash", ["-eo", "pipefail", script], {
      encoding: "utf8",
      env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ""}` },
    });

    const installed = join(root, "atoma");
    return {
      exitCode: result.status,
      output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
      downloads: readFileSync(downloads, "utf8").split("\n").filter(Boolean),
      waits: readFileSync(waits, "utf8").split("\n").filter(Boolean),
      installed:
        existsSync(installed) && readFileSync(installed, "utf8") === "binary" && (statSync(installed).mode & 0o111) !== 0,
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe("installing the Atoma CLI", () => {
  test("a transient answer is asked again instead of failing the run", () => {
    const outcome = install("v0.7.0", ["618", "618", "200"]);
    expect(outcome.exitCode, `the step must survive a 618 that clears: ${outcome.output}`).toBe(0);
    expect(outcome.downloads.length, "one download per attempt").toBe(3);
    expect(outcome.waits.length, "and a wait between them").toBe(2);
    expect(outcome.installed, "the third answer was the binary, and it is executable").toBe(true);
  });

  test("a connection that never completed is asked again", () => {
    // curl prints `000` for a response it never got, and exits non-zero for it.
    const outcome = install("v0.7.0", ["000", "200"], [7, 0]);
    expect(outcome.exitCode, `a refused connection must not end the run: ${outcome.output}`).toBe(0);
    expect(outcome.downloads.length).toBe(2);
  });

  test("a transfer that broke after its status line is asked again", () => {
    // The failure a status alone cannot see: curl answered 200, then the transfer
    // broke (exit 18) and left a truncated file. Treating that as success chmods a
    // partial binary and dies at `atoma --version` with nothing naming the download.
    const broken = install("v0.7.0", ["200", "200"], [18, 0]);
    expect(broken.exitCode, `a truncated download must be asked for again: ${broken.output}`).toBe(0);
    expect(broken.downloads.length, "the completed transfer is the one that counts").toBe(2);
    expect(broken.installed).toBe(true);

    const never = install("v0.7.0", ["200", "200", "200", "200", "200"], [18, 18, 18, 18, 18]);
    expect(never.exitCode, "one that never completes must still fail the step").not.toBe(0);
    expect(never.downloads.length, "after the same bounded number of attempts").toBe(4);
    expect(never.output, "and it fails naming curl's exit, not at `atoma --version`").toContain("18");
  });

  test("an answer no retry can change fails at once", () => {
    // A tag or an asset that is not there: the same 404 on every attempt.
    const outcome = install("v0.0.0", ["404", "200"]);
    expect(outcome.exitCode, "a missing release is a failure, not a wait").not.toBe(0);
    expect(outcome.downloads.length, "the step must not sleep over a permanent answer").toBe(1);
    expect(outcome.waits.length).toBe(0);
    expect(outcome.output).toContain("404");
    expect(outcome.installed).toBe(false);
  });

  test("the retrying stops", () => {
    const statuses = ["618", "618", "618", "618", "618", "618"];
    const outcome = install("v0.7.0", statuses);
    expect(outcome.exitCode, "a 618 that never clears must still end the step").not.toBe(0);
    expect(outcome.downloads.length, "fewer attempts than the balance of retries it was offered").toBeLessThan(
      statuses.length,
    );
    expect(outcome.downloads.length, "and it ends on the last attempt rather than sleeping after it").toBe(
      outcome.waits.length + 1,
    );
    expect(outcome.waits.length, "the wait schedule is finite").toBeGreaterThan(0);
    expect(outcome.output).toContain("618");
  });

  test("the same download serves the pinned tag and `latest`", () => {
    const latest = install("latest", ["618", "200"]);
    expect(latest.exitCode, `\`latest\` is the same asset under a redirect: ${latest.output}`).toBe(0);
    expect(latest.downloads[0], "the redirecting URL, not the pinned one").toContain("releases/latest/download/");
    const pinned = install("v0.7.0", ["618", "200"]);
    expect(pinned.exitCode).toBe(0);
    expect(pinned.downloads[0], "the tag names the release").toContain("releases/download/v0.7.0/");
  });

  test("`source` still builds instead of downloading", () => {
    const outcome = install("source", ["200"]);
    expect(outcome.exitCode, `a source install builds from the checkout: ${outcome.output}`).toBe(0);
    expect(outcome.downloads.length, "and never reaches the download").toBe(0);
  });
});
