# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-11.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 315 | 1.3% | 107 | 1,752 | 8 | 10.9 |
| Last 30 days | 315 | 1.3% | 107 | 1,752 | 8 | 10.9 |
| Last year | 315 | 1.3% | 107 | 1,752 | 8 | 10.9 |
| All time | 315 | 1.3% | 107 | 1,752 | 8 | 10.9 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 311 |
| `stopped` | 3 |
| `failed` | 1 |

## Last 7 days

101 sessions.

**Ran to an end without a report:** 30 of 99 sessions whose last run the core recorded as `completed` — 30.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**233,528,532 tokens** over 121 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.5% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 233,528,532 |
| messages per session | 107 | 237 | 321 | 630 | 12,581 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 33 | 32.7% |
| `reviewer` | 33 | 32.7% |
| `atomaton` | 32 | 31.7% |
| `architect` | 2 | 2% |
| `designer` | 1 | 1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,201 | 91 | 64 | 4.1% |
| `read` | 1,421 | 22 | 0 | 1.5% |
| `edit` | 504 | 12 | 0 | 2.4% |
| `grep` | 356 | 5 | 0 | 1.4% |
| `fetch` | 252 | 31 | 0 | 12.3% |
| `write` | 240 | 2 | 0 | 0.8% |
| `get_issue` | 124 | 2 | 0 | 1.6% |
| `list` | 117 | 2 | 0 | 1.7% |
| `get_check_runs` | 112 | 5 | 0 | 4.5% |
| `get_issue_comments` | 108 | 2 | 0 | 1.9% |
| `get_pr` | 107 | 1 | 0 | 0.9% |
| `check_merge_readiness` | 88 | 0 | 0 | 0% |
| `commit_and_push` | 81 | 6 | 0 | 7.4% |
| `load_skill` | 79 | 0 | 0 | 0% |
| `get_branch` | 78 | 0 | 0 | 0% |
| `create_pr` | 64 | 17 | 0 | 26.6% |
| `get_pr_diff` | 62 | 0 | 0 | 0% |
| `get_pr_reviews` | 50 | 0 | 0 | 0% |
| `glob` | 45 | 0 | 0 | 0% |
| `merge_pr` | 36 | 2 | 0 | 5.6% |
| `update_pr` | 34 | 1 | 0 | 2.9% |
| `list_pr_review_comments` | 32 | 1 | 0 | 3.1% |
| `request_close_issue` | 32 | 0 | 0 | 0% |
| `create_sub_issue` | 31 | 1 | 0 | 3.2% |
| `list_prs` | 21 | 0 | 0 | 0% |
| `launch_sub_agent` | 18 | 0 | 0 | 0% |
| `search_issues` | 14 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `sync_branch` | 8 | 2 | 0 | 25% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `search_code` | 4 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,435 | 65.2% |
| `edit` | 308 | 14% |
| `search` | 252 | 11.4% |
| `open` | 116 | 5.3% |
| `verify` | 90 | 4.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 63 | 79.7% |
| `environment` | 6 | 7.6% |
| `pipeline-setup` | 3 | 3.8% |
| `visual-design` | 3 | 3.8% |
| `web-search` | 2 | 2.5% |
| `invariant-shape` | 1 | 1.3% |
| `vector-design` | 1 | 1.3% |

## Last 30 days

101 sessions.

