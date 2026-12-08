# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-08.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 53 | 3.8% | 169 | 1,009 | 19 | 9.6 |
| Last 30 days | 53 | 3.8% | 169 | 1,009 | 19 | 9.6 |
| Last year | 53 | 3.8% | 169 | 1,009 | 19 | 9.6 |
| All time | 53 | 3.8% | 169 | 1,009 | 19 | 9.6 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 51 |
| `failed` | 1 |
| `stopped` | 1 |

## Last 7 days

24 sessions.

**Ran to an end without a report:** 10 of 22 sessions whose last run the core recorded as `completed` — 45.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**51,819,182 tokens** over 23 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,464,784 | 5,714,169 | 9,354,597 | 9,354,597 | 51,819,182 |
| messages per session | 128 | 237 | 292 | 292 | 3,140 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 11 | 45.8% |
| `reviewer` | 6 | 25% |
| `atomaton` | 5 | 20.8% |
| `architect` | 1 | 4.2% |
| `designer` | 1 | 4.2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 717 | 44 | 14 | 6.1% |
| `read` | 270 | 7 | 0 | 2.6% |
| `write` | 132 | 1 | 0 | 0.8% |
| `fetch` | 87 | 11 | 0 | 12.6% |
| `grep` | 56 | 0 | 0 | 0% |
| `edit` | 44 | 5 | 0 | 11.4% |
| `get_issue` | 38 | 0 | 0 | 0% |
| `get_issue_comments` | 30 | 0 | 0 | 0% |
| `get_pr` | 25 | 0 | 0 | 0% |
| `list` | 24 | 0 | 0 | 0% |
| `commit_and_push` | 20 | 2 | 0 | 10% |
| `load_skill` | 20 | 0 | 0 | 0% |
| `get_check_runs` | 19 | 1 | 0 | 5.3% |
| `get_branch` | 16 | 0 | 0 | 0% |
| `check_merge_readiness` | 15 | 0 | 0 | 0% |
| `get_pr_diff` | 15 | 0 | 0 | 0% |
| `create_pr` | 13 | 1 | 0 | 7.7% |
| `update_pr` | 11 | 0 | 0 | 0% |
| `get_pr_reviews` | 8 | 0 | 0 | 0% |
| `glob` | 8 | 0 | 0 | 0% |
| `create_sub_issue` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `request_close_issue` | 6 | 0 | 0 | 0% |
| `list_pr_review_comments` | 5 | 0 | 0 | 0% |
| `merge_pr` | 5 | 0 | 0 | 0% |
| `list_prs` | 4 | 0 | 0 | 0% |
| `launch_sub_agent` | 3 | 0 | 0 | 0% |
| `merge_base_into_branch` | 3 | 0 | 0 | 0% |
| `search_issues` | 3 | 0 | 0 | 0% |
| `sync_branch` | 3 | 1 | 0 | 33.3% |
| `attach_file` | 2 | 2 | 0 | 100% |
| `create_root_issue` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `delegate` | 1 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 528 | 73.6% |
| `edit` | 124 | 17.3% |
| `search` | 38 | 5.3% |
| `open` | 19 | 2.6% |
| `verify` | 8 | 1.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 14 | 70% |
| `pipeline-setup` | 3 | 15% |
| `invariant-shape` | 1 | 5% |
| `vector-design` | 1 | 5% |
| `visual-design` | 1 | 5% |

## Last 30 days

24 sessions.

