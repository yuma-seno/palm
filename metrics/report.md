# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-12.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 559 | 1.3% | 134 | 5,040 | 12 | 10.0 |
| Last 30 days | 559 | 1.3% | 134 | 5,040 | 12 | 10.0 |
| Last year | 559 | 1.3% | 134 | 5,040 | 12 | 10.0 |
| All time | 559 | 1.3% | 134 | 5,040 | 12 | 10.0 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 552 |
| `stopped` | 5 |
| `failed` | 2 |

## Last 7 days

183 sessions.

**Ran to an end without a report:** 58 of 179 sessions whose last run the core recorded as `completed` — 32.4%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**524,370,450 tokens** over 213 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,322,391 | 4,590,771 | 14,247,195 | 68,943,594 | 524,370,450 |
| messages per session | 111 | 243 | 630 | 715 | 24,254 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 63 | 34.4% |
| `engineer` | 59 | 32.2% |
| `atomaton` | 48 | 26.2% |
| `designer` | 10 | 5.5% |
| `architect` | 3 | 1.6% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 4,480 | 172 | 98 | 3.8% |
| `read` | 3,019 | 27 | 0 | 0.9% |
| `edit` | 984 | 17 | 0 | 1.7% |
| `grep` | 758 | 6 | 0 | 0.8% |
| `fetch` | 385 | 62 | 0 | 16.1% |
| `write` | 308 | 3 | 0 | 1% |
| `get_check_runs` | 200 | 9 | 0 | 4.5% |
| `list` | 191 | 2 | 0 | 1% |
| `get_issue` | 182 | 2 | 0 | 1.1% |
| `get_pr` | 179 | 1 | 0 | 0.6% |
| `get_issue_comments` | 172 | 2 | 0 | 1.2% |
| `check_merge_readiness` | 158 | 0 | 0 | 0% |
| `commit_and_push` | 145 | 14 | 0 | 9.7% |
| `load_skill` | 134 | 0 | 0 | 0% |
| `get_branch` | 113 | 0 | 0 | 0% |
| `get_pr_diff` | 108 | 0 | 0 | 0% |
| `create_pr` | 102 | 19 | 0 | 18.6% |
| `get_pr_reviews` | 84 | 0 | 0 | 0% |
| `glob` | 77 | 0 | 0 | 0% |
| `merge_pr` | 62 | 2 | 0 | 3.2% |
| `request_close_issue` | 61 | 0 | 0 | 0% |
| `list_pr_review_comments` | 53 | 1 | 0 | 1.9% |
| `create_sub_issue` | 52 | 4 | 0 | 7.7% |
| `update_pr` | 52 | 1 | 0 | 1.9% |
| `publish_draft` | 36 | 0 | 0 | 0% |
| `launch_sub_agent` | 34 | 0 | 0 | 0% |
| `search_issues` | 28 | 0 | 0 | 0% |
| `list_prs` | 24 | 0 | 0 | 0% |
| `delegate` | 13 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `sync_branch` | 12 | 3 | 0 | 25% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `create_root_issue` | 11 | 0 | 0 | 0% |
| `search_code` | 11 | 0 | 0 | 0% |
| `delegate_readonly` | 5 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `search_remote_code` | 3 | 1 | 0 | 33.3% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,894 | 64.6% |
| `edit` | 727 | 16.2% |
| `search` | 477 | 10.6% |
| `open` | 227 | 5.1% |
| `verify` | 155 | 3.5% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 109 | 81.3% |
| `environment` | 6 | 4.5% |
| `web-search` | 6 | 4.5% |
| `vector-design` | 5 | 3.7% |
| `visual-design` | 4 | 3% |
| `pipeline-setup` | 3 | 2.2% |
| `invariant-shape` | 1 | 0.7% |

## Last 30 days

183 sessions.

