# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-14.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 1,190 | 1.5% | 134 | 5,040 | 13 | 9.4 |
| Last 30 days | 1,190 | 1.5% | 134 | 5,040 | 13 | 9.4 |
| Last year | 1,190 | 1.5% | 134 | 5,040 | 13 | 9.4 |
| All time | 1,190 | 1.5% | 134 | 5,040 | 13 | 9.4 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,172 |
| `stopped` | 11 |
| `failed` | 7 |

## Last 7 days

406 sessions.

**Ran to an end without a report:** 135 of 398 sessions whose last run the core recorded as `completed` — 33.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,015,549,671 tokens** over 467 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,181,986 | 4,782,420 | 11,574,110 | 68,943,594 | 1,015,549,671 |
| messages per session | 114 | 243 | 354 | 715 | 53,232 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 140 | 34.5% |
| `engineer` | 139 | 34.2% |
| `atomaton` | 99 | 24.4% |
| `designer` | 25 | 6.2% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 10,725 | 368 | 190 | 3.4% |
| `read` | 6,483 | 60 | 0 | 0.9% |
| `edit` | 1,970 | 32 | 0 | 1.6% |
| `grep` | 1,873 | 18 | 0 | 1% |
| `fetch` | 604 | 99 | 0 | 16.4% |
| `write` | 456 | 9 | 0 | 2% |
| `get_check_runs` | 430 | 12 | 0 | 2.8% |
| `get_pr` | 360 | 1 | 0 | 0.3% |
| `get_issue_comments` | 351 | 2 | 0 | 0.6% |
| `get_issue` | 347 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 338 | 0 | 0 | 0% |
| `commit_and_push` | 312 | 19 | 0 | 6.1% |
| `list` | 295 | 4 | 0 | 1.4% |
| `load_skill` | 261 | 0 | 0 | 0% |
| `get_pr_diff` | 232 | 0 | 0 | 0% |
| `get_branch` | 225 | 2 | 0 | 0.9% |
| `create_pr` | 213 | 30 | 0 | 14.1% |
| `get_pr_reviews` | 166 | 0 | 0 | 0% |
| `glob` | 147 | 0 | 0 | 0% |
| `request_close_issue` | 146 | 0 | 0 | 0% |
| `merge_pr` | 140 | 2 | 0 | 1.4% |
| `update_pr` | 118 | 2 | 0 | 1.7% |
| `list_pr_review_comments` | 98 | 1 | 0 | 1% |
| `create_sub_issue` | 86 | 4 | 0 | 4.7% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 57 | 1 | 0 | 1.8% |
| `search_issues` | 55 | 0 | 0 | 0% |
| `list_prs` | 45 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 1 | 0 | 2.9% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 25 | 1 | 0 | 4% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 14 | 5 | 0 | 35.7% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `delegate_large` | 7 | 1 | 0 | 14.3% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_readonly_large` | 4 | 2 | 0 | 50% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,303 | 68.1% |
| `edit` | 1,643 | 15.3% |
| `search` | 919 | 8.6% |
| `open` | 565 | 5.3% |
| `verify` | 295 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 223 | 85.4% |
| `vector-design` | 10 | 3.8% |
| `environment` | 9 | 3.4% |
| `web-search` | 8 | 3.1% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Last 30 days

406 sessions.

**Ran to an end without a report:** 135 of 398 sessions whose last run the core recorded as `completed` — 33.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,015,549,671 tokens** over 467 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,181,986 | 4,782,420 | 11,574,110 | 68,943,594 | 1,015,549,671 |
| messages per session | 114 | 243 | 354 | 715 | 53,232 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 140 | 34.5% |
| `engineer` | 139 | 34.2% |
| `atomaton` | 99 | 24.4% |
| `designer` | 25 | 6.2% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 10,725 | 368 | 190 | 3.4% |
| `read` | 6,483 | 60 | 0 | 0.9% |
| `edit` | 1,970 | 32 | 0 | 1.6% |
| `grep` | 1,873 | 18 | 0 | 1% |
| `fetch` | 604 | 99 | 0 | 16.4% |
| `write` | 456 | 9 | 0 | 2% |
| `get_check_runs` | 430 | 12 | 0 | 2.8% |
| `get_pr` | 360 | 1 | 0 | 0.3% |
| `get_issue_comments` | 351 | 2 | 0 | 0.6% |
| `get_issue` | 347 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 338 | 0 | 0 | 0% |
| `commit_and_push` | 312 | 19 | 0 | 6.1% |
| `list` | 295 | 4 | 0 | 1.4% |
| `load_skill` | 261 | 0 | 0 | 0% |
| `get_pr_diff` | 232 | 0 | 0 | 0% |
| `get_branch` | 225 | 2 | 0 | 0.9% |
| `create_pr` | 213 | 30 | 0 | 14.1% |
| `get_pr_reviews` | 166 | 0 | 0 | 0% |
| `glob` | 147 | 0 | 0 | 0% |
| `request_close_issue` | 146 | 0 | 0 | 0% |
| `merge_pr` | 140 | 2 | 0 | 1.4% |
| `update_pr` | 118 | 2 | 0 | 1.7% |
| `list_pr_review_comments` | 98 | 1 | 0 | 1% |
| `create_sub_issue` | 86 | 4 | 0 | 4.7% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 57 | 1 | 0 | 1.8% |
| `search_issues` | 55 | 0 | 0 | 0% |
| `list_prs` | 45 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 1 | 0 | 2.9% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 25 | 1 | 0 | 4% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 14 | 5 | 0 | 35.7% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `delegate_large` | 7 | 1 | 0 | 14.3% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_readonly_large` | 4 | 2 | 0 | 50% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,303 | 68.1% |
| `edit` | 1,643 | 15.3% |
| `search` | 919 | 8.6% |
| `open` | 565 | 5.3% |
| `verify` | 295 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 223 | 85.4% |
| `vector-design` | 10 | 3.8% |
| `environment` | 9 | 3.4% |
| `web-search` | 8 | 3.1% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Last year

