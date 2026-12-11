# Make a workflow of your own work when Atomaton starts it

Add `workflow_dispatch` to its triggers, keeping the ones you have:

```yaml
on:
  pull_request:      # keep it — this is what serves humans and forks
  workflow_dispatch: # add it — this is how Atomaton runs the same workflow
```

Then stop reading the pull request out of the event. A `workflow_dispatch` run has no
`github.event.pull_request`, so a step that takes the PR number or its diff from the
event payload gets nothing when Atomaton starts it. Resolve it from the branch instead:

```bash
PR=$(gh pr list --head "$GITHUB_REF_NAME" --state open --json number --jq '.[0].number // empty')
```

## Whether the run takes its files from the branch

Atomaton reads the default branch's copy of your workflow to see whether it declares
a `pr_head` input, and starts it one of two ways. With the input, the run is started
**from the default branch** and handed the pull request's head commit as `pr_head`,
so the workflow file — and every script it names — is a merged one; without it, the
run is started at the pull request's branch, as it always was.

Taking the first form means your checkout reads `${{ inputs.pr_head }}` rather than
`${{ github.ref }}`, and that nothing runs from `github.event.pull_request` — a
dispatch carries no such payload whichever form it takes. A workflow that resolves
the pull request from the branch, as above, does not need it.

Which checks a ruleset may require, and setting one up for the first time, is
[make a branch ruleset work with agents](../../github/tasks/make-a-branch-ruleset-work-with-agents.md). The
`action_required` run that sits pending on an agent's pull request, and why deleting it
is destructive, is [when a check will not settle](../../github/when-it-breaks.md).
