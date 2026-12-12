# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-12.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 808 | 1.4% | 134 | 5,040 | 12 | 9.8 |
| Last 30 days | 808 | 1.4% | 134 | 5,040 | 12 | 9.8 |
| Last year | 808 | 1.4% | 134 | 5,040 | 12 | 9.8 |
| All time | 808 | 1.4% | 134 | 5,040 | 12 | 9.8 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 797 |
| `stopped` | 7 |
| `failed` | 4 |

## Last 7 days

272 sessions.

**Ran to an end without a report:** 89 of 267 sessions whose last run the core recorded as `completed` — 33.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**682,270,121 tokens** over 301 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,152,690 | 4,911,563 | 12,535,401 | 68,943,594 | 682,270,121 |
| messages per session | 110 | 235 | 449 | 715 | 34,632 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 97 | 35.7% |
| `engineer` | 89 | 32.7% |
| `atomaton` | 66 | 24.3% |
| `designer` | 17 | 6.3% |
| `architect` | 3 | 1.1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 6,462 | 252 | 146 | 3.9% |
| `read` | 4,265 | 44 | 0 | 1% |
| `edit` | 1,334 | 23 | 0 | 1.7% |
| `grep` | 1,141 | 12 | 0 | 1.1% |
| `fetch` | 512 | 91 | 0 | 17.8% |
| `write` | 387 | 7 | 0 | 1.8% |
| `get_check_runs` | 279 | 11 | 0 | 3.9% |
| `get_issue` | 268 | 2 | 0 | 0.7% |
| `get_pr` | 255 | 1 | 0 | 0.4% |
| `get_issue_comments` | 250 | 2 | 0 | 0.8% |
| `list` | 231 | 4 | 0 | 1.7% |
| `check_merge_readiness` | 208 | 0 | 0 | 0% |
| `commit_and_push` | 201 | 18 | 0 | 9% |
| `load_skill` | 191 | 0 | 0 | 0% |
| `get_branch` | 175 | 0 | 0 | 0% |
| `get_pr_diff` | 148 | 0 | 0 | 0% |
| `create_pr` | 147 | 23 | 0 | 15.6% |
| `get_pr_reviews` | 121 | 0 | 0 | 0% |
| `glob` | 113 | 0 | 0 | 0% |
| `merge_pr` | 97 | 2 | 0 | 2.1% |
| `request_close_issue` | 96 | 0 | 0 | 0% |
| `create_sub_issue` | 77 | 4 | 0 | 5.2% |
| `list_pr_review_comments` | 76 | 1 | 0 | 1.3% |
| `update_pr` | 65 | 1 | 0 | 1.5% |
| `publish_draft` | 55 | 0 | 0 | 0% |
| `launch_sub_agent` | 47 | 0 | 0 | 0% |
| `search_issues` | 38 | 0 | 0 | 0% |
| `list_prs` | 33 | 0 | 0 | 0% |
| `merge_base_into_branch` | 18 | 0 | 0 | 0% |
| `sync_branch` | 18 | 4 | 0 | 22.2% |
| `delegate` | 15 | 0 | 0 | 0% |
| `search_code` | 15 | 0 | 0 | 0% |
| `create_root_issue` | 14 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 10 | 2 | 0 | 20% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 5 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 4,370 | 67.6% |
| `edit` | 1,002 | 15.5% |
| `search` | 614 | 9.5% |
| `open` | 292 | 4.5% |
| `verify` | 184 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 157 | 82.2% |
| `environment` | 9 | 4.7% |
| `web-search` | 8 | 4.2% |
| `vector-design` | 7 | 3.7% |
| `visual-design` | 5 | 2.6% |
| `pipeline-setup` | 3 | 1.6% |
| `invariant-shape` | 2 | 1% |

## Last 30 days

272 sessions.

