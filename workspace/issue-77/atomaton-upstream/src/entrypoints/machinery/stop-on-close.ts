#!/usr/bin/env bun
/**
 * stop-on-close.ts — closing an issue an agent is working on asks that run to stop.
 *
 * ## Why closing has to mean something
 *
 * It already looked like it did. #803 was closed by hand while its run held the
 * in-progress label; the run kept going for five more minutes, opened a pull request,
 * and nothing anywhere said that closing had not stopped it. A gesture that reads as
 * "stop this" and does nothing is worse than no gesture, because the person walks
 * away believing it worked.
 *
 * ## Why a stop rather than a reopen
 *
 * Reopening would undo a decision a person just made, and the comment guard's reason
 * for deleting does not apply here: that guard prevents a second run from racing the
 * first, and closing starts no run. So the issue stays closed and the work stops —
 * which is what closing appeared to mean all along.
 *
 * ## Why only a person's close
 *
 * An agent closing the issue it is working on is a normal path, not an accident:
 * `domain/machinery/atomaton-data-pruning.ts` is built around it ("the agent closes it and the
 * job continues"). Stopping the run that just closed its own issue would cut it off
 * mid-wrap-up, so the caller passes the closer and a bot closer is no-op'd here.
 *
 * ## The mechanism is the existing one
 *
 * `/stop` is a comment carrying `STOP_TAG`, which the running job polls for — it has
 * to be a comment because nothing outside a job can reach into it. That works just as
 * well from an `issues: closed` workflow, so no second stop path exists.
 *
 * Usage:
 *   stop-on-close.ts --number N --closer LOGIN [--closer-type Bot|User]
 */
import { parseArgs } from "node:util";
import { LLM_CONTEXT_TAG, STOP_TAG } from "../../adapters/github/tags.ts";
import { actorOfUserType } from "../../adapters/github/actor.ts";
import { closedTheTreeNotice, stopOnCloseNotice } from "../../domain/work/closed-target.ts";
import { descendants, nodesToClose, nodesToStop, subtree } from "../../domain/work/work-tree.ts";
import type { RunHolding } from "../../domain/work/work-tree.ts";
import { closeSubtreeUnder, readWorkTree } from "../../adapters/github/work-tree.ts";
import { runHoldingOn } from "./lib/run-holding.ts";
import { defineScript } from "./lib/script-ref.ts";

export interface StopOnCloseArgs {
  number: string | number;
  closer: string;
  "closer-type": string;
}

export const ref = defineScript<StopOnCloseArgs>(import.meta.url);

/**
 * The whole comment, tags included.
 *
 * `STOP_TAG` is what the running job reads; `LLM_CONTEXT_TAG` keeps this out of the
 * session, for the same reason `/stop`'s own notice is excluded — it is addressed to
 * a person, and an agent reading it would take it as something it was told.
 *
 * The tag goes on when a run holds the root (#1051). A stop tag is a request to a job
 * polling THIS node's thread; posted on a parent with no run of its own it requests
 * nothing, and — with the merged-pull-request defect — it was posted on every close of
 * a parent that had ever merged a pull request, saying `stop=requested` about work
 * nobody was doing. The descendant that IS running gets its own tag on its own node,
 * which is where its job is watching. A holding nobody could read goes either way:
 * the tag goes out in case a run is there, and the receipt's own sentence says the
 * read failed rather than promising the stop reached anything.
 */
