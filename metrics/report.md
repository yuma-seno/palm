# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-24.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 31 | 0% | 19 | 476 | 6 | 4.7 |
| Last 30 days | 1,292 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| Last year | 1,292 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| All time | 1,292 | 1.5% | 131 | 5,040 | 12 | 9.2 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,273 |
| `stopped` | 11 |
| `failed` | 8 |

## Last 7 days

21 sessions.

**Ran to an end without a report:** 3 of 21 sessions whose last run the core recorded as `completed` — 14.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**3,270,139 tokens** over 17 runs that reported them, **98.6% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**86.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 180,032 | 429,803 | 485,367 | 485,367 | 3,270,139 |
| messages per session | 20 | 43 | 51 | 51 | 511 |

| agent | sessions | share |
| --- | ---: | ---: |
| `atomaton` | 7 | 33.3% |
| `reviewer` | 7 | 33.3% |
| `engineer` | 4 | 19% |
| `architect` | 3 | 14.3% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 39 | 3 | 1 | 7.7% |
| `read` | 29 | 0 | 0 | 0% |
| `grep` | 26 | 0 | 0 | 0% |
| `create_pr` | 11 | 4 | 0 | 36.4% |
| `list` | 9 | 0 | 0 | 0% |
| `check_merge_readiness` | 8 | 0 | 0 | 0% |
| `commit_and_push` | 8 | 0 | 0 | 0% |
| `edit` | 8 | 0 | 0 | 0% |
| `merge_pr` | 5 | 0 | 0 | 0% |
| `request_close_issue` | 5 | 0 | 0 | 0% |
| `search_code` | 5 | 0 | 0 | 0% |
| `load_skill` | 4 | 0 | 0 | 0% |
| `fetch` | 3 | 0 | 0 | 0% |
| `search_issues` | 3 | 0 | 0 | 0% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `get_pr` | 2 | 0 | 0 | 0% |
| `get_workflow_run` | 2 | 0 | 0 | 0% |
| `glob` | 2 | 0 | 0 | 0% |
| `create_sub_issue` | 1 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |
| `get_check_runs` | 1 | 0 | 0 | 0% |
| `get_issue` | 1 | 0 | 0 | 0% |
| `get_pr_diff` | 1 | 0 | 0 | 0% |
| `launch_sub_agent` | 1 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 23 | 59% |
| `edit` | 7 | 17.9% |
| `verify` | 4 | 10.3% |
| `search` | 3 | 7.7% |
| `open` | 2 | 5.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 4 | 100% |

## Last 30 days

466 sessions.

**Ran to an end without a report:** 146 of 458 sessions whose last run the core recorded as `completed` — 31.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,065,814,415 tokens** over 523 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,068,052 | 4,551,231 | 11,212,471 | 68,943,594 | 1,065,814,415 |
| messages per session | 106 | 237 | 354 | 715 | 57,020 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 162 | 34.8% |
| `engineer` | 159 | 34.1% |
| `atomaton` | 113 | 24.2% |
| `designer` | 25 | 5.4% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,489 | 411 | 210 | 3.6% |
| `read` | 6,824 | 67 | 0 | 1% |
| `grep` | 2,043 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 637 | 101 | 0 | 15.9% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 450 | 12 | 0 | 2.7% |
| `get_pr` | 383 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 369 | 0 | 0 | 0% |
| `get_issue_comments` | 366 | 2 | 0 | 0.5% |
| `commit_and_push` | 345 | 21 | 0 | 6.1% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 275 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 243 | 2 | 0 | 0.8% |
| `create_pr` | 240 | 36 | 0 | 15% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 165 | 0 | 0 | 0% |
| `request_close_issue` | 163 | 0 | 0 | 0% |
| `merge_pr` | 156 | 2 | 0 | 1.3% |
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
| `other` | 7,808 | 68% |
| `edit` | 1,781 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 235 | 85.5% |
| `environment` | 10 | 3.6% |
| `vector-design` | 10 | 3.6% |
| `web-search` | 9 | 3.3% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Last year

466 sessions.

