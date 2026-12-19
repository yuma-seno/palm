# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-19.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 383 | 1.6% | 117 | 4,265 | 12 | 8.8 |
| Last 30 days | 1,288 | 1.5% | 132 | 5,040 | 12 | 9.2 |
| Last year | 1,288 | 1.5% | 132 | 5,040 | 12 | 9.2 |
| All time | 1,288 | 1.5% | 132 | 5,040 | 12 | 9.2 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,269 |
| `stopped` | 11 |
| `failed` | 8 |

## Last 7 days

159 sessions.

**Ran to an end without a report:** 45 of 156 sessions whose last run the core recorded as `completed` — 28.8%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**286,726,305 tokens** over 176 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.6% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 944,856 | 4,046,428 | 11,212,471 | 11,574,110 | 286,726,305 |
| messages per session | 99 | 224 | 290 | 354 | 17,656 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 58 | 36.5% |
| `reviewer` | 53 | 33.3% |
| `atomaton` | 38 | 23.9% |
| `designer` | 6 | 3.8% |
| `architect` | 4 | 2.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,952 | 127 | 51 | 3.2% |
| `read` | 1,987 | 21 | 0 | 1.1% |
| `grep` | 687 | 9 | 0 | 1.3% |
| `edit` | 491 | 7 | 0 | 1.4% |
| `get_check_runs` | 145 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 140 | 0 | 0 | 0% |
| `commit_and_push` | 123 | 3 | 0 | 2.4% |
| `fetch` | 118 | 10 | 0 | 8.5% |
| `get_pr` | 102 | 0 | 0 | 0% |
| `list` | 101 | 0 | 0 | 0% |
| `get_issue_comments` | 90 | 0 | 0 | 0% |
| `write` | 85 | 1 | 0 | 1.2% |
| `get_pr_diff` | 79 | 0 | 0 | 0% |
| `get_issue` | 78 | 0 | 0 | 0% |
| `create_pr` | 77 | 12 | 0 | 15.6% |
| `load_skill` | 64 | 0 | 0 | 0% |
| `get_branch` | 60 | 2 | 0 | 3.3% |
| `request_close_issue` | 53 | 0 | 0 | 0% |
| `update_pr` | 49 | 1 | 0 | 2% |
| `merge_pr` | 46 | 0 | 0 | 0% |
| `get_pr_reviews` | 44 | 0 | 0 | 0% |
| `glob` | 44 | 0 | 0 | 0% |
| `list_pr_review_comments` | 23 | 0 | 0 | 0% |
| `search_code` | 20 | 0 | 0 | 0% |
| `publish_draft` | 18 | 0 | 0 | 0% |
| `create_sub_issue` | 17 | 0 | 0 | 0% |
| `merge_base_into_branch` | 16 | 3 | 0 | 18.8% |
| `search_issues` | 16 | 0 | 0 | 0% |
| `launch_sub_agent` | 12 | 0 | 0 | 0% |
| `list_prs` | 12 | 0 | 0 | 0% |
| `delegate` | 9 | 1 | 0 | 11.1% |
| `search_remote_code` | 7 | 5 | 0 | 71.4% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_readonly_large` | 6 | 2 | 0 | 33.3% |
| `create_root_issue` | 5 | 0 | 0 | 0% |
| `delegate_large` | 5 | 1 | 0 | 20% |
| `sync_branch` | 5 | 2 | 0 | 40% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `get_workflow_run` | 2 | 0 | 0 | 0% |
| `list_issues` | 1 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,695 | 68.2% |
| `edit` | 620 | 15.7% |
| `search` | 265 | 6.7% |
| `open` | 251 | 6.4% |
| `verify` | 121 | 3.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 59 | 92.2% |
| `vector-design` | 2 | 3.1% |
| `environment` | 1 | 1.6% |
| `invariant-shape` | 1 | 1.6% |
| `web-search` | 1 | 1.6% |

## Last 30 days

463 sessions.

**Ran to an end without a report:** 145 of 455 sessions whose last run the core recorded as `completed` — 31.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,065,711,606 tokens** over 522 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,551,231 | 11,212,471 | 68,943,594 | 1,065,711,606 |
| messages per session | 106 | 237 | 354 | 715 | 56,952 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 160 | 34.6% |
| `engineer` | 159 | 34.3% |
| `atomaton` | 112 | 24.2% |
| `designer` | 25 | 5.4% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,488 | 411 | 210 | 3.6% |
| `read` | 6,822 | 67 | 0 | 1% |
| `grep` | 2,037 | 22 | 0 | 1.1% |
| `edit` | 1,998 | 32 | 0 | 1.6% |
| `fetch` | 634 | 101 | 0 | 15.9% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 449 | 12 | 0 | 2.7% |
| `get_pr` | 382 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 367 | 0 | 0 | 0% |
| `get_issue_comments` | 366 | 2 | 0 | 0.5% |
| `commit_and_push` | 344 | 21 | 0 | 6.1% |
| `list` | 344 | 4 | 0 | 1.2% |
| `load_skill` | 274 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 243 | 2 | 0 | 0.8% |
| `create_pr` | 239 | 36 | 0 | 15.1% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 164 | 0 | 0 | 0% |
| `request_close_issue` | 162 | 0 | 0 | 0% |
| `merge_pr` | 155 | 2 | 0 | 1.3% |
| `update_pr` | 124 | 2 | 0 | 1.6% |
| `list_pr_review_comments` | 102 | 1 | 0 | 1% |
| `create_sub_issue` | 94 | 4 | 0 | 4.3% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `search_issues` | 63 | 0 | 0 | 0% |
| `launch_sub_agent` | 61 | 1 | 0 | 1.6% |
| `list_prs` | 48 | 0 | 0 | 0% |
| `merge_base_into_branch` | 39 | 4 | 0 | 10.3% |
| `search_code` | 36 | 0 | 0 | 0% |
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 24 | 6 | 0 | 25% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 17 | 7 | 0 | 41.2% |
| `delegate_readonly` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_large` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `get_workflow_run` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,807 | 68% |
| `edit` | 1,781 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 234 | 85.4% |
| `environment` | 10 | 3.6% |
| `vector-design` | 10 | 3.6% |
| `web-search` | 9 | 3.3% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Last year

