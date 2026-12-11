/**
 * flags.ts — reading a boolean out of `$GITHUB_OUTPUT` / `--flag` text, and refusing to
 * run without the flags a script needs.
 *
 * A workflow step passes a boolean as the string `"true"` or `"false"`, and a script
 * reads it back. The comparison was written eight times across five scripts, each as
 * its own `=== "true"` or a local `isTrue`, and the copies had begun to differ in how
 * they handled an absent value (`?? ""` in some, not in others).
 *
 * One function, so "what counts as true" is one answer. Anything that is not exactly
 * `"true"` is false, including absent — a flag nobody set is not a flag that was set.
 *
 * The required-flag check has the same story: the same loop over a list of names, with
 * the script's own name spliced into the message, written once per script that takes
 * flags by name. `requireFlags` is that loop.
 */

/** Whether a workflow flag is set. Only the exact string `"true"` is true. */
export function isTrue(value: string | undefined): boolean {
  return value === "true";
}

/** How the required-flag check reads an empty value. */
export interface RequiredFlagsOptions {
  /**
   * Treat an empty value as missing too.
   *
   * `launch-atoma` has always read its flags that way — every one of them is a path, a
   * number or a file the runner fills in, so an empty one is as absent as a switch
   * nobody passed — while the reask pair treated only the flag itself as missing. The
   * difference is preserved rather than decided here: this moves the check, it does not
   * change what any script accepts.
   */
  readonly emptyCountsAsMissing?: boolean;
}

/**
 * Stop with usage status `2` unless every named flag arrived, naming the first that did
 * not.
 *
 * `script` is the name the message opens with, which is why the caller passes it: it is
 * the one part of the complaint that differs between them.
 */
export function requireFlags(
  script: string,
  names: readonly string[],
  values: Readonly<Record<string, string | undefined>>,
  options: RequiredFlagsOptions = {},
): void {
  for (const name of names) {
    const value = values[name];
    if (options.emptyCountsAsMissing ? value : value !== undefined) continue;
    console.error(`${script}: --${name} is required`);
    process.exit(2);
  }
}