**Ran to an end without a report:** 30 of 99 sessions whose last run the core recorded as `completed` — 30.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**233,528,532 tokens** over 121 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.5% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 233,528,532 |
| messages per session | 107 | 237 | 321 | 630 | 12,581 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 33 | 32.7% |
| `reviewer` | 33 | 32.7% |
| `atomaton` | 32 | 31.7% |
| `architect` | 2 | 2% |
| `designer` | 1 | 1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,201 | 91 | 64 | 4.1% |
| `read` | 1,421 | 22 | 0 | 1.5% |
| `edit` | 504 | 12 | 0 | 2.4% |
| `grep` | 356 | 5 | 0 | 1.4% |
| `fetch` | 252 | 31 | 0 | 12.3% |
| `write` | 240 | 2 | 0 | 0.8% |
| `get_issue` | 124 | 2 | 0 | 1.6% |
| `list` | 117 | 2 | 0 | 1.7% |
| `get_check_runs` | 112 | 5 | 0 | 4.5% |
| `get_issue_comments` | 108 | 2 | 0 | 1.9% |
| `get_pr` | 107 | 1 | 0 | 0.9% |
| `check_merge_readiness` | 88 | 0 | 0 | 0% |
| `commit_and_push` | 81 | 6 | 0 | 7.4% |
| `load_skill` | 79 | 0 | 0 | 0% |
| `get_branch` | 78 | 0 | 0 | 0% |
| `create_pr` | 64 | 17 | 0 | 26.6% |
| `get_pr_diff` | 62 | 0 | 0 | 0% |
| `get_pr_reviews` | 50 | 0 | 0 | 0% |
| `glob` | 45 | 0 | 0 | 0% |
| `merge_pr` | 36 | 2 | 0 | 5.6% |
| `update_pr` | 34 | 1 | 0 | 2.9% |
| `list_pr_review_comments` | 32 | 1 | 0 | 3.1% |
| `request_close_issue` | 32 | 0 | 0 | 0% |
| `create_sub_issue` | 31 | 1 | 0 | 3.2% |
| `list_prs` | 21 | 0 | 0 | 0% |
| `launch_sub_agent` | 18 | 0 | 0 | 0% |
| `search_issues` | 14 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `sync_branch` | 8 | 2 | 0 | 25% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `search_code` | 4 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,435 | 65.2% |
| `edit` | 308 | 14% |
| `search` | 252 | 11.4% |
| `open` | 116 | 5.3% |
| `verify` | 90 | 4.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 63 | 79.7% |
| `environment` | 6 | 7.6% |
| `pipeline-setup` | 3 | 3.8% |
| `visual-design` | 3 | 3.8% |
| `web-search` | 2 | 2.5% |
| `invariant-shape` | 1 | 1.3% |
| `vector-design` | 1 | 1.3% |

## Last year

101 sessions.

**Ran to an end without a report:** 30 of 99 sessions whose last run the core recorded as `completed` — 30.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**233,528,532 tokens** over 121 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.5% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 233,528,532 |
| messages per session | 107 | 237 | 321 | 630 | 12,581 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 33 | 32.7% |
| `reviewer` | 33 | 32.7% |
| `atomaton` | 32 | 31.7% |
| `architect` | 2 | 2% |
| `designer` | 1 | 1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,201 | 91 | 64 | 4.1% |
| `read` | 1,421 | 22 | 0 | 1.5% |
| `edit` | 504 | 12 | 0 | 2.4% |
| `grep` | 356 | 5 | 0 | 1.4% |
| `fetch` | 252 | 31 | 0 | 12.3% |
| `write` | 240 | 2 | 0 | 0.8% |
| `get_issue` | 124 | 2 | 0 | 1.6% |
| `list` | 117 | 2 | 0 | 1.7% |
| `get_check_runs` | 112 | 5 | 0 | 4.5% |
| `get_issue_comments` | 108 | 2 | 0 | 1.9% |
| `get_pr` | 107 | 1 | 0 | 0.9% |
| `check_merge_readiness` | 88 | 0 | 0 | 0% |
| `commit_and_push` | 81 | 6 | 0 | 7.4% |
| `load_skill` | 79 | 0 | 0 | 0% |
| `get_branch` | 78 | 0 | 0 | 0% |
| `create_pr` | 64 | 17 | 0 | 26.6% |
| `get_pr_diff` | 62 | 0 | 0 | 0% |
| `get_pr_reviews` | 50 | 0 | 0 | 0% |
| `glob` | 45 | 0 | 0 | 0% |
| `merge_pr` | 36 | 2 | 0 | 5.6% |
| `update_pr` | 34 | 1 | 0 | 2.9% |
| `list_pr_review_comments` | 32 | 1 | 0 | 3.1% |
| `request_close_issue` | 32 | 0 | 0 | 0% |
| `create_sub_issue` | 31 | 1 | 0 | 3.2% |
| `list_prs` | 21 | 0 | 0 | 0% |
| `launch_sub_agent` | 18 | 0 | 0 | 0% |
| `search_issues` | 14 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `sync_branch` | 8 | 2 | 0 | 25% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `search_code` | 4 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,435 | 65.2% |
| `edit` | 308 | 14% |
| `search` | 252 | 11.4% |
| `open` | 116 | 5.3% |
| `verify` | 90 | 4.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 63 | 79.7% |
| `environment` | 6 | 7.6% |
| `pipeline-setup` | 3 | 3.8% |
| `visual-design` | 3 | 3.8% |
| `web-search` | 2 | 2.5% |
| `invariant-shape` | 1 | 1.3% |
| `vector-design` | 1 | 1.3% |

