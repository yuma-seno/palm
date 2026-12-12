# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-12.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 771 | 1.4% | 134 | 5,040 | 12 | 9.8 |
| Last 30 days | 771 | 1.4% | 134 | 5,040 | 12 | 9.8 |
| Last year | 771 | 1.4% | 134 | 5,040 | 12 | 9.8 |
| All time | 771 | 1.4% | 134 | 5,040 | 12 | 9.8 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 760 |
| `stopped` | 7 |
| `failed` | 4 |

## Last 7 days

252 sessions.

**Ran to an end without a report:** 82 of 247 sessions whose last run the core recorded as `completed` — 33.2%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**647,959,464 tokens** over 282 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,182,179 | 4,911,563 | 14,247,195 | 68,943,594 | 647,959,464 |
| messages per session | 111 | 241 | 449 | 715 | 32,529 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 90 | 35.7% |
| `engineer` | 82 | 32.5% |
| `atomaton` | 60 | 23.8% |
| `designer` | 17 | 6.7% |
| `architect` | 3 | 1.2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 6,072 | 246 | 141 | 4.1% |
| `read` | 3,957 | 41 | 0 | 1% |
| `edit` | 1,244 | 22 | 0 | 1.8% |
| `grep` | 1,040 | 8 | 0 | 0.8% |
| `fetch` | 509 | 91 | 0 | 17.9% |
| `write` | 376 | 7 | 0 | 1.9% |
| `get_check_runs` | 266 | 11 | 0 | 4.1% |
| `get_issue` | 251 | 2 | 0 | 0.8% |
| `get_pr` | 240 | 1 | 0 | 0.4% |
| `get_issue_comments` | 239 | 2 | 0 | 0.8% |
| `list` | 222 | 4 | 0 | 1.8% |
| `check_merge_readiness` | 196 | 0 | 0 | 0% |
| `commit_and_push` | 188 | 18 | 0 | 9.6% |
| `load_skill` | 179 | 0 | 0 | 0% |
| `get_branch` | 164 | 0 | 0 | 0% |
| `get_pr_diff` | 140 | 0 | 0 | 0% |
| `create_pr` | 139 | 23 | 0 | 16.5% |
| `get_pr_reviews` | 114 | 0 | 0 | 0% |
| `glob` | 104 | 0 | 0 | 0% |
| `merge_pr` | 91 | 2 | 0 | 2.2% |
| `request_close_issue` | 90 | 0 | 0 | 0% |
| `create_sub_issue` | 77 | 4 | 0 | 5.2% |
| `list_pr_review_comments` | 72 | 1 | 0 | 1.4% |
| `update_pr` | 61 | 1 | 0 | 1.6% |
| `publish_draft` | 54 | 0 | 0 | 0% |
| `launch_sub_agent` | 47 | 0 | 0 | 0% |
| `search_issues` | 36 | 0 | 0 | 0% |
| `list_prs` | 31 | 0 | 0 | 0% |
| `merge_base_into_branch` | 17 | 0 | 0 | 0% |
| `sync_branch` | 17 | 4 | 0 | 23.5% |
| `delegate` | 15 | 0 | 0 | 0% |
| `create_root_issue` | 14 | 0 | 0 | 0% |
| `search_code` | 14 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 10 | 2 | 0 | 20% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 4,124 | 67.9% |
| `edit` | 954 | 15.7% |
| `search` | 555 | 9.1% |
| `open` | 272 | 4.5% |
| `verify` | 167 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 147 | 82.1% |
| `environment` | 8 | 4.5% |
| `web-search` | 8 | 4.5% |
| `vector-design` | 7 | 3.9% |
| `visual-design` | 5 | 2.8% |
| `pipeline-setup` | 3 | 1.7% |
| `invariant-shape` | 1 | 0.6% |

## Last 30 days

252 sessions.

