---
name: atomaton-surface
description: Load on top of `on-demand-audit` when auditing THIS repository — where its surfaces are, which decisions already constrain them, and which of its own findings are known.
---

# This repository's own surface

`on-demand-audit` is the procedure, and it ships to everyone who adopts this
template. This file does not replace it: it is what the procedure cannot know,
because it is particular to the repository that builds Atomaton.

Nothing here ships. It is the answer to "what are the areas" for this tree, so the
dispatcher does not invent them afresh each round and so an area's run does not go
looking in the wrong half.

## Where the areas are

The natural cut is not by directory — it is by what each part is trusted with:

| Area | What is in it | What makes it its own area |
| --- | --- | --- |
| `src/workflows/` | the workflow generator, and the YAML it emits | it decides `${{ }}` expansion, triggers, `permissions` and `uses:` for every workflow an adopter runs. Read with `gh-actions-surface` |
| `.github/workflows/release.yml` | the one hand-written workflow, the release button | the only workflow no generator produces, and the one place outside the machinery that reaches `ATOMATON_UPDATE_TOKEN`: the update it runs pushes, opens and merges as that identity, so the file is the strongest single thing an audit should read |
| `src/entrypoints/machinery/` | the glue each generated step runs | it runs on the default branch with a write token and treats the pull request's tree as data. The whole trust story is which tree a script is executed from and which one it merely reads |
| `src/adapters/` | GitHub, actions and MCP adapters, including dispatch | the boundary between "we decided" and "GitHub did it": dispatch, the closed-target guard, the ops log |
| `src/entrypoints/tools/mcp/` | the tool servers an agent is handed | credential routing, the hook layer, and the hooks that can and cannot be a boundary |
| `src/domain/delivery/` | merge gates, governed paths, declared secrets, config validation | the merge gate is a decision surface: a bypass here is worth more than a bug anywhere else |
| `src/content/` | agents, skills, prompt template, config, skills | the instructions every run of every adopter follows. Read with `agent-prompt-surface` |
| `.github/**`, hand-written half | `release.yml`, the release scripts, the customized skills | this repository's own operation, applied as soon as it merges, unlike `src/` — and invisible to the update machinery, whose plan never names a path the release does not ship |
| `package.json` + `bun.lock` | the toolchain every run installs | supply chain, structurally — `bun audit` for the advisory half |

`src/shared/` is a leaf kernel both halves import, and it is not an area of its own:
its weaknesses show up at the boundary that uses it, where the input and the sink
are.

## Decisions that already constrain a finding

Some of what looks like a weakness is settled, with the reason written where the
code is. Read the reasoning before reporting any of these:

- **The shell guard is not a security boundary, and says so.** It is a text match
  over a command line, and its own header says an agent is not an adversary. A
  finding that it can be evaded reports what the file already states; a finding that
  something *relies* on it as a boundary is a real one.
- **Machinery always runs from the default branch**, never from a pull request's
  tree. That is the answer to the whole class of "a pull request rewrites the check
  that judges it", and it is deliberate rather than incidental.
- **A pull request may not decide its own execution environment**, which is why the
  list of checks is the default branch's: `checks.jobs` is read from the tree the
  planning job checks out, so an entry may name a `secret` precisely because the
  list that names it is not the one a pull request can edit.
- **`.github/**` is in `merge.governed_paths`** by default: a change to how agents
  themselves run is a person's merge, and that is what holds the audit skills, the
  agent definitions and this overlay.
- **A fork's head is refused** before a run is dispatched against it. The reasoning
  lives with the code that does the refusing, and `docs/work/boundaries.md` states
  the trust model an extension would have to review.

Where the reason no longer holds, that is the finding — not the arrangement.

## The comparison, and where findings live

Findings are filed as root issues titled `security-finding: …`, which is the only
identifying contract there is. Do not depend on a label: this repository's
`chain.labels` does not declare one, and a round that filtered by a label nobody has
created would find nothing and conclude the previous round had found nothing.

If a project wants the cheaper filter, `chain.labels` in `config.yaml` is where the
name goes — and that is a person's change, since a finding is not the audit's issue to
open label policy on. Use the label when it is there and the title prefix always.

## What is this repository's, and what is the template's

A weakness in `src/` is a weakness in something every adopter receives; a weakness
in `.github/` is this repository's own running configuration. The report
says which, because the fix and who merges it differ:

- `src/**` reaches this repository only when the next release is applied, so a
  fix there is ordinary work on the deliverable;
- the hand-written half of `.github/**` applies on merge, and is a person's merge.

The one rule that catches everybody out: the hand-written half of `.github/` is a
person's merge (`.github/**` is in `merge.governed_paths`), and the machinery's
update never touches a path the release does not ship — so a hand-written file is
safe where it stands, and a shipped file it customises rides the ordinary
three-way merge.
