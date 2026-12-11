/**
 * merge-readiness.ts — decides whether a pull request may be merged, and says
 * why not when it may not.
 *
 * The verdict comes from the repository's own branch protection, not from an
 * opinion held here. The forge computes its merge state against whatever the active
 * ruleset requires, and the ruleset is a reviewed file
 * (`.github/atomaton/rulesets/*.json`), so changing what "mergeable" means is a change to
 * that file — this module and the tools built on it follow automatically, with no
 * second definition to keep in step.
 *
 * That matters because the previous version WAS a second definition: it decided
 * on its own that checks must be green and conflicts absent. Anything the
 * repository required but this file did not know about went unenforced, and it
 * governed only the agent path — a person merging from the GitHub UI walked past
 * it entirely. Protection now applies to both, and this reports it.
 *
 * The remaining local input is `merge.policy`, which is Atomaton's own concept and
 * has no GitHub equivalent.
 *
 * ## Who is merging
 *
 * That is a parameter here rather than a property of the signals, because the same
 * pull request can be a different question for a different asker: the machinery
 * merges the update and the release pull requests, which change governed paths on
 * purpose, and an agent merges everything else (`MergeActor`).
 *
 * What keeps the two from being a choice any caller can make on its own is that one
 * module makes every merge — `adapters/github/merge-execution.ts` — and this verdict
 * is reached inside it. Every path to the merge API goes through that module, which
 * `tests/contract/merge-sites.test.ts` holds.
 */

import type { MergePolicy } from "./declared-config.ts";
import type { MergeGateMatch } from "./merge-gates.ts";
import { pathClaimedBy } from "./path-patterns.ts";
import { standingFor, type CheckVerdict } from "./standing-verdict.ts";

/**
 * A workflow run on the head commit that has not finished.
 *
 * Deliberately not a `CheckVerdict`. A GitHub Actions status context — `atomaton-check` —
 * does not exist until the job that produces it starts, so for the first minutes of a
 * run the commit carries a workflow run and no check run of that name. Read as
 * `checks-missing` that window is a false statement about the commit ("has not run"
 * while it is in fact running) and it re-triggers the recovery dispatch, which starts a
 * second run of the very job already going. The two are therefore read separately, from
 * separate endpoints, because they answer different questions.
 */
export interface ActiveRun {
  /** The workflow's name — what the run is, not the context it will register. */
  name: string;
  /**
   * The status word as reported, carried only for a blocker to quote.
   *
   * A run is in this list because it has not finished, which the read that filled the
   * list decided; nothing here compares this word.
   */
  evidence: { status: string };
}

/**
 * What the forge's computed merge state came to.
 *
 * The verdict answers "does anything about this pull request's state stop the merge";
 * the rest of `MergeSignals` explains it.
 *
 *   - `clear` — nothing the active ruleset requires stands in the way.
 *   - `unrequired-failure` — something failed that no rule requires. Mergeable where
 *     rules CAN exist, because not requiring it was somebody's decision; not mergeable
 *     where they cannot, which is `requiredChecksEnforceable`'s question.
 *   - `draft` — the pull request is a draft. Read anyway, because not every forge
 *     computes that into the verdict and GitHub does not.
 *   - `conflicting` — it does not merge into its base as it stands.
 *   - `behind` — the base has moved, and the ruleset requires the branch be current.
 *   - `blocked` — something the ruleset requires is not satisfied; which thing is
 *     `explainRequiredChecks`'s question.
 *   - `unknown` — nobody could compute it. Blocks, because an unread answer is not a
 *     yes.
 */
export type MergeVerdict =
  | "clear"
  | "unrequired-failure"
  | "draft"
  | "conflicting"
  | "behind"
  | "blocked"
  | "unknown";

/**
 * A stacked merge, in the terms the issue tree is written in.
 *
 * Three facts, from three different places, and the exemption below is granted only
 * when all three were read and agree:
 *
 *   - `deliveryIssue` — the issue this pull request delivers, from the
 *     `atomaton:parent-issue` line in its own body. Every pull request `create_pr`
 *     makes carries it, stacked or not, so its absence is not "not stacked" but
 *     "nobody wrote down which issue this is for".
 *   - `parentIssue` — that issue's parent, from GitHub's own sub-issue link. A root
 *     issue has none, and a lookup that could not be answered is not a root.
 *   - `baseRefName` — the branch the pull request merges into, which has to be the
 *     branch that parent owns. This is the fact that used to be the whole test.
 *
 * The same three reads decide where a child's work is CUT (`stackedBaseFor` in
 * `adapters/github/branch-placement.ts`): cut from the parent's branch, merged back
 * into it. One rule, read here from the same tree it acts on.
 */