**Ran to an end without a report:** 58 of 179 sessions whose last run the core recorded as `completed` — 32.4%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**524,370,450 tokens** over 213 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,322,391 | 4,590,771 | 14,247,195 | 68,943,594 | 524,370,450 |
| messages per session | 111 | 243 | 630 | 715 | 24,254 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 63 | 34.4% |
| `engineer` | 59 | 32.2% |
| `atomaton` | 48 | 26.2% |
| `designer` | 10 | 5.5% |
| `architect` | 3 | 1.6% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 4,480 | 172 | 98 | 3.8% |
| `read` | 3,019 | 27 | 0 | 0.9% |
| `edit` | 984 | 17 | 0 | 1.7% |
| `grep` | 758 | 6 | 0 | 0.8% |
| `fetch` | 385 | 62 | 0 | 16.1% |
| `write` | 308 | 3 | 0 | 1% |
| `get_check_runs` | 200 | 9 | 0 | 4.5% |
| `list` | 191 | 2 | 0 | 1% |
| `get_issue` | 182 | 2 | 0 | 1.1% |
| `get_pr` | 179 | 1 | 0 | 0.6% |
| `get_issue_comments` | 172 | 2 | 0 | 1.2% |
| `check_merge_readiness` | 158 | 0 | 0 | 0% |
| `commit_and_push` | 145 | 14 | 0 | 9.7% |
| `load_skill` | 134 | 0 | 0 | 0% |
| `get_branch` | 113 | 0 | 0 | 0% |
| `get_pr_diff` | 108 | 0 | 0 | 0% |
| `create_pr` | 102 | 19 | 0 | 18.6% |
| `get_pr_reviews` | 84 | 0 | 0 | 0% |
| `glob` | 77 | 0 | 0 | 0% |
| `merge_pr` | 62 | 2 | 0 | 3.2% |
| `request_close_issue` | 61 | 0 | 0 | 0% |
| `list_pr_review_comments` | 53 | 1 | 0 | 1.9% |
| `create_sub_issue` | 52 | 4 | 0 | 7.7% |
| `update_pr` | 52 | 1 | 0 | 1.9% |
| `publish_draft` | 36 | 0 | 0 | 0% |
| `launch_sub_agent` | 34 | 0 | 0 | 0% |
| `search_issues` | 28 | 0 | 0 | 0% |
| `list_prs` | 24 | 0 | 0 | 0% |
| `delegate` | 13 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `sync_branch` | 12 | 3 | 0 | 25% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `create_root_issue` | 11 | 0 | 0 | 0% |
| `search_code` | 11 | 0 | 0 | 0% |
| `delegate_readonly` | 5 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `search_remote_code` | 3 | 1 | 0 | 33.3% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,894 | 64.6% |
| `edit` | 727 | 16.2% |
| `search` | 477 | 10.6% |
| `open` | 227 | 5.1% |
| `verify` | 155 | 3.5% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 109 | 81.3% |
| `environment` | 6 | 4.5% |
| `web-search` | 6 | 4.5% |
| `vector-design` | 5 | 3.7% |
| `visual-design` | 4 | 3% |
| `pipeline-setup` | 3 | 2.2% |
| `invariant-shape` | 1 | 0.7% |

## Last year

183 sessions.

**Ran to an end without a report:** 58 of 179 sessions whose last run the core recorded as `completed` — 32.4%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**524,370,450 tokens** over 213 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,322,391 | 4,590,771 | 14,247,195 | 68,943,594 | 524,370,450 |
| messages per session | 111 | 243 | 630 | 715 | 24,254 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 63 | 34.4% |
| `engineer` | 59 | 32.2% |
| `atomaton` | 48 | 26.2% |
| `designer` | 10 | 5.5% |
| `architect` | 3 | 1.6% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 4,480 | 172 | 98 | 3.8% |
| `read` | 3,019 | 27 | 0 | 0.9% |
| `edit` | 984 | 17 | 0 | 1.7% |
| `grep` | 758 | 6 | 0 | 0.8% |
| `fetch` | 385 | 62 | 0 | 16.1% |
| `write` | 308 | 3 | 0 | 1% |
| `get_check_runs` | 200 | 9 | 0 | 4.5% |
| `list` | 191 | 2 | 0 | 1% |
| `get_issue` | 182 | 2 | 0 | 1.1% |
| `get_pr` | 179 | 1 | 0 | 0.6% |
| `get_issue_comments` | 172 | 2 | 0 | 1.2% |
| `check_merge_readiness` | 158 | 0 | 0 | 0% |
| `commit_and_push` | 145 | 14 | 0 | 9.7% |
| `load_skill` | 134 | 0 | 0 | 0% |
| `get_branch` | 113 | 0 | 0 | 0% |
| `get_pr_diff` | 108 | 0 | 0 | 0% |
| `create_pr` | 102 | 19 | 0 | 18.6% |
| `get_pr_reviews` | 84 | 0 | 0 | 0% |
| `glob` | 77 | 0 | 0 | 0% |
| `merge_pr` | 62 | 2 | 0 | 3.2% |
| `request_close_issue` | 61 | 0 | 0 | 0% |
| `list_pr_review_comments` | 53 | 1 | 0 | 1.9% |
| `create_sub_issue` | 52 | 4 | 0 | 7.7% |
| `update_pr` | 52 | 1 | 0 | 1.9% |
| `publish_draft` | 36 | 0 | 0 | 0% |
| `launch_sub_agent` | 34 | 0 | 0 | 0% |
| `search_issues` | 28 | 0 | 0 | 0% |
| `list_prs` | 24 | 0 | 0 | 0% |
| `delegate` | 13 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `sync_branch` | 12 | 3 | 0 | 25% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `create_root_issue` | 11 | 0 | 0 | 0% |
| `search_code` | 11 | 0 | 0 | 0% |
| `delegate_readonly` | 5 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `search_remote_code` | 3 | 1 | 0 | 33.3% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,894 | 64.6% |
| `edit` | 727 | 16.2% |
| `search` | 477 | 10.6% |
| `open` | 227 | 5.1% |
| `verify` | 155 | 3.5% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 109 | 81.3% |
| `environment` | 6 | 4.5% |
| `web-search` | 6 | 4.5% |
| `vector-design` | 5 | 3.7% |
| `visual-design` | 4 | 3% |
| `pipeline-setup` | 3 | 2.2% |
| `invariant-shape` | 1 | 0.7% |