**Ran to an end without a report:** 89 of 267 sessions whose last run the core recorded as `completed` — 33.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**682,270,121 tokens** over 301 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,152,690 | 4,911,563 | 12,535,401 | 68,943,594 | 682,270,121 |
| messages per session | 110 | 235 | 449 | 715 | 34,632 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 97 | 35.7% |
| `engineer` | 89 | 32.7% |
| `atomaton` | 66 | 24.3% |
| `designer` | 17 | 6.3% |
| `architect` | 3 | 1.1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 6,462 | 252 | 146 | 3.9% |
| `read` | 4,265 | 44 | 0 | 1% |
| `edit` | 1,334 | 23 | 0 | 1.7% |
| `grep` | 1,141 | 12 | 0 | 1.1% |
| `fetch` | 512 | 91 | 0 | 17.8% |
| `write` | 387 | 7 | 0 | 1.8% |
| `get_check_runs` | 279 | 11 | 0 | 3.9% |
| `get_issue` | 268 | 2 | 0 | 0.7% |
| `get_pr` | 255 | 1 | 0 | 0.4% |
| `get_issue_comments` | 250 | 2 | 0 | 0.8% |
| `list` | 231 | 4 | 0 | 1.7% |
| `check_merge_readiness` | 208 | 0 | 0 | 0% |
| `commit_and_push` | 201 | 18 | 0 | 9% |
| `load_skill` | 191 | 0 | 0 | 0% |
| `get_branch` | 175 | 0 | 0 | 0% |
| `get_pr_diff` | 148 | 0 | 0 | 0% |
| `create_pr` | 147 | 23 | 0 | 15.6% |
| `get_pr_reviews` | 121 | 0 | 0 | 0% |
| `glob` | 113 | 0 | 0 | 0% |
| `merge_pr` | 97 | 2 | 0 | 2.1% |
| `request_close_issue` | 96 | 0 | 0 | 0% |
| `create_sub_issue` | 77 | 4 | 0 | 5.2% |
| `list_pr_review_comments` | 76 | 1 | 0 | 1.3% |
| `update_pr` | 65 | 1 | 0 | 1.5% |
| `publish_draft` | 55 | 0 | 0 | 0% |
| `launch_sub_agent` | 47 | 0 | 0 | 0% |
| `search_issues` | 38 | 0 | 0 | 0% |
| `list_prs` | 33 | 0 | 0 | 0% |
| `merge_base_into_branch` | 18 | 0 | 0 | 0% |
| `sync_branch` | 18 | 4 | 0 | 22.2% |
| `delegate` | 15 | 0 | 0 | 0% |
| `search_code` | 15 | 0 | 0 | 0% |
| `create_root_issue` | 14 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 10 | 2 | 0 | 20% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 5 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 4,370 | 67.6% |
| `edit` | 1,002 | 15.5% |
| `search` | 614 | 9.5% |
| `open` | 292 | 4.5% |
| `verify` | 184 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 157 | 82.2% |
| `environment` | 9 | 4.7% |
| `web-search` | 8 | 4.2% |
| `vector-design` | 7 | 3.7% |
| `visual-design` | 5 | 2.6% |
| `pipeline-setup` | 3 | 1.6% |
| `invariant-shape` | 2 | 1% |

## Last year

272 sessions.

**Ran to an end without a report:** 89 of 267 sessions whose last run the core recorded as `completed` — 33.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**682,270,121 tokens** over 301 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,152,690 | 4,911,563 | 12,535,401 | 68,943,594 | 682,270,121 |
| messages per session | 110 | 235 | 449 | 715 | 34,632 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 97 | 35.7% |
| `engineer` | 89 | 32.7% |
| `atomaton` | 66 | 24.3% |
| `designer` | 17 | 6.3% |
| `architect` | 3 | 1.1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 6,462 | 252 | 146 | 3.9% |
| `read` | 4,265 | 44 | 0 | 1% |
| `edit` | 1,334 | 23 | 0 | 1.7% |
| `grep` | 1,141 | 12 | 0 | 1.1% |
| `fetch` | 512 | 91 | 0 | 17.8% |
| `write` | 387 | 7 | 0 | 1.8% |
| `get_check_runs` | 279 | 11 | 0 | 3.9% |
| `get_issue` | 268 | 2 | 0 | 0.7% |
| `get_pr` | 255 | 1 | 0 | 0.4% |
| `get_issue_comments` | 250 | 2 | 0 | 0.8% |
| `list` | 231 | 4 | 0 | 1.7% |
| `check_merge_readiness` | 208 | 0 | 0 | 0% |
| `commit_and_push` | 201 | 18 | 0 | 9% |
| `load_skill` | 191 | 0 | 0 | 0% |
| `get_branch` | 175 | 0 | 0 | 0% |
| `get_pr_diff` | 148 | 0 | 0 | 0% |
| `create_pr` | 147 | 23 | 0 | 15.6% |
| `get_pr_reviews` | 121 | 0 | 0 | 0% |
| `glob` | 113 | 0 | 0 | 0% |
| `merge_pr` | 97 | 2 | 0 | 2.1% |
| `request_close_issue` | 96 | 0 | 0 | 0% |
| `create_sub_issue` | 77 | 4 | 0 | 5.2% |
| `list_pr_review_comments` | 76 | 1 | 0 | 1.3% |
| `update_pr` | 65 | 1 | 0 | 1.5% |
| `publish_draft` | 55 | 0 | 0 | 0% |
| `launch_sub_agent` | 47 | 0 | 0 | 0% |
| `search_issues` | 38 | 0 | 0 | 0% |
| `list_prs` | 33 | 0 | 0 | 0% |
| `merge_base_into_branch` | 18 | 0 | 0 | 0% |
| `sync_branch` | 18 | 4 | 0 | 22.2% |
| `delegate` | 15 | 0 | 0 | 0% |
| `search_code` | 15 | 0 | 0 | 0% |
| `create_root_issue` | 14 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 10 | 2 | 0 | 20% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 5 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 4,370 | 67.6% |
| `edit` | 1,002 | 15.5% |
| `search` | 614 | 9.5% |
| `open` | 292 | 4.5% |
| `verify` | 184 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 157 | 82.2% |
| `environment` | 9 | 4.7% |
| `web-search` | 8 | 4.2% |
| `vector-design` | 7 | 3.7% |
| `visual-design` | 5 | 2.6% |
| `pipeline-setup` | 3 | 1.6% |
| `invariant-shape` | 2 | 1% |

