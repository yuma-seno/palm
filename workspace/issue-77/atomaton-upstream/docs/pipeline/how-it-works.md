# Which ref a pipeline is read from

**What runs is read from your default branch**, not from the branch, the tag or
the pull request being worked on. A pipeline has to be startable by a push to any
ref — otherwise you could not deploy from `develop` — so the ref that starts a run
must not also be the ref that says what that run may do and which secrets it
holds.

A push is the harder half of that, because GitHub takes a `push` run's workflow
file from the pushed commit: there is no trigger that runs the default branch's
copy instead. So the file that receives a push is one that can reach nothing. It
holds a read-only token, runs a single script from the default branch, and starts
the real workflow **at the default branch** with the pushed ref as data. A branch
can therefore replace that entry file, and gain nothing it did not already have.

Your commands still operate on the tree being deployed or reviewed. Only the
declaration comes from the branch a person approved.

That one rule is what `checks`, the credentials on a deploy entry, `merge.gates`
and `tools.secrets` all rest on: a pull request can change what a run *does* —
that is the change under test — but not which of your secrets it is handed, and
not the gate that is judging it. Adding a check therefore takes effect once it is
merged, not while the pull request that adds it is being reviewed.

The pull request's own `config.yaml` is read by nothing that runs. The check whose
whole question is whether that tree could still start a run reads the pull
request's own `.github/atomaton/`, as data, starting nothing — [what a pull request
is checked
against](../pull-requests/boundaries.md#what-a-pull-request-is-checked-against).

**An extra job appears** for the same reason. `runs-on` cannot read a file, so a
small planning job reads `config.yaml` first and the real job takes its output. It
costs a few seconds and always runs on `ubuntu-latest` — it is the job that finds
out what your runner is, so it cannot be on it.

## The two workflows that run it

`atomaton-check.yml` and `atomaton-deploy.yml` are what a section runs when it names
no `your_workflow`, and neither changes per project. That is the whole point:
[an agent can write configuration and cannot write a workflow](overview.md), so a
repository whose pipeline lives in `config.yaml` is one an agent can set up, extend
and repair, while one whose pipeline lives in workflow YAML always needs a person.

`atomaton-check.yml` has one trigger, `workflow_dispatch`, and it is started **from
the default branch** with the commit under test as an input (`pr_head`). So the
check's own workflow file — and every script it runs — comes from the branch that
decided what runs, and the pull request is only ever a commit checked out at a path.
That is the same rule as the opening paragraph, applied to the file that starts the
run rather than to the commands it runs. A person's pull request reaches it through
`atomaton-pr-entry.yml`, which fires on `pull_request_target` — the trigger that
reads the base branch's files — and hands the pull request to the validator; nothing
from the pull request is checked out or executed there.

`atomaton-deploy.yml` has one trigger for the same reason, and it is
`workflow_dispatch`: it is started at the default branch with the ref to deploy
(`ref`) and, when a push is what asked for it, the two commits that push delivered
(`push_before`, `push_after`). `atomaton-deploy-entry.yml` is the file a push
reaches, and it does nothing but decide whether any `deploy` entry wanted that
push and hand the coordinates over — with `contents: read` and `actions: write`,
no secrets, and one script. The deployment's own file, and every script it runs,
is a merged one, and the branch or tag being deployed is only ever the tree its
commands operate on.

Both halves arrive in one release and land on the default branch in one merge, so
a repository never has the new `atomaton-deploy.yml` without its entry file: while
the entry is missing the deployment still listens for a push itself, and once the
entry is there the deployment has stopped. Nothing has to be ordered by hand, and
no push falls between the two.

## What an agent's own merge does not start

An agent merges with `GITHUB_TOKEN`, and
[GitHub raises no event for its own token](../work/how-it-works/github-raises-no-event-for-its-own-token.md).
So nothing downstream of that merge fires by itself: a deployment chained off a
push to the base branch, or off your CI, would silently never run. That is what
`deploy.your_workflow` exists to be dispatched as.

**A tag your own deployment creates starts `on_tag` too**, and it has to be
arranged rather than inherited. A deployment that cuts a release creates its tag
with the run's own token, so `on_tag` would fire for a tag you pushed by hand and
never for the one your release made. The run that created it dispatches, once per
new tag. A run that was itself started by a tag does not, or a deployment that
tags would start itself forever.

## Ordering, and what a merge makes reachable

Deployments run **one at a time, in declared order**, and the first failure stops
the rest: with one deployment already broken, continuing puts more of your estate
in an unknown state rather than less.

A push nothing claimed deploys nothing and stays green, so tagging and pushing
for other reasons costs you a few seconds and no red run.

**A merge deploys the tags it just made reachable.** Tag a commit on a branch,
merge the branch, and the tag now points inside the protected one though no tag
was ever pushed. The merge's own event carries both ends of what arrived, so that
tag deploys at the moment its commit becomes reviewed — with nothing anywhere
holding a list of tags waiting their turn.

This only holds for the merge method that keeps the branch's commits. Squash and
rebase both write **new** commits: a squash collapses the branch into one, and a
rebase re-creates each of its commits with a new SHA, so neither puts the commits
you tagged in the base and a tag on one of them stays unreachable for good. A merge
commit does — which is why Atomaton's own merge asks for one and the ruleset allows
no other. [That method is a setting, and
why](../github/tasks/merge-with-a-merge-commit.md). Tag what you merged, and merge
with a method that keeps it.
