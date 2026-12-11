/**
 * Everything between a resolved context and the agent starting: the clock, the turn
 * this run claims, and the one step that is allowed to hold a credential.
 */

import { TypedOutputsStep } from "../actions/base.ts";
import { installAtomaCliStep } from "../actions/atoma-cli.ts";
import { TOOL_USER } from "../../domain/machinery/machinery-layout.ts";
import { EXPORTED_MACHINERY, scriptCommand, scriptCommandWithArgs } from "../actions/script-call.ts";
import { ref as resolveRerankerRef } from "../../entrypoints/machinery/resolve-reranker.ts";
import { runCredentialEnv, secretNamesStep, secretSlotEnv } from "../actions/secret-slots.ts";
import { ref as claimTurnRef } from "../../entrypoints/machinery/claim-turn.ts";
import { ref as writeCredentialsFileRef } from "../../entrypoints/machinery/write-credentials-file.ts";
import { buildContextStep } from "./context.ts";
import { CREDENTIALS_FILE } from "./paths.ts";

/**
 * Which reranker to key the model cache on.
 *
 * Read by `resolve-reranker.ts`, which goes through the typed reader for the model
 * name and therefore through the server's own default: a fallback of its own here
 * would key the cache on one name while the server loaded another, and the cache
 * would simply never hit. Nothing would fail, which is the kind of miss nobody finds.
 */
export const rerankerModelStep = new TypedOutputsStep(
  {
    name: "Read which reranker to cache",
    id: "reranker",
    shell: "bash",
    run: `${scriptCommand(EXPORTED_MACHINERY, resolveRerankerRef)}\n`,
  },
  ["cache_key"] as const,
);

/**
 * How long the job may take, and how much of it the agent may not have.
 *
 * The reserve is for everything that happens AFTER the agent stops: saving the
 * session, posting the result comment, releasing the guard, dispatching whatever
 * comes next. Those are the steps that make a stopped run resumable, and a job
 * killed by its own timeout reaches none of them -- the session is lost and the
 * thread says nothing about why.
 *
 * So the agent gets the job's time minus that reserve, and stops on its own.
 *
 * Four hours, and the number is a ceiling rather than a target: a run that needs
 * it is one doing real work -- a large refactor, a build from cold, a test suite
 * that takes minutes per attempt -- and the alternative to a long ceiling is not
 * a shorter run but a run killed mid-call with its session unsaved. GitHub's own
 * maximum is six hours; this leaves room under it for the reserve and for the
 * queueing that happens before the job starts.
 */
export const JOB_TIMEOUT_MINUTES = 240;
const RESERVED_FOR_WHAT_FOLLOWS_SECS = 300;

/**
 * The floor under the agent's budget, in seconds.
 *
 * Never zero, and that is not tidiness: atoma reads `--max-runtime-secs 0` as "no
 * limit set", the rule every zero-valued limit in that codebase follows. Setup
 * running long enough to pass the deadline would otherwise hand an unbounded run
 * to the one job least able to afford one.
 */
export const MIN_AGENT_BUDGET_SECS = 300;

/**
 * When the agent has to be finished, as an absolute epoch second.
 *
 * Recorded at the top of the job rather than computed at the agent step, because
 * what the agent can have is what is LEFT: the checkout, the container build and
 * the environment setup all come first, and how long they take varies by minutes.
 * A fixed "50 minutes" would be a guess about them. A deadline is not a guess.
 */
export const deadlineStep = new TypedOutputsStep(
  {
    name: "Record when the agent must be finished",
    id: "deadline",
    shell: "bash",
    run: `DEADLINE=$(( $(date +%s) + ${JOB_TIMEOUT_MINUTES * 60 - RESERVED_FOR_WHAT_FOLLOWS_SECS} ))
echo "at=\${DEADLINE}" >> "$GITHUB_OUTPUT"
echo "the agent must be finished by $(date -u -d @\${DEADLINE} +%H:%M:%SZ)"
`,
  },
  ["at"] as const,
);

