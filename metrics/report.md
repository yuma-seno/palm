# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-08.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 27 | 3.7% | 176 | 962 | 22 | 11.2 |
| Last 30 days | 27 | 3.7% | 176 | 962 | 22 | 11.2 |
| Last year | 27 | 3.7% | 176 | 962 | 22 | 11.2 |
| All time | 27 | 3.7% | 176 | 962 | 22 | 11.2 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 26 |
| `failed` | 1 |

## Last 7 days

17 sessions.

**Ran to an end without a report:** 8 of 16 sessions whose last run the core recorded as `completed` — 50%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**23,153,074 tokens** over 12 runs that reported them, **98.9% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,532,395 | 4,993,180 | 5,714,169 | 5,714,169 | 23,153,074 |
| messages per session | 128 | 179 | 181 | 181 | 1,844 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 7 | 41.2% |
| `reviewer` | 5 | 29.4% |
| `atomaton` | 3 | 17.6% |
| `architect` | 1 | 5.9% |
| `designer` | 1 | 5.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 396 | 24 | 6 | 6.1% |
| `read` | 169 | 3 | 0 | 1.8% |
| `write` | 107 | 0 | 0 | 0% |
| `fetch` | 71 | 8 | 0 | 11.3% |
| `grep` | 37 | 0 | 0 | 0% |
| `get_issue_comments` | 24 | 0 | 0 | 0% |
| `get_issue` | 22 | 0 | 0 | 0% |
| `list` | 22 | 0 | 0 | 0% |
| `load_skill` | 16 | 0 | 0 | 0% |
| `get_branch` | 11 | 0 | 0 | 0% |
| `get_pr` | 11 | 0 | 0 | 0% |
| `check_merge_readiness` | 10 | 0 | 0 | 0% |
| `commit_and_push` | 10 | 1 | 0 | 10% |
| `edit` | 9 | 0 | 0 | 0% |
| `get_pr_diff` | 9 | 0 | 0 | 0% |
| `create_pr` | 8 | 0 | 0 | 0% |
| `get_check_runs` | 8 | 0 | 0 | 0% |
| `glob` | 7 | 0 | 0 | 0% |
| `create_sub_issue` | 5 | 0 | 0 | 0% |
| `get_pr_reviews` | 5 | 0 | 0 | 0% |
| `list_pr_review_comments` | 4 | 0 | 0 | 0% |
| `merge_pr` | 3 | 0 | 0 | 0% |
| `request_close_issue` | 3 | 0 | 0 | 0% |
| `search_issues` | 3 | 0 | 0 | 0% |
| `update_pr` | 3 | 0 | 0 | 0% |
| `launch_sub_agent` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `publish_draft` | 2 | 0 | 0 | 0% |
| `attach_file` | 1 | 1 | 0 | 100% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |
| `list_prs` | 1 | 0 | 0 | 0% |
| `merge_base_into_branch` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 321 | 81.1% |
| `edit` | 67 | 16.9% |
| `search` | 4 | 1% |
| `open` | 2 | 0.5% |
| `verify` | 2 | 0.5% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 10 | 62.5% |
| `pipeline-setup` | 3 | 18.8% |
| `invariant-shape` | 1 | 6.3% |
| `vector-design` | 1 | 6.3% |
| `visual-design` | 1 | 6.3% |

## Last 30 days

17 sessions.

