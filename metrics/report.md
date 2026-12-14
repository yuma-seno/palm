# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-14.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 1,222 | 1.6% | 134 | 5,040 | 13 | 9.4 |
| Last 30 days | 1,222 | 1.6% | 134 | 5,040 | 13 | 9.4 |
| Last year | 1,222 | 1.6% | 134 | 5,040 | 13 | 9.4 |
| All time | 1,222 | 1.6% | 134 | 5,040 | 13 | 9.4 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,203 |
| `stopped` | 11 |
| `failed` | 8 |

## Last 7 days

422 sessions.

**Ran to an end without a report:** 139 of 414 sessions whose last run the core recorded as `completed` — 33.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,046,693,521 tokens** over 484 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,182,179 | 4,782,420 | 11,574,110 | 68,943,594 | 1,046,693,521 |
| messages per session | 113 | 241 | 354 | 715 | 55,111 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 146 | 34.6% |
| `engineer` | 145 | 34.4% |
| `atomaton` | 103 | 24.4% |
| `designer` | 25 | 5.9% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,162 | 392 | 201 | 3.5% |
| `read` | 6,672 | 64 | 0 | 1% |
| `edit` | 1,984 | 32 | 0 | 1.6% |
| `grep` | 1,962 | 20 | 0 | 1% |
| `fetch` | 629 | 100 | 0 | 15.9% |
| `write` | 484 | 9 | 0 | 1.9% |
| `get_check_runs` | 445 | 12 | 0 | 2.7% |
| `get_pr` | 374 | 1 | 0 | 0.3% |
| `get_issue` | 365 | 2 | 0 | 0.5% |
| `get_issue_comments` | 362 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 350 | 0 | 0 | 0% |
| `commit_and_push` | 325 | 21 | 0 | 6.5% |
| `list` | 311 | 4 | 0 | 1.3% |
| `load_skill` | 269 | 0 | 0 | 0% |
| `get_pr_diff` | 243 | 0 | 0 | 0% |
| `get_branch` | 237 | 2 | 0 | 0.8% |
| `create_pr` | 221 | 31 | 0 | 14% |
| `get_pr_reviews` | 172 | 0 | 0 | 0% |
| `glob` | 155 | 0 | 0 | 0% |
| `request_close_issue` | 151 | 0 | 0 | 0% |
| `merge_pr` | 145 | 2 | 0 | 1.4% |
| `update_pr` | 121 | 2 | 0 | 1.7% |
| `list_pr_review_comments` | 100 | 1 | 0 | 1% |
| `create_sub_issue` | 89 | 4 | 0 | 4.5% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 59 | 1 | 0 | 1.7% |
| `search_issues` | 58 | 0 | 0 | 0% |
| `list_prs` | 47 | 0 | 0 | 0% |
| `merge_base_into_branch` | 36 | 1 | 0 | 2.8% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 22 | 6 | 0 | 27.3% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 15 | 5 | 0 | 33.3% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_readonly` | 10 | 0 | 0 | 0% |
| `delegate_large` | 8 | 1 | 0 | 12.5% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,578 | 67.9% |
| `edit` | 1,725 | 15.5% |
| `search` | 961 | 8.6% |
| `open` | 582 | 5.2% |
| `verify` | 316 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 229 | 85.1% |
| `environment` | 10 | 3.7% |
| `vector-design` | 10 | 3.7% |
| `web-search` | 9 | 3.3% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Last 30 days

422 sessions.

**Ran to an end without a report:** 139 of 414 sessions whose last run the core recorded as `completed` — 33.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,046,693,521 tokens** over 484 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,182,179 | 4,782,420 | 11,574,110 | 68,943,594 | 1,046,693,521 |
| messages per session | 113 | 241 | 354 | 715 | 55,111 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 146 | 34.6% |
| `engineer` | 145 | 34.4% |
| `atomaton` | 103 | 24.4% |
| `designer` | 25 | 5.9% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,162 | 392 | 201 | 3.5% |
| `read` | 6,672 | 64 | 0 | 1% |
| `edit` | 1,984 | 32 | 0 | 1.6% |
| `grep` | 1,962 | 20 | 0 | 1% |
| `fetch` | 629 | 100 | 0 | 15.9% |
| `write` | 484 | 9 | 0 | 1.9% |
| `get_check_runs` | 445 | 12 | 0 | 2.7% |
| `get_pr` | 374 | 1 | 0 | 0.3% |
| `get_issue` | 365 | 2 | 0 | 0.5% |
| `get_issue_comments` | 362 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 350 | 0 | 0 | 0% |
| `commit_and_push` | 325 | 21 | 0 | 6.5% |
| `list` | 311 | 4 | 0 | 1.3% |
| `load_skill` | 269 | 0 | 0 | 0% |
| `get_pr_diff` | 243 | 0 | 0 | 0% |
| `get_branch` | 237 | 2 | 0 | 0.8% |
| `create_pr` | 221 | 31 | 0 | 14% |
| `get_pr_reviews` | 172 | 0 | 0 | 0% |
| `glob` | 155 | 0 | 0 | 0% |
| `request_close_issue` | 151 | 0 | 0 | 0% |
| `merge_pr` | 145 | 2 | 0 | 1.4% |
| `update_pr` | 121 | 2 | 0 | 1.7% |
| `list_pr_review_comments` | 100 | 1 | 0 | 1% |
| `create_sub_issue` | 89 | 4 | 0 | 4.5% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 59 | 1 | 0 | 1.7% |
| `search_issues` | 58 | 0 | 0 | 0% |
| `list_prs` | 47 | 0 | 0 | 0% |
| `merge_base_into_branch` | 36 | 1 | 0 | 2.8% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 22 | 6 | 0 | 27.3% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 15 | 5 | 0 | 33.3% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_readonly` | 10 | 0 | 0 | 0% |
| `delegate_large` | 8 | 1 | 0 | 12.5% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,578 | 67.9% |
| `edit` | 1,725 | 15.5% |
| `search` | 961 | 8.6% |
| `open` | 582 | 5.2% |
| `verify` | 316 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 229 | 85.1% |
| `environment` | 10 | 3.7% |
| `vector-design` | 10 | 3.7% |
| `web-search` | 9 | 3.3% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Last year

