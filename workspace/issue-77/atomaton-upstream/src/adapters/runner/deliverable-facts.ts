/**
 * deliverable-facts.ts — the two directory listings `configProblems` judges a config
 * against, read from a tree.
 *
 * Both were local functions in `validate-deliverable.ts` until `loadConfig` began
 * validating too. The same two questions now have a caller at the read boundary and a
 * caller on a pull request, and two spellings of "which agents exist here" is how a
 * config comes to be valid on one and not the other — the class of defect this whole
 * check exists for.
 *
 * Directories rather than a root, because the two callers resolve their tree
 * deliberately differently: `validate-deliverable.ts` takes `--root` as data and
 * spells the paths under it itself, never asking the deployed layout where the tree
 * it is judging keeps its files. The boundary in `config.ts` is the one that resolves
 * its own tree, and it does that with `machineryPath`.
 *
 * ## The two ways a directory cannot be listed
 *
 * Absence is an answer — a tree that keeps no agent definitions has none, and the
 * config checks that ask about names read that as "nothing to compare against". A path
 * that is there and is not a directory is not an answer: a file sits where the
 * definitions belong, nothing can be said about what it holds, and listing it as empty
 * would tell the config check that every name it resolves is missing. So that throws,
 * with the path and what cannot be read in the one sentence, rather than letting
 * `readdirSync`'s `ENOTDIR` out for each caller to interpret.
 */
import { existsSync, readdirSync, statSync } from "node:fs";

/** Entries of `dir`, or the failure that stops either listing below. */
function entriesIn(dir: string, cannot: string): string[] {
  if (!existsSync(dir)) return [];
  if (!statSync(dir).isDirectory()) {
    throw new Error(`\`${dir}\` exists but is not a directory, so ${cannot}`);
  }
  return readdirSync(dir);
}

/** Agent names in `agentDir`, one per `<name>.md`, sorted so two reports read alike. */
export function agentNamesIn(agentDir: string): string[] {
  return entriesIn(agentDir, "agent definitions cannot be read")
    .filter((file) => file.endsWith(".md"))
    .map((file) => file.slice(0, -".md".length))
    .sort();
}

/** File names in `workflowDir`, `.yml` and `.yaml` alike — a dispatch accepts either, sorted so two reports read alike. */
export function workflowFilesIn(workflowDir: string): string[] {
  return entriesIn(workflowDir, "workflow files cannot be listed")
    .filter((file) => file.endsWith(".yml") || file.endsWith(".yaml"))
    .sort();
}