**Ran to an end without a report:** 8 of 16 sessions whose last run the core recorded as `completed` — 50%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**23,153,074 tokens** over 12 runs that reported them, **98.9% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,532,395 | 4,993,180 | 5,714,169 | 5,714,169 | 23,153,074 |
| messages per session | 128 | 179 | 181 | 181 | 1,844 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 7 | 41.2% |
| `reviewer` | 5 | 29.4% |
| `atomaton` | 3 | 17.6% |
| `architect` | 1 | 5.9% |
| `designer` | 1 | 5.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 396 | 24 | 6 | 6.1% |
| `read` | 169 | 3 | 0 | 1.8% |
| `write` | 107 | 0 | 0 | 0% |
| `fetch` | 71 | 8 | 0 | 11.3% |
| `grep` | 37 | 0 | 0 | 0% |
| `get_issue_comments` | 24 | 0 | 0 | 0% |
| `get_issue` | 22 | 0 | 0 | 0% |
| `list` | 22 | 0 | 0 | 0% |
| `load_skill` | 16 | 0 | 0 | 0% |
| `get_branch` | 11 | 0 | 0 | 0% |
| `get_pr` | 11 | 0 | 0 | 0% |
| `check_merge_readiness` | 10 | 0 | 0 | 0% |
| `commit_and_push` | 10 | 1 | 0 | 10% |
| `edit` | 9 | 0 | 0 | 0% |
| `get_pr_diff` | 9 | 0 | 0 | 0% |
| `create_pr` | 8 | 0 | 0 | 0% |
| `get_check_runs` | 8 | 0 | 0 | 0% |
| `glob` | 7 | 0 | 0 | 0% |
| `create_sub_issue` | 5 | 0 | 0 | 0% |
| `get_pr_reviews` | 5 | 0 | 0 | 0% |
| `list_pr_review_comments` | 4 | 0 | 0 | 0% |
| `merge_pr` | 3 | 0 | 0 | 0% |
| `request_close_issue` | 3 | 0 | 0 | 0% |
| `search_issues` | 3 | 0 | 0 | 0% |
| `update_pr` | 3 | 0 | 0 | 0% |
| `launch_sub_agent` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `publish_draft` | 2 | 0 | 0 | 0% |
| `attach_file` | 1 | 1 | 0 | 100% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |
| `list_prs` | 1 | 0 | 0 | 0% |
| `merge_base_into_branch` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 321 | 81.1% |
| `edit` | 67 | 16.9% |
| `search` | 4 | 1% |
| `open` | 2 | 0.5% |
| `verify` | 2 | 0.5% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 10 | 62.5% |
| `pipeline-setup` | 3 | 18.8% |
| `invariant-shape` | 1 | 6.3% |
| `vector-design` | 1 | 6.3% |
| `visual-design` | 1 | 6.3% |

## Last year

17 sessions.

**Ran to an end without a report:** 8 of 16 sessions whose last run the core recorded as `completed` — 50%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**23,153,074 tokens** over 12 runs that reported them, **98.9% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,532,395 | 4,993,180 | 5,714,169 | 5,714,169 | 23,153,074 |
| messages per session | 128 | 179 | 181 | 181 | 1,844 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 7 | 41.2% |
| `reviewer` | 5 | 29.4% |
| `atomaton` | 3 | 17.6% |
| `architect` | 1 | 5.9% |
| `designer` | 1 | 5.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 396 | 24 | 6 | 6.1% |
| `read` | 169 | 3 | 0 | 1.8% |
| `write` | 107 | 0 | 0 | 0% |
| `fetch` | 71 | 8 | 0 | 11.3% |
| `grep` | 37 | 0 | 0 | 0% |
| `get_issue_comments` | 24 | 0 | 0 | 0% |
| `get_issue` | 22 | 0 | 0 | 0% |
| `list` | 22 | 0 | 0 | 0% |
| `load_skill` | 16 | 0 | 0 | 0% |
| `get_branch` | 11 | 0 | 0 | 0% |
| `get_pr` | 11 | 0 | 0 | 0% |
| `check_merge_readiness` | 10 | 0 | 0 | 0% |
| `commit_and_push` | 10 | 1 | 0 | 10% |
| `edit` | 9 | 0 | 0 | 0% |
| `get_pr_diff` | 9 | 0 | 0 | 0% |
| `create_pr` | 8 | 0 | 0 | 0% |
| `get_check_runs` | 8 | 0 | 0 | 0% |
| `glob` | 7 | 0 | 0 | 0% |
| `create_sub_issue` | 5 | 0 | 0 | 0% |
| `get_pr_reviews` | 5 | 0 | 0 | 0% |
| `list_pr_review_comments` | 4 | 0 | 0 | 0% |
| `merge_pr` | 3 | 0 | 0 | 0% |
| `request_close_issue` | 3 | 0 | 0 | 0% |
| `search_issues` | 3 | 0 | 0 | 0% |
| `update_pr` | 3 | 0 | 0 | 0% |
| `launch_sub_agent` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `publish_draft` | 2 | 0 | 0 | 0% |
| `attach_file` | 1 | 1 | 0 | 100% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |
| `list_prs` | 1 | 0 | 0 | 0% |
| `merge_base_into_branch` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 321 | 81.1% |
| `edit` | 67 | 16.9% |
| `search` | 4 | 1% |
| `open` | 2 | 0.5% |
| `verify` | 2 | 0.5% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 10 | 62.5% |
| `pipeline-setup` | 3 | 18.8% |
| `invariant-shape` | 1 | 6.3% |
| `vector-design` | 1 | 6.3% |
| `visual-design` | 1 | 6.3% |