**Ran to an end without a report:** 146 of 458 sessions whose last run the core recorded as `completed` — 31.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,065,814,415 tokens** over 523 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,068,052 | 4,551,231 | 11,212,471 | 68,943,594 | 1,065,814,415 |
| messages per session | 106 | 237 | 354 | 715 | 57,020 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 162 | 34.8% |
| `engineer` | 159 | 34.1% |
| `atomaton` | 113 | 24.2% |
| `designer` | 25 | 5.4% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,489 | 411 | 210 | 3.6% |
| `read` | 6,824 | 67 | 0 | 1% |
| `grep` | 2,043 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 637 | 101 | 0 | 15.9% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 450 | 12 | 0 | 2.7% |
| `get_pr` | 383 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 369 | 0 | 0 | 0% |
| `get_issue_comments` | 366 | 2 | 0 | 0.5% |
| `commit_and_push` | 345 | 21 | 0 | 6.1% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 275 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 243 | 2 | 0 | 0.8% |
| `create_pr` | 240 | 36 | 0 | 15% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 165 | 0 | 0 | 0% |
| `request_close_issue` | 163 | 0 | 0 | 0% |
| `merge_pr` | 156 | 2 | 0 | 1.3% |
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
| `other` | 7,808 | 68% |
| `edit` | 1,781 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 235 | 85.5% |
| `environment` | 10 | 3.6% |
| `vector-design` | 10 | 3.6% |
| `web-search` | 9 | 3.3% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## All time

500 sessions.

**Ran to an end without a report:** 146 of 458 sessions whose last run the core recorded as `completed` — 31.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 34 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,065,814,415 tokens** over 523 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,068,052 | 4,551,231 | 11,212,471 | 68,943,594 | 1,065,814,415 |
| messages per session | 99 | 232 | 354 | 715 | 57,198 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 190 | 38% |
| `reviewer` | 164 | 32.8% |
| `atomaton` | 113 | 22.6% |
| `designer` | 26 | 5.2% |
| `architect` | 7 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,489 | 411 | 210 | 3.6% |
| `read` | 6,824 | 67 | 0 | 1% |
| `grep` | 2,043 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 637 | 101 | 0 | 15.9% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 450 | 12 | 0 | 2.7% |
| `get_pr` | 383 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 369 | 0 | 0 | 0% |
| `get_issue_comments` | 366 | 2 | 0 | 0.5% |
| `commit_and_push` | 345 | 21 | 0 | 6.1% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 275 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 243 | 2 | 0 | 0.8% |
| `create_pr` | 240 | 36 | 0 | 15% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 165 | 0 | 0 | 0% |
| `request_close_issue` | 163 | 0 | 0 | 0% |
| `merge_pr` | 156 | 2 | 0 | 1.3% |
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
| `other` | 7,808 | 68% |
| `edit` | 1,781 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 235 | 85.5% |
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
| 2026-12-24 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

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

## GitHub API calls

### Last hour, all runs

