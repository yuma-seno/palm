# `merge`

Three members, and every one of them composes: any one firing puts the merge in a
person's hands.

All three describe **one** merge: the one that carries the work to the base branch.
A sub-issue's pull request merges into its parent issue's branch instead — a
checkpoint inside the tree, not a delivery — and none of the three is applied there.
What covers that pull request is what covers every pull request: its checks, its
review, and then the parent's own pull request carrying the whole aggregate to the
base branch. [Which branch a run commits to](../work/how-it-works/the-branch-a-run-commits-to.md)
has the rest.

Which merge a pull request is, is read from the tree and not from a branch name: the
issue its body says it delivers, that issue's parent, and the branch that parent
owns. A base that merely looks like a work branch is a delivery merge, with all
three applied.

## `merge.policy`

`manual` means an agent never merges into the base branch. `auto` means it may, when
nothing else objects — the two members below are the something else.

Those are the two values, and leaving the key out means `auto`. Any other value is
reported by the check on your pull request, and read as `manual` until it is fixed:
a spelling Atomaton does not recognise stops the merge for a person rather than
letting one through.

This is the merge into the base branch. Under `manual`, a pull request whose base
is its delivery issue's parent's branch still merges without a person: that merge
delivers nothing, and the parent's own pull request carries the whole tree to the
base branch, where this policy applies. Otherwise a decomposition of five children
would need five human merges before the parent could be judged at all.

## `merge.governed_paths`

An agent will not merge a pull request that changes how agents run. It reviews
it and reports, and the merge is yours.

That is the merge into the base branch, so a governed change merged into a parent
issue's branch is not stopped here. It reaches you on the pull request that carries
that branch to the base branch, which is the one whose merge changes what runs.

Covered by default:

```text
.github/**
```

A pattern is a literal path or a directory followed by `/**`, optionally prefixed
with `!` to exclude instead of cover. The list is read in order and **the last
pattern claiming a file decides**, as `.gitignore` reads them.

**The list replaces the default rather than extending it:**

```yaml
merge:
  governed_paths:
    - ".github/**"
    - "infra/**"
    - "!.github/atomaton/skills/**"
```

That third line governs `.github/` except the skills, so a change to a skill is
an agent's to merge and a change to the configuration beside it is not. An
exclusion only carves out what a pattern before it covered, and it has to come
after that pattern: written first, the later `.github/**` claims the file back.
That ordering is the only way to get this wrong, and the result is a file left
governed rather than one let through.

A list of nothing but exclusions is refused rather than read as "everything
except these". Nothing in it covers a file, so it would govern nothing at all
while reading as a rule — and the merge stops with a message saying so, which is
the one outcome that cannot be missed.

Use it for the corner of a directory an agent is meant to be able to change, and
leave everything else governed. Where the exception is the larger part of the
tree, naming the parts you *do* want governed is still the shorter list — but be
explicit about the exception either way, so the record of the decision survives.

Set it to `[]` to turn the gate off.

[Why the whole directory](boundaries.md#why-the-whole-directory), and what this
gate does *not* cover, are separate questions with answers of their own.

## `merge.gates`

`merge.governed_paths` covers Atomaton's own machinery. Your project has its own
things that should not land unread — a database migration, a change to a pricing
table, a release note — and they are not describable as a path alone. "Anything
under `db/migrations/`" is sayable; "only when a migration is **added**" is not.

`merge.gates` is that, and it behaves exactly like the gate above: the agent
reviews the pull request, posts the review, and says it is ready for a person.
The merge is yours.

**What it promises changed when it stopped applying to stacked merges.** A merge
into a parent issue's branch is not the merge this gate describes, so a change a
gate names is no longer read by a person as the small diff of the pull request that
made it. It is read once, on the pull request that carries the parent's branch to the
base branch, where the gate matches the aggregate of everything under it. Write
`reason` for that reader: it is a pull request that may carry every child's work, not
one change. If a change must be read while it is still small, gate the pull request
that makes it in a repository of its own, or keep it out of the tree — there is no
longer a smaller read here.

```yaml
merge:
  gates:
    - reason: "This adds a database migration. Please check it before merging."
      when:
        files_added: ["db/migrations/**"]
```

`reason` is written to a person and relayed to them verbatim, in whatever
language you write it in. It is the whole output of the gate, so say what you
want checked rather than restating the condition.

**Conditions.** Every one you name must hold, so one gate is one situation.
Several gates are several situations.

| Condition | Matches when |
| --- | --- |
| `files_added` | a file the pattern claims was added (a rename into it counts) |
| `files_removed` | a file the pattern claims was deleted (a rename out of it counts) |
| `files_modified` | an existing file the pattern claims changed |
| `files_changed` | any of the three — what `merge.governed_paths` matches on |
| `labels` | the pull request carries any one of these labels |
| `title_matches` | the title matches this regular expression, case-insensitively |

Patterns take the same forms as `merge.governed_paths`, `!` included, and no
others. Anything else, `**/*.sql` included, is rejected when the file is read
rather than quietly matching nothing.

**Mistakes are errors, not silence.** A misspelled condition, a pattern this
matcher cannot honour, a gate with no conditions at all: each stops the merge and
says why, instead of producing a gate that never fires. A gate that never fires
looks exactly like a gate you did not need, and you would find out from the merge
that went through. For the same reason a gate that cannot be read blocks rather
than disappearing — otherwise the way past a gate would be to break it.

The labels here are labels a **person** applies to a pull request. They are not
`chain.labels`, which are
[state one run leaves for the next](../work/reference.md#chainlabels).
