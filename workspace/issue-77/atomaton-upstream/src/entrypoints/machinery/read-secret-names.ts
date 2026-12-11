#!/usr/bin/env bun
/**
 * read-secret-names.ts — publishes, as a step output, which repository secrets
 * this project's configuration lets the AGENT's own process reach.
 *
 * `tools.secrets` is the only list read this way, and the only one that is a list
 * for a whole workflow. A check or a deployment declares its credentials per entry,
 * and those travel in the matrix its planning job published — see
 * `domain/delivery/declared-jobs.ts`. This used to take a `--destination`, back when `deploy`
 * had one list shared by every target it ran.
 *
 * The output feeds a computed-key lookup in a later step's `env:`
 * (`secrets[fromJSON(steps.<id>.outputs.names)[i]]`), which is what lets a
 * project add a credential without editing generated workflow YAML. See
 * domain/delivery/declared-secrets.ts for why it is shaped that way and what was measured
 * before relying on it.
 *
 * ## Why this reads a file it is handed, and not the checkout
 *
 * Every other script here reads `.github/atomaton/config.yaml` through
 * `adapters/runner/config.ts`, which resolves it against the working tree. This one must
 * not. On a pull request run the working tree is the pull request's own head --
 * `atomaton-runner.yml` checks out `refs/pull/N/head` -- so reading the declaration
 * from there would let a pull request decide which of the repository's secrets
 * are handed to the run reviewing it. The governance gate does not help: it
 * blocks the merge, and the run happens before the merge.
 *
 * The caller materialises the DEFAULT BRANCH's config.yaml and passes its path.
 * The distinction is deliberate and worth keeping straight: what a run *does*
 * comes from the branch under test, and what a run *may reach* comes from the
 * branch a person already approved.
 *
 * ## Failure behaviour
 *
 * No `--config`, or a file that is NOT THERE, declares nothing and says so.
 * Both fail closed: the run continues with no credentials rather than stopping,
 * and never falls back to the working tree, which is the thing a pull request
 * controls.
 *
 * A file that is there and will not parse is the third case, and it fails the run.
 * It used to declare nothing as well -- "the declaration could not be read" and "no
 * declaration was made" arrived as the same answer, so a config with a broken line
 * silently handed the run fewer credentials than the project asked for. Absence is an
 * answer; corruption is not.
 *
 * `--config` is deliberately NOT required, though the workflow always passes it.
 * Requiring it made a deployment break itself: the release that first passed
 * `--config` met the previous release's workflow, which did not, and exited 2.
 * A missing argument is a degradation worth logging, not one worth failing a
 * run over — and `generated-workflows.test.ts` pins the workflow side, so it
 * cannot be dropped there without CI saying so.
 *
 * The record of that incident (issue #353) describes the failing run as reading
 * its workflow YAML from the base branch and its scripts from the pull request
 * — the split that made the previous release's workflow run against the new
 * release's scripts. For a `pull_request` event that description did not
 * reproduce: a workflow file that existed only in a pull request ran for that
 * pull request, so a `pull_request` run reads the workflow YAML from the merge
 * ref, not from the base branch. What is recorded from the incident and holds
 * regardless of the event is the ordering — a release whose workflow starts
 * passing a flag the previous release's workflow did not pass can break its own
 * deploy review — and that is the breakage requiring `--config` is kept
 * non-required against. The event-specific explanation is not repeated here
 * because it did not reproduce.
 *
 * An unusable declaration does fail the run. Delivering the names that happen to
 * be valid turns a typo into a failure much later, somewhere that points nowhere
 * near the cause.
 *
 * Usage:
 *   read-secret-names.ts [--config <path>]
 */
import { parseArgs } from "node:util";
import { readConfigFile } from "../../adapters/runner/config.ts";
import { resolveDeclaredSecrets, TOOL_SECRETS } from "../../domain/delivery/declared-secrets.ts";
import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";

export interface ReadSecretNamesArgs {
  /** The trusted config.yaml to read the declaration from — NOT the working tree's. */
  config: string;
}

export const ref = defineScript<ReadSecretNamesArgs>(import.meta.url);

/**
 * `tools.secrets` as this config declares it, or undefined when it declares none.
 *
 * The file is read by `adapters/runner/config.ts`'s boundary and never by resolving a
 * path here: what arrives is the default branch's copy, handed over by the caller, and
 * the separation from that boundary's own path is what keeps a missing
 * ATOMATON_MACHINERY_ROOT from downgrading a credential decision to the working tree.
 */
export function declarationIn(config: unknown): unknown {
  return (config as { tools?: { secrets?: unknown } } | undefined)?.tools?.secrets;
}

function main(): void {
  const { values } = parseArgs({ args: Bun.argv.slice(2), options: { config: { type: "string" } } });
  let declared: unknown;
  if (!values.config) {
    console.error(
      "::warning::read-secret-names: no --config given, so no credentials are declared for this run. The workflow should pass the default branch's config.yaml.",
    );
  } else {
    const config = readConfigFile(values.config);
    if (config.status === "broken") {
      console.error(
        `::error::${values.config}: could not be read, so which credentials this run may reach is unknown: ${config.reason}`,
      );
      process.exit(1);
    }
    if (config.status === "read") {
      declared = declarationIn(config.config);
    } else {
      console.error(`::warning::${values.config} is not there; declaring no credentials for this run.`);
    }
  }

  const { names, problems } = resolveDeclaredSecrets(declared, TOOL_SECRETS);

  if (problems.length > 0) {
    for (const problem of problems) {
      console.error(`::error::.github/atomaton/config.yaml: ${problem}`);
    }
    process.exit(1);
  }

  writeStepOutput({ names: JSON.stringify(names) });

  // Names only. The values are secrets; that these particular ones travel is
  // already public in config.yaml, and saying so makes a missing repository
  // secret diagnosable from the log.
  console.error(
    names.length > 0 ? `Secrets declared in \`tools.secrets\`: ${names.join(", ")}` : "No secrets are declared in `tools.secrets`.",
  );
}

if (import.meta.main) main();