| workflow | endpoint | calls |
| --- | --- | --- |
| **Atomaton Validate PR** | (all) | 144 |
| Atomaton Validate PR | `pr view` | 26 |
| Atomaton Validate PR | `api repos/:repo/issues/:n/comments` | 13 |
| Atomaton Validate PR | `release download` | 13 |
| Atomaton Validate PR | `api repos/:repo/rules/branches/main` | 11 |
| Atomaton Validate PR | `api repos/:repo/issues/:n` | 10 |
| Atomaton Validate PR | `api repos/:repo/commits/3b0d32985d57bbcf4c2f6a06af43cdaf01728732/check-runs` | 7 |
| Atomaton Validate PR | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 6 |
| Atomaton Validate PR | `api repos/:repo/commits/3440fed8db968f8d75eb0700eeb072ba14725606/check-runs` | 5 |
| Atomaton Validate PR | `api repos/:repo/commits/8f14697cb965470212b8bc882f19882de528be27/check-runs` | 5 |
| Atomaton Validate PR | `api repos/:repo/compare/4fba48ccf7baab1d9af8da31ea27590757220b75...3b0d32985d57bbcf4c2f6a06af43cdaf01728732` | 5 |
| Atomaton Validate PR | `workflow run` | 5 |
| Atomaton Validate PR | `api repos/:repo/check-runs` | 4 |
| Atomaton Validate PR | `api repos/:repo/compare/4fba48ccf7baab1d9af8da31ea27590757220b75...3440fed8db968f8d75eb0700eeb072ba14725606` | 4 |
| Atomaton Validate PR | `workflow view` | 4 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n` | 3 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n/jobs` | 3 |
| Atomaton Validate PR | `api repos/:repo/check-runs/:n` | 3 |
| Atomaton Validate PR | `issue comment` | 3 |
| Atomaton Validate PR | `api repos/:repo/commits/3440fed8db968f8d75eb0700eeb072ba14725606/statuses` | 2 |
| Atomaton Validate PR | `api repos/:repo/commits/562e7cae65b33105dc8cd658ec76d7154b7daf8e/check-runs` | 2 |
| Atomaton Validate PR | `api repos/:repo/issues/:n/labels` | 2 |
| Atomaton Validate PR | `issue list` | 2 |
| Atomaton Validate PR | `label create` | 2 |
| Atomaton Validate PR | `api repos/:repo/actions/runs` | 1 |
| Atomaton Validate PR | `api repos/:repo/compare/main...3440fed8db968f8d75eb0700eeb072ba14725606` | 1 |
| Atomaton Validate PR | `api repos/:repo/pulls/:n/files` | 1 |
| Atomaton Validate PR | `pr merge` | 1 |
| **Atomaton Patrol** | (all) | 112 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts/:n/zip` | 54 |
| Atomaton Patrol | `api graphql` | 17 |
| Atomaton Patrol | `api rate_limit` | 11 |
| Atomaton Patrol | `run list` | 5 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts` | 4 |
| Atomaton Patrol | `api repos/:repo/issues` | 4 |
| Atomaton Patrol | `api repos/:repo/issues/:n/comments` | 4 |
| Atomaton Patrol | `api repos/:repo/issues/:n` | 3 |
| Atomaton Patrol | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 2 |
| Atomaton Patrol | `api repos/:repo/issues/comments` | 2 |
| Atomaton Patrol | `issue list` | 2 |
| Atomaton Patrol | `api repos/:repo/actions/runs` | 1 |
| Atomaton Patrol | `api repos/:repo/commits/8f14697cb965470212b8bc882f19882de528be27/check-runs` | 1 |
| Atomaton Patrol | `api repos/:repo/issues/:n/labels/atomaton%2Fwaiting-for-person` | 1 |
| Atomaton Patrol | `pr view` | 1 |
| **Atomaton Check** | (all) | 22 |
| Atomaton Check | `api repos/:repo/commits/:sha/branches-where-head` | 4 |
| Atomaton Check | `pr view` | 4 |
| Atomaton Check | `api repos/:repo/pulls/:n/files` | 3 |
| Atomaton Check | `run list` | 3 |
| Atomaton Check | `workflow run` | 3 |
| Atomaton Check | `api repos/:repo/actions/runs/:n/jobs` | 1 |
| Atomaton Check | `api repos/:repo/commits/3440fed8db968f8d75eb0700eeb072ba14725606/check-runs` | 1 |
| Atomaton Check | `api repos/:repo/commits/3b0d32985d57bbcf4c2f6a06af43cdaf01728732/check-runs` | 1 |
| Atomaton Check | `api repos/:repo/commits/562e7cae65b33105dc8cd658ec76d7154b7daf8e/check-runs` | 1 |
| Atomaton Check | `api repos/:repo/commits/8f14697cb965470212b8bc882f19882de528be27/check-runs` | 1 |
| **Atomaton Update** | (all) | 16 |
| Atomaton Update | `pr list` | 2 |
| Atomaton Update | `release download` | 2 |
| Atomaton Update | `api repos/:repo` | 1 |
| Atomaton Update | `api repos/:repo/actions/runs/:n/jobs` | 1 |
| Atomaton Update | `api repos/:repo/contents/.github/workflows/atomaton-pr-entry.yml` | 1 |
| Atomaton Update | `api repos/:repo/issues/:n/comments` | 1 |
| Atomaton Update | `api repos/:repo/pulls/:n/files` | 1 |
| Atomaton Update | `api repos/:repo/releases/latest` | 1 |
| Atomaton Update | `api repos/:repo/statuses/3440fed8db968f8d75eb0700eeb072ba14725606` | 1 |
| Atomaton Update | `issue list` | 1 |
| Atomaton Update | `pr create` | 1 |
| Atomaton Update | `pr view` | 1 |
| Atomaton Update | `run list` | 1 |
| Atomaton Update | `workflow run` | 1 |
| **Atomaton Manual Comment** | (all) | 14 |
| Atomaton Manual Comment | `run list` | 5 |
| Atomaton Manual Comment | `api repos/:repo/issues/:n/comments` | 2 |
| Atomaton Manual Comment | `api repos/:repo/actions/runs/:n/jobs` | 1 |
| Atomaton Manual Comment | `api repos/:repo/collaborators/yuma-seno/permission` | 1 |
| Atomaton Manual Comment | `api repos/:repo/issues/:n` | 1 |
| Atomaton Manual Comment | `api repos/:repo/issues/comments/:n` | 1 |
| Atomaton Manual Comment | `api repos/:repo/pulls/:n/files` | 1 |
| Atomaton Manual Comment | `pr view` | 1 |
| Atomaton Manual Comment | `workflow run` | 1 |
| **Atomaton PR Entry** | (all) | 14 |
| Atomaton PR Entry | `api repos/:repo/pulls/:n/files` | 3 |
| Atomaton PR Entry | `pr view` | 3 |
| Atomaton PR Entry | `run list` | 3 |
| Atomaton PR Entry | `workflow run` | 3 |
| Atomaton PR Entry | `api repos/:repo/actions/runs/:n/jobs` | 2 |
| **Atomaton PR Closed** | (all) | 7 |
| Atomaton PR Closed | `api repos/:repo/issues/:n/comments` | 2 |
| Atomaton PR Closed | `pr view` | 2 |
| Atomaton PR Closed | `api repos/:repo/commits/3440fed8db968f8d75eb0700eeb072ba14725606/check-runs` | 1 |
| Atomaton PR Closed | `api repos/:repo/issues/:n` | 1 |
| Atomaton PR Closed | `api repos/:repo/rules/branches/main` | 1 |
| **Atomaton New Release** | (all) | 3 |
| Atomaton New Release | `api repos/:repo/releases/latest` | 1 |
| Atomaton New Release | `pr list` | 1 |
| Atomaton New Release | `workflow run` | 1 |
| **Atomaton Deploy** | (all) | 1 |
| Atomaton Deploy | `api repos/:repo/rules/branches/main` | 1 |
| **Atomaton Deploy Entry** | (all) | 1 |
| Atomaton Deploy Entry | `workflow run` | 1 |

