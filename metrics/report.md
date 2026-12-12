# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-12.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 897 | 1.4% | 134 | 5,040 | 12 | 9.4 |
| Last 30 days | 897 | 1.4% | 134 | 5,040 | 12 | 9.4 |
| Last year | 897 | 1.4% | 134 | 5,040 | 12 | 9.4 |
| All time | 897 | 1.4% | 134 | 5,040 | 12 | 9.4 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 884 |
| `stopped` | 7 |
| `failed` | 6 |

## Last 7 days

310 sessions.

**Ran to an end without a report:** 101 of 305 sessions whose last run the core recorded as `completed` — 33.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**777,769,171 tokens** over 345 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.3% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,181,986 | 4,988,728 | 12,535,401 | 68,943,594 | 777,769,171 |
| messages per session | 109 | 241 | 419 | 715 | 39,903 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 110 | 35.5% |
| `engineer` | 102 | 32.9% |
| `atomaton` | 76 | 24.5% |
| `designer` | 19 | 6.1% |
| `architect` | 3 | 1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 7,634 | 288 | 160 | 3.8% |
| `read` | 4,936 | 46 | 0 | 0.9% |
| `edit` | 1,544 | 25 | 0 | 1.6% |
| `grep` | 1,390 | 13 | 0 | 0.9% |
| `fetch` | 520 | 92 | 0 | 17.7% |
| `write` | 415 | 8 | 0 | 1.9% |
| `get_check_runs` | 310 | 11 | 0 | 3.5% |
| `get_issue` | 303 | 2 | 0 | 0.7% |
| `get_pr` | 284 | 1 | 0 | 0.4% |
| `get_issue_comments` | 280 | 2 | 0 | 0.7% |
| `list` | 243 | 4 | 0 | 1.6% |
| `check_merge_readiness` | 233 | 0 | 0 | 0% |
| `commit_and_push` | 224 | 18 | 0 | 8% |
| `load_skill` | 213 | 0 | 0 | 0% |
| `get_branch` | 187 | 1 | 0 | 0.5% |
| `get_pr_diff` | 174 | 0 | 0 | 0% |
| `create_pr` | 165 | 24 | 0 | 14.5% |
| `get_pr_reviews` | 134 | 0 | 0 | 0% |
| `glob` | 120 | 0 | 0 | 0% |
| `merge_pr` | 109 | 2 | 0 | 1.8% |
| `request_close_issue` | 109 | 0 | 0 | 0% |
| `list_pr_review_comments` | 80 | 1 | 0 | 1.3% |
| `create_sub_issue` | 79 | 4 | 0 | 5.1% |
| `update_pr` | 75 | 1 | 0 | 1.3% |
| `publish_draft` | 59 | 0 | 0 | 0% |
| `launch_sub_agent` | 51 | 1 | 0 | 2% |
| `search_issues` | 47 | 0 | 0 | 0% |
| `list_prs` | 37 | 0 | 0 | 0% |
| `merge_base_into_branch` | 23 | 1 | 0 | 4.3% |
| `delegate` | 19 | 1 | 0 | 5.3% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_code` | 18 | 0 | 0 | 0% |
| `create_root_issue` | 15 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 11 | 3 | 0 | 27.3% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 5,144 | 67.4% |
| `edit` | 1,162 | 15.2% |
| `search` | 744 | 9.7% |
| `open` | 369 | 4.8% |
| `verify` | 215 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 178 | 83.6% |
| `environment` | 9 | 4.2% |
| `vector-design` | 8 | 3.8% |
| `web-search` | 8 | 3.8% |
| `visual-design` | 5 | 2.3% |
| `pipeline-setup` | 3 | 1.4% |
| `invariant-shape` | 2 | 0.9% |

## Last 30 days

310 sessions.

**Ran to an end without a report:** 101 of 305 sessions whose last run the core recorded as `completed` — 33.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**777,769,171 tokens** over 345 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.3% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,181,986 | 4,988,728 | 12,535,401 | 68,943,594 | 777,769,171 |
| messages per session | 109 | 241 | 419 | 715 | 39,903 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 110 | 35.5% |
| `engineer` | 102 | 32.9% |
| `atomaton` | 76 | 24.5% |
| `designer` | 19 | 6.1% |
| `architect` | 3 | 1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 7,634 | 288 | 160 | 3.8% |
| `read` | 4,936 | 46 | 0 | 0.9% |
| `edit` | 1,544 | 25 | 0 | 1.6% |
| `grep` | 1,390 | 13 | 0 | 0.9% |
| `fetch` | 520 | 92 | 0 | 17.7% |
| `write` | 415 | 8 | 0 | 1.9% |
| `get_check_runs` | 310 | 11 | 0 | 3.5% |
| `get_issue` | 303 | 2 | 0 | 0.7% |
| `get_pr` | 284 | 1 | 0 | 0.4% |
| `get_issue_comments` | 280 | 2 | 0 | 0.7% |
| `list` | 243 | 4 | 0 | 1.6% |
| `check_merge_readiness` | 233 | 0 | 0 | 0% |
| `commit_and_push` | 224 | 18 | 0 | 8% |
| `load_skill` | 213 | 0 | 0 | 0% |
| `get_branch` | 187 | 1 | 0 | 0.5% |
| `get_pr_diff` | 174 | 0 | 0 | 0% |
| `create_pr` | 165 | 24 | 0 | 14.5% |
| `get_pr_reviews` | 134 | 0 | 0 | 0% |
| `glob` | 120 | 0 | 0 | 0% |
| `merge_pr` | 109 | 2 | 0 | 1.8% |
| `request_close_issue` | 109 | 0 | 0 | 0% |
| `list_pr_review_comments` | 80 | 1 | 0 | 1.3% |
| `create_sub_issue` | 79 | 4 | 0 | 5.1% |
| `update_pr` | 75 | 1 | 0 | 1.3% |
| `publish_draft` | 59 | 0 | 0 | 0% |
| `launch_sub_agent` | 51 | 1 | 0 | 2% |
| `search_issues` | 47 | 0 | 0 | 0% |
| `list_prs` | 37 | 0 | 0 | 0% |
| `merge_base_into_branch` | 23 | 1 | 0 | 4.3% |
| `delegate` | 19 | 1 | 0 | 5.3% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_code` | 18 | 0 | 0 | 0% |
| `create_root_issue` | 15 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 11 | 3 | 0 | 27.3% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 5,144 | 67.4% |
| `edit` | 1,162 | 15.2% |
| `search` | 744 | 9.7% |
| `open` | 369 | 4.8% |
| `verify` | 215 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 178 | 83.6% |
| `environment` | 9 | 4.2% |
| `vector-design` | 8 | 3.8% |
| `web-search` | 8 | 3.8% |
| `visual-design` | 5 | 2.3% |
| `pipeline-setup` | 3 | 1.4% |
| `invariant-shape` | 2 | 0.9% |