## All time

189 sessions.

**Ran to an end without a report:** 58 of 179 sessions whose last run the core recorded as `completed` — 32.4%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 6 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**524,370,450 tokens** over 213 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,322,391 | 4,590,771 | 14,247,195 | 68,943,594 | 524,370,450 |
| messages per session | 107 | 243 | 630 | 715 | 24,313 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 64 | 33.9% |
| `reviewer` | 64 | 33.9% |
| `atomaton` | 48 | 25.4% |
| `designer` | 10 | 5.3% |
| `architect` | 3 | 1.6% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 4,480 | 172 | 98 | 3.8% |
| `read` | 3,019 | 27 | 0 | 0.9% |
| `edit` | 984 | 17 | 0 | 1.7% |
| `grep` | 758 | 6 | 0 | 0.8% |
| `fetch` | 385 | 62 | 0 | 16.1% |
| `write` | 308 | 3 | 0 | 1% |
| `get_check_runs` | 200 | 9 | 0 | 4.5% |
| `list` | 191 | 2 | 0 | 1% |
| `get_issue` | 182 | 2 | 0 | 1.1% |
| `get_pr` | 179 | 1 | 0 | 0.6% |
| `get_issue_comments` | 172 | 2 | 0 | 1.2% |
| `check_merge_readiness` | 158 | 0 | 0 | 0% |
| `commit_and_push` | 145 | 14 | 0 | 9.7% |
| `load_skill` | 134 | 0 | 0 | 0% |
| `get_branch` | 113 | 0 | 0 | 0% |
| `get_pr_diff` | 108 | 0 | 0 | 0% |
| `create_pr` | 102 | 19 | 0 | 18.6% |
| `get_pr_reviews` | 84 | 0 | 0 | 0% |
| `glob` | 77 | 0 | 0 | 0% |
| `merge_pr` | 62 | 2 | 0 | 3.2% |
| `request_close_issue` | 61 | 0 | 0 | 0% |
| `list_pr_review_comments` | 53 | 1 | 0 | 1.9% |
| `create_sub_issue` | 52 | 4 | 0 | 7.7% |
| `update_pr` | 52 | 1 | 0 | 1.9% |
| `publish_draft` | 36 | 0 | 0 | 0% |
| `launch_sub_agent` | 34 | 0 | 0 | 0% |
| `search_issues` | 28 | 0 | 0 | 0% |
| `list_prs` | 24 | 0 | 0 | 0% |
| `delegate` | 13 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `sync_branch` | 12 | 3 | 0 | 25% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `create_root_issue` | 11 | 0 | 0 | 0% |
| `search_code` | 11 | 0 | 0 | 0% |
| `delegate_readonly` | 5 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `search_remote_code` | 3 | 1 | 0 | 33.3% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,894 | 64.6% |
| `edit` | 727 | 16.2% |
| `search` | 477 | 10.6% |
| `open` | 227 | 5.1% |
| `verify` | 155 | 3.5% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 109 | 81.3% |
| `environment` | 6 | 4.5% |
| `web-search` | 6 | 4.5% |
| `vector-design` | 5 | 3.7% |
| `visual-design` | 4 | 3% |
| `pipeline-setup` | 3 | 2.2% |
| `invariant-shape` | 1 | 0.7% |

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