**Ran to an end without a report:** 10 of 22 sessions whose last run the core recorded as `completed` — 45.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**51,819,182 tokens** over 23 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,464,784 | 5,714,169 | 9,354,597 | 9,354,597 | 51,819,182 |
| messages per session | 128 | 237 | 292 | 292 | 3,140 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 11 | 45.8% |
| `reviewer` | 6 | 25% |
| `atomaton` | 5 | 20.8% |
| `architect` | 1 | 4.2% |
| `designer` | 1 | 4.2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 717 | 44 | 14 | 6.1% |
| `read` | 270 | 7 | 0 | 2.6% |
| `write` | 132 | 1 | 0 | 0.8% |
| `fetch` | 87 | 11 | 0 | 12.6% |
| `grep` | 56 | 0 | 0 | 0% |
| `edit` | 44 | 5 | 0 | 11.4% |
| `get_issue` | 38 | 0 | 0 | 0% |
| `get_issue_comments` | 30 | 0 | 0 | 0% |
| `get_pr` | 25 | 0 | 0 | 0% |
| `list` | 24 | 0 | 0 | 0% |
| `commit_and_push` | 20 | 2 | 0 | 10% |
| `load_skill` | 20 | 0 | 0 | 0% |
| `get_check_runs` | 19 | 1 | 0 | 5.3% |
| `get_branch` | 16 | 0 | 0 | 0% |
| `check_merge_readiness` | 15 | 0 | 0 | 0% |
| `get_pr_diff` | 15 | 0 | 0 | 0% |
| `create_pr` | 13 | 1 | 0 | 7.7% |
| `update_pr` | 11 | 0 | 0 | 0% |
| `get_pr_reviews` | 8 | 0 | 0 | 0% |
| `glob` | 8 | 0 | 0 | 0% |
| `create_sub_issue` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `request_close_issue` | 6 | 0 | 0 | 0% |
| `list_pr_review_comments` | 5 | 0 | 0 | 0% |
| `merge_pr` | 5 | 0 | 0 | 0% |
| `list_prs` | 4 | 0 | 0 | 0% |
| `launch_sub_agent` | 3 | 0 | 0 | 0% |
| `merge_base_into_branch` | 3 | 0 | 0 | 0% |
| `search_issues` | 3 | 0 | 0 | 0% |
| `sync_branch` | 3 | 1 | 0 | 33.3% |
| `attach_file` | 2 | 2 | 0 | 100% |
| `create_root_issue` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `delegate` | 1 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 528 | 73.6% |
| `edit` | 124 | 17.3% |
| `search` | 38 | 5.3% |
| `open` | 19 | 2.6% |
| `verify` | 8 | 1.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 14 | 70% |
| `pipeline-setup` | 3 | 15% |
| `invariant-shape` | 1 | 5% |
| `vector-design` | 1 | 5% |
| `visual-design` | 1 | 5% |

## Last year

24 sessions.

**Ran to an end without a report:** 10 of 22 sessions whose last run the core recorded as `completed` — 45.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**51,819,182 tokens** over 23 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,464,784 | 5,714,169 | 9,354,597 | 9,354,597 | 51,819,182 |
| messages per session | 128 | 237 | 292 | 292 | 3,140 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 11 | 45.8% |
| `reviewer` | 6 | 25% |
| `atomaton` | 5 | 20.8% |
| `architect` | 1 | 4.2% |
| `designer` | 1 | 4.2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 717 | 44 | 14 | 6.1% |
| `read` | 270 | 7 | 0 | 2.6% |
| `write` | 132 | 1 | 0 | 0.8% |
| `fetch` | 87 | 11 | 0 | 12.6% |
| `grep` | 56 | 0 | 0 | 0% |
| `edit` | 44 | 5 | 0 | 11.4% |
| `get_issue` | 38 | 0 | 0 | 0% |
| `get_issue_comments` | 30 | 0 | 0 | 0% |
| `get_pr` | 25 | 0 | 0 | 0% |
| `list` | 24 | 0 | 0 | 0% |
| `commit_and_push` | 20 | 2 | 0 | 10% |
| `load_skill` | 20 | 0 | 0 | 0% |
| `get_check_runs` | 19 | 1 | 0 | 5.3% |
| `get_branch` | 16 | 0 | 0 | 0% |
| `check_merge_readiness` | 15 | 0 | 0 | 0% |
| `get_pr_diff` | 15 | 0 | 0 | 0% |
| `create_pr` | 13 | 1 | 0 | 7.7% |
| `update_pr` | 11 | 0 | 0 | 0% |
| `get_pr_reviews` | 8 | 0 | 0 | 0% |
| `glob` | 8 | 0 | 0 | 0% |
| `create_sub_issue` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `request_close_issue` | 6 | 0 | 0 | 0% |
| `list_pr_review_comments` | 5 | 0 | 0 | 0% |
| `merge_pr` | 5 | 0 | 0 | 0% |
| `list_prs` | 4 | 0 | 0 | 0% |
| `launch_sub_agent` | 3 | 0 | 0 | 0% |
| `merge_base_into_branch` | 3 | 0 | 0 | 0% |
| `search_issues` | 3 | 0 | 0 | 0% |
| `sync_branch` | 3 | 1 | 0 | 33.3% |
| `attach_file` | 2 | 2 | 0 | 100% |
| `create_root_issue` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `delegate` | 1 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 528 | 73.6% |
| `edit` | 124 | 17.3% |
| `search` | 38 | 5.3% |
| `open` | 19 | 2.6% |
| `verify` | 8 | 1.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 14 | 70% |
| `pipeline-setup` | 3 | 15% |
| `invariant-shape` | 1 | 5% |
| `vector-design` | 1 | 5% |
| `visual-design` | 1 | 5% |

