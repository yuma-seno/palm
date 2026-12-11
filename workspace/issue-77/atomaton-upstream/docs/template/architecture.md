# Architecture

*What the layers are, what each one may name, and where a module belongs.*

## Why this document exists

The rules below were settled in discussion and, until this file, existed only in
a chat log and in the comment at the top of one module. `docs/method/edd.md` names that
as a way the loop opens:

> Reasons are not kept. The same question is settled twice, or a decision is
> reversed by someone who never saw why it was made.

An agent working in this repository reads this file to know where its change
belongs. Whoever disagrees with a rule changes it here first.

## The dependency rule

Arrows point inward. Nothing in an inner layer may import from an outer one.

| Layer | May import | What it is |
| --- | --- | --- |
| `src/domain/**` | `shared/` | The rules. Pure: no I/O, no `process`, no clock, no randomness, and no outside-world shape in its types. |
| `src/shared/**` | nothing | Leaf algorithms that know nothing about this product. |
| `src/adapters/**` | `domain/`, `shared/` | Everything that touches the outside — and, as the subsystem layer, the use-case mediation that runs across those contacts. |
| `src/entrypoints/**` | `entrypoints/`, `adapters/`, `domain/`, `shared/` — the runtime, never the generator | Thin CLIs and servers: arguments and exit codes. |
| `src/workflows/**` | `entrypoints/`, `adapters/`, `domain/`, `shared/`, and itself — never `content/`, which is data it walks, not a module it imports | The generator: `.wac.ts` sources compiled by `bun run synth` into the released workflows. Runs only while building; the runtime never imports it. |
| `src/content/**` | — | Data, not this repository's code: what ships to an adopter, its executable scripts included. |

**There is no `app/` layer, and the declaration used to say there was.** For as
long as architecture.md declared one — *use cases: one scenario, orchestrating
adapters* — exactly one module lived in it, `src/app/aggregation.ts`, while the
dispatch state machine (`adapters/actions/dispatch.ts`), the work-tree
operations, and the shaping of a sub-issue report were already mediation between
adapters, already in `adapters/`. The declaration named a layer the tree had
drawn nowhere, so what changed was the declaration, not the code:

- **`adapters/` is the subsystem layer.** Mediating several of its own adapters
  into one scenario is one of the things the layer holds, not a ring above it.
  `adapters/aggregation.ts` — the one dispatch gate — sits at the layer's root
  for the same reason `adapters.test.ts` does: it reaches across `github/` and
  `actions/`, so it cannot live under either.
