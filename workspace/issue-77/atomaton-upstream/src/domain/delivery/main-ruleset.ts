/**
 * main-ruleset.ts — the branch ruleset this template ships, as the file an adopter
 * imports with `gh api --input .github/atomaton/rulesets/main.json`.
 *
 * It was a JSON file under `src/content/`, written by hand beside the workflow whose
 * job name it requires, with a contract test standing in for the join. The test could
 * only report the drift — it could not prevent it, and the failure it reports is every
 * pull request waiting forever on a context that no job reports. The required context
 * is now read from `CHECK_JOB_NAME` at build time, so there is no second copy to drift.
 *
 * Returned as the JSON text rather than an object because the text IS the artifact:
 * `build-dist.ts` writes these bytes to `dist/.github/atomaton/rulesets/main.json`, and
 * an adopter feeds the same bytes to `gh api`. Formatting it from an object here would
 * put a serializer between the declaration and the file for nothing.
 */
import { CHECK_JOB_NAME } from "./required-check.ts";

/** The delivered ruleset, byte for byte. */
export function mainRuleset(): string {
  return `{
  "name": "main",
  "target": "branch",
  "enforcement": "active",
  "conditions": {
    "ref_name": {
      "include": ["~DEFAULT_BRANCH"],
      "exclude": []
    }
  },
  "bypass_actors": [],
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    {
      "type": "pull_request",
      "parameters": {
        "allowed_merge_methods": ["merge"],
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": false,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false
      }
    },
    {
      "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [{ "context": "${CHECK_JOB_NAME}" }]
      }
    }
  ]
}
`;
}