406 sessions.

**Ran to an end without a report:** 135 of 398 sessions whose last run the core recorded as `completed` — 33.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,015,549,671 tokens** over 467 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,181,986 | 4,782,420 | 11,574,110 | 68,943,594 | 1,015,549,671 |
| messages per session | 114 | 243 | 354 | 715 | 53,232 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 140 | 34.5% |
| `engineer` | 139 | 34.2% |
| `atomaton` | 99 | 24.4% |
| `designer` | 25 | 6.2% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 10,725 | 368 | 190 | 3.4% |
| `read` | 6,483 | 60 | 0 | 0.9% |
| `edit` | 1,970 | 32 | 0 | 1.6% |
| `grep` | 1,873 | 18 | 0 | 1% |
| `fetch` | 604 | 99 | 0 | 16.4% |
| `write` | 456 | 9 | 0 | 2% |
| `get_check_runs` | 430 | 12 | 0 | 2.8% |
| `get_pr` | 360 | 1 | 0 | 0.3% |
| `get_issue_comments` | 351 | 2 | 0 | 0.6% |
| `get_issue` | 347 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 338 | 0 | 0 | 0% |
| `commit_and_push` | 312 | 19 | 0 | 6.1% |
| `list` | 295 | 4 | 0 | 1.4% |
| `load_skill` | 261 | 0 | 0 | 0% |
| `get_pr_diff` | 232 | 0 | 0 | 0% |
| `get_branch` | 225 | 2 | 0 | 0.9% |
| `create_pr` | 213 | 30 | 0 | 14.1% |
| `get_pr_reviews` | 166 | 0 | 0 | 0% |
| `glob` | 147 | 0 | 0 | 0% |
| `request_close_issue` | 146 | 0 | 0 | 0% |
| `merge_pr` | 140 | 2 | 0 | 1.4% |
| `update_pr` | 118 | 2 | 0 | 1.7% |
| `list_pr_review_comments` | 98 | 1 | 0 | 1% |
| `create_sub_issue` | 86 | 4 | 0 | 4.7% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 57 | 1 | 0 | 1.8% |
| `search_issues` | 55 | 0 | 0 | 0% |
| `list_prs` | 45 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 1 | 0 | 2.9% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 25 | 1 | 0 | 4% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 14 | 5 | 0 | 35.7% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `delegate_large` | 7 | 1 | 0 | 14.3% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_readonly_large` | 4 | 2 | 0 | 50% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,303 | 68.1% |
| `edit` | 1,643 | 15.3% |
| `search` | 919 | 8.6% |
| `open` | 565 | 5.3% |
| `verify` | 295 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 223 | 85.4% |
| `vector-design` | 10 | 3.8% |
| `environment` | 9 | 3.4% |
| `web-search` | 8 | 3.1% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## All time

436 sessions.

**Ran to an end without a report:** 135 of 398 sessions whose last run the core recorded as `completed` — 33.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 30 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,015,549,671 tokens** over 467 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,181,986 | 4,782,420 | 11,574,110 | 68,943,594 | 1,015,549,671 |
| messages per session | 108 | 241 | 354 | 715 | 53,398 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 166 | 38.1% |
| `reviewer` | 142 | 32.6% |
| `atomaton` | 99 | 22.7% |
| `designer` | 26 | 6% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 10,725 | 368 | 190 | 3.4% |
| `read` | 6,483 | 60 | 0 | 0.9% |
| `edit` | 1,970 | 32 | 0 | 1.6% |
| `grep` | 1,873 | 18 | 0 | 1% |
| `fetch` | 604 | 99 | 0 | 16.4% |
| `write` | 456 | 9 | 0 | 2% |
| `get_check_runs` | 430 | 12 | 0 | 2.8% |
| `get_pr` | 360 | 1 | 0 | 0.3% |
| `get_issue_comments` | 351 | 2 | 0 | 0.6% |
| `get_issue` | 347 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 338 | 0 | 0 | 0% |
| `commit_and_push` | 312 | 19 | 0 | 6.1% |
| `list` | 295 | 4 | 0 | 1.4% |
| `load_skill` | 261 | 0 | 0 | 0% |
| `get_pr_diff` | 232 | 0 | 0 | 0% |
| `get_branch` | 225 | 2 | 0 | 0.9% |
| `create_pr` | 213 | 30 | 0 | 14.1% |
| `get_pr_reviews` | 166 | 0 | 0 | 0% |
| `glob` | 147 | 0 | 0 | 0% |
| `request_close_issue` | 146 | 0 | 0 | 0% |
| `merge_pr` | 140 | 2 | 0 | 1.4% |
| `update_pr` | 118 | 2 | 0 | 1.7% |
| `list_pr_review_comments` | 98 | 1 | 0 | 1% |
| `create_sub_issue` | 86 | 4 | 0 | 4.7% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 57 | 1 | 0 | 1.8% |
| `search_issues` | 55 | 0 | 0 | 0% |
| `list_prs` | 45 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 1 | 0 | 2.9% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 25 | 1 | 0 | 4% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 14 | 5 | 0 | 35.7% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `delegate_large` | 7 | 1 | 0 | 14.3% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_readonly_large` | 4 | 2 | 0 | 50% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,303 | 68.1% |
| `edit` | 1,643 | 15.3% |
| `search` | 919 | 8.6% |
| `open` | 565 | 5.3% |
| `verify` | 295 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 223 | 85.4% |
| `vector-design` | 10 | 3.8% |
| `environment` | 9 | 3.4% |
| `web-search` | 8 | 3.1% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

| last seen | server | reports | sessions | problem |
| --- | --- | ---: | ---: | --- |
| 2026-12-13 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

## Never used

Over all time, because something used once a year is still used. Each of these sits in the prompt of every run and returns nothing.

Every declared server has been called at least once.

Skills never loaded:

- `agent-prompt-surface`
- `customer-doc`
- `gh-actions-surface`
- `on-demand-audit`
- `reference-repos`
- `secrets-in-a-check`
