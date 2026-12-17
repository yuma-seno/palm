# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-17.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 1,092 | 1.6% | 139 | 5,040 | 14 | 9.0 |
| Last 30 days | 1,283 | 1.5% | 133 | 5,040 | 12 | 9.3 |
| Last year | 1,283 | 1.5% | 133 | 5,040 | 12 | 9.3 |
| All time | 1,283 | 1.5% | 133 | 5,040 | 12 | 9.3 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,264 |
| `stopped` | 11 |
| `failed` | 8 |

## Last 7 days

419 sessions.

**Ran to an end without a report:** 130 of 413 sessions whose last run the core recorded as `completed` — 31.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**942,460,039 tokens** over 465 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,290 | 4,590,771 | 11,212,471 | 68,943,594 | 942,460,039 |
| messages per session | 106 | 235 | 353 | 715 | 51,041 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 147 | 35.1% |
| `engineer` | 143 | 34.1% |
| `atomaton` | 99 | 23.6% |
| `designer` | 24 | 5.7% |
| `architect` | 6 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 10,308 | 351 | 186 | 3.4% |
| `read` | 6,360 | 60 | 0 | 0.9% |
| `grep` | 1,898 | 22 | 0 | 1.2% |
| `edit` | 1,867 | 26 | 0 | 1.4% |
| `fetch` | 470 | 76 | 0 | 16.2% |
| `get_check_runs` | 398 | 8 | 0 | 2% |
| `write` | 359 | 8 | 0 | 2.2% |
| `get_pr` | 336 | 1 | 0 | 0.3% |
| `check_merge_readiness` | 335 | 0 | 0 | 0% |
| `get_issue` | 324 | 2 | 0 | 0.6% |
| `get_issue_comments` | 321 | 2 | 0 | 0.6% |
| `commit_and_push` | 309 | 19 | 0 | 6.1% |
| `list` | 299 | 3 | 0 | 1% |
| `load_skill` | 241 | 0 | 0 | 0% |
| `get_pr_diff` | 226 | 0 | 0 | 0% |
| `get_branch` | 209 | 2 | 0 | 1% |
| `create_pr` | 207 | 32 | 0 | 15.5% |
| `get_pr_reviews` | 152 | 0 | 0 | 0% |
| `glob` | 152 | 0 | 0 | 0% |
| `request_close_issue` | 146 | 0 | 0 | 0% |
| `merge_pr` | 138 | 2 | 0 | 1.4% |
| `update_pr` | 110 | 2 | 0 | 1.8% |
| `list_pr_review_comments` | 86 | 1 | 0 | 1.2% |
| `create_sub_issue` | 78 | 4 | 0 | 5.1% |
| `publish_draft` | 71 | 0 | 0 | 0% |
| `search_issues` | 57 | 0 | 0 | 0% |
| `launch_sub_agent` | 50 | 1 | 0 | 2% |
| `list_prs` | 43 | 0 | 0 | 0% |
| `merge_base_into_branch` | 36 | 4 | 0 | 11.1% |
| `search_code` | 34 | 0 | 0 | 0% |
| `delegate` | 21 | 1 | 0 | 4.8% |
| `sync_branch` | 20 | 5 | 0 | 25% |
| `create_root_issue` | 17 | 0 | 0 | 0% |
| `search_remote_code` | 17 | 7 | 0 | 41.2% |
| `delegate_readonly` | 11 | 0 | 0 | 0% |
| `attach_file` | 9 | 9 | 0 | 100% |
| `delegate_large` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 6 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `get_workflow_run` | 2 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,077 | 68.7% |
| `edit` | 1,582 | 15.3% |
| `search` | 825 | 8% |
| `open` | 549 | 5.3% |
| `verify` | 275 | 2.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 211 | 87.6% |
| `vector-design` | 9 | 3.7% |
| `environment` | 8 | 3.3% |
| `web-search` | 7 | 2.9% |
| `visual-design` | 4 | 1.7% |
| `invariant-shape` | 2 | 0.8% |

## Last 30 days

461 sessions.

