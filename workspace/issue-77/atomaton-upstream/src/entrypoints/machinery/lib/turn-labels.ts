/**
 * turn-labels.ts — the two labels that say whose ball a node's turn is, moved together.
 *
 * `atomaton/in-progress` says work is in flight under the node: a run executing, or
 * a turn parked on agents working under it (#208). `atomaton/waiting-for-person`
 * says the turn came back and the machinery is waiting for a person (#223). The two
 * are complementary by construction, which is why one function moves both: a caller
 * that remembered to add one and forgot the other would leave a node wearing both
 * or neither, and neither state is readable.
 *
 * A closed node — an issue closed, a pull request merged or dropped — carries
 * NEITHER (#352). The turn is over, and a label naming who holds it names nobody:
 * a closed issue cannot be replied to through the machinery, so the waiting side
 * reads as a request nobody can act on, and the running side outlives the work it
 * describes. This takes back half of #223's rule — that label deliberately stayed
 * on a closed node as the filter of work that stopped there — because the filter
 * caught the person's eye as a live question on work that was over (#348, #335,
 * #338 on the pull-request side, #342 on the issue side); the thread tells that
 * story instead.
 *
 * The close is enforced here, at the one function every label writer calls, rather
 * than at each caller: a run that merges its own pull request and ends, a hand-off
 * refused because the target closed, the watch healing a run that died after its
 * node closed — all of them arrive here carrying a phase the node has already left.
 * The state is read, not assumed; the writers that run AFTER a close are exactly
 * the ones whose phase knowledge is stale. The readers that name `closed` directly
 * (the close-event strips and the runner's end-of-run strip) make the same read for
 * the mirror reason: the runner's strip fires on every ending, open nodes included,
 * and only the read can tell a node this run just closed from one whose turn is
 * still live — an open node gets no write, so the release's `waiting-for-person`
 * survives it. The removals take only what the read saw on, so a strip on a node
 * wearing neither label makes no write either, and the repository's unlabeled
 * closes stay silent.
 *
 * ## The write, read back before the step goes green (#1125)
 *
 * These labels are what the guard and a reader of the page act on, so a move that did
 * not happen is not a line to warn about: it is a state a later decision reads as
 * true. `palm` #4 and `atoma` #25 both ended with the turn a person's and
 * `atomaton/in-progress` still on the node, because a failed edit was a warning and
 * the step stayed green. So this writes the way the claim (`claim-turn.ts`) writes:
 * the edit must succeed, and what the node is wearing is read back and compared
 * before the step returns.
 *
 * An add and a remove are two calls and GitHub offers no atomic swap between them, so a
 * reader of the page can catch the node wearing both or neither for as long as those two
 * calls take; that window cannot be closed from here, and nothing in this module pretends
 * otherwise. What is closed is the state the step leaves behind: the read-back must show
 * exactly the phase's labels, and a move found half applied — both on, or neither — is
 * applied again and read again. Only a read-back that still disagrees when the retries are
 * spent fails the step, which is the honest answer at that point: the node is wearing a
 * state no reader can act on.
 *
 * The retry is the claim's read policy ([1s, 2s, 4s]) for the claim's reason — GitHub
 * does not guarantee read-after-write, so a read taken too soon is not yet an answer
 * about what the write did. A read-back that cannot be read at all is not an answer
 * either, and takes the same road: a move nobody could see is not reported as made.
 *
 * ## The road the writes take (#1154)
 *
 * A label write goes through the REST issues endpoints — `POST .../issues/{n}/labels` with
 * the names in the body to put one on, `DELETE .../issues/{n}/labels/<URL-encoded name>`
 * to take one off — and never `gh issue edit`, whose GraphQL mutations
 * (`addLabelsToLabelable` / `removeLabelsFromLabelable`) are typed by the labelable and so
 * need `pull-requests: write` for a pull request.
 *
 * Changing the endpoint is not what makes a pull request's labels writable: with
 * `issues: write` and `pull-requests: read`, two real closes refused the REST calls this
 * module makes with `Resource not accessible by integration` (403), exactly as they had
 * refused the GraphQL ones (#1154). A pull request's labels need `pull-requests: write`,
 * which is why `atomaton-pr-closed` now takes the shared permission set whole
 * (`src/workflows/actions/permissions.ts`) and `atomaton-patrol` declares that one key at
 * `write` in its narrower set. The REST road stays because it is one road for
 * both node kinds and is what these calls' tests pin — not because it changes what a pull
 * request is allowed to have written.
 *
 * `with-person` also looks at the pull request's head commit (`lib/handoff-validation.ts`):
 * a required status check missing from it is a merge the person cannot make and
 * nothing else will repair (#632). That runs after the labels and cannot fail them.
 *
 * `handoffCheck: false` is for the one caller that must not run it: a hand-back from a
 * validation that wrote the failing mirror itself (#937). The check exists to dispatch
 * a validation for a head whose required check is not passing, and that verdict just
 * made it not passing — so the check would start another validation of the same wait,
 * whose verdict would hand back again. The caller says so rather than the rule
 * inferring it, because "who wrote that check" is not something a label writer can see.
 */