422 sessions.

**Ran to an end without a report:** 139 of 414 sessions whose last run the core recorded as `completed` — 33.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,046,693,521 tokens** over 484 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,182,179 | 4,782,420 | 11,574,110 | 68,943,594 | 1,046,693,521 |
| messages per session | 113 | 241 | 354 | 715 | 55,111 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 146 | 34.6% |
| `engineer` | 145 | 34.4% |
| `atomaton` | 103 | 24.4% |
| `designer` | 25 | 5.9% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,162 | 392 | 201 | 3.5% |
| `read` | 6,672 | 64 | 0 | 1% |
| `edit` | 1,984 | 32 | 0 | 1.6% |
| `grep` | 1,962 | 20 | 0 | 1% |
| `fetch` | 629 | 100 | 0 | 15.9% |
| `write` | 484 | 9 | 0 | 1.9% |
| `get_check_runs` | 445 | 12 | 0 | 2.7% |
| `get_pr` | 374 | 1 | 0 | 0.3% |
| `get_issue` | 365 | 2 | 0 | 0.5% |
| `get_issue_comments` | 362 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 350 | 0 | 0 | 0% |
| `commit_and_push` | 325 | 21 | 0 | 6.5% |
| `list` | 311 | 4 | 0 | 1.3% |
| `load_skill` | 269 | 0 | 0 | 0% |
| `get_pr_diff` | 243 | 0 | 0 | 0% |
| `get_branch` | 237 | 2 | 0 | 0.8% |
| `create_pr` | 221 | 31 | 0 | 14% |
| `get_pr_reviews` | 172 | 0 | 0 | 0% |
| `glob` | 155 | 0 | 0 | 0% |
| `request_close_issue` | 151 | 0 | 0 | 0% |
| `merge_pr` | 145 | 2 | 0 | 1.4% |
| `update_pr` | 121 | 2 | 0 | 1.7% |
| `list_pr_review_comments` | 100 | 1 | 0 | 1% |
| `create_sub_issue` | 89 | 4 | 0 | 4.5% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 59 | 1 | 0 | 1.7% |
| `search_issues` | 58 | 0 | 0 | 0% |
| `list_prs` | 47 | 0 | 0 | 0% |
| `merge_base_into_branch` | 36 | 1 | 0 | 2.8% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 22 | 6 | 0 | 27.3% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 15 | 5 | 0 | 33.3% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_readonly` | 10 | 0 | 0 | 0% |
| `delegate_large` | 8 | 1 | 0 | 12.5% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,578 | 67.9% |
| `edit` | 1,725 | 15.5% |
| `search` | 961 | 8.6% |
| `open` | 582 | 5.2% |
| `verify` | 316 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 229 | 85.1% |
| `environment` | 10 | 3.7% |
| `vector-design` | 10 | 3.7% |
| `web-search` | 9 | 3.3% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## All time

454 sessions.

**Ran to an end without a report:** 139 of 414 sessions whose last run the core recorded as `completed` — 33.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 32 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,046,693,521 tokens** over 484 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,182,179 | 4,782,420 | 11,574,110 | 68,943,594 | 1,046,693,521 |
| messages per session | 107 | 240 | 354 | 715 | 55,283 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 174 | 38.3% |
| `reviewer` | 148 | 32.6% |
| `atomaton` | 103 | 22.7% |
| `designer` | 26 | 5.7% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,162 | 392 | 201 | 3.5% |
| `read` | 6,672 | 64 | 0 | 1% |
| `edit` | 1,984 | 32 | 0 | 1.6% |
| `grep` | 1,962 | 20 | 0 | 1% |
| `fetch` | 629 | 100 | 0 | 15.9% |
| `write` | 484 | 9 | 0 | 1.9% |
| `get_check_runs` | 445 | 12 | 0 | 2.7% |
| `get_pr` | 374 | 1 | 0 | 0.3% |
| `get_issue` | 365 | 2 | 0 | 0.5% |
| `get_issue_comments` | 362 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 350 | 0 | 0 | 0% |
| `commit_and_push` | 325 | 21 | 0 | 6.5% |
| `list` | 311 | 4 | 0 | 1.3% |
| `load_skill` | 269 | 0 | 0 | 0% |
| `get_pr_diff` | 243 | 0 | 0 | 0% |
| `get_branch` | 237 | 2 | 0 | 0.8% |
| `create_pr` | 221 | 31 | 0 | 14% |
| `get_pr_reviews` | 172 | 0 | 0 | 0% |
| `glob` | 155 | 0 | 0 | 0% |
| `request_close_issue` | 151 | 0 | 0 | 0% |
| `merge_pr` | 145 | 2 | 0 | 1.4% |
| `update_pr` | 121 | 2 | 0 | 1.7% |
| `list_pr_review_comments` | 100 | 1 | 0 | 1% |
| `create_sub_issue` | 89 | 4 | 0 | 4.5% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 59 | 1 | 0 | 1.7% |
| `search_issues` | 58 | 0 | 0 | 0% |
| `list_prs` | 47 | 0 | 0 | 0% |
| `merge_base_into_branch` | 36 | 1 | 0 | 2.8% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 22 | 6 | 0 | 27.3% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 15 | 5 | 0 | 33.3% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_readonly` | 10 | 0 | 0 | 0% |
| `delegate_large` | 8 | 1 | 0 | 12.5% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,578 | 67.9% |
| `edit` | 1,725 | 15.5% |
| `search` | 961 | 8.6% |
| `open` | 582 | 5.2% |
| `verify` | 316 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 229 | 85.1% |
| `environment` | 10 | 3.7% |
| `vector-design` | 10 | 3.7% |
| `web-search` | 9 | 3.3% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

| last seen | server | reports | sessions | problem |
| --- | --- | ---: | ---: | --- |
| 2026-12-14 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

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