export interface StackedMerge {
  /** The issue this pull request delivers. */
  deliveryIssue: number;
  /** That issue's parent, whose branch is the base. */
  parentIssue: number;
  /** The base branch, named so a refusal or an answer can quote it. */
  baseRefName: string;
}

export interface MergeSignals {
  /**
   * What the forge's computed merge state came to, evaluated against the active
   * ruleset. This is the verdict; everything else here only explains it.
   */
  verdict: MergeVerdict;
  /** Whether the pull request is still open. A closed one is not mergeable. */
  isOpen: boolean;
  /**
   * The words the forge reported, carried only for a blocker to quote back.
   *
   * No rule here reads either of them: `verdict` and `isOpen` above are the answers
   * this module decides on, and they were worked out at the read that translated them
   * (`adapters/github/merge-signals.ts`).
   */
  evidence: {
    mergeStateStatus: string;
    state: string;
  };
  /**
   * Whether the pull request is a draft, read from the pull request itself.
   *
   * Not derived from `verdict`. GitHub documents a draft as one of its merge-state
   * values, but reports a clean state for one in practice, so the `draft` case below
   * never fired and a draft was reported ready to merge. `isDraft` is an attribute
   * of the pull request rather than a computed verdict, so it does not move.
   */
  isDraft: boolean;
  /**
   * Whether the pull request was opened by an agent rather than by a person.
   *
   * Read from the author's type, not from a name, so it does not depend on which
   * identity a deployment runs under.
   *
   * `merge.policy` bounds how much an agent decides on its own, and the work it
   * was meant to bound is the agent's own. A person opening a pull request is
   * proposing something and asking what a reviewer makes of it; merging it for
   * them takes that decision away, and does it before they have read the review.
   * So the policy applies to agent-authored pull requests, and a person's own
   * stays theirs to merge.
   */
  authoredByAgent: boolean;
  /**
   * What is standing for every name the head commit carries a run of — one entry per
   * name, from `domain/delivery/standing-verdict.ts`.
   *
   * The same reading `handoff-validation.ts` dispatches on and `validate-pull-request.ts`
   * writes the mirror from. Nothing here decides which run speaks for a name, and a
   * `stale` entry is a required check the ruleset reads an older verdict for (#807): the
   * caller's validation rewrites the mirror, and a merge is refused in the window before
   * it has run.
   */
  checks: CheckVerdict[];
  /**
   * Workflow runs on the head commit that have not finished, of any workflow.
   *
   * Consulted only where a required context has no check run yet: that absence means
   * "no run exists" only when nothing is running on the commit. See `ActiveRun`.
   *
   * Empty means none was found. The adapter reads this from GitHub on every call
   * rather than only when a context is absent, so empty is never "not asked" — a
   * read that fails degrades to empty as well, which is the pre-existing behaviour
   * (a `checks-missing` blocker and one dispatch attempt), so the failure costs a
   * duplicate run at worst and never a missing one.
   */
  activeRuns: ActiveRun[];
  /**
   * Whether anything was ever started for this head commit.
   *
   * True when the commit carries a check run of any name, a workflow run on it that has
   * not finished, or a run of the CI workflow whose title names it (the check workflow
   * is dispatched at the default branch, so its own run never appears on the commit —
   * #813). False is the state #1229 was left in: `create_pr` lost the validation
   * dispatch, so no check was ever written, and a base branch that requires no check —
   * a stacked pull request into its parent's branch — leaves nothing else to notice it.
   *
   * `activeRuns` above cannot answer this. It holds what has not finished, so a head
   * whose only run has concluded drops out of it, and "finished" is exactly the evidence
   * that a dispatch is not a duplicate.
   */
  headStarted: boolean;
  /**
   * Whether a validation of this pull request has been dispatched and has not concluded.
   *
   * One fact, and no read of the head can answer it: a validation runs at the default
   * branch, so between the dispatch and its first effect — the CI run it starts, which
   * names the head in its title — there is a minute or two in which nothing on the commit
   * says it was ever asked for. The pull request's hold marker is that window's only
   * record, and this is what reads it.
   *
   * #1229's recovery is what needs it: a second dispatch in that window does not add a
   * run, it CANCELS one — `atomaton-validate-pr.yml` goes out with a per-pull-request
   * concurrency group and `cancel-in-progress: true`, so the run it replaces is killed
   * before it writes the mirror, and the CI run it had started is left with no verdict
   * coming. False is the safe answer here, and the adapter answers it for everything it
   * cannot establish: no hold, a hold older than its bound, or a timestamp it could not
   * read. One duplicate validation is cheaper than a head nothing will ever validate.
   */
  validationInFlight: boolean;
  /**
   * Status check contexts the ruleset requires, from
   * `GET /repos/{owner}/{repo}/rules/branches/{branch}`. Empty when the branch
   * has no such rule.
   */
  requiredChecks: string[];
  /**
   * Whether GitHub will refuse a merge on this repository's behalf.
   *
   * False when branch rules are not available at all -- they are a paid feature on a
   * private repository, and this template is adopted by people on a free account. It
   * is not the same as an empty `requiredChecks`: that can be a deliberate choice on
   * a repository where a rule COULD be added, and GitHub still reports a merge as
   * blocked for the other reasons a ruleset carries.
   *
   * It matters because `UNSTABLE` -- a failing check that no rule requires -- is
   * mergeable when a ruleset decided so, and is simply an unguarded red build when no
   * ruleset can exist. Same signal from GitHub, opposite meanings, and only this
   * tells them apart.
   */
  requiredChecksEnforceable: boolean;
  /**
   * The issue-tree fact that makes this a stacked merge — a sub-issue's pull request
   * into its parent issue's branch, which is the normal shape of a tree's delivery —
   * or `null` when the tree does not say so.
   *
   * Read from the tree, not from the base branch's name. It was
   * `isIssueBranch(baseRefName)`, a prefix test, and that exempted a pull request
   * aimed at any branch spelled `atomaton/issue-<n>` whether or not a parent owned
   * it: a string somebody can type, deciding which of the checks below are asked.
   *
   * Everything from `mergePolicy` down describes ONE merge: the one that carries the
   * work to the base branch, where a change ships, becomes what every later run
   * obeys, and becomes what a person is asked to read before it does. A stacked
   * merge has reached none of that, and the pull request that carries the parent's
   * branch to the base branch is judged on the whole aggregate instead. So on a
   * stacked merge none of them is applied. What stands in their place is what covers
   * every pull request anyway: the required check, the reviewer, and the delivery
   * merge itself.
   *
   * `null` leaves every one of them ON, which is the direction a failure takes: see
   * `StackedMerge` for the three reads that have to agree, and
   * `adapters/github/merge-signals.ts` for what each unreadable one answers.
   */
  stackedMerge: StackedMerge | null;
  /** `merge.policy` from config.yaml. Atomaton's own gate, not GitHub's. */
  mergePolicy: MergePolicy;
  /**
   * Paths this pull request changes that govern how agents run — workflows,
   * agent definitions, tool configuration, rulesets.
   *
   * Empty for ordinary work, which is nearly every pull request. Non-empty means
   * the change alters the machinery that decides what an agent may do, including
   * the parts that hold credentials and the parts that gate this very merge.
   */
  governancePaths: string[];
  /**
   * Why the changed-file list could not be read, when it could not.
   *
   * Absent means it was read; `governancePaths` above is then the answer, empty
   * or not. Present means there is no answer, and the two must not share a
   * representation — `merge-signals.ts` used to put the literal string
   * `"(could not read the changed files)"` into `governancePaths`, which
   * produced the refusal "this pull request changes how agents themselves run
   * ((could not read the changed files))". The blocking was right. The sentence
   * was false: the pull request may change nothing of the sort, and what is
   * actually true is that nobody knows.
   */
  governanceUnknown?: string;
  /**
   * Gates from `merge.gates` that apply to this pull request.
   *
   * The project's own conditions, not Atomaton's. `governancePaths` above is the one
   * Atomaton declares for itself; these are whatever an adopter wanted kept out of
   * an agent's hands — a migration, a release note, a labelled change — said in
   * configuration rather than in code here.
   */
  gateMatches: MergeGateMatch[];
  /**
   * Why a declared gate could not be evaluated.
   *
   * Non-empty blocks. A gate that could not be read has not said yes, and the
   * whole point of declaring one is that the merge stops when it applies — so an
   * unusable declaration must not come to the same thing as no declaration.
   */
  gateProblems: string[];
}

