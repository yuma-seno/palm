import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hermeticEnv, parseGithubOutput, scriptPath } from "./testing/harness.ts";

describe("decide-turn-ending.ts", () => {
  function run(args: string[]) {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-turn-ending-"));
    const outputFile = join(dir, "out");
    writeFileSync(outputFile, "");
    try {
      const r = spawnSync("bun", ["run", scriptPath("decide-turn-ending.ts"), ...args], {
        encoding: "utf8",
        env: { ...hermeticEnv(), GITHUB_OUTPUT: outputFile },
      });
      return { status: r.status, out: parseGithubOutput(readFileSync(outputFile, "utf8")) };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  test("releases on a failed run outcome", () => {
    const { status, out } = run(["--outcome", "failure"]);
    expect(status).toBe(0);
    expect(out.should_release).toBe("true");
  });

  test("stays held when a directive hands off to another agent", () => {
    const { out } = run(["--outcome", "success", "--directive", "reviewer"]);
    expect(out.should_release).toBe("false");
  });

  test("stays held when a run this turn started is still on its way", () => {
    const { out } = run(["--outcome", "success", "--chain-continues", "true", "--reported", "true"]);
    expect(out.should_release).toBe("false");
    // Held, and deliberately so: the label is this node's lock, not a claim about the
    // node. But the ending is not `handed-off` (#449) -- the run on its way is on
    // another node, so nothing was handed over HERE, and `atomaton:ended` must not say
    // `handoff`.
    expect(out.ended).toBe("finished");
  });

  /**
   * The read behind that signal can fail (#1105), and the direction is the hold: the
   * node is not handed to a person while a dispatch may be about to take it. The same
   * shape as `--open-under-unread`, and for the same reason: `false` and "nobody
   * could tell" are opposite answers.
   */
  test("holds when the dispatch check itself could not be made", () => {
    const { out } = run(["--outcome", "success", "--chain-continues-unread", "true", "--reported", "true"]);
    expect(out.ended).toBe("finished");
    expect(out.should_release).toBe("false");
  });

  test("releases when the run reached its limit even mid-chain", () => {
    const { out } = run(["--outcome", "success", "--ended-because", "runtime", "--chain-continues", "true"]);
    expect(out.should_release).toBe("true");
  });

  // A stopped run handed back to the person who stopped it. Holding the guard would
  // leave them unable to comment on the issue they just took control of.
  test("releases when a person stopped the run, even mid-chain", () => {
    const { out } = run(["--outcome", "success", "--ended-because", "stopped", "--chain-continues", "true"]);
    expect(out.should_release).toBe("true");
  });

  test("releases when nothing further is happening", () => {
    const { out } = run(["--outcome", "success", "--reported", "true"]);
    expect(out.should_release).toBe("true");
  });

  /**
   * The ending `finished` used to swallow. Published by name so the run is not filed
   * as a success, and the guard still comes off -- nothing is working on that node.
   */
  test("a run that ended having said nothing is published as such, and still releases", () => {
    const { out } = run(["--outcome", "success", "--reported", "false"]);
    expect(out.ended).toBe("no-report");
    expect(out.should_release).toBe("true");
    expect(out.dispatch_to).toBe("");
  });

  test("and a run that did leave a report is finished", () => {
    expect(run(["--outcome", "success", "--reported", "true"]).out.ended).toBe("finished");
  });

  /**
   * Absent is not "reported". The argument is threaded from a step output, and a
   * caller that drops it should get the answer that fetches a person rather than the
   * one that records a success nobody checked.
   */
  test("no --reported at all is read as nothing said", () => {
    expect(run(["--outcome", "success"]).out.ended).toBe("no-report");
  });

  test("fails open (releases) when --outcome is missing entirely, instead of leaving the guard stuck", () => {
    const { status, out } = run([]);
    expect(status).toBe(0);
    expect(out.should_release).toBe("true");
  });

  /**
   * The outputs the two dispatch steps read.
   *
   * They used to read a four-term Actions expression built from the same signals
   * this step already had — so the same decision existed twice, and only one copy
   * could be tested. These assert the published half; `domain/work/turn.ts` holds
   * the rule.
   */
  /**
   * #937: a turn that ended waiting for the checks its merge needed publishes the
   * ending and the one thing a step has to do about it — arm the wait.
   *
   * The three outputs are the whole wiring: the ending names the hold, `should_release`
   * is what keeps `waiting-for-person` off the node, and `arm_checks` is the release
   * step's condition. `dispatch_to` stays empty because the ending itself starts
   * nothing; the validation it arms is what starts the next run.
   */
  describe("waiting for checks", () => {
    test("the ending holds the node and arms the wait once", () => {
      const { out } = run(["--outcome", "success", "--readiness-blockers", "checks-pending", "--reported", "true"]);
      expect(out.ended).toBe("awaiting-checks");
      expect(out.should_release).toBe("false");
      expect(out.dispatch_to).toBe("");
      expect(out.chain_over_to).toBe("");
      expect(out.arm_checks).toBe("true");
    });

    /**
     * Both landing kinds arm, `checks-missing` included — and it is the one that
     * matters most: the readiness call dispatches a validation itself for a check that
     * has never run, and that dispatch names no ask, so a green verdict from it starts
     * nobody. Arming over it is what leaves the wait with a dispatch that can deliver.
     */
    test("both landing kinds arm, and the readiness call's own dispatch does not stand the arm down", () => {
      for (const blockers of ["checks-missing", "checks-pending", "checks-missing,checks-pending"]) {
        const { out } = run(["--outcome", "success", "--readiness-blockers", blockers, "--reported", "true"]);
        expect(out.ended, blockers).toBe("awaiting-checks");
        expect(out.arm_checks, blockers).toBe("true");
      }
    });

    test("a judgement delivered is not a wait, so nothing is armed", () => {
      const merged = run([
        "--outcome", "success",
        "--readiness-blockers", "checks-pending",
        "--merged", "true",
        "--reported", "true",
      ]);
      expect(merged.out.ended).toBe("finished");
      expect(merged.out.arm_checks).toBe("false");

      const handedOff = run([
        "--outcome", "success",
        "--readiness-blockers", "checks-pending",
        "--directive", "engineer",
      ]);
      expect(handedOff.out.ended).toBe("handed-off");
      expect(handedOff.out.dispatch_to).toBe("engineer");
      expect(handedOff.out.arm_checks, "a hand-off already named who runs next").toBe("false");
    });

    /** A run that never asked, or asked and was told it could merge, waits for nothing. */
    test("nothing is armed when no readiness answer said a check is missing", () => {
      expect(run(["--outcome", "success"]).out.arm_checks).toBe("false");
      expect(run(["--outcome", "success", "--readiness-blockers", ""]).out.arm_checks).toBe("false");
      expect(run(["--outcome", "success", "--readiness-blockers", "checks-failing"]).out.arm_checks).toBe("false");
    });

    /**
     * #947: a readiness read that FAILED arms the same wait.
     *
     * It has no blocker kind to wait for and no verdict to deliver, so read as an empty
     * answer it would fall out as `finished` with the ball in nobody's hands. It is its
     * own argument here because an empty blocker list means the opposite — the merge is
     * ready.
     */
    test("a readiness read that failed holds the node and arms the wait too", () => {
      const unread = run(["--outcome", "success", "--readiness-unread", "true", "--reported", "true"]);
      expect(unread.out.ended).toBe("awaiting-checks");
      expect(unread.out.should_release).toBe("false");
      expect(unread.out.dispatch_to).toBe("");
      expect(unread.out.arm_checks).toBe("true");

      // A run that said nothing is the wait, not `no-report`: the ending is decided
      // above the report question, and the ball is the machinery's either way.
      expect(run(["--outcome", "success", "--readiness-unread", "true", "--reported", "false"]).out.ended).toBe(
        "awaiting-checks",
      );

      // A judgement delivered still outranks it, and an explicit `false` is the answer
      // the flag did not give.
      const merged = run([
        "--outcome",
        "success",
        "--readiness-unread",
        "true",
        "--merged",
        "true",
        "--reported",
        "true",
      ]);
      expect(merged.out.arm_checks).toBe("false");
      expect(run(["--outcome", "success", "--readiness-unread", "false"]).out.arm_checks).toBe("false");
    });
  });

  /**
   * #1118: the park is the thread's answer, not the run's.
   *
   * Both arguments come from `read-open-under.ts`, the one step that asked the node's
   * links. What this pins is the shape of the decision the two consumers share: work
   * open under the node holds it, and a hand-off written after that work was started
   * outranks it — the case palm PR #16 hit, where the run dispatched elsewhere mid-work,
   * handed off, and lost its dispatch to a park the ops log had invented (#1105).
   */
  describe("the park, read off the thread", () => {
    test("a hand-off outranks work open under the node, so the dispatch is sent", () => {
      const { out } = run([
        "--outcome", "success",
        "--open-under", "1",
        "--chain-continues", "false",
        "--directive", "reviewer",
        "--reported", "true",
      ]);
      expect(out.ended).toBe("handed-off");
      expect(out.dispatch_to).toBe("reviewer");
    });

    test("with nothing written next, open work under the node holds it", () => {
      const { out } = run(["--outcome", "success", "--open-under", "2", "--reported", "true"]);
      expect(out.ended).toBe("parked");
      expect(out.should_release).toBe("false");
      expect(out.dispatch_to).toBe("");
    });

    test("and once that work has closed, a hand-off is a hand-off", () => {
      const { out } = run(["--outcome", "success", "--open-under", "0", "--directive", "engineer", "--reported", "true"]);
      expect(out.ended).toBe("handed-off");
      expect(out.dispatch_to).toBe("engineer");
    });

    /**
     * Links nobody could read hold the node: releasing one whose subtree may be working
     * is the error nothing recovers from, while a park nothing collects is released by
     * `PARK_COLLECTION_MINUTES`.
     */
    test("a read that failed parks, and releases nothing", () => {
      const { out } = run(["--outcome", "success", "--open-under-unread", "true", "--reported", "true"]);
      expect(out.ended).toBe("parked");
      expect(out.should_release).toBe("false");
    });

    /**
     * The limit is decided above the park, so the run that hits it with a child still
     * running is both: the hand-off is refused AND the node is not a person's. The
     * label must follow the work — `should_release=false` — and the limit notice reads
     * `held_by_open_work` so it does not invite anybody to restart the node.
     */
    test("the chain limit refuses the hand-off without handing the node back", () => {
      const { out } = run([
        "--outcome", "success",
        "--open-under", "1",
        "--loop-limit-reached", "true",
        "--directive", "reviewer",
        "--reported", "true",
      ]);
      expect(out.ended).toBe("chain-over");
      expect(out.dispatch_to).toBe("");
      expect(out.chain_over_to, "the notice still says who would have run").toBe("reviewer");
      expect(out.should_release, "work open under the node keeps the guard").toBe("false");
      expect(out.held_by_open_work).toBe("true");

      // With nothing open under it the refusal is the whole ending, and the node is a
      // person's.
      const free = run([
        "--outcome", "success",
        "--open-under", "0",
        "--loop-limit-reached", "true",
        "--directive", "reviewer",
        "--reported", "true",
      ]);
      expect(free.out.ended).toBe("chain-over");
      expect(free.out.should_release).toBe("true");
      expect(free.out.held_by_open_work).toBe("false");
    });

    /**
     * A caller that passes neither argument predates the park, and both absences are
     * read as "nothing known open" — the direction that cannot leave a guard held on a
     * missing argument. Covered by the ordinary tests above; named here so the choice is
     * not mistaken for an oversight.
     */
    test("no park argument at all is not a park", () => {
      expect(run(["--outcome", "success", "--reported", "true"]).out.ended).toBe("finished");
    });
  });

  describe("who runs next", () => {
    test("a hand-off publishes who to start, and nothing to explain away", () => {
      const { out } = run(["--outcome", "success", "--directive", "reviewer"]);
      expect(out.ended).toBe("handed-off");
      expect(out.dispatch_to).toBe("reviewer");
      expect(out.chain_over_to).toBe("");
    });

    test("the chain's limit publishes who would have run, and starts nobody", () => {
      const { out } = run(["--outcome", "success", "--directive", "reviewer", "--loop-limit-reached", "true"]);
      expect(out.ended).toBe("chain-over");
      expect(out.dispatch_to).toBe("");
      expect(out.chain_over_to).toBe("reviewer");
    });

    /** A directive from a run that crashed is not a hand-off. */
    test("a failed run starts nobody, whatever it named", () => {
      const { out } = run(["--outcome", "failure", "--directive", "reviewer"]);
      expect(out.ended).toBe("failed");
      expect(out.dispatch_to).toBe("");
      expect(out.chain_over_to).toBe("");
    });

    /**
     * `chain-continues` means a run started somewhere else — the post-merge dispatch of
     * a delivered issue, most often. It must still suppress the "who runs next" output,
     * but it is no longer an ending that holds THIS node (#449): the old `handed-off`
     * here is what left merged pull requests reading as "an agent is working here"
     * forever, because `atomaton:ended=handoff` is a promise about the node it is
     * written on. The guard flag is unchanged on purpose — the label is the node's lock
     * and releasing it is a separate decision from what the ending is called.
     */
    test("a tool call having already dispatched starts nobody a second time", () => {
      const { out } = run(["--outcome", "success", "--chain-continues", "true", "--reported", "true"]);
      expect(out.ended).toBe("finished");
      expect(out.dispatch_to).toBe("");
      expect(out.should_release).toBe("false");
    });
  });
});
