/**
 * footer.ts — the phase of `post-result-comment.ts` that builds the footer.
 *
 * One block, assembled in one place, because two kinds of comment carry it: the result
 * comment this file posts, and the comment a session-ending tool posted instead.
 */
import { gh } from "../../../../adapters/github/gh.ts";
import { isMerged, type TargetState } from "../../../../domain/work/closed-target.ts";
import { howItWasCutShort, reachedLimit } from "./ending.ts";

/**
 * The footer, as one block — the only place its pieces are assembled.
 *
 * Two kinds of comment carry it. The result comment this file posts when the
 * model returned prose, and — through `appendFooter` — the comment a
 * session-ending tool posted instead, which used to end the run with no footer
 * and whose tokens the metrics report (`token-line.ts`) then never counted. The
 * footer is about ONE run, so it goes on the ONE comment that ended that run's
 * turn, whichever of the two that was.
 *
 * The report link is to the branch tip rather than to a commit, because the
 * report is written after this comment is posted — which is what somebody
 * following it wants anyway: the current state, including this run. A permalink
 * would show the metrics as they were a moment before.
 *
 * Omitted rather than guessed when the repository is unknown, because a broken
 * link in every comment is worse than no link at all.
 */
export function buildFooter(args: {
  agent: string;
  runUrl: string;
  repo?: string;
  /** The token line, as the run's log gave it up. Absent when the log carried no usage. */
  tokenLine?: string;
  /**
   * What the tools did to this run, counted from its session by `tool-trouble.ts`.
   * Absent when there was none, which is the ordinary run.
   */
  toolTrouble?: string;
  /** How the run ended, for the cut-short notices. Empty in the appended footer. */
  endedBecause?: string;
  /** What became of the node this run worked on, when the advice depends on it. */
  target?: TargetState;
  /** What a run that hit a limit spent its budget on, from `tool-tally.ts`. */
  spentOn?: string;
}): string {
  const lines: string[] = ["---"];
  if (args.tokenLine !== undefined) lines.push(args.tokenLine);
  const metrics = args.repo
    ? ` · [metrics](https://github.com/${args.repo}/blob/atomaton-data/metrics/report.md)`
    : "";
  lines.push(`_run by [${args.agent}](${args.runUrl})${metrics}_`);
  // Under the run link and above the notice saying how to continue: this is a fact
  // about the run, the notice is the action, and the action reads last.
  //
  // No `⚠️`, in the same voice as the token line and the run link above it. The
  // marker means one thing in this footer -- the run was cut off and a person has to
  // continue it -- and this line is not that. Most of what it counts is a guard doing
  // its job, which `looksRefused` exists to distinguish from a tool breaking;
  // measured, 107 of 396 runs carried a refused or errored call, so a warning sign
  // here would appear on a quarter of all comments and the one below it would stop
  // being read. The line's job is to make the count impossible to lose, not to claim
  // a fault.
  if (args.toolTrouble !== undefined) lines.push(`_${args.toolTrouble}_`);
  if (args.endedBecause === "stopped") {
    // Says the session survived, because that is the whole difference between this
    // and cancelling the job, and the person who stopped it cannot tell from here
    // which one they got.
    //
    // The command it offers has to be one the thread can still take. On a merged pull
    // request neither `/resume` nor `/<agent>` can run, so the footer says what is true
    // and stops there; the mention above names where the follow-up belongs (#455).
    const saved = "⏸️ _Stopped on request. **The session is saved.**";
    if (args.target !== undefined && isMerged(args.target)) {
      lines.push(`${saved} This pull request is merged already, so there is nothing to resume._`);
    } else if (args.target !== undefined && args.target.known && args.target.state !== "open") {
      lines.push(`${saved} That thread is closed — reopen it to continue._`);
    } else {
      lines.push(
        `${saved} Comment \`!resume\` to continue, or \`/${args.agent}\` ` +
          `with an instruction below._`,
      );
    }
  } else if (reachedLimit(args.endedBecause)) {
    // The limits only. A failed run's footer would repeat what the failure notice above
    // it already says -- that it did not finish, and how to continue.
    lines.push(`⚠️ _The run ${howItWasCutShort(args.endedBecause)}. Comment \`/${args.agent}\` to continue._`);
  }
  // Under the line that says what to do, because it is the fact that decides
  // whether that is the right thing to do — see `tool-tally.ts`.
  if (args.spentOn !== undefined) lines.push(`_${args.spentOn}_`);

  return lines.join("\n");
}

/**
 * Append the footer onto the comment a session-ending tool posted, in place.
 *
 * A tool that ends the session (`create_pr`, `launch_sub_agent`,
 * `request_close_issue`, `reload_environment`) posts its own turn-ending comment
 * and records it (`ending-comment.ts`, in the run's own directory). This reads it
 * back and PATCHes the footer onto it, so the run's tokens reach the metrics
 * report — which counts token lines off comment bodies — and a person reading the
 * thread sees the same run facts they would under any result comment.
 *
 * Reading the body back rather than recording it at post time: the file carries an
 * id, which is the only fact still true hours later. A body read fresh is the
 * body that is really there, whatever touched the comment in between.
 */
export function appendFooter(args: {
  repo: string;
  commentId: string;
  agent: string;
  runUrl: string;
  tokenLine?: string;
  toolTrouble?: string;
}): void {
  const current = gh(
    "api",
    `repos/${args.repo}/issues/comments/${args.commentId}`,
    "--jq",
    ".body",
  );
  if (current.code !== 0 || !current.stdout.trim()) {
    console.error(
      `could not read the ending comment ${args.commentId}: ` +
        `${current.stderr || current.stdout || "(empty body)"} -- the footer is not appended`,
    );
    return;
  }
  const body = `${current.stdout.trim()}\n\n${buildFooter({
    agent: args.agent,
    runUrl: args.runUrl,
    repo: args.repo,
    tokenLine: args.tokenLine,
    toolTrouble: args.toolTrouble,
  })}`;
  const updated = gh(
    "api",
    `repos/${args.repo}/issues/comments/${args.commentId}`,
    "--method",
    "PATCH",
    "-f",
    `body=${body}`,
  );
  if (updated.code !== 0) {
    console.error(`could not append the footer: ${updated.stderr || updated.stdout}`);
    return;
  }
  console.error(`footer appended to the ending comment ${args.commentId}`);
}