- **The exchange that makes the mediation safe is declared: `domain/` stays
  pure.** Mediation may carry GitHub's names, `gh`'s failure shapes and its I/O
  because `domain/` carries none — the outside world reaches the domain only as
  arguments. [The next section](#what-the-domain-may-say-about-github) is that
  boundary's other half. The purity tests in `layering.test.ts` are the I/O half
  of the exchange; the doc-comment rule — a domain concept may not be *defined*
  by a mechanism — is the shape half.

Inside `adapters/`, one folder per thing spoken to: `github/` (the `gh` CLI,
GraphQL, tags in comment bodies, labels), `actions/` (dispatching a workflow),
`runner/` (the process we are inside — `config.yaml` on disk, the machinery root
in the environment, the ops log in temp), `mcp/` (defining a tool, reporting on
one), `atoma/` (the session file). Modules that mediate across those folders sit
at the layer's root, as `aggregation.ts` does.

`types/` at the repository root holds ambient `.d.ts` declarations. It is not a
layer, which is why it is not under `src/`.

`tests/contract/layering.test.ts` reads every import, fails on an arrow that
points the wrong way, and fails on a cycle. It is a ratchet, not a design: it sees
imports, not meaning, and none of the defects this refactor was opened for are
visible to it. What the test does hold is the declaration itself: every top-level
directory under `src/` is declared there or pinned as data, so a new one arrives
as a failing test rather than as a set of files nobody's definition covers.

**`workflows/` is a code layer whose product is not code.** Each generator in it
is written against the `github-actions-workflow-ts` DSL and compiled at build
time: `bun run synth` runs `src/synth-workflows.ts`, which reads nothing but this
tree's `.wac.ts` sources — `WORKFLOW_SOURCE_DIR` there is the whole bound on what
that build accepts — and writes the workflow YAMLs through the output path
`wac.config.ts` names, `dist/.github/workflows/`. The same `synth` script's other
half, `src/build-dist.ts`, builds the deployed trees the section below maps. Both
of those drivers sit at `src/`'s root, beside the layers they run rather than
inside any of them. An adopter receives the YAML through a release and never
these sources, and nothing in the runtime executes them.

One more file sits at that root and is neither a driver nor a layer:
`src/verify-release-archive.ts`, which `publish-release.sh` runs against the built
artifact just before it publishes it. It ships nowhere — an adopter has no release
to build — so it belongs to no layer either, and the layering test pins the root's
contents by name so that a fourth file arrives as a decision rather than as a
directory nobody's rule covers.

**Every import in it is one an outer layer can justify.** The workflow sources
are the type-checked callers of the machinery scripts: each imports a script's
`ref` and `Args` (`entrypoints/machinery/lib/script-ref.ts`) rather than
hand-typing the deployed `.ts` path, so a rename or a changed argument is a
`tsc --noEmit` failure here instead of a broken `run:` step on an adopter's
tree. The generated files are written against the rules rather than beside
them — the secret slots and the deployed layout arrive from `domain/`, the
labels a comment may carry from `adapters/github/` — and `actions/` beside the
sources holds the step builders they share. One arrow is forbidden, and it is
the one "everything" used to allow: nothing in the runtime may import the
generator. That is the whole content of the `entrypoints` row in the layering
test — its imports were uncheckable only while "may import anything" was a true
sentence, and it stopped being one when a layer joined the tree outside it.

**`content/` is data, and its scripts are the one code the arrow rule does not
reach.** Nothing inside this repository imports it and no binding here
type-checks it: `build-dist.ts` copies it into the deliverable verbatim, file
by name at `src/content/`'s root and directory wholesale below. The one
executable code in it ships like any other file — `skills/docs/customer-doc/scripts/*.mjs`,
run by `bun` from the deployed
`.github/atomaton/skills/docs/customer-doc/scripts/` path, so the code a run
executes is the code the adopter received, importing its own `deps.mjs` beside
it and nothing from this tree. What binds it is not the dependency rule but the
delivery contract: it reaches `dist/` through the copy and only through the
copy — `tests/contract/deployment-contract.test.ts` keeps the root-level list
in step with `src/content/` — and it must hold for any project using Atomaton,
so a script there may not speak about this repository's build any more than a
document one may. The layering test pins the shape instead of checking imports:
`src/content/` holds no TypeScript, so a `.ts` dropped there fails as an
undeclared entry rather than silently joining a graph nobody gave it a place
in.

## What the domain may say about GitHub

This product is not portable and is not trying to be. It runs on Actions, it
stores its work in issues, and a person's view of it is the issue thread. The
domain is therefore allowed to speak GitHub. What it may not do is depend on
GitHub.

Three categories, and the test that separates them:

> **Is this a noun a person doing the work would recognise, or one only someone
> implementing on GitHub would know?**

| | Where it lives | Examples |
| --- | --- | --- |
| **Borrowed vocabulary** — concepts GitHub *chose*, which we adopt on purpose | `domain/`, keeping GitHub's own names | issue, pull request, review, merge, the tree, the thread |
| **Mechanism** — how GitHub happens to implement something | `adapters/` | label, check run, `workflow_dispatch`, GraphQL fields, orphan branches, the job timeout |
| **Defect** — where GitHub does not do what it appears to | one table, in `adapters/github/` | `closingIssuesReferences` dropped, search tokenisation, no workflow run for our own token's events |

Renaming `Issue` to `WorkItem` is not on the list. It is a generalisation nobody
asked for, and it would move the code away from the product rather than towards
the model.

The word is in the code anyway, in one place and in prose only:
`src/domain/work/handoff.ts` calls the linked parent a *WorkItem* in the comments
around `decidePostMergeHandoff`, because what that decision is about is the node a
pull request delivers to — an issue, or a sub-issue under one. No type, function or
file is named `WorkItem`, and the vocabulary stays GitHub's. A reader who finds the
word there should read it as "the parent node this pull request delivers to", not as
a rename in progress.

### The rule that was actually broken

A domain concept may carry a GitHub name. It may not be **defined** by a
mechanism.

```ts
/** A run holds this node now — the in-progress label is on it. */
running: boolean;
```

`running` is a sound domain concept. Its definition is a label, which is
mechanism. The field stays; the definition changes. Reviewing for this means
reading doc comments, not import lists.

## The four domains

Measured before splitting: `src/domain/` had 26 internal import edges. Exactly
one of them ran between two modules of the work domain (`progress` to
`dispatch-chain`), while the delivery modules formed a dense cluster of twelve.

That asymmetry is not tidiness: sharing no types, each work module was a
standalone predicate over primitives, and a domain with a model in it would have
them meeting somewhere. `turn.ts` is that model and they do meet: measured over the
non-test modules under `src/domain/`, counting each relative import statement whose
target is inside the domain, there are 87 now and 42 of them run between modules of
the work domain alone.
`completion-mention.ts` reads `turn.ts`'s `TurnEnding`, and
`pr-validation.ts` and `unattended-pull-request.ts` read the `NextTurn` it names;
`thread.ts` reads `handover.ts`'s states; `handover.ts` reads `comment-command.ts`
and `stale-lock.ts`. The direction inside a context is still one way — the layering
test fails on a cycle — so what changed is that the modules have a vocabulary to
share, not that the contexts may reach into each other.
| Directory | What it holds |
| --- | --- |
| `domain/work/` | The tree, a turn on a node, who goes next, what stop and close reach. |
| `domain/delivery/` | What the adopting project declares it checks and deploys. |
| `domain/machinery/` | What Atomaton ships, where it lands, and which tree is trusted. |
| `domain/record/` | What the environment keeps about its own operation — `docs/method/edd.md`'s centre. |

A module goes where its **vocabulary** is, not where its caller is. A pure rule
written entirely in the store's path shapes belongs to the store, even though it
is pure.

They are not four peers. Measured after the split, three edges crossed a context
boundary, and they all ran the same way. Three more have been added since; all six
still run inward:

```text
delivery  ->  work, machinery
record    ->  work
work      ->  (nothing)
machinery ->  (nothing)
```

- `delivery/deliverable-integrity.ts` reads `work/filed-issue.ts`, so that
  `agents.on_agent_issue` may be `off` rather than a name. It no longer reads
  `work/control-commands.ts`: a control command is written with a bang, so it
  cannot collide with an agent's name and there is nothing left for that check to
  compare.
- `delivery/declared-secrets.ts` reads `machinery/machinery-layout.ts`, because
  which secrets a job may reach depends on which tree it runs from.
- `record/tool-tally.ts` reads `work/session.ts`, because what it counts is what
  a turn left behind.
- `delivery/standing-verdict.ts` reads `work/pr-validation.ts`, and
  `record/closing-report.ts` and `record/tool-trouble.ts` read `work/session.ts`
  beside `tool-tally.ts` — a verdict, and the other two readings of what a turn
  left behind, in the same direction as the ones above.

So the rule inside `domain/` is the same as the rule outside it: arrows point
inward, and `work` and `machinery` are the inside. An edge the other way is the
signal that a module is in the wrong context — not something to add to the list
above.

## Where the deployed tree splits, and why

Two roots, and the line between them is **declaration versus mechanism** —
stated first in `deploy-jobs.ts`: *an agent can write configuration and cannot
write a workflow.*

| Path | Who changes it | Holds |
| --- | --- | --- |
| `.github/atomaton/` | the adopting team, agents included | `config.yaml`, prompt template, agent definitions, skills, rulesets, **and `scripts/`** |
| `.github/atomaton-runtime/` | upstream, through a pull request | the machinery: `scripts/`, `tools/` |

The deployed layout is a published interface — an adopter's tree is replaced by
position, so a path there is not one to move on a whim — and the source layout
is ours, sorted by layer. They agree on nothing: `content/` deploys to
`.github/atomaton/`, `entrypoints/machinery/` to
`.github/atomaton-runtime/scripts/`, `entrypoints/tools/` to
`.github/atomaton-runtime/tools/`. `BUILT_FROM` in `machinery-layout.ts` is the
whole correspondence, and `build-dist.ts` reads it rather than deriving one name
from the other.

`workflows/` is the one source tree absent from `BUILT_FROM`, and for the same
reason those names disagree: what it builds is not a deployed directory. It
compiles to `dist/.github/workflows/` in the `synth` step — `WORKFLOW_SOURCE_DIR`
in `synth-workflows.ts` is what the build reads, `wac.config.ts`'s
`outputPaths` is where it writes — and no source of it is published.

`.github/atomaton/scripts/` is where a project puts the commands its
`config.yaml` names. It is not shipped — an adopter creates it — and this
repository keeps its own there directly, so that
`./.github/atomaton/scripts/tag-release.sh` is a path that means the same thing
here and in an adopted repository. A path anywhere else would be an example
nobody could copy.

Scripts there run with whatever credentials the job declares. That is not a new
opening: `config.yaml`'s `commands` have always been agent-writable, and the list
they are read from is the default branch's — which is what keeps a pull request
from naming a secret it would then be handed. Review is the gate, here as
everywhere.

**What is hand-written lives in `.github/` directly, with no mirror.** This
repository's `release.yml` sits in `.github/workflows/` beside the generated ones,
and its release scripts sit in `.github/atomaton/scripts/`. The update machinery's
plan enumerates the release, never the tree: a path the release does not ship is a
path it never proposes touching, so hand-written files survive every update
untouched and need no second copy. They used to be mirrored in `self/`, because
the self-deploy rebuilt `.github/` from scratch and would have deleted anything
hand-written left in place; the rebuild became a three-way merge, and the mirror
went with it.

**An upgrade replaces the machinery, and that is the intent.** A project may edit
anything under `.github/atomaton-runtime/`; the next upgrade puts the shipped
version back. This is a template, not a library — the whole tree is theirs to
change, and an upgrade that reverted nothing would be an upgrade that shipped
nothing. The upgrade arrives as a commit, so a reverted edit is in that diff and
in git history: it can be read, and it can be put back. `docs/runtime/tasks/move-to-a-newer-release.md` treats
uptake as vendoring for this reason, and #435 holds what is left of making that
easy.

This repository's own release scripts live at `.github/atomaton/scripts/`. Nothing
ships there: the directory is the adopter's to create, and this repository keeping
its own in it is what makes the path in `config.yaml` a line an adopter can copy
rather than translate.

**Atomaton's release starts the servers it would ship, and stops before publishing
if they disagree with it.** `.github/atomaton/scripts/publish-release.sh` runs
`.github/atomaton/scripts/check-live-tools.sh` between building `dist/` and creating
the release. That script starts every tool server the artifact declares and asks
`atoma validate --with-live-tools` what each one actually advertises, which is what
decides whether every `tool_allowlist` / `tool_denylist` pattern still names a tool
that exists, whether two `unprefixed` servers claim one name, and whether a server
starts at all.

It runs there — on the default branch, against `dist/` — because that is the tree
about to be published, and it is the last place a disagreement can withhold
something. In this repository it is also the only place. `atomaton-tools` does ask a
version of the question on every pull request, but the step it can run there is
`check-live-tools.ts`, which resolves its paths against the checkout's `.github/` —
the last release, not the pull request — so the tree a pull request would ship is
covered after the merge or not at all. The script that would answer for it lives
under `.github/atomaton/scripts/`, a directory no release ships, which is why the
shipped workflow cannot run it.

On an adopted tree there is no such gap: `.github/` *is* the deliverable, so
`atomaton-tools` asks the question of every pull request, holds no repository
secret, and is what turns a guard that has stopped guarding into a red check rather
than a discovery after the merge. Both scripts here are this repository's own and
neither ships, so nothing in this section is a property of an adopted repository's
release —
[what a pull request is checked against](../pull-requests/boundaries.md#what-a-pull-request-is-checked-against)
is the adopter-facing half.

## Open questions

Each entry is a place where the model and the code disagree and the fix needs a
decision rather than an edit. Add to this list rather than forcing a shape.

### Nothing asks a node how long it took

This entry said the ledger's unit was the run and that *how long did #42 take*
was unanswerable. Measured, it is answerable today:

```text
sessions/issue-909/engineer.json   2 runs, 772s   completed, completed
sessions/issue-909/reviewer.json   1 run,   36s   completed
```

The core appends a record per run — `started`, `ended`, `seconds`,
`ended_because`, `iterations` — into the session; sessions are filed under a
directory per node; and pruning removes `workspace/` only, never a session. So
the per-node history exists, is grouped by node, and is permanent.

What is missing is a reader. `write-metrics-report.ts` walks every session and
reports per window and per agent, never per node. That is a report somebody can
add when they want the number, not a decision about where the authority lives —
and a `NodeHistory` type with no consumer would be the generalisation this
repository keeps removing.

Left here because the question "how long did that piece of work take" is one a
person will eventually ask, and the answer being one `group by` away is worth
saying out loud.

### The check-run shape is still GitHub's, in a domain that does not build one

`pr-validation.ts` no longer returns check runs — `contextsPassed(verdict)` is the
rule, and `validate-pull-request.ts` writes one per required context from it. What
is left is that the caller spells `"success" | "failure"` itself, which is the
Checks API's vocabulary, in an entrypoint. That is the right layer for it and the
wrong distance from the rule it comes from. Small, and not obviously worth a type.

### The core has a cap of its own

Two of the three were ours and are now one, in `shared/tool-output.ts`. The third
is `atoma`'s `domain::tool_output`, which caps a tool result before it ever
reaches a session — so a result can meet a cap twice, with two sets of numbers and
two notes, and a person reading a session cannot tell which one cut it.

Not something this repository can close on its own: the core is handed a layout,
not a policy, and giving it one is a change to what `atoma` takes as an argument.