Total: 334 calls.

### By hour

| hour (UTC) | runs | calls | 304 | by workflow |
| --- | --- | --- | --- | --- |
| 2026-12-24 05:00 | 11 | 160 | 4 | Atomaton Patrol: 70, Atomaton Validate PR: 52, Atomaton PR Closed: 7, Atomaton Deploy Entry: 1, Atomaton Check: 8, Atomaton Update: 18, Atomaton Deploy: 1, Atomaton New Release: 3 |
| 2026-12-24 06:00 | 3 | 56 | 0 | Atomaton Patrol: 54, Atomaton New Release: 2 |
| 2026-12-24 07:00 | 3 | 56 | 0 | Atomaton Patrol: 54, Atomaton New Release: 2 |
| 2026-12-24 08:00 | 11 | 160 | 4 | Atomaton Patrol: 71, Atomaton Validate PR: 52, Atomaton PR Closed: 7, Atomaton Check: 7, Atomaton Deploy: 1, Atomaton New Release: 3, Atomaton Deploy Entry: 1, Atomaton Update: 18 |
| 2026-12-24 09:00 | 15 | 174 | 5 | Atomaton Patrol: 72, Atomaton Validate PR: 62, Atomaton PR Closed: 7, Atomaton Check: 7, Atomaton Deploy: 1, Atomaton Deploy Entry: 1, Atomaton New Release: 3, Atomaton Update: 17, Atomaton PR Entry: 4 |
| 2026-12-24 10:00 | 24 | 321 | 23 | Atomaton Validate PR: 135, Atomaton Check: 22, Atomaton Patrol: 112, Atomaton PR Closed: 7, Atomaton PR Entry: 10, Atomaton Deploy Entry: 1, Atomaton Deploy: 1, Atomaton Update: 16, Atomaton New Release: 3, Atomaton Manual Comment: 14 |

### By run (latest 20)