## All time

18 sessions.

**Ran to an end without a report:** 8 of 16 sessions whose last run the core recorded as `completed` — 50%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 1 session with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**23,153,074 tokens** over 12 runs that reported them, **98.9% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,532,395 | 4,993,180 | 5,714,169 | 5,714,169 | 23,153,074 |
| messages per session | 128 | 179 | 181 | 181 | 1,847 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 8 | 44.4% |
| `reviewer` | 5 | 27.8% |
| `atomaton` | 3 | 16.7% |
| `architect` | 1 | 5.6% |
| `designer` | 1 | 5.6% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 396 | 24 | 6 | 6.1% |
| `read` | 169 | 3 | 0 | 1.8% |
| `write` | 107 | 0 | 0 | 0% |
| `fetch` | 71 | 8 | 0 | 11.3% |
| `grep` | 37 | 0 | 0 | 0% |
| `get_issue_comments` | 24 | 0 | 0 | 0% |
| `get_issue` | 22 | 0 | 0 | 0% |
| `list` | 22 | 0 | 0 | 0% |
| `load_skill` | 16 | 0 | 0 | 0% |
| `get_branch` | 11 | 0 | 0 | 0% |
| `get_pr` | 11 | 0 | 0 | 0% |
| `check_merge_readiness` | 10 | 0 | 0 | 0% |
| `commit_and_push` | 10 | 1 | 0 | 10% |
| `edit` | 9 | 0 | 0 | 0% |
| `get_pr_diff` | 9 | 0 | 0 | 0% |
| `create_pr` | 8 | 0 | 0 | 0% |
| `get_check_runs` | 8 | 0 | 0 | 0% |
| `glob` | 7 | 0 | 0 | 0% |
| `create_sub_issue` | 5 | 0 | 0 | 0% |
| `get_pr_reviews` | 5 | 0 | 0 | 0% |
| `list_pr_review_comments` | 4 | 0 | 0 | 0% |
| `merge_pr` | 3 | 0 | 0 | 0% |
| `request_close_issue` | 3 | 0 | 0 | 0% |
| `search_issues` | 3 | 0 | 0 | 0% |
| `update_pr` | 3 | 0 | 0 | 0% |
| `launch_sub_agent` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `publish_draft` | 2 | 0 | 0 | 0% |
| `attach_file` | 1 | 1 | 0 | 100% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |
| `list_prs` | 1 | 0 | 0 | 0% |
| `merge_base_into_branch` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 321 | 81.1% |
| `edit` | 67 | 16.9% |
| `search` | 4 | 1% |
| `open` | 2 | 0.5% |
| `verify` | 2 | 0.5% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 10 | 62.5% |
| `pipeline-setup` | 3 | 18.8% |
| `invariant-shape` | 1 | 6.3% |
| `vector-design` | 1 | 6.3% |
| `visual-design` | 1 | 6.3% |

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