export type BlockerKind =
  | "not-open"
  | "draft"
  | "conflicting"
  | "behind"
  | "blocked"
  | "checks-missing"
  | "checks-pending"
  | "checks-failing"
  | "checks-stale"
  | "mergeability-unknown"
  | "merge-policy"
  | "human-authored"
  | "governance-change"
  | "merge-gate"
  | "gate-config-invalid"
  | "governance-unknown";

export interface Blocker {
  kind: BlockerKind;
  /** One line an agent can act on or relay to a human. */
  detail: string;
}

/**
 * Blockers that mean this head commit is going to change, so anything started against it
 * now is written on the wrong commit.
 *
 * The narrow rule, and the one both recovery paths below share: a draft, a conflict, a
 * branch behind its base, a closed pull request and a mergeability nobody has computed
 * are all about to move the head. Everything else leaves it exactly as it is.
 */
const HEAD_WILL_CHANGE: ReadonlySet<BlockerKind> = new Set([
  "not-open",
  "draft",
  "conflicting",
  "behind",
  "mergeability-unknown",
]);

/**
 * Blockers that mean a CI run started against this head commit would be thrown away.
 *
 * `needsCiDispatch` is the recovery path for a required check that never got
 * written -- the normal path is `create_pr` and `commit_and_push` dispatching
 * validation, and this exists for when that did not happen. It fires when a
 * check is missing and nothing in this list is in the way. What the caller starts is
 * a validation, because a validation is what writes the context: the check run of a
 * `workflow_dispatch` run on its own is not counted by a ruleset.
 *
 * It used to fire only when `checks-missing` was the sole blocker, which is a
 * different and much narrower rule: at the time `merge.policy` defaulted to
 * `"manual"`, and that added a `merge-policy` blocker to every pull request. So
 * on any project then using the default -- most of them -- the recovery path
 * could never run at all, and the person who has to do the merge was left
 * waiting on a required check that nothing was going to create.
 *
 * The rule is now about the commit rather than about the merge. `merge-policy`,
 * `human-authored`, `governance-change`, `merge-gate`, `gate-config-invalid`,
 * `governance-unknown` and `blocked` all stop the agent from merging and leave
 * the head commit exactly as it is -- so the check is still needed, and still
 * worth writing, by whoever ends up merging. The kinds below are the ones where
 * it is not: the commit must change first, or there is nothing to validate.
 *
 * `checks-pending` and `checks-failing` are here for the other reason: a run
 * already exists for this commit, so starting a second one duplicates it.
 *
 * That second reason is why a VALIDATION cannot use this set — see
 * `needsValidationDispatch`, which reads `HEAD_WILL_CHANGE` instead. A stale mirror is
 * itself a required check that is failing or pending, so sharing this set made the
 * validation guard fire exactly in the state it exists for: under `blocked`, which is
 * what a failing required check produces, `needsValidationDispatch` was false every
 * time. Not starting a second CI run is a reason about CI; it is not a reason to leave
 * the mirror holding a verdict CI has already replaced (#807).
 */
