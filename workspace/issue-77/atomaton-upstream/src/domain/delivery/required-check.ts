/**
 * required-check.ts — the one name a ruleset's required status check is called by.
 *
 * Three things have to agree about it and none of them can see the other two: the
 * ruleset's `required_status_checks.context`, the job GitHub reports under that name
 * (`checkResultJob` in `atomaton-check.wac.ts`), and the wait that holds a merge until
 * the check exists. A disagreement is not a failure anywhere — the required context
 * simply stops being reported, and every pull request sits at "expected" forever with
 * an administrator needed to undo it. So the name is declared once, here, and all
 * three read it.
 *
 * The value is the JOB's name, not the workflow file's. A required context for an
 * Actions job is the job name, and a matrix renames it (`atomaton-check
 * (ubuntu-latest)`), which is why the aggregate job is the one that carries it. The
 * workflow file is `DEFAULT_CI_WORKFLOW` in `shipped-workflows.ts`: a different name,
 * for a different thing, read by the code that dispatches it.
 */
export const CHECK_JOB_NAME = "atomaton-check";
