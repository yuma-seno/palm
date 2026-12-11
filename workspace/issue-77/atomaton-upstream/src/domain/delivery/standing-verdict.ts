/**
 * standing-verdict.ts — what is standing for one required context on one commit.
 *
 * A ruleset asks one question per required context: on THIS commit, has
 * `atomaton-check` passed? The answer is not in any single check run. The same commit
 * and the same name carry the mirror `validate-pull-request.ts` writes through the
 * Checks API, the workflow's own run of that job, a re-run of it, and — on a commit
 * left by the old behaviour — several of either (#807). This module is the one place
 * that reads them into an answer, so a reader that asks the question does not carry a
 * rule of its own for answering it.
 *
 * ## Who writes the verdict, and who reads it
 *
 * `validate-pull-request.ts` is the writer: a validation is the only thing holding
 * `checks: write`, so it is the only thing that can put the ruleset's answer on a
 * commit, and it moves the mirror it already wrote rather than adding a second beside
 * it (`mirrorCheckRuns` below is what it moves).
 *
 * `merge-readiness.ts` reads it to refuse a merge and say which context is to blame;
 * `handoff-validation.ts` reads it to decide whether a person being handed the pull
 * request could merge it as it stands. Another reader costs no new rule: what it has to
 * know is in the object, not in the reader.
 *
 * ## The rule
 *
 * The run that speaks for a name is a MIRROR's, and the worst of them when there are
 * several: a name whose verdict depends on which run is read is not a verdict. A name
 * with no mirror is answered by the worst of its own runs.
 *
 * The fallback is not a second reading of `atomaton-check`. It is a required context this
 * repository does not write, which is satisfied by the workflow that does — reading it as
 * absent instead would dispatch a validation to write a mirror for a check somebody
 * else's CI already answers. What it must not become is a mirror's stand-in: a commit
 * carrying a green job run AND a mirror is still answered by the mirror, which is #807.
 *
 * `stale` is the other half of #807: a mirror that is not passing while a run of that
 * name which is NOT a mirror concluded passing afterwards. CI has reached a verdict the
 * mirror has not caught up with, and the ruleset reads the mirror, so the commit is
 * refused until a validation rewrites it.
 *
 * ## The field that separates the two kinds
 *
 * `external_id` is where a producer names its own run. GitHub Actions fills it with the
 * job's UUID; a check run created through `POST /check-runs` carries `""` unless its
 * creator sets one. `MIRROR_EXTERNAL_ID` is what this repository sets, and matching it
 * exactly is the whole identification: a run without the marker is not a mirror, whatever
 * else it carries.
 *
 * The empty string used to be accepted here too, because mirrors written before the
 * marker existed carry one — and that made the identification rest on the writer's
 * manners: an empty `external_id` is also what any other app's check run carries, so a
 * stray run of a required name was adopted as a mirror. The creation body builds the
 * marker in (`mirror-checks.ts`), which is what lets this name nothing but its own runs.
 *
 * ## A commit whose mirror predates the marker
 *
 * Its mirror is not recognised here, and moving it is not possible either: GitHub refuses
 * a `PATCH` of a run another app created. What reads it is the fallback — with no mirror
 * of the name, the worst of the name's own runs is the answer — and what repairs the
 * commit is the next push, whose validation writes a marked mirror. A pull request begun
 * before the marker may stay refused until it is pushed again; the window closes as
 * pushes replace those commits.
 */

import { conclusionPassed } from "../work/pr-validation.ts";

/** The marker this repository stamps on the check runs it writes. */
export const MIRROR_EXTERNAL_ID = "atomaton-mirror";

/**
 * A check run as a commit's listing reports it, cut to what a verdict reads.
 *
 * `external_id` is which kind of run it is and `completed_at` is when it last spoke —
 * both needed only because one name can carry several runs.
 */
export interface ReportedCheckRun {
  /** The check name — the context a ruleset requires. */
  name: string;
  /** GitHub `status`: queued | in_progress | completed. */
  status: string;
  /** GitHub's `conclusion`, null while incomplete. */
  conclusion: string | null;
  /** GitHub's `external_id`: the marker above for a mirror, a job's UUID for Actions. */
  external_id?: string | null;
  /** When it concluded, comparable as a string: both are `Z`-suffixed and fixed-width. */
  completed_at?: string | null;
  details_url?: string;
}

/** Whether `run` is a mirror this repository wrote rather than a workflow's own run. */
export function isMirrorCheckRun(run: Pick<ReportedCheckRun, "external_id">): boolean {
  return run.external_id === MIRROR_EXTERNAL_ID;
}

/**
 * The runs of `runs` that are this repository's mirrors.
 *
 * What the writer moves: a later verdict updates these rather than adding a run beside
 * them, because a second run of the same name is a second answer to a question a ruleset
 * asks once. The caller's own run type is kept, so a listing that carries each run's
 * Checks API id hands that id back to be addressed.
 */