export function stopOnCloseBody(args: {
  number: number;
  /** Whether a run holds the root, read when this comment is written (#1051). */
  holding: RunHolding;
  /** The nodes under the root that were closed. */
  closed: readonly number[];
  /** The open nodes under the root that could not be closed. */
  unclosed: readonly number[];
  /** The nodes under the root a stop was posted on. */
  stopped: readonly number[];
  /** The nodes under the root a stop could not be posted on. */
  unreached: readonly number[];
}): string {
  const lines = [LLM_CONTEXT_TAG.write("exclude")];
  if (args.holding !== "idle") lines.push(STOP_TAG.write("requested"));
  lines.push(
    stopOnCloseNotice(args.number, args.holding),
    closedTheTreeNotice({
      closed: args.closed,
      unclosed: args.unclosed,
      stopped: args.stopped,
      unreached: args.unreached,
    }),
  );
  return lines.join("\n");
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      number: { type: "string" },
      closer: { type: "string" },
      "closer-type": { type: "string" },
    },
  });

  if (!values.number) {
    console.error("usage: stop-on-close.ts --number N --closer LOGIN [--closer-type Bot|User]");
    process.exit(2);
  }

  const repo = process.env.GITHUB_REPOSITORY ?? "";
  const number = String(values.number);
  const closer = (values.closer ?? "").trim();

  if (actorOfUserType(values["closer-type"]) === "machinery") {
    console.error(`#${number} was closed by a bot, which is how an agent finishes its own work. Nothing to stop.`);
    return;
  }

  // Closing ends a line of work rather than one node, so the sub-issues and pull
  // requests under it go with it. See `domain/work/work-tree.ts`.
  //
  // The tree is read before anything is decided, and that ordering is the fix for what
  // this used to do: it read the root's label, found none, and returned — which is
  // right about the root and wrong about the work, because an issue can be closed with
  // nothing running on it and a live chain underneath.
  const root = Number(number);
  const { nodes, problems: readProblems } = readWorkTree(repo, root);
  // A failed read is not "nothing to do". The answer this could not determine must not
  // be the one that stays quiet — the rule `guard-comment-during-run.ts` follows, for
  // the same reason.
  if (nodes.length === 0) {
    console.error(`::error::Could not read the work under #${root}: ${readProblems.join("; ")}`);
    process.exit(1);
  }

  const all = subtree(nodes, root);
  const under = descendants(all, root);
  const toStop = nodesToStop(all);
  const toClose = nodesToClose(under);
  if (toStop.length === 0 && toClose.length === 0) {
    console.error(`Nothing is running under #${root} and nothing under it is open. Nothing to do.`);
    return;
  }

  const result = closeSubtreeUnder(repo, root, {
    // Composed from what the closes and the stop notices ANSWERED. The lists used to be
    // read off the tree before either ran, so a node GitHub refused to close was named on
    // the receipt as closed.
    //
    // The descendants only: the root is what the notice's own sentence is about, and
    // listing it among "runs were going on" as well would say it twice.
    receipt: (facts) =>
      stopOnCloseBody({
        number: root,
        holding: facts.holding,
        closed: facts.closed,
        unclosed: facts.unclosed,
        stopped: facts.reached,
        unreached: facts.unreached,
      }),
    actor: closer,
    // Whether a run holds the root is read by the adapter at the write, not here: the
    // walk above read the thread seconds ago, and the receipt's sentence is about now
    // (#1051).
    runHoldingRoot: () => runHoldingOn({ repo, number: root }),
  });
  result.problems.push(...readProblems);

  for (const problem of result.problems) console.error(`::warning::${problem}`);
  // Fatal when the root got nothing that it needed, and when the receipt did not read
  // back as it was written: the second cannot say what the thread now holds, and a close
  // that reported success over a receipt nobody could verify is the same class of claim
  // this Issue is about. A receipt left off on purpose is neither: the tag landed, and the
  // run's own report will reach the person the close was already going to tell.
  if (result.root === "failed" || result.root === "unverified") process.exit(1);

  console.error(
    `#${root} was closed by ${closer || "(unknown)"}. ` +
      `Stopped: ${result.stopped.map((n) => `#${n}`).join(", ") || "none"}. ` +
      `Closed under it: ${result.closed.map((n) => `#${n}`).join(", ") || "none"}.` +
      (result.suppressed.length > 0
        ? ` Receipt left off on ${result.suppressed.map((n) => `#${n}`).join(", ")}: the run's own report reaches the same person.`
        : ""),
  );
}

if (import.meta.main) main();