## All time

26 sessions.

**Ran to an end without a report:** 10 of 22 sessions whose last run the core recorded as `completed` — 45.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 2 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**51,819,182 tokens** over 23 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,464,784 | 5,714,169 | 9,354,597 | 9,354,597 | 51,819,182 |
| messages per session | 128 | 237 | 292 | 292 | 3,146 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 13 | 50% |
| `reviewer` | 6 | 23.1% |
| `atomaton` | 5 | 19.2% |
| `architect` | 1 | 3.8% |
| `designer` | 1 | 3.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 717 | 44 | 14 | 6.1% |
| `read` | 270 | 7 | 0 | 2.6% |
| `write` | 132 | 1 | 0 | 0.8% |
| `fetch` | 87 | 11 | 0 | 12.6% |
| `grep` | 56 | 0 | 0 | 0% |
| `edit` | 44 | 5 | 0 | 11.4% |
| `get_issue` | 38 | 0 | 0 | 0% |
| `get_issue_comments` | 30 | 0 | 0 | 0% |
| `get_pr` | 25 | 0 | 0 | 0% |
| `list` | 24 | 0 | 0 | 0% |
| `commit_and_push` | 20 | 2 | 0 | 10% |
| `load_skill` | 20 | 0 | 0 | 0% |
| `get_check_runs` | 19 | 1 | 0 | 5.3% |
| `get_branch` | 16 | 0 | 0 | 0% |
| `check_merge_readiness` | 15 | 0 | 0 | 0% |
| `get_pr_diff` | 15 | 0 | 0 | 0% |
| `create_pr` | 13 | 1 | 0 | 7.7% |
| `update_pr` | 11 | 0 | 0 | 0% |
| `get_pr_reviews` | 8 | 0 | 0 | 0% |
| `glob` | 8 | 0 | 0 | 0% |
| `create_sub_issue` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `request_close_issue` | 6 | 0 | 0 | 0% |
| `list_pr_review_comments` | 5 | 0 | 0 | 0% |
| `merge_pr` | 5 | 0 | 0 | 0% |
| `list_prs` | 4 | 0 | 0 | 0% |
| `launch_sub_agent` | 3 | 0 | 0 | 0% |
| `merge_base_into_branch` | 3 | 0 | 0 | 0% |
| `search_issues` | 3 | 0 | 0 | 0% |
| `sync_branch` | 3 | 1 | 0 | 33.3% |
| `attach_file` | 2 | 2 | 0 | 100% |
| `create_root_issue` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `delegate` | 1 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 528 | 73.6% |
| `edit` | 124 | 17.3% |
| `search` | 38 | 5.3% |
| `open` | 19 | 2.6% |
| `verify` | 8 | 1.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 14 | 70% |
| `pipeline-setup` | 3 | 15% |
| `invariant-shape` | 1 | 5% |
| `vector-design` | 1 | 5% |
| `visual-design` | 1 | 5% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

Nothing reported a problem alongside an answer.

## Never used

Over all time, because something used once a year is still used. Each of these sits in the prompt of every run and returns nothing.

Every declared server has been called at least once.

Skills never loaded:

- `agent-prompt-surface`
- `customer-doc`
- `environment`
- `gh-actions-surface`
- `on-demand-audit`
- `secrets-in-a-check`
- `web-search`