**Ran to an end without a report:** 82 of 247 sessions whose last run the core recorded as `completed` — 33.2%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**647,959,464 tokens** over 282 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,182,179 | 4,911,563 | 14,247,195 | 68,943,594 | 647,959,464 |
| messages per session | 111 | 241 | 449 | 715 | 32,529 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 90 | 35.7% |
| `engineer` | 82 | 32.5% |
| `atomaton` | 60 | 23.8% |
| `designer` | 17 | 6.7% |
| `architect` | 3 | 1.2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 6,072 | 246 | 141 | 4.1% |
| `read` | 3,957 | 41 | 0 | 1% |
| `edit` | 1,244 | 22 | 0 | 1.8% |
| `grep` | 1,040 | 8 | 0 | 0.8% |
| `fetch` | 509 | 91 | 0 | 17.9% |
| `write` | 376 | 7 | 0 | 1.9% |
| `get_check_runs` | 266 | 11 | 0 | 4.1% |
| `get_issue` | 251 | 2 | 0 | 0.8% |
| `get_pr` | 240 | 1 | 0 | 0.4% |
| `get_issue_comments` | 239 | 2 | 0 | 0.8% |
| `list` | 222 | 4 | 0 | 1.8% |
| `check_merge_readiness` | 196 | 0 | 0 | 0% |
| `commit_and_push` | 188 | 18 | 0 | 9.6% |
| `load_skill` | 179 | 0 | 0 | 0% |
| `get_branch` | 164 | 0 | 0 | 0% |
| `get_pr_diff` | 140 | 0 | 0 | 0% |
| `create_pr` | 139 | 23 | 0 | 16.5% |
| `get_pr_reviews` | 114 | 0 | 0 | 0% |
| `glob` | 104 | 0 | 0 | 0% |
| `merge_pr` | 91 | 2 | 0 | 2.2% |
| `request_close_issue` | 90 | 0 | 0 | 0% |
| `create_sub_issue` | 77 | 4 | 0 | 5.2% |
| `list_pr_review_comments` | 72 | 1 | 0 | 1.4% |
| `update_pr` | 61 | 1 | 0 | 1.6% |
| `publish_draft` | 54 | 0 | 0 | 0% |
| `launch_sub_agent` | 47 | 0 | 0 | 0% |
| `search_issues` | 36 | 0 | 0 | 0% |
| `list_prs` | 31 | 0 | 0 | 0% |
| `merge_base_into_branch` | 17 | 0 | 0 | 0% |
| `sync_branch` | 17 | 4 | 0 | 23.5% |
| `delegate` | 15 | 0 | 0 | 0% |
| `create_root_issue` | 14 | 0 | 0 | 0% |
| `search_code` | 14 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 10 | 2 | 0 | 20% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 4,124 | 67.9% |
| `edit` | 954 | 15.7% |
| `search` | 555 | 9.1% |
| `open` | 272 | 4.5% |
| `verify` | 167 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 147 | 82.1% |
| `environment` | 8 | 4.5% |
| `web-search` | 8 | 4.5% |
| `vector-design` | 7 | 3.9% |
| `visual-design` | 5 | 2.8% |
| `pipeline-setup` | 3 | 1.7% |
| `invariant-shape` | 1 | 0.6% |

## Last year

252 sessions.

**Ran to an end without a report:** 82 of 247 sessions whose last run the core recorded as `completed` — 33.2%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**647,959,464 tokens** over 282 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,182,179 | 4,911,563 | 14,247,195 | 68,943,594 | 647,959,464 |
| messages per session | 111 | 241 | 449 | 715 | 32,529 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 90 | 35.7% |
| `engineer` | 82 | 32.5% |
| `atomaton` | 60 | 23.8% |
| `designer` | 17 | 6.7% |
| `architect` | 3 | 1.2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 6,072 | 246 | 141 | 4.1% |
| `read` | 3,957 | 41 | 0 | 1% |
| `edit` | 1,244 | 22 | 0 | 1.8% |
| `grep` | 1,040 | 8 | 0 | 0.8% |
| `fetch` | 509 | 91 | 0 | 17.9% |
| `write` | 376 | 7 | 0 | 1.9% |
| `get_check_runs` | 266 | 11 | 0 | 4.1% |
| `get_issue` | 251 | 2 | 0 | 0.8% |
| `get_pr` | 240 | 1 | 0 | 0.4% |
| `get_issue_comments` | 239 | 2 | 0 | 0.8% |
| `list` | 222 | 4 | 0 | 1.8% |
| `check_merge_readiness` | 196 | 0 | 0 | 0% |
| `commit_and_push` | 188 | 18 | 0 | 9.6% |
| `load_skill` | 179 | 0 | 0 | 0% |
| `get_branch` | 164 | 0 | 0 | 0% |
| `get_pr_diff` | 140 | 0 | 0 | 0% |
| `create_pr` | 139 | 23 | 0 | 16.5% |
| `get_pr_reviews` | 114 | 0 | 0 | 0% |
| `glob` | 104 | 0 | 0 | 0% |
| `merge_pr` | 91 | 2 | 0 | 2.2% |
| `request_close_issue` | 90 | 0 | 0 | 0% |
| `create_sub_issue` | 77 | 4 | 0 | 5.2% |
| `list_pr_review_comments` | 72 | 1 | 0 | 1.4% |
| `update_pr` | 61 | 1 | 0 | 1.6% |
| `publish_draft` | 54 | 0 | 0 | 0% |
| `launch_sub_agent` | 47 | 0 | 0 | 0% |
| `search_issues` | 36 | 0 | 0 | 0% |
| `list_prs` | 31 | 0 | 0 | 0% |
| `merge_base_into_branch` | 17 | 0 | 0 | 0% |
| `sync_branch` | 17 | 4 | 0 | 23.5% |
| `delegate` | 15 | 0 | 0 | 0% |
| `create_root_issue` | 14 | 0 | 0 | 0% |
| `search_code` | 14 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 10 | 2 | 0 | 20% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 4,124 | 67.9% |
| `edit` | 954 | 15.7% |
| `search` | 555 | 9.1% |
| `open` | 272 | 4.5% |
| `verify` | 167 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 147 | 82.1% |
| `environment` | 8 | 4.5% |
| `web-search` | 8 | 4.5% |
| `vector-design` | 7 | 3.9% |
| `visual-design` | 5 | 2.8% |
| `pipeline-setup` | 3 | 1.7% |
| `invariant-shape` | 1 | 0.6% |