## All time

286 sessions.

**Ran to an end without a report:** 89 of 267 sessions whose last run the core recorded as `completed` — 33.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 14 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**682,270,121 tokens** over 301 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,152,690 | 4,911,563 | 12,535,401 | 68,943,594 | 682,270,121 |
| messages per session | 104 | 235 | 449 | 715 | 34,731 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 101 | 35.3% |
| `reviewer` | 99 | 34.6% |
| `atomaton` | 66 | 23.1% |
| `designer` | 17 | 5.9% |
| `architect` | 3 | 1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 6,462 | 252 | 146 | 3.9% |
| `read` | 4,265 | 44 | 0 | 1% |
| `edit` | 1,334 | 23 | 0 | 1.7% |
| `grep` | 1,141 | 12 | 0 | 1.1% |
| `fetch` | 512 | 91 | 0 | 17.8% |
| `write` | 387 | 7 | 0 | 1.8% |
| `get_check_runs` | 279 | 11 | 0 | 3.9% |
| `get_issue` | 268 | 2 | 0 | 0.7% |
| `get_pr` | 255 | 1 | 0 | 0.4% |
| `get_issue_comments` | 250 | 2 | 0 | 0.8% |
| `list` | 231 | 4 | 0 | 1.7% |
| `check_merge_readiness` | 208 | 0 | 0 | 0% |
| `commit_and_push` | 201 | 18 | 0 | 9% |
| `load_skill` | 191 | 0 | 0 | 0% |
| `get_branch` | 175 | 0 | 0 | 0% |
| `get_pr_diff` | 148 | 0 | 0 | 0% |
| `create_pr` | 147 | 23 | 0 | 15.6% |
| `get_pr_reviews` | 121 | 0 | 0 | 0% |
| `glob` | 113 | 0 | 0 | 0% |
| `merge_pr` | 97 | 2 | 0 | 2.1% |
| `request_close_issue` | 96 | 0 | 0 | 0% |
| `create_sub_issue` | 77 | 4 | 0 | 5.2% |
| `list_pr_review_comments` | 76 | 1 | 0 | 1.3% |
| `update_pr` | 65 | 1 | 0 | 1.5% |
| `publish_draft` | 55 | 0 | 0 | 0% |
| `launch_sub_agent` | 47 | 0 | 0 | 0% |
| `search_issues` | 38 | 0 | 0 | 0% |
| `list_prs` | 33 | 0 | 0 | 0% |
| `merge_base_into_branch` | 18 | 0 | 0 | 0% |
| `sync_branch` | 18 | 4 | 0 | 22.2% |
| `delegate` | 15 | 0 | 0 | 0% |
| `search_code` | 15 | 0 | 0 | 0% |
| `create_root_issue` | 14 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 10 | 2 | 0 | 20% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 5 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 4,370 | 67.6% |
| `edit` | 1,002 | 15.5% |
| `search` | 614 | 9.5% |
| `open` | 292 | 4.5% |
| `verify` | 184 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 157 | 82.2% |
| `environment` | 9 | 4.7% |
| `web-search` | 8 | 4.2% |
| `vector-design` | 7 | 3.7% |
| `visual-design` | 5 | 2.6% |
| `pipeline-setup` | 3 | 1.6% |
| `invariant-shape` | 2 | 1% |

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