import { gh, mustSucceed } from "../../../adapters/github/gh.ts";
import { getLabel } from "../../../adapters/runner/config.ts";
import { readTargetState } from "../../../adapters/github/target-state.ts";
import { ensureMergeableAtHandoff } from "./handoff-validation.ts";

/**
 * How long the read-back waits, before each further attempt, for the move to be
 * visible and to have landed whole.
 *
 * The claim's own read policy (`claim-turn.ts`'s `READ_DELAYS_MS`), because it answers
 * the same property: GitHub does not guarantee read-after-write, so a read taken
 * immediately after an edit can still describe the node as it was. Three widening
 * attempts is what the claim measured as enough to outlast that, without holding a
 * runner for long when the move genuinely did not happen.
 */
const VERIFY_DELAYS_MS: readonly number[] = [1_000, 2_000, 4_000];

/**
 * How `gh api` reports a request GitHub refused: `gh: Not Found (HTTP 404)`.
 *
 * The status, not the words around it: those are the far end's message and gh's choice of
 * wording, and only the status is what the request meant. Bounded so `4040` cannot be
 * read as a 404, the way `looksTransient` bounds its statuses.
 */
const NOT_FOUND = /HTTP 404(?![0-9])/;

export type TurnLabelPhase =
  /** A run took the turn: `in-progress` on, `waiting-for-person` off. */
  | "running"
  /** The turn came back to a person: `in-progress` off, `waiting-for-person` on. */
  | "with-person"
  /** The node is closed (#352): both come off, neither goes on. */
  | "closed";

