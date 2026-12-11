/**
 * mirror-checks.ts — how the mirror check run this repository writes is built.
 *
 * `validate-pull-request.ts` republishes CI's conclusion through the Checks API under
 * each required context's name, because a check derived from a workflow run does not
 * satisfy a ruleset for an agent's pull request (that script's header carries the
 * measurement). Which run of a name is the mirror, and what stands for the context once
 * it is read, are `domain/delivery/standing-verdict.ts`'s: a read of a commit's checks
 * belongs to the rule, and a request body is a shape this adapter owns.
 *
 * ## Why the marker is not an argument
 *
 * The read recognises `MIRROR_EXTERNAL_ID` and nothing else, so a creation without it
 * would be a mirror no later run can find. `external_id` is therefore a field of the body
 * the builder returns, and there is no argument here that lets a caller leave it out —
 * the same reason `status` is filled in rather than passed through: one creation site,
 * one body shape, and the field the identification depends on is not one of them.
 *
 * A commit whose mirror was written before the marker existed carries a run this
 * repository can no longer recognise or move (GitHub refuses a `PATCH` of a run another
 * app created). `validate-pull-request.ts` creates a marked mirror beside it on the next
 * validation, and until then the read answers from the name's own runs: the window and
 * its consequences are `standing-verdict.ts`'s to describe.
 */
import { MIRROR_EXTERNAL_ID } from "../../domain/delivery/standing-verdict.ts";

/** One check run write's fields, as `gh api -f` takes them: a `key=value` per entry. */
export type CheckRunFields = Record<string, string>;

/**
 * The body of the `POST` that creates a mirror.
 *
 * `external_id` is a field of the body rather than an argument of the builder, which is
 * the point: the read recognises the marker and nothing else, so a creation without it
 * would be a mirror no later run can find, and there is no argument here that lets a
 * caller leave it out.
 */
export type MirrorCheckRunBody = {
  name: string;
  head_sha: string;
  status: string;
  conclusion: string;
  external_id: typeof MIRROR_EXTERNAL_ID;
};

/** The creation body for one mirror, with the marker a later read identifies it by. */
export function mirrorCheckRunBody(
  name: string,
  headSha: string,
  status: string,
  conclusion: string,
): MirrorCheckRunBody {
  return {
    name,
    head_sha: headSha,
    status,
    conclusion,
    external_id: MIRROR_EXTERNAL_ID,
  };
}