## All time

104 sessions.

**Ran to an end without a report:** 30 of 99 sessions whose last run the core recorded as `completed` — 30.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 3 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**233,528,532 tokens** over 121 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.5% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 233,528,532 |
| messages per session | 106 | 237 | 321 | 630 | 12,590 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 36 | 34.6% |
| `reviewer` | 33 | 31.7% |
| `atomaton` | 32 | 30.8% |
| `architect` | 2 | 1.9% |
| `designer` | 1 | 1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,201 | 91 | 64 | 4.1% |
| `read` | 1,421 | 22 | 0 | 1.5% |
| `edit` | 504 | 12 | 0 | 2.4% |
| `grep` | 356 | 5 | 0 | 1.4% |
| `fetch` | 252 | 31 | 0 | 12.3% |
| `write` | 240 | 2 | 0 | 0.8% |
| `get_issue` | 124 | 2 | 0 | 1.6% |
| `list` | 117 | 2 | 0 | 1.7% |
| `get_check_runs` | 112 | 5 | 0 | 4.5% |
| `get_issue_comments` | 108 | 2 | 0 | 1.9% |
| `get_pr` | 107 | 1 | 0 | 0.9% |
| `check_merge_readiness` | 88 | 0 | 0 | 0% |
| `commit_and_push` | 81 | 6 | 0 | 7.4% |
| `load_skill` | 79 | 0 | 0 | 0% |
| `get_branch` | 78 | 0 | 0 | 0% |
| `create_pr` | 64 | 17 | 0 | 26.6% |
| `get_pr_diff` | 62 | 0 | 0 | 0% |
| `get_pr_reviews` | 50 | 0 | 0 | 0% |
| `glob` | 45 | 0 | 0 | 0% |
| `merge_pr` | 36 | 2 | 0 | 5.6% |
| `update_pr` | 34 | 1 | 0 | 2.9% |
| `list_pr_review_comments` | 32 | 1 | 0 | 3.1% |
| `request_close_issue` | 32 | 0 | 0 | 0% |
| `create_sub_issue` | 31 | 1 | 0 | 3.2% |
| `list_prs` | 21 | 0 | 0 | 0% |
| `launch_sub_agent` | 18 | 0 | 0 | 0% |
| `search_issues` | 14 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `sync_branch` | 8 | 2 | 0 | 25% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `search_code` | 4 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,435 | 65.2% |
| `edit` | 308 | 14% |
| `search` | 252 | 11.4% |
| `open` | 116 | 5.3% |
| `verify` | 90 | 4.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 63 | 79.7% |
| `environment` | 6 | 7.6% |
| `pipeline-setup` | 3 | 3.8% |
| `visual-design` | 3 | 3.8% |
| `web-search` | 2 | 2.5% |
| `invariant-shape` | 1 | 1.3% |
| `vector-design` | 1 | 1.3% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

Nothing reported a problem alongside an answer.

## Never used

Over all time, because something used once a year is still used. Each of these sits in the prompt of every run and returns nothing.

Every declared server has been called at least once.

Skills never loaded:

- `agent-prompt-surface`
- `customer-doc`
- `gh-actions-surface`
- `on-demand-audit`
- `secrets-in-a-check`
