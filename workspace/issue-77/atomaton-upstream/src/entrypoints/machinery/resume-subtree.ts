#!/usr/bin/env bun
/**
 * resume-subtree.ts — bring back everything a stop held, not just the node it was
 * typed on.
 *
 * `/stop` reaches the work under the issue a person named, so `/resume` has to reach
 * the same work or the model is only half true: you would stop a chain with one
 * comment and restart it with one comment per node, which is the checklist this was
 * built to remove. See `domain/work/work-tree.ts`.
 *
 * ## What it does not need to remember
 *
 * Nothing. There is no record of what a particular stop covered, and there does not
 * have to be: a node is resumable when it is open, nothing is running on it, and its
 * last run ended on a stop. All three are readable from the tree and the thread, so
 * `/resume` asks the same question `/stop` asked rather than replaying an answer.
 *
 * ## The root is not started here
 *
 * The workflow already dispatches the node the comment was typed on, through
 * `resolve-resume-agent.ts` and the ordinary dispatch path. This starts the
 * descendants, so the two halves keep the one entry point each rather than one path
 * gaining a special case.
 *
 * Best-effort in every direction: a descendant that cannot be started is a warning.
 * The run the person asked for is already going, and failing this step would report
 * that none of it happened.
 *
 * ## A thread nobody read is not a thread that says nothing
 *
 * The third condition — how the last run ended — is read one candidate at a time, and
 * that read can fail. "It did not end on a stop" and "its thread could not be read" are
 * different answers, and folding them would report a node as not held on the strength of
 * a read that never happened (#1047). So a failed read is a warning like the others: the
 * node is left alone, and the closing line says what could not be read instead of
 * claiming there was nothing there. `readWorkTree`'s `problems` follow the same rule one
 * level up.
 *
 * Usage:
 *   resume-subtree.ts --number N [--notify LOGIN]
 */
import { parseArgs } from "node:util";
import { descendants, listNodes, nodesToResume, resumeCandidates, subtree, type WorkNode } from "../../domain/work/work-tree.ts";
import { dispatchRunner } from "../../adapters/actions/dispatch.ts";
import { lastEnding, readWorkTree } from "../../adapters/github/work-tree.ts";
import { mostRecentAgentOn } from "./resolve-resume-agent.ts";
import { defineScript } from "./lib/script-ref.ts";

export interface ResumeSubtreeArgs {
  number: string | number;
  notify: string;
}

export const ref = defineScript<ResumeSubtreeArgs>(import.meta.url);

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: { number: { type: "string" }, notify: { type: "string" } },
  });

  if (!values.number) {
    console.error("usage: resume-subtree.ts --number N [--notify LOGIN]");
    process.exit(2);
  }

  const repo = process.env.GITHUB_REPOSITORY ?? "";
  const root = Number(values.number);
  const { nodes, problems } = readWorkTree(repo, root);
  for (const problem of problems) console.error(`::warning::${problem}`);
  if (nodes.length === 0) {
    console.error(`Could not read the work under #${root}; nothing beyond it was resumed.`);
    return;
  }

  // The endings come one node at a time, and only for the ones that could still be
  // resumed on structure alone. Asking every node in a large tree how its last run
  // ended would be a request per node for an answer most of them cannot use.
  const candidates = resumeCandidates(descendants(subtree(nodes, root), root));
  const stoppedLast = new Set<number>();
  // A candidate whose thread could not be read is neither resumed nor ruled out: it is
  // named, here and in the closing line, rather than dropped quietly (#1047).
  const unread: WorkNode[] = [];
  for (const node of candidates) {
    const ending = lastEnding(repo, node.number);
    if (!ending.readable) {
      console.error(`::warning::${ending.problem}; whether a stop held #${node.number} is unknown, so it was not resumed.`);
      unread.push(node);
    } else if (ending.ending === "stopped") {
      stoppedLast.add(node.number);
    }
  }
  const resumable = nodesToResume(candidates, stoppedLast);

  if (resumable.length === 0) {
    console.error(
      unread.length === 0
        ? `Nothing under #${root} was waiting to be resumed.`
        : `Nothing under #${root} was seen waiting to be resumed; how the last run on ${listNodes(unread)} ended could not be read.`,
    );
    return;
  }

  const started: number[] = [];
  for (const node of resumable) {
    const agent = mostRecentAgentOn(repo, node.number);
    if (!agent) {
      console.error(`::warning::#${node.number} was stopped but nothing says which agent ran there; skipping.`);
      continue;
    }
    const outcome = dispatchRunner({
      context: `a resume on #${root} reached #${node.number}, which a stop had held`,
      agent,
      type: node.kind,
      number: node.number,
      notify: (values.notify ?? "").trim(),
      repo,
    });
    if (outcome === "dispatched") started.push(node.number);
    else console.error(`::warning::could not resume ${agent} on #${node.number} (${outcome}).`);
  }

  console.error(
    started.length > 0
      ? `Resumed under #${root}: ${started.map((n) => `#${n}`).join(", ")}`
      : `Nothing under #${root} could be resumed.`,
  );
  if (unread.length > 0) {
    console.error(`How the last run on ${listNodes(unread)} ended could not be read; what a stop held there is unknown.`);
  }
}

if (import.meta.main) main();