const CI_WOULD_BE_WASTED: ReadonlySet<BlockerKind> = new Set([
  ...HEAD_WILL_CHANGE,
  "checks-pending",
  "checks-failing",
]);

export interface MergeReadiness {
  ready: boolean;
  blockers: Blocker[];
  /**
   * True when a required check has never run on the head commit and nothing is
   * running there either.
   *
   * A required context that has not registered while a workflow run for the commit is
   * unfinished is `checks-pending`, not a reason to dispatch: the run in flight will
   * create it.
   */
  needsCiDispatch: boolean;
  /**
   * True when a validation would add something the head commit does not have, and the
   * head is not about to change.
   *
   * Two states ask for one. A mirror holding an older verdict than CI's own run of the
   * same name (#807): the recovery is a validation rather than CI, because the verdict
   * already exists and what is missing is the check run the ruleset reads, which
   * `validate-pull-request.ts` writes — one dispatch moves the mirror and the next
   * readiness check is clear. Before #807 this state was invisible: the listing's
   * default answer reported CI's own run as the context's verdict, so this module
   * reported the pull request ready and the merge call came back `Required status check
   * ... is failing`.
   *
   * And a head commit nothing was ever started for (#1229): no check run, no run on it,
   * no CI run naming it. On a base branch that requires a check, `needsCiDispatch` is
   * what notices an absent one — but a stacked pull request's base requires none, so
   * nothing noticed at all, and a lost `create_pr` dispatch left the commit unvalidated
   * with no reviewer ever started. `needsCiDispatch` stands down here rather than
   * stacking: one validation answers both, and `ci_dispatched` beside this is what says
   * which recovery it was.
   *
   * `validationInFlight` holds both reasons down while a dispatch of this pull request is
   * still on its way: the run that would answer either question is already coming, and a
   * second one would cancel it.
   */
  needsValidationDispatch: boolean;
}