export function mirrorCheckRuns<TRun extends Pick<ReportedCheckRun, "external_id">>(
  runs: readonly TRun[],
): TRun[] {
  return runs.filter((run) => isMirrorCheckRun(run));
}

/**
 * Whether a completed check run's conclusion is a pass.
 *
 * The words themselves are `domain/work/pr-validation.ts`'s, which is the inner context
 * and the one place they mean anything; this is the check-run half of the same question,
 * which also asks whether the run has concluded at all.
 */
export function isPassingCheckRun(run: Pick<ReportedCheckRun, "status" | "conclusion">): boolean {
  return run.status === "completed" && conclusionPassed(run.conclusion);
}

/** What stands for a context. */
export type Standing =
  /** Nothing of that name is on the commit. */
  | "absent"
  /** Not finished: it may still register, or still finish. */
  | "pending"
  /** Finished, and the ruleset accepts it. */
  | "passing"
  /** Finished, and the ruleset does not. */
  | "failing";

/** The verdict for a context the commit carries at least one run of. */
export interface CheckVerdict {
  /** The check name — the context a ruleset requires. */
  name: string;
  /** What the run that spoke came to. The one field of this interface a rule reads. */
  standing: "pending" | "passing" | "failing";
  /**
   * The words the forge reported, carried so a blocker can quote them back.
   *
   * Neither is read by a rule: which word means which `standing` was decided here.
   */
  evidence: { status: string; conclusion: string | null };
  detailsUrl?: string;
  /**
   * Whether the run that spoke is an older verdict than CI's own run of the name.
   *
   * Only a name with a mirror can be stale: it is the mirror that has not caught up,
   * and it is the mirror a ruleset reads.
   */
  stale: boolean;
}

/** The verdict for a context nothing has run: nothing stands for it, and nothing is behind. */
export interface AbsentVerdict {
  name: string;
  standing: "absent";
  stale: false;
}

/** What is standing for one context on one commit. */
export type StandingVerdict = CheckVerdict | AbsentVerdict;

/** How the three answers rank when one name carries several runs: the worst speaks. */
const RANK: Record<"passing" | "pending" | "failing", number> = { passing: 0, pending: 1, failing: 2 };

/** The one check-run status that has a conclusion to read. */
const COMPLETED = "completed";

/**
 * What a run came to, from the two words GitHub reports it with.
 *
 * The single place either word is compared, so every reader of the verdict sees an
 * answer and no reader sees the vocabulary. A run that has not finished is pending
 * whatever its conclusion field holds.
 */
function standingOf(run: ReportedCheckRun): "passing" | "pending" | "failing" {
  if (run.status !== COMPLETED) return "pending";
  return conclusionPassed(run.conclusion) ? "passing" : "failing";
}

/** The verdict for ONE name, from a listing that has at least one run of it. */
function verdictFor(runs: readonly ReportedCheckRun[], name: string): CheckVerdict {
  const ofName = runs.filter((run) => run.name === name);
  const mirrors = mirrorCheckRuns(ofName);
  const speaking = mirrors.length > 0 ? mirrors : ofName;
  const spoken = speaking.reduce((a, b) => (RANK[standingOf(b)] > RANK[standingOf(a)] ? b : a));
  const standing = standingOf(spoken);

  return {
    name,
    standing,
    evidence: { status: spoken.status, conclusion: spoken.conclusion },
    ...(spoken.details_url ? { detailsUrl: spoken.details_url } : {}),
    stale:
      mirrors.length > 0 &&
      standing !== "passing" &&
      ofName.some(
        (run) =>
          !isMirrorCheckRun(run) &&
          standingOf(run) === "passing" &&
          // A run with no completion time has not concluded, and any concluded run is
          // later; both are `Z`-suffixed and fixed-width, so this is a time comparison.
          (run.completed_at ?? "") > (spoken.completed_at ?? ""),
      ),
  };
}

/**
 * The verdict for every name the commit carries a run of — one per name.
 *
 * `filter=all` is what makes this necessary: the endpoint's default answer is one run
 * per name, and it chose a green re-run over the failing mirror the merge was refused
 * over (#807).
 */
export function standingVerdicts(runs: readonly ReportedCheckRun[]): CheckVerdict[] {
  return [...new Set(runs.map((run) => run.name))].map((name) => verdictFor(runs, name));
}

/**
 * The verdict for one context — `absent` when the commit carries no run of that name.
 *
 * A required context nothing has written is a verdict, not a missing entry: it is the
 * #632 state, and a reader that had to remember the difference would be holding the
 * rule this object exists to hold.
 */
export function standingVerdict(runs: readonly ReportedCheckRun[], name: string): StandingVerdict {
  return runs.some((run) => run.name === name)
    ? verdictFor(runs, name)
    : { name, standing: "absent", stale: false };
}

/** The verdict for `name` among verdicts already derived, `absent` when there is none. */
export function standingFor(verdicts: readonly CheckVerdict[], name: string): StandingVerdict {
  return verdicts.find((verdict) => verdict.name === name) ?? { name, standing: "absent", stale: false };
}