## Last year

310 sessions.

**Ran to an end without a report:** 101 of 305 sessions whose last run the core recorded as `completed` — 33.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**777,769,171 tokens** over 345 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.3% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,181,986 | 4,988,728 | 12,535,401 | 68,943,594 | 777,769,171 |
| messages per session | 109 | 241 | 419 | 715 | 39,903 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 110 | 35.5% |
| `engineer` | 102 | 32.9% |
| `atomaton` | 76 | 24.5% |
| `designer` | 19 | 6.1% |
| `architect` | 3 | 1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 7,634 | 288 | 160 | 3.8% |
| `read` | 4,936 | 46 | 0 | 0.9% |
| `edit` | 1,544 | 25 | 0 | 1.6% |
| `grep` | 1,390 | 13 | 0 | 0.9% |
| `fetch` | 520 | 92 | 0 | 17.7% |
| `write` | 415 | 8 | 0 | 1.9% |
| `get_check_runs` | 310 | 11 | 0 | 3.5% |
| `get_issue` | 303 | 2 | 0 | 0.7% |
| `get_pr` | 284 | 1 | 0 | 0.4% |
| `get_issue_comments` | 280 | 2 | 0 | 0.7% |
| `list` | 243 | 4 | 0 | 1.6% |
| `check_merge_readiness` | 233 | 0 | 0 | 0% |
| `commit_and_push` | 224 | 18 | 0 | 8% |
| `load_skill` | 213 | 0 | 0 | 0% |
| `get_branch` | 187 | 1 | 0 | 0.5% |
| `get_pr_diff` | 174 | 0 | 0 | 0% |
| `create_pr` | 165 | 24 | 0 | 14.5% |
| `get_pr_reviews` | 134 | 0 | 0 | 0% |
| `glob` | 120 | 0 | 0 | 0% |
| `merge_pr` | 109 | 2 | 0 | 1.8% |
| `request_close_issue` | 109 | 0 | 0 | 0% |
| `list_pr_review_comments` | 80 | 1 | 0 | 1.3% |
| `create_sub_issue` | 79 | 4 | 0 | 5.1% |
| `update_pr` | 75 | 1 | 0 | 1.3% |
| `publish_draft` | 59 | 0 | 0 | 0% |
| `launch_sub_agent` | 51 | 1 | 0 | 2% |
| `search_issues` | 47 | 0 | 0 | 0% |
| `list_prs` | 37 | 0 | 0 | 0% |
| `merge_base_into_branch` | 23 | 1 | 0 | 4.3% |
| `delegate` | 19 | 1 | 0 | 5.3% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_code` | 18 | 0 | 0 | 0% |
| `create_root_issue` | 15 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 11 | 3 | 0 | 27.3% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 5,144 | 67.4% |
| `edit` | 1,162 | 15.2% |
| `search` | 744 | 9.7% |
| `open` | 369 | 4.8% |
| `verify` | 215 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 178 | 83.6% |
| `environment` | 9 | 4.2% |
| `vector-design` | 8 | 3.8% |
| `web-search` | 8 | 3.8% |
| `visual-design` | 5 | 2.3% |
| `pipeline-setup` | 3 | 1.4% |
| `invariant-shape` | 2 | 0.9% |

## All time

328 sessions.

**Ran to an end without a report:** 101 of 305 sessions whose last run the core recorded as `completed` — 33.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 18 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**777,769,171 tokens** over 345 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.3% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,181,986 | 4,988,728 | 12,535,401 | 68,943,594 | 777,769,171 |
| messages per session | 102 | 241 | 419 | 715 | 40,013 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 117 | 35.7% |
| `reviewer` | 112 | 34.1% |
| `atomaton` | 76 | 23.2% |
| `designer` | 20 | 6.1% |
| `architect` | 3 | 0.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 7,634 | 288 | 160 | 3.8% |
| `read` | 4,936 | 46 | 0 | 0.9% |
| `edit` | 1,544 | 25 | 0 | 1.6% |
| `grep` | 1,390 | 13 | 0 | 0.9% |
| `fetch` | 520 | 92 | 0 | 17.7% |
| `write` | 415 | 8 | 0 | 1.9% |
| `get_check_runs` | 310 | 11 | 0 | 3.5% |
| `get_issue` | 303 | 2 | 0 | 0.7% |
| `get_pr` | 284 | 1 | 0 | 0.4% |
| `get_issue_comments` | 280 | 2 | 0 | 0.7% |
| `list` | 243 | 4 | 0 | 1.6% |
| `check_merge_readiness` | 233 | 0 | 0 | 0% |
| `commit_and_push` | 224 | 18 | 0 | 8% |
| `load_skill` | 213 | 0 | 0 | 0% |
| `get_branch` | 187 | 1 | 0 | 0.5% |
| `get_pr_diff` | 174 | 0 | 0 | 0% |
| `create_pr` | 165 | 24 | 0 | 14.5% |
| `get_pr_reviews` | 134 | 0 | 0 | 0% |
| `glob` | 120 | 0 | 0 | 0% |
| `merge_pr` | 109 | 2 | 0 | 1.8% |
| `request_close_issue` | 109 | 0 | 0 | 0% |
| `list_pr_review_comments` | 80 | 1 | 0 | 1.3% |
| `create_sub_issue` | 79 | 4 | 0 | 5.1% |
| `update_pr` | 75 | 1 | 0 | 1.3% |
| `publish_draft` | 59 | 0 | 0 | 0% |
| `launch_sub_agent` | 51 | 1 | 0 | 2% |
| `search_issues` | 47 | 0 | 0 | 0% |
| `list_prs` | 37 | 0 | 0 | 0% |
| `merge_base_into_branch` | 23 | 1 | 0 | 4.3% |
| `delegate` | 19 | 1 | 0 | 5.3% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_code` | 18 | 0 | 0 | 0% |
| `create_root_issue` | 15 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 11 | 3 | 0 | 27.3% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 5,144 | 67.4% |
| `edit` | 1,162 | 15.2% |
| `search` | 744 | 9.7% |
| `open` | 369 | 4.8% |
| `verify` | 215 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 178 | 83.6% |
| `environment` | 9 | 4.2% |
| `vector-design` | 8 | 3.8% |
| `web-search` | 8 | 3.8% |
| `visual-design` | 5 | 2.3% |
| `pipeline-setup` | 3 | 1.4% |
| `invariant-shape` | 2 | 0.9% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

| last seen | server | reports | sessions | problem |
| --- | --- | ---: | ---: | --- |
| 2026-12-12 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

## Never used

Over all time, because something used once a year is still used. Each of these sits in the prompt of every run and returns nothing.

Every declared server has been called at least once.

Skills never loaded:

- `agent-prompt-surface`
- `customer-doc`
- `gh-actions-surface`
- `on-demand-audit`
- `secrets-in-a-check`