**Ran to an end without a report:** 144 of 453 sessions whose last run the core recorded as `completed` — 31.8%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,065,584,497 tokens** over 520 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,290 | 4,590,771 | 11,212,471 | 68,943,594 | 1,065,584,497 |
| messages per session | 106 | 237 | 354 | 715 | 56,917 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 160 | 34.7% |
| `engineer` | 159 | 34.5% |
| `atomaton` | 110 | 23.9% |
| `designer` | 25 | 5.4% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,487 | 411 | 210 | 3.6% |
| `read` | 6,820 | 67 | 0 | 1% |
| `grep` | 2,037 | 22 | 0 | 1.1% |
| `edit` | 1,996 | 32 | 0 | 1.6% |
| `fetch` | 634 | 101 | 0 | 15.9% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 449 | 12 | 0 | 2.7% |
| `get_pr` | 382 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 367 | 0 | 0 | 0% |
| `get_issue_comments` | 366 | 2 | 0 | 0.5% |
| `list` | 344 | 4 | 0 | 1.2% |
| `commit_and_push` | 342 | 21 | 0 | 6.1% |
| `load_skill` | 274 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 243 | 2 | 0 | 0.8% |
| `create_pr` | 238 | 36 | 0 | 15.1% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 164 | 0 | 0 | 0% |
| `request_close_issue` | 161 | 0 | 0 | 0% |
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
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,806 | 68% |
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

461 sessions.

**Ran to an end without a report:** 144 of 453 sessions whose last run the core recorded as `completed` — 31.8%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,065,584,497 tokens** over 520 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,290 | 4,590,771 | 11,212,471 | 68,943,594 | 1,065,584,497 |
| messages per session | 106 | 237 | 354 | 715 | 56,917 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 160 | 34.7% |
| `engineer` | 159 | 34.5% |
| `atomaton` | 110 | 23.9% |
| `designer` | 25 | 5.4% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,487 | 411 | 210 | 3.6% |
| `read` | 6,820 | 67 | 0 | 1% |
| `grep` | 2,037 | 22 | 0 | 1.1% |
| `edit` | 1,996 | 32 | 0 | 1.6% |
| `fetch` | 634 | 101 | 0 | 15.9% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 449 | 12 | 0 | 2.7% |
| `get_pr` | 382 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 367 | 0 | 0 | 0% |
| `get_issue_comments` | 366 | 2 | 0 | 0.5% |
| `list` | 344 | 4 | 0 | 1.2% |
| `commit_and_push` | 342 | 21 | 0 | 6.1% |
| `load_skill` | 274 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 243 | 2 | 0 | 0.8% |
| `create_pr` | 238 | 36 | 0 | 15.1% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 164 | 0 | 0 | 0% |
| `request_close_issue` | 161 | 0 | 0 | 0% |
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
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,806 | 68% |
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

495 sessions.

**Ran to an end without a report:** 144 of 453 sessions whose last run the core recorded as `completed` — 31.8%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 34 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,065,584,497 tokens** over 520 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,290 | 4,590,771 | 11,212,471 | 68,943,594 | 1,065,584,497 |
| messages per session | 100 | 232 | 354 | 715 | 57,095 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 190 | 38.4% |
| `reviewer` | 162 | 32.7% |
| `atomaton` | 110 | 22.2% |
| `designer` | 26 | 5.3% |
| `architect` | 7 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,487 | 411 | 210 | 3.6% |
| `read` | 6,820 | 67 | 0 | 1% |
| `grep` | 2,037 | 22 | 0 | 1.1% |
| `edit` | 1,996 | 32 | 0 | 1.6% |
| `fetch` | 634 | 101 | 0 | 15.9% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 449 | 12 | 0 | 2.7% |
| `get_pr` | 382 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 367 | 0 | 0 | 0% |
| `get_issue_comments` | 366 | 2 | 0 | 0.5% |
| `list` | 344 | 4 | 0 | 1.2% |
| `commit_and_push` | 342 | 21 | 0 | 6.1% |
| `load_skill` | 274 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 243 | 2 | 0 | 0.8% |
| `create_pr` | 238 | 36 | 0 | 15.1% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 164 | 0 | 0 | 0% |
| `request_close_issue` | 161 | 0 | 0 | 0% |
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
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,806 | 68% |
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
| 2026-12-17 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

## Never used

Over all time, because something used once a year is still used. Each of these sits in the prompt of every run and returns nothing.

Every declared server has been called at least once.

Skills never loaded:

- `agent-prompt-surface`
- `customer-doc`
- `diagram`
- `explainer-video`
- `gh-actions-surface`
- `on-demand-audit`
- `reference-repos`
- `screenshot`
- `secrets-in-a-check`