/**
 * The deployed files that decide how an agent runs, and so what it may reach.
 *
 * Deployed paths, not source paths: this is what an adopter's repository looks
 * like. A template repository developing the same files under `src/` is doing
 * ordinary work on ordinary files, and adds its own patterns if it wants them
 * covered.
 *
 * One pattern rather than a list of the directories that matter, because the
 * list was wrong. It named `workflows`, `actions`, `atoma` and `rulesets` and
 * omitted `.github/scripts/**` — where the runner's own control logic lives, run
 * by a job holding `contents: write`, `issues: write`, `pull-requests: write`
 * and `actions: write`. An agent could rewrite the rule releasing the
 * in-progress guard, or the auto-dispatch loop limit, and merge it unreviewed.
 *
 * Nothing chose that; enumerating did. `.github/scripts/` arrived after the list
 * was written and nobody added it. A list of exceptions has to be revisited every
 * time the tree grows, and it silently fails when it is not — so this covers the
 * directory and lets a project narrow it, rather than naming parts and hoping the
 * next addition is noticed.
 *
 * It reaches a few files that are not an agent's limits — `dependabot.yml`,
 * `CODEOWNERS`, issue templates. Those change rarely, and the first two are
 * things a person should see change anyway.
 */
export const DEFAULT_GOVERNED_PATHS = [".github/**"] as const;

/** A file whose changer probably meant to change what CI or a deployment does. */
function isGeneratedWorkflow(path: string): boolean {
  return path.startsWith(".github/workflows/");
}

/**
 * Which of `files` the list governs.
 *
 * The matcher itself moved to `path-patterns.ts`, which explains the one pattern
 * form Atomaton accepts and why. `merge.gates` needed the same comparison, and two
 * copies of a security-shaped one is the arrangement that drifts.
 *
 * Read as a whole list rather than pattern by pattern, because `!` makes the order
 * part of the meaning: the last pattern claiming a file decides whether it is
 * governed. What the list does NOT do is claim a file no pattern names — an
 * exclusion list alone governs nothing, rather than everything.
 */
export function governedPathsIn(files: string[], patterns: readonly string[]): string[] {
  return files.filter((file) => pathClaimedBy(file, patterns));
}

/**
 * How many of `activeRuns` to name in a blocker detail.
 *
 * A head commit normally carries one or two runs, so this only matters when a
 * workflow has been re-dispatched several times against the same commit — the case
 * where the detail would otherwise grow a line per attempt. Two names the run that is
 * presumably the one producing the check, and the count says the rest are there.
 */
const RUNS_NAMED = 2;

/** The unfinished runs on the commit, as one clause a blocker can carry. */
function describeActiveRuns(activeRuns: readonly ActiveRun[]): string {
  const named = activeRuns.slice(0, RUNS_NAMED).map((run) => `"${run.name}" (${run.evidence.status})`);
  const rest = activeRuns.length - named.length;
  const more = rest > 0 ? `, +${rest} more` : "";
  // Said without a verb, so one run and several read alike: `unfinished on this
  // commit` is the predicate, and the subject's number does not change it.
  return `${named.length === 1 ? "workflow run" : "workflow runs"} ${named.join(", ")}${more}`;
}

/**
 * Explain a `blocked` verdict in terms of the required checks, so a refusal names
 * the check to fix rather than restating that the forge said no.
 */
