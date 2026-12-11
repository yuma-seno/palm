/**
 * hardening.ts — the note `hardenCredentialHolder` leaves, and what the serve
 * boundary reads before it answers a call.
 *
 * ## Why a note at all
 *
 * A server that holds a credential makes itself unreadable to its peers and drops
 * the world-writable directories from its PATH before it serves anything
 * (`entrypoints/tools/lib/harden.ts`). Until this module that was a line each entry
 * file was trusted to write — with nothing turning a forgotten line into anything a
 * reader could see. A server that forgot served every credential it held while
 * looking exactly like one that did not.
 *
 * So the call leaves a record here and `serveMcpServer` refuses every `tools/call`
 * from a process holding no record. The default is refusal, which makes forgetting
 * something the agent is told about rather than a silent fail-open.
 *
 * ## Why module state is the right place for it
 *
 * A server is one process, and the entry file that calls the hardening and the
 * `serveMcpServer` that reads this are that process's module graph — and, when the
 * tools are bundled, the same bundle. So this records something that happened in
 * this process, rather than being a second declaration of what should have happened
 * in some other one.
 *
 * ## The two failures fall opposite ways on purpose
 *
 * `hardenCredentialHolder` can fail in two ways, and which one happened is part of
 * the note rather than a second mechanism:
 *
 *   - it could not become unreadable (no FFI, or `prctl` refused). Both sides
 *     continue: what is exposed then is the peers of one uid, and stopping every
 *     tool for a whole run is the larger cost. `noteHardened()`.
 *   - nothing safe was left to narrow PATH to — every entry world-writable, every one
 *     unreadable, or both. Refused: `gh` and `git` would be resolved from a directory
 *     this process cannot vouch for, which is the path the narrowing exists to close.
 *     `refuseHardening()`.
 */
export type HardeningState =
  | { kind: "not-run" }
  | { kind: "ran" }
  | { kind: "refused"; reason: string };

let state: HardeningState = { kind: "not-run" };

/** This process ran the startup hardening and may serve. */
export function noteHardened(): void {
  state = { kind: "ran" };
}

/**
 * This process must not serve, and why.
 *
 * The reason is not only logged. It is the text handed back for every call, because
 * the agent reading it is the only one in a position to act on it.
 */
export function refuseHardening(reason: string): void {
  state = { kind: "refused", reason };
}

export function hardeningState(): HardeningState {
  return state;
}

/**
 * Why this process must not answer a tool call, or `undefined` when it may.
 *
 * Read per call rather than once at boot: `harden.ts`'s PATH branch refuses after
 * the transport is already up, and a check made when the server connected would
 * have let every call after it through.
 */
export function hardeningRefusal(): string | undefined {
  const current = hardeningState();
  if (current.kind === "ran") return undefined;
  if (current.kind === "refused") {
    return `${current.reason} No tool call is answered from this process.`;
  }
  return (
    "this server did not call hardenCredentialHolder at startup, so it never made itself " +
    "unreadable to its peers: `tools/lib/harden.ts` must be called before the server serves. " +
    "No tool call is answered from here until it is."
  );
}

/** For tests: forget what this process did. */
export function resetHardening(): void {
  state = { kind: "not-run" };
}