## All time

264 sessions.

**Ran to an end without a report:** 82 of 247 sessions whose last run the core recorded as `completed` — 33.2%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 12 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**647,959,464 tokens** over 282 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,182,179 | 4,911,563 | 14,247,195 | 68,943,594 | 647,959,464 |
| messages per session | 106 | 237 | 449 | 715 | 32,620 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 92 | 34.8% |
| `reviewer` | 92 | 34.8% |
| `atomaton` | 60 | 22.7% |
| `designer` | 17 | 6.4% |
| `architect` | 3 | 1.1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 6,072 | 246 | 141 | 4.1% |
| `read` | 3,957 | 41 | 0 | 1% |
| `edit` | 1,244 | 22 | 0 | 1.8% |
| `grep` | 1,040 | 8 | 0 | 0.8% |
| `fetch` | 509 | 91 | 0 | 17.9% |
| `write` | 376 | 7 | 0 | 1.9% |
| `get_check_runs` | 266 | 11 | 0 | 4.1% |
| `get_issue` | 251 | 2 | 0 | 0.8% |
| `get_pr` | 240 | 1 | 0 | 0.4% |
| `get_issue_comments` | 239 | 2 | 0 | 0.8% |
| `list` | 222 | 4 | 0 | 1.8% |
| `check_merge_readiness` | 196 | 0 | 0 | 0% |
| `commit_and_push` | 188 | 18 | 0 | 9.6% |
| `load_skill` | 179 | 0 | 0 | 0% |
| `get_branch` | 164 | 0 | 0 | 0% |
| `get_pr_diff` | 140 | 0 | 0 | 0% |
| `create_pr` | 139 | 23 | 0 | 16.5% |
| `get_pr_reviews` | 114 | 0 | 0 | 0% |
| `glob` | 104 | 0 | 0 | 0% |
| `merge_pr` | 91 | 2 | 0 | 2.2% |
| `request_close_issue` | 90 | 0 | 0 | 0% |
| `create_sub_issue` | 77 | 4 | 0 | 5.2% |
| `list_pr_review_comments` | 72 | 1 | 0 | 1.4% |
| `update_pr` | 61 | 1 | 0 | 1.6% |
| `publish_draft` | 54 | 0 | 0 | 0% |
| `launch_sub_agent` | 47 | 0 | 0 | 0% |
| `search_issues` | 36 | 0 | 0 | 0% |
| `list_prs` | 31 | 0 | 0 | 0% |
| `merge_base_into_branch` | 17 | 0 | 0 | 0% |
| `sync_branch` | 17 | 4 | 0 | 23.5% |
| `delegate` | 15 | 0 | 0 | 0% |
| `create_root_issue` | 14 | 0 | 0 | 0% |
| `search_code` | 14 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 10 | 2 | 0 | 20% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 4,124 | 67.9% |
| `edit` | 954 | 15.7% |
| `search` | 555 | 9.1% |
| `open` | 272 | 4.5% |
| `verify` | 167 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 147 | 82.1% |
| `environment` | 8 | 4.5% |
| `web-search` | 8 | 4.5% |
| `vector-design` | 7 | 3.9% |
| `visual-design` | 5 | 2.8% |
| `pipeline-setup` | 3 | 1.7% |
| `invariant-shape` | 1 | 0.6% |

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