463 sessions.

**Ran to an end without a report:** 145 of 455 sessions whose last run the core recorded as `completed` — 31.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,065,711,606 tokens** over 522 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,551,231 | 11,212,471 | 68,943,594 | 1,065,711,606 |
| messages per session | 106 | 237 | 354 | 715 | 56,952 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 160 | 34.6% |
| `engineer` | 159 | 34.3% |
| `atomaton` | 112 | 24.2% |
| `designer` | 25 | 5.4% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,488 | 411 | 210 | 3.6% |
| `read` | 6,822 | 67 | 0 | 1% |
| `grep` | 2,037 | 22 | 0 | 1.1% |
| `edit` | 1,998 | 32 | 0 | 1.6% |
| `fetch` | 634 | 101 | 0 | 15.9% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 449 | 12 | 0 | 2.7% |
| `get_pr` | 382 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 367 | 0 | 0 | 0% |
| `get_issue_comments` | 366 | 2 | 0 | 0.5% |
| `commit_and_push` | 344 | 21 | 0 | 6.1% |
| `list` | 344 | 4 | 0 | 1.2% |
| `load_skill` | 274 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 243 | 2 | 0 | 0.8% |
| `create_pr` | 239 | 36 | 0 | 15.1% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 164 | 0 | 0 | 0% |
| `request_close_issue` | 162 | 0 | 0 | 0% |
| `merge_pr` | 155 | 2 | 0 | 1.3% |
| `update_pr` | 124 | 2 | 0 | 1.6% |
| `list_pr_review_comments` | 102 | 1 | 0 | 1% |
| `create_sub_issue` | 94 | 4 | 0 | 4.3% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `search_issues` | 63 | 0 | 0 | 0% |
| `launch_sub_agent` | 61 | 1 | 0 | 1.6% |
| `list_prs` | 48 | 0 | 0 | 0% |
| `merge_base_into_branch` | 39 | 4 | 0 | 10.3% |
| `search_code` | 36 | 0 | 0 | 0% |
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 24 | 6 | 0 | 25% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 17 | 7 | 0 | 41.2% |
| `delegate_readonly` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_large` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `get_workflow_run` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,807 | 68% |
| `edit` | 1,781 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 234 | 85.4% |
| `environment` | 10 | 3.6% |
| `vector-design` | 10 | 3.6% |
| `web-search` | 9 | 3.3% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## All time

497 sessions.

**Ran to an end without a report:** 145 of 455 sessions whose last run the core recorded as `completed` — 31.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 34 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,065,711,606 tokens** over 522 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,551,231 | 11,212,471 | 68,943,594 | 1,065,711,606 |
| messages per session | 100 | 232 | 354 | 715 | 57,130 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 190 | 38.2% |
| `reviewer` | 162 | 32.6% |
| `atomaton` | 112 | 22.5% |
| `designer` | 26 | 5.2% |
| `architect` | 7 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,488 | 411 | 210 | 3.6% |
| `read` | 6,822 | 67 | 0 | 1% |
| `grep` | 2,037 | 22 | 0 | 1.1% |
| `edit` | 1,998 | 32 | 0 | 1.6% |
| `fetch` | 634 | 101 | 0 | 15.9% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 449 | 12 | 0 | 2.7% |
| `get_pr` | 382 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 367 | 0 | 0 | 0% |
| `get_issue_comments` | 366 | 2 | 0 | 0.5% |
| `commit_and_push` | 344 | 21 | 0 | 6.1% |
| `list` | 344 | 4 | 0 | 1.2% |
| `load_skill` | 274 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 243 | 2 | 0 | 0.8% |
| `create_pr` | 239 | 36 | 0 | 15.1% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 164 | 0 | 0 | 0% |
| `request_close_issue` | 162 | 0 | 0 | 0% |
| `merge_pr` | 155 | 2 | 0 | 1.3% |
| `update_pr` | 124 | 2 | 0 | 1.6% |
| `list_pr_review_comments` | 102 | 1 | 0 | 1% |
| `create_sub_issue` | 94 | 4 | 0 | 4.3% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `search_issues` | 63 | 0 | 0 | 0% |
| `launch_sub_agent` | 61 | 1 | 0 | 1.6% |
| `list_prs` | 48 | 0 | 0 | 0% |
| `merge_base_into_branch` | 39 | 4 | 0 | 10.3% |
| `search_code` | 36 | 0 | 0 | 0% |
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 24 | 6 | 0 | 25% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 17 | 7 | 0 | 41.2% |
| `delegate_readonly` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_large` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `get_workflow_run` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,807 | 68% |
| `edit` | 1,781 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 234 | 85.4% |
| `environment` | 10 | 3.6% |
| `vector-design` | 10 | 3.6% |
| `web-search` | 9 | 3.3% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

| last seen | server | reports | sessions | problem |
| --- | --- | ---: | ---: | --- |
| 2026-12-19 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

## Never used

Over all time, because something used once a year is still used. Each of these sits in the prompt of every run and returns nothing.

Every declared server has been called at least once.

Skills never loaded:

- `agent-prompt-surface`
- `customer-doc`
- `diagram`
- `explainer-video`
- `gh-actions-surface`
- `object-design`
- `on-demand-audit`
- `project-bootstrap`
- `reference-repos`
- `screenshot`
- `secrets-in-a-check`
- `testing`
