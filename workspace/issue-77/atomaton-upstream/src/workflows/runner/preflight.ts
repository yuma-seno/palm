/**
 * What has to hold before the job does anything expensive: the inputs are safe to
 * splice into shell text, there is a login to mention at the end, and the events
 * this run works from are on disk.
 */

import { TypedOutputsStep } from "../actions/base.ts";
import { EXPORTED_MACHINERY, scriptCommandWithArgs } from "../actions/script-call.ts";
import { ref as resolveNotifyRef } from "../../entrypoints/machinery/resolve-notify.ts";
import { ref as fetchEventsRef } from "../../entrypoints/machinery/fetch-events.ts";
import { AGENT_NAME_PATTERN } from "../../domain/work/agent-name.ts";
import { NODE_TYPES } from "../../domain/work/node-type.ts";
import { SESSION_MODES } from "../../domain/work/comment-command.ts";
import { RUN_DIR } from "./paths.ts";

// Every input this workflow takes is spliced into shell TEXT somewhere below:
// `AGENT="${{ inputs.agent }}"`, `BRANCH="atomaton/issue-${{ inputs.number }}"`,
// `VERSION="${{ inputs.atoma_version }}"`, and a dozen `--flag "${{ ... }}"`
// script arguments. GitHub Actions substitutes `${{ }}` into the script before
// bash ever parses it, so a value carrying a quote or a `$(...)` is not data --
// it is code, running in a job that holds write scopes and, via
// `secrets: inherit`, the provider API keys.
//
// The step below is the boundary. It runs first, reads every input through
// `env:` (where a value can only ever be data), and refuses anything outside a
// narrow shape. One check covering all sinks, rather than converting each of a
// dozen interpolations and hoping the next one added remembers -- which is the
// same reasoning as the `directive` guard in dispatchNextAgentStep, applied to
// the inputs instead of the outputs.
//
// The agent pattern is GENERATED from domain/work/agent-name.ts rather than written out
// here, so this bash test and the TypeScript `isAgentName()` that validates the
// same value at its producers cannot drift apart.
export const validateInputsStep = new TypedOutputsStep({
  name: "Validate workflow inputs",
  shell: "bash",
  env: {
    AGENT: "${{ inputs.agent }}",
    NUMBER: "${{ inputs.number }}",
    TYPE: "${{ inputs.type }}",
    SESSION_MODE: "${{ inputs.session_mode }}",
    ATOMA_VERSION: "${{ inputs.atoma_version }}",
    NOTIFY: "${{ inputs.notify }}",
    ASK: "${{ inputs.ask }}",
  },
  run: `reject() {
  echo "::error::atomaton-runner received an invalid \\\`$1\\\` input: '$2'. $3"
  exit 1
}

[[ "$AGENT" =~ ^${AGENT_NAME_PATTERN}$ ]] ||
  reject agent "$AGENT" "Expected a bare lowercase agent name, e.g. 'engineer'."
[[ "$NUMBER" =~ ^[0-9]+$ ]] ||
  reject number "$NUMBER" "Expected an issue or pull request number."
[[ "$TYPE" == "${NODE_TYPES.join('" || "$TYPE" == "')}" ]] ||
  reject type "$TYPE" "Expected '${NODE_TYPES.join("' or '")}'."
[[ "$SESSION_MODE" == "${SESSION_MODES.join('" || "$SESSION_MODE" == "')}" ]] ||
  reject session_mode "$SESSION_MODE" "Expected '${SESSION_MODES.join("' or '")}'."
# 'source' builds from a checkout; anything else is fetched as a release asset
# and interpolated into a download URL, so keep it to a tag-shaped string.
[[ "$ATOMA_VERSION" =~ ^(source|latest|v[0-9A-Za-z._-]+)$ ]] ||
  reject atoma_version "$ATOMA_VERSION" "Expected 'source', 'latest', or a release tag like 'v0.1.7'."
# May be empty: a run with nobody to notify is normal.
[[ "$NOTIFY" =~ ^[A-Za-z0-9-]*$ ]] ||
  reject notify "$NOTIFY" "Expected a GitHub login, or empty."
# May be empty: a run whose ask is the node's body has no comment to claim (#285).
[[ "$ASK" =~ ^[0-9]*$ ]] ||
  reject ask "$ASK" "Expected the ask comment's id, or empty."

echo "Inputs validated: \${TYPE} #\${NUMBER}, agent=\${AGENT}, session_mode=\${SESSION_MODE}"
`,
});

export const notifyStep = new TypedOutputsStep(
  {
    // Defense in depth: inputs.notify *should* already carry the human to
    // ping (see resolve-notify.ts / atomaton:notify= tag propagation), but if
    // it ever arrives empty (a missed dispatch path, a new caller that
    // forgot to wire it, etc.) we do a live fallback lookup here so a run
    // that ends with neither a next-agent directive nor a notify never goes
    // completely silent. Cheap no-op when notify is already set.
    name: "Resolve effective notify login",
    id: "notify",
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      NOTIFY: "${{ inputs.notify }}",
      NUMBER: "${{ inputs.number }}",
    },
    run: `EFFECTIVE="$NOTIFY"
if [ -z "$EFFECTIVE" ]; then
  EFFECTIVE=$(${scriptCommandWithArgs(EXPORTED_MACHINERY, resolveNotifyRef, { repo: "\${GITHUB_REPOSITORY}", number: "\${NUMBER}" })})
  [ -n "$EFFECTIVE" ] && echo "Resolved notify fallback: \${EFFECTIVE}"
fi
echo "notify=\${EFFECTIVE}" >> "$GITHUB_OUTPUT"
`,
  },
  ["notify"] as const,
);

export const fetchEventsStep = new TypedOutputsStep(
  {
    name: "Fetch GitHub events",
    id: "fetch",
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      GITHUB_REPOSITORY: "${{ github.repository }}",
    },
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, fetchEventsRef, {
      type: "${{ inputs.type }}",
      number: "${{ inputs.number }}",
      out: `${RUN_DIR}/events.json`,
    })}\n`,
  },
  // `context_complete` is whether the events file is the WHOLE thread: the merge step
  // may only record a deleted comment from a read that reached every list it needed.
  ["session_type", "session_number", "context_complete"] as const,
);