function explainRequiredChecks(signals: MergeSignals): Blocker[] {
  const blockers: Blocker[] = [];

  for (const context of signals.requiredChecks) {
    const standing = standingFor(signals.checks, context);
    if (standing.standing === "absent") {
      // Absent is two different situations, and the difference is whether a run for
      // this commit is in flight. GitHub creates the context when the producing job
      // reaches it, so a commit that is being validated right now has its workflow
      // run and no check run of that name — reporting `checks-missing` there was
      // false when it was reported and dispatched a second run of the same work.
      if (signals.activeRuns.length > 0) {
        blockers.push({
          kind: "checks-pending",
          detail:
            `required check "${context}" has not registered yet; ${describeActiveRuns(signals.activeRuns)} ` +
            "unfinished on this commit, and dispatching CI would duplicate it",
        });
      } else {
        blockers.push({
          kind: "checks-missing",
          detail: `required check "${context}" has not run on the head commit`,
        });
      }
    } else if (standing.standing === "pending") {
      blockers.push({
        kind: "checks-pending",
        detail: `required check "${context}" is ${standing.evidence.status}`,
      });
    } else if (standing.standing === "failing") {
      const where = standing.detailsUrl ? ` (${standing.detailsUrl})` : "";
      blockers.push({
        kind: "checks-failing",
        detail: `required check "${context}" concluded ${standing.evidence.conclusion}${where}`,
      });
    }
  }
  return blockers;
}

/**
 * Who is asking to merge.
 *
 * `agent` is a run — a reviewer, an engineer — merging with the run's own token.
 * `machinery` is Atomaton itself: the update machinery applying a release, and the
 * release workflow declaring one. Two actors and no third, because the difference
 * between them is exactly the set of questions the verdict asks (see
 * `decideMergeReadiness`), and a name that is not one of these is a caller that has
 * not decided who it is.
 */
export type MergeActor = "agent" | "machinery";