export function applyTurnLabels(
  phase: TurnLabelPhase,
  repo: string,
  number: string,
  options: {
    /**
     * Whether `with-person` runs the hand-off check (#632). Absent is yes; `false` is a
     * caller whose own verdict is what left the head's required check failing.
     */
    handoffCheck?: boolean;
  } = {},
): void {
  const inProgress = getLabel("in_progress");
  const waitingForPerson = getLabel("waiting_for_person");

  // The REST issues endpoints, which answer for a pull request number too — see the
  // module's "two writes" section for why this is not `gh issue edit`. With no repository
  // named the path keeps `{owner}/{repo}`, which `gh` fills in from the checkout this
  // runs in, the same shape `readTargetState` reads through.
  const labelsPath = repo
    ? `repos/${repo}/issues/${number}/labels`
    : `repos/{owner}/{repo}/issues/${number}/labels`;
  const add = (label: string) => gh("api", "--method", "POST", labelsPath, "-f", `labels[]=${label}`);

  /**
   * Take `label` off, where finding it already off is the state this function is moving
   * to and not a failure to move.
   *
   * `DELETE .../labels/<name>` answers 404 for a label the node is not wearing, and that
   * is reachable from here twice over: the retry below removes unconditionally when the
   * read-back could not see the node at all, and the close-event strip and a run's
   * end-of-run strip both reach a node that has just closed. Reporting a 404 as the
   * reason the removal failed would fail the step on the state it was asked to reach.
   *
   * A 404 for any other reason — a number that names nothing, a token that cannot see the
   * node — is not quietly passed: the read-back is what decides the step, and it cannot
   * read that node either, so the step still fails and says the labels could not be read.
   */
  const remove = (label: string): void => {
    const result = gh("api", "--method", "DELETE", `${labelsPath}/${encodeURIComponent(label)}`);
    if (result.code === 0 || NOT_FOUND.test(result.stderr)) return;
    mustSucceed(result, `remove '${label}' from #${number}`);
  };

  // Created if missing, so a renamed label or a fresh config still lands. `--repo`
  // travels with every call: a caller working in one checkout may be applying the
  // labels to another repository, and a label created in the wrong one makes the
  // label write below fail as "label not found" (the #223 review's third point).
  //
  // Its own failure is not swallowed — it surfaces as the write below failing on a
  // label that does not exist — and it is not fatal here, because a label already
  // defined under this name is the ordinary case, and its colour is not what a caller
  // reads.
  const create = (label: string, color: string, description: string) =>
    gh("label", "create", label, "--force", "-c", color, "-d", description, ...(repo ? ["--repo", repo] : []));

  // What the node is wearing, from the same read that answers whether it is still
  // open. A caller that could not read it removes unconditionally, the way every
  // caller did before #352: a failed read is not an answer, and the release still
  // has to take its guard down. The read-back below is what decides whether the move
  // actually landed.
  const state = readTargetState(number, repo);
  const present = state.known ? new Set(state.labels ?? []) : undefined;

  // A caller that arrived here after the node closed — a release following its own
  // merge, a refusal aimed at a closed target — has its phase bent to `closed`
  // (#352). A caller that could not read the state is not told the node is open:
  // it keeps the phase it brought, the pre-#352 behavior, rather than guessing.
  // The caller that names `closed` itself reads for the mirror reason: the runner's
  // end-of-run strip fires on every ending, open nodes included, and only the read
  // can tell a node this run just closed from one whose turn is still live.
  let effective = phase;
  if (phase === "closed") {
    // A node the read says is open is not the strip's business: the release that
    // just ran may have put `waiting-for-person` on it, and a park the ending
    // skipped the release for is holding `in-progress`. The read failing keeps
    // the unconditional strip — a failed read is not an answer, and a close-event
    // strip must still take its labels off.
    if (state.known && state.state === "open") return;
  } else if (!state.known) {
    console.error(`::warning::could not read #${number}'s state (${state.why}); applying '${phase}' labels without the closed guard`);
  } else if (state.state !== "open") {
    console.error(`#${number} is closed; the turn labels come off and neither goes on (#352)`);
    effective = "closed";
  }

  // What the node must be wearing when this returns: exactly one of the two, or
  // neither on a closed node (#352). The read-back is judged against this and nothing
  // else, so an unrelated label the node carries is none of this function's business.
  const onto =
    effective === "running"
      ? { label: inProgress, color: "0366d6", description: "Issue is being worked on by an Atomaton agent" }
      : effective === "with-person"
        ? { label: waitingForPerson, color: "fbca04", description: "The turn is with a person on this issue or pull request" }
        : undefined;
  const target = onto === undefined ? [] : [onto.label];

  if (onto !== undefined) create(onto.label, onto.color, onto.description);

  // The two labels this function moves, in the order they are named everywhere else.
  const ofInterest = [inProgress, waitingForPerson];

  // One idempotent statement of the target state, made as many times as it takes: what
  // belongs on the node goes on, what does not comes off unless the read already said
  // it is off (no call for a label that is not there). Re-running it is what lets a
  // move that landed on one label and not the other be repaired instead of reported.
  const move = (worn: Set<string> | undefined): void => {
    for (const label of ofInterest) {
      if (target.includes(label)) {
        mustSucceed(add(label), `add '${label}' to #${number}`);
      } else if (worn === undefined || worn.has(label)) {
        remove(label);
      }
    }
  };

  const wearer = (worn: Set<string>) => ofInterest.filter((label) => worn.has(label));
  /** The node wears the phase's labels and neither of the other's. */
  const settled = (worn: Set<string>) => ofInterest.every((label) => worn.has(label) === target.includes(label));

  let worn = present;
  let why = "";
  for (let attempt = 0; ; attempt += 1) {
    move(worn);
    const readBack = readTargetState(number, repo);
    if (readBack.known) {
      worn = new Set(readBack.labels ?? []);
      if (settled(worn)) {
        // Last, and never before the labels: the turn is the person's whatever the head
        // commit looks like, so a check that fails must not leave the node wearing the
        // running side. A pull request handed over with a required check missing from its
        // head is one the person cannot merge and nothing will repair (#632); see
        // `lib/handoff-validation.ts` for what is checked and what is deliberately not.
        if (state.known && options.handoffCheck !== false) ensureMergeableAtHandoff(state.kind, repo, number);
        return;
      }
      why = `#${number} wears ${wearer(worn).map((label) => `'${label}'`).join(" and ") || "neither turn label"}, and '${effective}' is ${
        target.length > 0 ? `'${target[0]}' alone` : "neither label"
      }`;
    } else {
      worn = undefined;
      why = `the labels on #${number} could not be read back (${readBack.why})`;
    }
    const delay = VERIFY_DELAYS_MS[attempt];
    if (delay === undefined) break;
    console.error(`::warning::${why}; trying the move again`);
    Bun.sleepSync(delay);
  }

  // Somebody has to be told: the node is left wearing a state no reader can act on,
  // and the step that was supposed to fix it is the one that can say so.
  throw new Error(`could not move the turn labels on #${number} to '${effective}': ${why}`);
}