| run | workflow / job | endpoint | calls | 304 | core.used Δ | graphql.used Δ |
| --- | --- | --- | --- | --- | --- | --- |
| **51562475111#1** |  |  | 0 | 0 |  |  |
| **51562432742#1** |  |  | 16 | 0 |  |  |
| 51562432742 | Atomaton Update / update | `pr list` | 2 |  |  |  |
| 51562432742 | Atomaton Update / update | `release download` | 2 |  |  |  |
| 51562432742 | Atomaton Update / update | `api repos/:repo` | 1 |  |  |  |
| 51562432742 | Atomaton Update / update | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 51562432742 | Atomaton Update / update | `api repos/:repo/contents/.github/workflows/atomaton-pr-entry.yml` | 1 |  |  |  |
| 51562432742 | Atomaton Update / update | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 51562432742 | Atomaton Update / update | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 51562432742 | Atomaton Update / update | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 51562432742 | Atomaton Update / update | `api repos/:repo/statuses/3440fed8db968f8d75eb0700eeb072ba14725606` | 1 |  |  |  |
| 51562432742 | Atomaton Update / update | `issue list` | 1 |  |  |  |
| 51562432742 | Atomaton Update / update | `pr create` | 1 |  |  |  |
| 51562432742 | Atomaton Update / update | `pr view` | 1 |  |  |  |
| 51562432742 | Atomaton Update / update | `run list` | 1 |  |  |  |
| 51562432742 | Atomaton Update / update | `workflow run` | 1 |  |  |  |
| **51562486249#1** |  |  | 18 | 1 |  |  |
| 51562486249 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 51562486249 | Atomaton Validate PR / machinery | `api repos/:repo/compare/4fba48ccf7baab1d9af8da31ea27590757220b75...3440fed8db968f8d75eb0700eeb072ba14725606` | 1 |  |  |  |
| 51562486249 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 51562486249 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 51562486249 | Atomaton Validate PR / validate | `api repos/:repo/commits/3440fed8db968f8d75eb0700eeb072ba14725606/check-runs` | 2 |  |  |  |
| 51562486249 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 51562486249 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 51562486249 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 51562486249 | Atomaton Validate PR / validate | `api repos/:repo/compare/4fba48ccf7baab1d9af8da31ea27590757220b75...3440fed8db968f8d75eb0700eeb072ba14725606` | 1 |  |  |  |
| 51562486249 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 51562486249 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 51562486249 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 51562486249 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **51562751451#1** |  |  | 7 | 0 |  |  |
| 51562751451 | Atomaton Check / atomaton-check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |  |  |  |
| 51562751451 | Atomaton Check / signal-validation | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 51562751451 | Atomaton Check / signal-validation | `api repos/:repo/commits/3440fed8db968f8d75eb0700eeb072ba14725606/check-runs` | 1 |  |  |  |
| 51562751451 | Atomaton Check / signal-validation | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 51562751451 | Atomaton Check / signal-validation | `pr view` | 1 |  |  |  |
| 51562751451 | Atomaton Check / signal-validation | `run list` | 1 |  |  |  |
| 51562751451 | Atomaton Check / signal-validation | `workflow run` | 1 |  |  |  |
| **51563278556#1** |  |  | 0 | 0 |  |  |
| **51563281322#1** |  |  | 5 | 0 |  |  |
| 51563281322 | Atomaton PR Entry / hand-off | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 51563281322 | Atomaton PR Entry / hand-off | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 51563281322 | Atomaton PR Entry / hand-off | `pr view` | 1 |  |  |  |
| 51563281322 | Atomaton PR Entry / hand-off | `run list` | 1 |  |  |  |
| 51563281322 | Atomaton PR Entry / hand-off | `workflow run` | 1 |  |  |  |
| **51563357558#1** |  |  | 9 | 1 |  |  |
| 51563357558 | Atomaton Validate PR / validate | `api repos/:repo/commits/562e7cae65b33105dc8cd658ec76d7154b7daf8e/check-runs` | 2 |  |  |  |
| 51563357558 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 51563357558 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 51563357558 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 51563357558 | Atomaton Validate PR / validate | `issue comment` | 1 |  |  |  |
| 51563357558 | Atomaton Validate PR / validate | `pr view` | 1 |  |  |  |
| 51563357558 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 51563357558 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **51563657892#1** |  |  | 3 | 0 |  |  |
| 51563657892 | Atomaton Check / atomaton-check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |  |  |  |
| 51563657892 | Atomaton Check / signal-validation | `api repos/:repo/commits/562e7cae65b33105dc8cd658ec76d7154b7daf8e/check-runs` | 1 |  |  |  |
| 51563657892 | Atomaton Check / signal-validation | `pr view` | 1 |  |  |  |
| **51563634179#1** |  |  | 35 | 3 |  |  |
| 51563634179 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 51563634179 | Atomaton Validate PR / machinery | `api repos/:repo/compare/4fba48ccf7baab1d9af8da31ea27590757220b75...3440fed8db968f8d75eb0700eeb072ba14725606` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 3 |  |  |  |
| 51563634179 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 51563634179 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 51563634179 | Atomaton Validate PR / validate | `api repos/:repo/commits/3440fed8db968f8d75eb0700eeb072ba14725606/check-runs` | 2 |  |  |  |
| 51563634179 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / validate | `api repos/:repo/commits/3440fed8db968f8d75eb0700eeb072ba14725606/statuses` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / validate | `api repos/:repo/compare/4fba48ccf7baab1d9af8da31ea27590757220b75...3440fed8db968f8d75eb0700eeb072ba14725606` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / auto-merge | `pr view` | 3 |  |  |  |
| 51563634179 | Atomaton Validate PR / auto-merge | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / auto-merge | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / auto-merge | `api repos/:repo/commits/3440fed8db968f8d75eb0700eeb072ba14725606/check-runs` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / auto-merge | `api repos/:repo/commits/3440fed8db968f8d75eb0700eeb072ba14725606/statuses` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / auto-merge | `api repos/:repo/compare/main...3440fed8db968f8d75eb0700eeb072ba14725606` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / auto-merge | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / auto-merge | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / auto-merge | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 51563634179 | Atomaton Validate PR / auto-merge | `pr merge` | 1 |  |  |  |
| **51564159323#1** |  |  | 7 | 0 |  |  |
| 51564159323 | Atomaton PR Closed / reinvoke-origin-agent | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 51564159323 | Atomaton PR Closed / reinvoke-origin-agent | `pr view` | 1 |  |  |  |
| 51564159323 | Atomaton PR Closed / stop-run | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 51564159323 | Atomaton PR Closed / strip-turn-labels | `api repos/:repo/commits/3440fed8db968f8d75eb0700eeb072ba14725606/check-runs` | 1 |  |  |  |
| 51564159323 | Atomaton PR Closed / strip-turn-labels | `api repos/:repo/issues/:n` | 1 |  |  |  |
| 51564159323 | Atomaton PR Closed / strip-turn-labels | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 51564159323 | Atomaton PR Closed / strip-turn-labels | `pr view` | 1 |  |  |  |
| **51564159367#1** |  |  | 1 | 0 |  |  |
| 51564159367 | Atomaton Deploy Entry / hand-off | `workflow run` | 1 |  |  |  |
| **51564292021#1** |  |  | 1 | 0 |  |  |
| 51564292021 | Atomaton Deploy / plan-deploy | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| **51564715156#1** |  |  | 0 | 0 |  |  |
| **51564719459#1** |  |  | 5 | 0 |  |  |
| 51564719459 | Atomaton PR Entry / hand-off | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 51564719459 | Atomaton PR Entry / hand-off | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 51564719459 | Atomaton PR Entry / hand-off | `pr view` | 1 |  |  |  |
| 51564719459 | Atomaton PR Entry / hand-off | `run list` | 1 |  |  |  |
| 51564719459 | Atomaton PR Entry / hand-off | `workflow run` | 1 |  |  |  |
| **51564768511#1** |  |  | 14 | 1 |  |  |
| 51564768511 | Atomaton Validate PR / machinery | `api repos/:repo/compare/4fba48ccf7baab1d9af8da31ea27590757220b75...3b0d32985d57bbcf4c2f6a06af43cdaf01728732` | 1 |  |  |  |
| 51564768511 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 51564768511 | Atomaton Validate PR / validate | `api repos/:repo/commits/3b0d32985d57bbcf4c2f6a06af43cdaf01728732/check-runs` | 2 |  |  |  |
| 51564768511 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 51564768511 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 51564768511 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 51564768511 | Atomaton Validate PR / validate | `api repos/:repo/compare/4fba48ccf7baab1d9af8da31ea27590757220b75...3b0d32985d57bbcf4c2f6a06af43cdaf01728732` | 1 |  |  |  |
| 51564768511 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 51564768511 | Atomaton Validate PR / validate | `issue comment` | 1 |  |  |  |
| 51564768511 | Atomaton Validate PR / validate | `release download` | 1 |  |  |  |
| 51564768511 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 51564768511 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **51564962409#1** |  |  | 6 | 0 |  |  |
| 51564962409 | Atomaton Check / atomaton-check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |  |  |  |
| 51564962409 | Atomaton Check / signal-validation | `api repos/:repo/commits/3b0d32985d57bbcf4c2f6a06af43cdaf01728732/check-runs` | 1 |  |  |  |
| 51564962409 | Atomaton Check / signal-validation | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 51564962409 | Atomaton Check / signal-validation | `pr view` | 1 |  |  |  |
| 51564962409 | Atomaton Check / signal-validation | `run list` | 1 |  |  |  |
| 51564962409 | Atomaton Check / signal-validation | `workflow run` | 1 |  |  |  |
| **51566527316#1** |  |  | 23 | 3 |  |  |
| 51566527316 | Atomaton Validate PR / machinery | `api repos/:repo/compare/4fba48ccf7baab1d9af8da31ea27590757220b75...3b0d32985d57bbcf4c2f6a06af43cdaf01728732` | 1 |  |  |  |
| 51566527316 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 51566527316 | Atomaton Validate PR / validate | `pr view` | 4 |  |  |  |
| 51566527316 | Atomaton Validate PR / validate | `api repos/:repo/commits/3b0d32985d57bbcf4c2f6a06af43cdaf01728732/check-runs` | 3 |  |  |  |
| 51566527316 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 51566527316 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 2 |  |  |  |
| 51566527316 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 2 |  |  |  |
| 51566527316 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 1 |  |  |  |
| 51566527316 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 51566527316 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 51566527316 | Atomaton Validate PR / validate | `api repos/:repo/compare/4fba48ccf7baab1d9af8da31ea27590757220b75...3b0d32985d57bbcf4c2f6a06af43cdaf01728732` | 1 |  |  |  |
| 51566527316 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/labels` | 1 |  |  |  |
| 51566527316 | Atomaton Validate PR / validate | `label create` | 1 |  |  |  |
| 51566527316 | Atomaton Validate PR / validate | `release download` | 1 |  |  |  |
| **51566872260#1** |  |  | 50 | 0 | 54 | 6 |
| 51566872260 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 51566872260 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| 51566872260 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 42 |  |  |  |
| 51566872260 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 51566872260 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 51566872260 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| **51568703051#1** |  |  | 14 | 1 |  |  |
| 51568703051 | Atomaton Manual Comment / parse | `run list` | 5 |  |  |  |
| 51568703051 | Atomaton Manual Comment / parse | `api repos/:repo/issues/:n/comments` | 2 |  |  |  |
| 51568703051 | Atomaton Manual Comment / parse | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 51568703051 | Atomaton Manual Comment / parse | `api repos/:repo/collaborators/yuma-seno/permission` | 1 |  |  |  |
| 51568703051 | Atomaton Manual Comment / parse | `api repos/:repo/issues/:n` | 1 |  |  |  |
| 51568703051 | Atomaton Manual Comment / parse | `api repos/:repo/issues/comments/:n` | 1 |  |  |  |
| 51568703051 | Atomaton Manual Comment / parse | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 51568703051 | Atomaton Manual Comment / parse | `pr view` | 1 |  |  |  |
| 51568703051 | Atomaton Manual Comment / parse | `workflow run` | 1 |  |  |  |
| **51568764176#1** |  |  | 18 | 6 |  |  |
| 51568764176 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 5 |  |  |  |
| 51568764176 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 51568764176 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 51568764176 | Atomaton Validate PR / validate | `api repos/:repo/commits/3b0d32985d57bbcf4c2f6a06af43cdaf01728732/check-runs` | 2 |  |  |  |
| 51568764176 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 51568764176 | Atomaton Validate PR / validate | `api repos/:repo/compare/4fba48ccf7baab1d9af8da31ea27590757220b75...3b0d32985d57bbcf4c2f6a06af43cdaf01728732` | 1 |  |  |  |
| 51568764176 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 51568764176 | Atomaton Validate PR / validate | `release download` | 1 |  |  |  |
| 51568764176 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
