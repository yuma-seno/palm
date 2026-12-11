/**
 * agent-definitions.ts — the roster of agent names the machinery can actually start.
 *
 * A name is dispatchable when `.github/atomaton/agent-definitions/<name>.md` exists. That
 * fact used to be a predicate consulted separately by every boundary, and by each in
 * its own manner — a writer refused (#820), a reader skipped, validation fell back. A
 * name is now *resolved* here instead: `agentResolver` is the
 * roster as `domain/work/addressee.ts` wants it, and the value it hands back is the only
 * thing the domain accepts as a destination.
 *
 * So the check lives here rather than beside the reader that used it first, because the
 * writers need it too and a second copy would be the one that drifts. The directory is
 * resolved through `machineryPath`, the same way validation resolves the one it reads.
 *
 * ## An empty roster is not a refusal
 *
 * `definedAgents` answers `[]` when the directory cannot be read — this process is not
 * in the machinery tree, or `ATOMATON_MACHINERY_ROOT` did not reach it. Resolution
 * answers `unverified` for that, which is a different fact from `unknown`, and
 * `unresolvedAddresseeRefusal` is where a WRITER decides about it: it accepts the name
 * and says so in the log, because a boundary that cannot see the roster must not turn
 * every hand-off away. That is the same policy as
 * `domain/delivery/deliverable-integrity.ts`, which reports an empty definitions
 * directory as one problem instead of failing everything measured against it. A reader
 * needs no such policy: it starts nothing either way, which is what it did before.
 */
import { readdirSync } from "node:fs";
import { AGENT_DEFINITIONS_DIR } from "../../domain/machinery/machinery-layout.ts";
import { addresseeName, resolver, type AddresseeResolver, type Resolution } from "../../domain/work/addressee.ts";
import { machineryPath } from "./machinery.ts";

/** The directory holding one `<name>.md` per agent the machinery can start. */
export function agentDefinitionsDir(): string {
  return machineryPath(AGENT_DEFINITIONS_DIR);
}

/**
 * The roster, as a resolver over `defDir` — the one directory a boundary already knows.
 *
 * `defDir` is a parameter because several readers are handed the directory explicitly
 * (`--def-dir`, resolved by the workflow from the machinery tree) and must resolve
 * against exactly the directory they were told to, not a second guess at it.
 */
export function agentResolver(defDir: string = agentDefinitionsDir()): AddresseeResolver {
  return resolver(() => definedAgents(defDir));
}

/**
 * Every agent the machinery can start, sorted.
 *
 * Empty when the directory cannot be read: a missing directory, a file where one was
 * expected, and a permission denial all answer the same way, because the caller's
 * question is "which names may I use" and none of them is a list.
 */
export function definedAgents(defDir: string = agentDefinitionsDir()): string[] {
  try {
    return readdirSync(defDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
      .map((entry) => entry.name.slice(0, -".md".length))
      .sort();
  } catch {
    return [];
  }
}

/**
 * What a WRITER answers when a name did not resolve: the refusal, or `undefined` when
 * the name may be written.
 *
 * Returned rather than thrown so each boundary refuses in its own idiom — `mcpFail` for
 * a tool argument, a thrown task error for `launch_sub_agent` — and appends the remedy
 * only it knows. `unverified` is the one case a writer lets through, logged here because
 * this is the only place that knows it was a writer asking; a reader asking the same
 * question starts nothing and has nothing to say about it.
 */
export function unresolvedAddresseeRefusal(resolution: Resolution): string | undefined {
  if (resolution.kind === "unknown") return unknownAddresseeMessage(resolution);
  if (resolution.kind === "unverified") {
    // Nothing to hold the name against. Accepting it is the behaviour this check was
    // added to replace, so say so rather than doing it quietly.
    console.error(
      `[atomaton-agent-definitions] no agent definitions under ${agentDefinitionsDir()}, ` +
        `so '${addresseeName(resolution.addressee)}' cannot be checked against them; accepting it unchecked`,
    );
  }
  return undefined;
}

/**
 * Why a name the roster does not hold could never start a run.
 *
 * One sentence, here rather than in the domain, because it names a directory — the
 * layout is this adapter's. Every refusing boundary says the same thing and appends the
 * remedy only it knows (`Pass one of those as \`reviewer\``, ... `as \`agent\``).
 */
export function unknownAddresseeMessage(resolution: { readonly name: string; readonly known: readonly string[] }): string {
  return (
    `\`${resolution.name}\` has no agent definition under ${AGENT_DEFINITIONS_DIR}, so no run would ever start for it: ` +
    `the name would be written where a dispatch is read from, and the reader would skip it because it can ` +
    `start nothing. Agents that do have a definition: ${resolution.known.join(", ")}.`
  );
}