/**
 * Whether this run has a turn to take.
 *
 * The usual answer is `new_event_count != '0'`: a run with nothing new to read
 * takes no turn — the agent never starts and no ending is ever written — and a
 * claim it left open would be the one thread state the watch reads as "taken up,
 * never answered", a false notice for a run that legitimately did nothing. An
 * empty count counts as work, because a crash before the context step wrote the
 * output must not be the thing that silences a run with a live ask.
 *
 * A run started by `reload_environment` is the one case where zero is the normal
 * number and still a turn. That tool's handoff comment is its own ask, and it is
 * `llm-context=exclude` like every operational notice, so the context filter drops
 * it and the snapshot hash comes back unchanged. Gating on the count alone made
 * every reload a no-op: the new run skipped the claim, the agent and the ending,
 * left `atomaton/in-progress` on the node, and said nothing at all — the run that
 * asked for the rebuild had already ended, so nothing else was left to speak.
 *
 * `reload_count` is that run's identity, and it is the only durable trace a reload
 * leaves: the tool posts no other marker, which is why the tally travels as a
 * workflow input rather than something counted off the thread.
 *
 * A run the machinery dispatched with an ask (`inputs.ask != ''` — a hand-off's
 * directive comment, a validation's arm, any `dispatchRunner` call that names an
 * ask) is the third case where zero is the normal number, and the one that still
 * had a hole (#1037): its own dispatch marker is `llm-context=exclude`, so if the
 * marker is the ONLY event since the last recorded snapshot the count reads 0 and
 * every turn step was skipped by design — no claim, no agent, no ending, the
 * in-progress label the predecessor left standing, and, because the runner was
 * dispatched with `GITHUB_TOKEN`, no `workflow_run` for the run watch to see. The
 * run ended green having done nothing while the thread said the ball was with an
 * agent. Such a run exists because business was dispatched to it, so it always
 * has a turn to take: it claims, and if the claim's race check finds an older
 * holder it backs off to that holder — which is a hand-over, not a drop.
 *
 * The expression stays BARE — no `${{ }}` anywhere in it. GitHub warns that
 * partially wrapping a condition in `${{ }}` and concatenating literal text
 * around it evaluates unpredictably (actionlint's `if-cond` rule reports the
 * shape as "always evaluated to true"), and the mixed form is what a first cut
 * here wrote: `${{ inputs.reload_count != '0' }}` spliced into the template made
 * the whole condition a non-empty string, i.e. always true, i.e. no no-op
 * protection at all. `inputs` is readable bare in a step's `if:` — the same
 * file's `inputs.type == 'issue'` has always worked — so the wrap buys nothing.
 */
export const hasTurn = `(${buildContextStep.rawOutputs.new_event_count} != '0' || inputs.reload_count != '0' || inputs.ask != '')`;

/**
 * Claim the turn: the one comment that names which run took up which ask (#285).
 *
 * `claim-turn.ts` posts `atomaton:took=<ask> run=<run>` at start — the identity the
 * run watch compares its gates against and the guard's shaping reads as the ball
 * being with an agent. Per-node concurrency serialises two runs on one node, so the
 * race check inside cannot itself race; a run that finds an older claim on its ask
 * backs off, and every step that would take the turn is gated on that here.
 *
 * After `buildContextStep` and gated on `hasTurn`, so the claim exists exactly when
 * a turn does; the unclaimed window this adds (the context fetch, seconds) is the
 * one the guard already treats as nobody's ball.
 */
export const claimTurnStep = new TypedOutputsStep(
  {
    name: "Claim the turn",
    id: "claim",
    if: hasTurn,
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      NUMBER: "${{ inputs.number }}",
      ASK: "${{ inputs.ask }}",
      RUN_ID: "${{ github.run_id }}",
      // The agent this run is, and the node's kind. An ask-less run -- a body-started
      // one -- mints its own ask from a dispatch marker (#636), and both are needed to
      // write that marker: the tag names the agent the thread routes to and the line
      // says which kind of node the run is on.
      AGENT: "${{ inputs.agent }}",
      TYPE: "${{ inputs.type }}",
    },
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, claimTurnRef, {
      number: "\${NUMBER}",
      ask: "\${ASK}",
      "run-id": "\${RUN_ID}",
      agent: "\${AGENT}",
      type: "\${TYPE}",
    })}\n`,
  },
  ["claimed", "ask"] as const,
);

export const toolSecretsStep = secretNamesStep(EXPORTED_MACHINERY);

export const installAtomaCli = installAtomaCliStep("${{ inputs.atoma_version }}");

/**
 * The one step that holds this run's credentials, and it exits before the agent
 * starts.
 *
 * Everything a run needs goes into a file here rather than into the agent step's
 * `env:`. That step's bash lives for the whole of `atoma run`, and
 * `/proc/<pid>/environ` keeps what was on the stack at exec for a process's
 * lifetime -- so credentials placed there are readable by every tool server the
 * agent starts, for minutes, and `unsetenv` cannot take them back.
 *
 * atoma reads the file and deletes it before starting any server, so the file and
 * the servers never coexist; from then on the values are only in atoma's heap,
 * which is out of reach because it makes itself non-dumpable.
 */
export const writeCredentialsStep = new TypedOutputsStep({
  name: "Collect this run's credentials into a file",
  shell: "bash",
  env: {
    // Every credential the run supplies, from the list that decides what that means.
    // These were written out here as well, six lines against six entries, currently in
    // sync and with nothing keeping them so: a seventh added to `RUN_CREDENTIALS` would
    // be looked up by `collect()`, never supplied here, dropped for being empty, and the
    // run would fail at the first inference with a provider error naming nothing near the
    // omission. `secretSlotEnv()` below was already generated, which made the
    // hand-written half look deliberate.
    //
    // `GH_TOKEN` is the exception and stays written: its value is the run's own token
    // rather than a repository secret.
    ...runCredentialEnv(),
    // Written here rather than generated: its value is the run's own token, not a
    // repository secret, so it is not one of the names `RUN_CREDENTIALS` can supply.
    GH_TOKEN: "${{ github.token }}",
    // Plus whatever `tools.secrets` declared. See `actions/secret-slots.ts`.
    ...secretSlotEnv(),
  },
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, writeCredentialsFileRef, { out: CREDENTIALS_FILE })}
# Handed to the user atoma runs as, which reads it and deletes it before starting
# any server. Handed over rather than opened up: it holds every credential the run
# supplies, and this step's own user keeps none of them afterwards.
sudo chown ${TOOL_USER} "${CREDENTIALS_FILE}"
`,
});