export function decideMergeReadiness(signals: MergeSignals, actor: MergeActor): MergeReadiness {
  const blockers: Blocker[] = [];

  if (!signals.isOpen) {
    blockers.push({
      kind: "not-open",
      detail: `pull request state is ${signals.evidence.state}, not OPEN`,
    });
  }

  // Before the verdict, because the verdict does not carry this. A forge may report a
  // draft as clean — GitHub does — so relying on the `draft` case below reported a
  // draft as ready and left the refusal to come back from the merge call as a raw API
  // error no blocker kind described.
  if (signals.isDraft) {
    blockers.push({ kind: "draft", detail: "pull request is a draft; mark it ready for review first" });
  }

  switch (signals.verdict) {
    case "clear":
      break;
    case "unrequired-failure":
      // A check is failing and no rule requires it. On a repository that HAS rules
      // that is a decision -- somebody chose not to require this one -- and merging is
      // allowed. Where rules cannot exist, nobody decided anything: it is just a red
      // build with nothing standing in front of it, and letting an agent merge that
      // would make "we handle the free private case" mean "we quietly stopped
      // checking". Atomaton refuses in GitHub's place.
      if (!signals.requiredChecksEnforceable) {
        for (const run of signals.checks) {
          if (run.standing !== "failing") continue;
          const where = run.detailsUrl ? ` (${run.detailsUrl})` : "";
          blockers.push({
            kind: "checks-failing",
            detail:
              `check "${run.name}" concluded ${run.evidence.conclusion}${where}. ` +
              "Branch rules are unavailable on this repository, so GitHub does not " +
              "block this merge and Atomaton does.",
          });
        }
      }
      break;
    case "draft":
      // Kept although `isDraft` above already covers it, so this does not break if a
      // forge starts computing it into the verdict. Guarded to avoid reporting the
      // same blocker twice when it does.
      if (!signals.isDraft) {
        blockers.push({ kind: "draft", detail: "pull request is a draft; mark it ready for review first" });
      }
      break;
    case "conflicting":
      blockers.push({
        kind: "conflicting",
        detail:
          "branch conflicts with the base; call merge_base_into_branch, resolve the conflicts it leaves, " +
          "then commit_and_push before merging",
      });
      break;
    case "behind":
      blockers.push({
        kind: "behind",
        detail:
          "branch is behind the base and the ruleset requires it current; call merge_base_into_branch " +
          "(sync_branch only fast-forwards this branch from its own remote branch)",
      });
      break;
    case "blocked": {
      // Blocked by branch protection. Name the specific required checks when we
      // can; fall back to the raw verdict when the cause is something else the
      // ruleset requires (a review, an unresolved thread).
      const explained = explainRequiredChecks(signals);
      if (explained.length > 0) blockers.push(...explained);
      else
        blockers.push({
          kind: "blocked",
          detail:
            "branch protection blocks this merge for a reason outside the required checks " +
            "(for example a required review or an unresolved conversation); inspect the pull request",
        });
      break;
    }
    default:
      blockers.push({
        kind: "mergeability-unknown",
        detail: `GitHub reports mergeStateStatus=${signals.evidence.mergeStateStatus ?? "null"}; retry shortly`,
      });
  }

  // A mirror that holds an older verdict than CI's own run of the same name. Outside the
  // switch above, deliberately: this is refused on the evidence rather than on GitHub's
  // computed state, because a state is what #807 caught agreeing with a merge the API
  // then refused. CI reached `passing` afterwards and the mirror has not caught up, so
  // the verdict the ruleset would read is the older one — and that is the refusal.
  for (const context of signals.requiredChecks) {
    if (!standingFor(signals.checks, context).stale) continue;
    blockers.push({
      kind: "checks-stale",
      detail:
        `required check "${context}" on the head commit is an older verdict than CI's own run of that name, ` +
        "which concluded passing later; the ruleset reads the mirror and not that run, so this merge is " +
        "refused until the mirror is written again with the newer conclusion",
    });
  }

  // A person's pull request is theirs to merge, whatever the policy says. They
  // opened it to hear what a reviewer makes of it, and merging it for them ends
  // that before they have read the answer.
  //
  // `actor` is who is merging, and the four groups from here down are the questions
  // only an AGENT's merge is asked. They are all of one kind: is this merge the
  // agent's to make. The checks, the conflicts, the draft, the stale mirror above
  // are a different kind — what the merge itself would do — and they are asked
  // whoever is asking.
  //
  // The machinery actor is the update machinery applying a released version onto
  // `.github/**`, and the release workflow declaring that version in `package.json`.
  // Both are governed paths and both are the design rather than a hole, which
  // `config.yaml`'s `merge` comment says in as many words; this parameter is that
  // paragraph, in the one place it is enforced. What bounds it is not a path list
  // but the pull request it is allowed to touch: the machinery merges only what it
  // opened itself, and `adapters/github/merge-execution.ts` refuses anything else
  // before this function is called.
  if (actor === "agent" && !signals.authoredByAgent) {
    blockers.push({
      kind: "human-authored",
      detail: "a person opened this pull request; review it and report, but leave the merge to them",
    });
  }

  // Everything below describes one merge: the one that carries the work to the
  // base branch. A stacked merge is a checkpoint in the tree, not a delivery --
  // nothing ships, no run obeys it yet, and the parent's own pull request carries
  // the whole aggregate through every check below. Applying them here would judge
  // the same change twice, the first time on something that is not in effect, and
  // under `merge.policy: manual` it would put every child of a decomposition in
  // front of a person before the parent could be judged at all.
  //
  // The exemption is the pull request's BASE, not its diff: the change itself is
  // read at both levels by the reviewer, and the delivery merge is where all of
  // this is decided for real.
  //
  // `actor === "agent"` and not the tree: everything inside is about what an agent
  // may merge, and the machinery's merges are the delivery merges themselves.
  if (actor === "agent" && !signals.stackedMerge) {
    if (signals.mergePolicy !== "auto") {
      blockers.push({
        kind: "merge-policy",
        detail: `merge.policy is '${signals.mergePolicy}', not 'auto'; a human performs the merge`,
      });
    }

    // Every other gate here is something an agent may satisfy and then merge. This
    // one it may not, because the change would alter the gates themselves.
    //
    // Workflows, agent definitions, tool configuration and rulesets are where an
    // agent's limits live — which credentials reach a run, which commands a hook
    // refuses, what a ruleset requires before a merge. An agent that can merge a
    // change to those can widen its own reach, and no later check catches it: the
    // next run already obeys the new file.
    //
    // Not a suspicion that an agent means to. A prompt injection carried in an
    // issue body, or a plain mistake, reaches just as far, and both stop at a
    // person reading the diff.
    // Same fail-closed outcome as the gate below, with a true sentence. The
    // changed files are what decides whether this touches governance, so not
    // having them means the question is open, and an open question about the
    // machinery agents run on is a person's to close.
    if (signals.governanceUnknown) {
      blockers.push({
        kind: "governance-unknown",
        detail:
          "whether this pull request changes how agents themselves run could not be determined " +
          `(${signals.governanceUnknown}), so the merge falls to a person`,
      });
    }

    if (signals.governancePaths.length > 0) {
      const shown = signals.governancePaths.slice(0, 5).join(", ");
      const rest = signals.governancePaths.length - 5;
      blockers.push({
        kind: "governance-change",
        detail:
          `this pull request changes how agents themselves run (${shown}${rest > 0 ? `, +${rest} more` : ""}); ` +
          "review it and report, but leave the merge to a person" +
          // Said here because this is the moment someone is looking. The commonest
          // reason to touch a generated workflow is to change what CI or a
          // deployment does, and under Atomaton that is not where those live -- so
          // name the place it does live rather than only refusing the merge.
          (signals.governancePaths.some(isGeneratedWorkflow)
            ? ". If the intent was to change what CI or deployment does, that belongs in " +
              "`.github/atomaton/config.yaml` (`checks.jobs`, `deploy.on_merge`) rather than in a " +
              "workflow file — an agent can write config and cannot write a workflow. If this is an " +
              "upgrade of the generated deliverable, it is exactly what a person should be merging"
            : ""),
      });
    }

    // The project's own version of the gate above. Same shape, same outcome — the
    // agent reviews and reports, a person merges — but the condition comes from
    // `merge.gates` in config.yaml rather than from this file, because what must
    // not be merged unread is a property of the project and not of Atomaton. A
    // migration, a change to a pricing table, a release note: nothing here could
    // have guessed them.
    //
    // The reason is relayed verbatim, in whatever language it was written in. It is
    // addressed to the person who will merge, and they wrote it.
    for (const match of signals.gateMatches) {
      const shown = match.evidence.slice(0, 5).join(", ");
      const rest = match.evidence.length - 5;
      const because = shown ? ` (matched ${shown}${rest > 0 ? `, +${rest} more` : ""})` : "";
      blockers.push({
        kind: "merge-gate",
        detail:
          `a merge gate declared by this project applies${because}: ${match.reason}` +
          " — review it and report, but leave the merge to a person",
      });
    }

    // Fail closed. An unreadable gate is the case this whole mechanism exists for:
    // if a broken declaration merely disappeared, the way to merge past a gate
    // would be to break it, and the diff that breaks it would be merged by the
    // agent the gate was meant to stop.
    for (const problem of signals.gateProblems) {
      blockers.push({
        kind: "gate-config-invalid",
        detail:
          `a declared merge gate could not be evaluated, so this merge falls to a person: ${problem}`,
      });
    }
  }

  const needsCiDispatch =
    blockers.some((b) => b.kind === "checks-missing") && !blockers.some((b) => CI_WOULD_BE_WASTED.has(b.kind));

  // The other recovery path, and the NARROWER guard. `CI_WOULD_BE_WASTED` cannot stand in
  // here: a stale mirror is a required check that is failing or pending, so that set
  // holds in exactly the state this exists for, and the dispatch never happened. Only a
  // head that is going to change stops it.
  //
  // `!headStarted` is the second state that asks for one — see `needsValidationDispatch`.
  // It is subordinate to `needsCiDispatch` rather than an alternative to it: a commit
  // with a required check missing is the CI recovery's, and saying both had fired would
  // make one dispatch read as two.
  //
  // `!validationInFlight` is the repeat call: a validation dispatched a minute ago is
  // already answering whichever question is open here, and the workflow replaces a running
  // validation rather than joining it — so the second dispatch destroys the first instead
  // of being redundant.
  const needsValidationDispatch =
    !needsCiDispatch &&
    !signals.validationInFlight &&
    (blockers.some((b) => b.kind === "checks-stale") || !signals.headStarted) &&
    !blockers.some((b) => HEAD_WILL_CHANGE.has(b.kind));

  return { ready: blockers.length === 0, blockers, needsCiDispatch, needsValidationDispatch };
}

/** Render blockers as a numbered list for a tool result or an issue comment. */
export function formatBlockers(blockers: Blocker[]): string {
  return blockers.map((b, i) => `${i + 1}. [${b.kind}] ${b.detail}`).join("\n");
}
