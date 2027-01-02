# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2027-01-02.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 16 | 6.3% | 150 | 828 | 17 | 6.8 |
| Last 30 days | 1,308 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| Last year | 1,308 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| All time | 1,308 | 1.5% | 131 | 5,040 | 12 | 9.2 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,288 |
| `stopped` | 11 |
| `failed` | 9 |

## Last 7 days

13 sessions.

**Ran to an end without a report:** 3 of 12 sessions whose last run the core recorded as `completed` — 25%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**13,412,931 tokens** over 9 runs that reported them, **98.8% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**71.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,598,791 | 2,603,736 | 2,603,736 | 2,603,736 | 13,412,931 |
| messages per session | 71 | 83 | 94 | 94 | 871 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 7 | 53.8% |
| `engineer` | 6 | 46.2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `read` | 174 | 0 | 0 | 0% |
| `bash` | 72 | 4 | 0 | 5.6% |
| `grep` | 40 | 0 | 0 | 0% |
| `fetch` | 18 | 0 | 0 | 0% |
| `get_issue_comments` | 16 | 0 | 0 | 0% |
| `check_merge_readiness` | 12 | 0 | 0 | 0% |
| `load_skill` | 11 | 0 | 0 | 0% |
| `get_pr` | 9 | 0 | 0 | 0% |
| `commit_and_push` | 7 | 0 | 0 | 0% |
| `edit` | 6 | 0 | 0 | 0% |
| `get_check_runs` | 6 | 0 | 0 | 0% |
| `get_issue` | 5 | 0 | 0 | 0% |
| `hand_off_after_ci` | 4 | 0 | 0 | 0% |
| `list_workflow_runs` | 4 | 0 | 0 | 0% |
| `get_branch` | 3 | 0 | 0 | 0% |
| `get_pr_diff` | 2 | 0 | 0 | 0% |
| `get_workflow_run` | 2 | 0 | 0 | 0% |
| `delegate` | 1 | 0 | 0 | 0% |
| `glob` | 1 | 0 | 0 | 0% |
| `list` | 1 | 0 | 0 | 0% |
| `list_prs` | 1 | 0 | 0 | 0% |
| `search_issues` | 1 | 0 | 0 | 0% |
| `update_pr` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 52 | 72.2% |
| `edit` | 10 | 13.9% |
| `open` | 6 | 8.3% |
| `search` | 2 | 2.8% |
| `verify` | 2 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 9 | 81.8% |
| `testing` | 2 | 18.2% |

## Last 30 days

479 sessions.

**Ran to an end without a report:** 149 of 470 sessions whose last run the core recorded as `completed` — 31.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,079,675,303 tokens** over 533 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,546,549 | 11,212,471 | 68,943,594 | 1,079,675,303 |
| messages per session | 103 | 235 | 354 | 715 | 57,891 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 169 | 35.3% |
| `engineer` | 165 | 34.4% |
| `atomaton` | 113 | 23.6% |
| `designer` | 25 | 5.2% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,561 | 415 | 210 | 3.6% |
| `read` | 6,998 | 67 | 0 | 1% |
| `grep` | 2,083 | 22 | 0 | 1.1% |
| `edit` | 2,005 | 32 | 0 | 1.6% |
| `fetch` | 655 | 101 | 0 | 15.4% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 456 | 12 | 0 | 2.6% |
| `get_pr` | 392 | 1 | 0 | 0.3% |
| `get_issue` | 382 | 2 | 0 | 0.5% |
| `get_issue_comments` | 382 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 381 | 0 | 0 | 0% |
| `commit_and_push` | 352 | 21 | 0 | 6% |
| `list` | 346 | 4 | 0 | 1.2% |
| `load_skill` | 286 | 0 | 0 | 0% |
| `get_pr_diff` | 251 | 0 | 0 | 0% |
| `get_branch` | 246 | 2 | 0 | 0.8% |
| `create_pr` | 240 | 36 | 0 | 15% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 166 | 0 | 0 | 0% |
| `request_close_issue` | 163 | 0 | 0 | 0% |
| `merge_pr` | 156 | 2 | 0 | 1.3% |
| `update_pr` | 125 | 2 | 0 | 1.6% |
| `list_pr_review_comments` | 102 | 1 | 0 | 1% |
| `create_sub_issue` | 94 | 4 | 0 | 4.3% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `search_issues` | 64 | 0 | 0 | 0% |
| `launch_sub_agent` | 61 | 1 | 0 | 1.6% |
| `list_prs` | 49 | 0 | 0 | 0% |
| `merge_base_into_branch` | 39 | 4 | 0 | 10.3% |
| `search_code` | 36 | 0 | 0 | 0% |
| `delegate` | 27 | 1 | 0 | 3.7% |
| `sync_branch` | 24 | 6 | 0 | 25% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 17 | 7 | 0 | 41.2% |
| `delegate_readonly` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_large` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `get_workflow_run` | 4 | 0 | 0 | 0% |
| `hand_off_after_ci` | 4 | 0 | 0 | 0% |
| `list_workflow_runs` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,860 | 68% |
| `edit` | 1,791 | 15.5% |
| `search` | 983 | 8.5% |
| `open` | 605 | 5.2% |
| `verify` | 322 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 244 | 85.3% |
| `environment` | 10 | 3.5% |
| `vector-design` | 10 | 3.5% |
| `web-search` | 9 | 3.1% |
| `visual-design` | 5 | 1.7% |
| `invariant-shape` | 3 | 1% |
| `pipeline-setup` | 3 | 1% |
| `testing` | 2 | 0.7% |

## Last year

479 sessions.

**Ran to an end without a report:** 149 of 470 sessions whose last run the core recorded as `completed` — 31.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,079,675,303 tokens** over 533 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,546,549 | 11,212,471 | 68,943,594 | 1,079,675,303 |
| messages per session | 103 | 235 | 354 | 715 | 57,891 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 169 | 35.3% |
| `engineer` | 165 | 34.4% |
| `atomaton` | 113 | 23.6% |
| `designer` | 25 | 5.2% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,561 | 415 | 210 | 3.6% |
| `read` | 6,998 | 67 | 0 | 1% |
| `grep` | 2,083 | 22 | 0 | 1.1% |
| `edit` | 2,005 | 32 | 0 | 1.6% |
| `fetch` | 655 | 101 | 0 | 15.4% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 456 | 12 | 0 | 2.6% |
| `get_pr` | 392 | 1 | 0 | 0.3% |
| `get_issue` | 382 | 2 | 0 | 0.5% |
| `get_issue_comments` | 382 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 381 | 0 | 0 | 0% |
| `commit_and_push` | 352 | 21 | 0 | 6% |
| `list` | 346 | 4 | 0 | 1.2% |
| `load_skill` | 286 | 0 | 0 | 0% |
| `get_pr_diff` | 251 | 0 | 0 | 0% |
| `get_branch` | 246 | 2 | 0 | 0.8% |
| `create_pr` | 240 | 36 | 0 | 15% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 166 | 0 | 0 | 0% |
| `request_close_issue` | 163 | 0 | 0 | 0% |
| `merge_pr` | 156 | 2 | 0 | 1.3% |
| `update_pr` | 125 | 2 | 0 | 1.6% |
| `list_pr_review_comments` | 102 | 1 | 0 | 1% |
| `create_sub_issue` | 94 | 4 | 0 | 4.3% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `search_issues` | 64 | 0 | 0 | 0% |
| `launch_sub_agent` | 61 | 1 | 0 | 1.6% |
| `list_prs` | 49 | 0 | 0 | 0% |
| `merge_base_into_branch` | 39 | 4 | 0 | 10.3% |
| `search_code` | 36 | 0 | 0 | 0% |
| `delegate` | 27 | 1 | 0 | 3.7% |
| `sync_branch` | 24 | 6 | 0 | 25% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 17 | 7 | 0 | 41.2% |
| `delegate_readonly` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_large` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `get_workflow_run` | 4 | 0 | 0 | 0% |
| `hand_off_after_ci` | 4 | 0 | 0 | 0% |
| `list_workflow_runs` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,860 | 68% |
| `edit` | 1,791 | 15.5% |
| `search` | 983 | 8.5% |
| `open` | 605 | 5.2% |
| `verify` | 322 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 244 | 85.3% |
| `environment` | 10 | 3.5% |
| `vector-design` | 10 | 3.5% |
| `web-search` | 9 | 3.1% |
| `visual-design` | 5 | 1.7% |
| `invariant-shape` | 3 | 1% |
| `pipeline-setup` | 3 | 1% |
| `testing` | 2 | 0.7% |

## All time

532 sessions.

**Ran to an end without a report:** 149 of 470 sessions whose last run the core recorded as `completed` — 31.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 53 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,079,675,303 tokens** over 533 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,546,549 | 11,212,471 | 68,943,594 | 1,079,675,303 |
| messages per session | 92 | 231 | 353 | 715 | 58,166 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 196 | 36.8% |
| `reviewer` | 190 | 35.7% |
| `atomaton` | 113 | 21.2% |
| `designer` | 26 | 4.9% |
| `architect` | 7 | 1.3% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,561 | 415 | 210 | 3.6% |
| `read` | 6,998 | 67 | 0 | 1% |
| `grep` | 2,083 | 22 | 0 | 1.1% |
| `edit` | 2,005 | 32 | 0 | 1.6% |
| `fetch` | 655 | 101 | 0 | 15.4% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 456 | 12 | 0 | 2.6% |
| `get_pr` | 392 | 1 | 0 | 0.3% |
| `get_issue` | 382 | 2 | 0 | 0.5% |
| `get_issue_comments` | 382 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 381 | 0 | 0 | 0% |
| `commit_and_push` | 352 | 21 | 0 | 6% |
| `list` | 346 | 4 | 0 | 1.2% |
| `load_skill` | 286 | 0 | 0 | 0% |
| `get_pr_diff` | 251 | 0 | 0 | 0% |
| `get_branch` | 246 | 2 | 0 | 0.8% |
| `create_pr` | 240 | 36 | 0 | 15% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 166 | 0 | 0 | 0% |
| `request_close_issue` | 163 | 0 | 0 | 0% |
| `merge_pr` | 156 | 2 | 0 | 1.3% |
| `update_pr` | 125 | 2 | 0 | 1.6% |
| `list_pr_review_comments` | 102 | 1 | 0 | 1% |
| `create_sub_issue` | 94 | 4 | 0 | 4.3% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `search_issues` | 64 | 0 | 0 | 0% |
| `launch_sub_agent` | 61 | 1 | 0 | 1.6% |
| `list_prs` | 49 | 0 | 0 | 0% |
| `merge_base_into_branch` | 39 | 4 | 0 | 10.3% |
| `search_code` | 36 | 0 | 0 | 0% |
| `delegate` | 27 | 1 | 0 | 3.7% |
| `sync_branch` | 24 | 6 | 0 | 25% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 17 | 7 | 0 | 41.2% |
| `delegate_readonly` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_large` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `get_workflow_run` | 4 | 0 | 0 | 0% |
| `hand_off_after_ci` | 4 | 0 | 0 | 0% |
| `list_workflow_runs` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,860 | 68% |
| `edit` | 1,791 | 15.5% |
| `search` | 983 | 8.5% |
| `open` | 605 | 5.2% |
| `verify` | 322 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 244 | 85.3% |
| `environment` | 10 | 3.5% |
| `vector-design` | 10 | 3.5% |
| `web-search` | 9 | 3.1% |
| `visual-design` | 5 | 1.7% |
| `invariant-shape` | 3 | 1% |
| `pipeline-setup` | 3 | 1% |
| `testing` | 2 | 0.7% |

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
- `diagram`
- `explainer-video`
- `gh-actions-surface`
- `object-design`
- `on-demand-audit`
- `project-bootstrap`
- `reference-repos`
- `screenshot`
- `secrets-in-a-check`

## GitHub API calls

### By MCP tool, all records

A `@untrusted` row is counted from a file the run's shell commands can write.

| tool | times called | API calls | per call | by endpoint |
| --- | --- | --- | --- | --- |
| `atomaton-github-mcp/check_merge_readiness` | 12 | 100 | 8.3 | `api repos/:repo/pulls/:n/files` 15, `api repos/:repo/actions/runs` 12, `api repos/:repo/actions/workflows/atomaton-check.yml/runs` 12, `api repos/:repo/issues/:n/comments` 12, `api repos/:repo/rules/branches/main` 12, `pr view` 12, `api repos/:repo/commits/6d70355885d8020c19f69d4a25629db3eba7bdba/check-runs` 3, `api repos/:repo/commits/6e36149374070ddef512b42fb0dddec780c6d14c/check-runs` 3, `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` 3, `api repos/:repo/compare/main...6d70355885d8020c19f69d4a25629db3eba7bdba` 3, `api repos/:repo/compare/main...6e36149374070ddef512b42fb0dddec780c6d14c` 3, `api repos/:repo/compare/main...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` 3, `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/check-runs` 2, `api repos/:repo/compare/main...ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45` 2, `api repos/:repo/collaborators/yuma-seno/permission` 1, `api repos/:repo/commits/ee62126675cfe0fb9320455e03a22d4f88d33608/check-runs` 1, `api repos/:repo/compare/main...ee62126675cfe0fb9320455e03a22d4f88d33608` 1 |
| `atomaton-github-mcp/commit_and_push` | 7 | 78 | 11.1 | `api repos/:repo/issues/:n` 24, `api repos/:repo/issues/:n/comments` 23, `api repos/:repo/pulls/:n/files` 9, `pr list` 7, `run list` 7, `workflow run` 7, `api repos/:repo/collaborators/yuma-seno/permission` 1 |
| `atomaton-github-mcp/get_issue_comments` | 12 | 36 | 3.0 | `api graphql` 24, `issue view` 12 |
| `atomaton-search-mcp/search_issues` | 1 | 32 | 32.0 | `api repos/:repo/issues/comments` 27, `api repos/:repo/issues` 4, `api rate_limit` 1 |
| `atomaton-github-mcp/hand_off_after_ci` | 4 | 20 | 5.0 | `api repos/:repo/issues/:n` 8, `api repos/:repo/issues/:n/comments` 4, `issue comment` 4, `pr view` 4 |
| `atomaton-github-mcp/get_pr` | 15 | 15 | 1.0 | `pr view` 15 |
| `atomaton-github-mcp/get_issue` | 3 | 9 | 3.0 | `api graphql` 6, `issue view` 3 |
| `atomaton-github-mcp/get_pr_diff` | 7 | 8 | 1.1 | `api repos/:repo/pulls/:n` 7, `api repos/:repo/pulls/:n/files` 1 |
| `atomaton-github-mcp/get_check_runs` | 5 | 5 | 1.0 | `api repos/:repo/commits/atomaton/update-v0.45.55/check-runs` 2, `api repos/:repo/commits/atomaton/update-v0.45.53/check-runs` 1, `api repos/:repo/commits/atomaton/update-v0.45.56/check-runs` 1, `api repos/:repo/commits/atomaton/update-v0.46.0/check-runs` 1 |
| `atomaton-github-mcp/update_pr` | 1 | 5 | 5.0 | `api repos/:repo/collaborators` 1, `api repos/:repo/issues/:n` 1, `api repos/:repo/issues/:n/comments` 1, `pr edit` 1, `pr view` 1 |
| `atomaton-github-mcp/get_pr_reviews` | 4 | 4 | 1.0 | `pr view` 4 |
| `atomaton-github-mcp/list_workflow_runs` | 4 | 4 | 1.0 | `api repos/:repo/actions/runs` 4 |
| `atomaton-github-mcp/get_workflow_run` | 2 | 4 | 2.0 | `api repos/:repo/actions/runs/:n` 2, `api repos/:repo/actions/runs/:n/jobs` 2 |
| `atomaton-github-mcp/get_branch` | 3 | 3 | 1.0 | `api repos/:repo/branches/atomaton/update-v0.45.53` 1, `api repos/:repo/branches/atomaton/update-v0.45.56` 1, `api repos/:repo/branches/atomaton/update-v0.46.0` 1 |
| `atomaton-github-mcp/list_prs` | 1 | 2 | 2.0 | `api graphql` 1, `pr list` 1 |
| `atomaton-files-mcp/read` | 545 | 0 | 0.0 |  |
| `atomaton-shell-mcp/bash@untrusted` | 72 | 0 | 0.0 |  |
| `atomaton-files-mcp/grep` | 61 | 0 | 0.0 |  |
| `atomaton-files-mcp/read@untrusted` | 15 | 0 | 0.0 |  |
| `atomaton-web-mcp/fetch` | 13 | 0 | 0.0 |  |
| `atomaton-files-mcp/grep@untrusted` | 8 | 0 | 0.0 |  |
| `atomaton-files-mcp/edit` | 6 | 0 | 0.0 |  |
| `atomaton-files-mcp/glob` | 4 | 0 | 0.0 |  |
| `atomaton-delegate-mcp/delegate` | 1 | 0 | 0.0 |  |
| `atomaton-files-mcp/list@untrusted` | 1 | 0 | 0.0 |  |

### Last hour, all runs

| workflow | endpoint | calls |
| --- | --- | --- |
| **Atomaton Validate PR** | (all) | 139 |
| Atomaton Validate PR | `api repos/:repo/issues/:n/comments` | 26 |
| Atomaton Validate PR | `release download` | 25 |
| Atomaton Validate PR | `pr view` | 17 |
| Atomaton Validate PR | `run list` | 8 |
| Atomaton Validate PR | `api repos/:repo/commits/5cf3faf417d556e3a07a36e01745de7e2ae59a90/check-runs` | 6 |
| Atomaton Validate PR | `api repos/:repo/compare/7126e8697bae4c348758f0f98a280f9e4e66caa9...5cf3faf417d556e3a07a36e01745de7e2ae59a90` | 6 |
| Atomaton Validate PR | `api repos/:repo/issues/:n` | 6 |
| Atomaton Validate PR | `api repos/:repo/rules/branches/main` | 5 |
| Atomaton Validate PR | `issue list` | 5 |
| Atomaton Validate PR | `api graphql` | 4 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n` | 4 |
| Atomaton Validate PR | `api repos/:repo/commits/452336260dbb8b2df522c65390efc12509b87d96/check-runs` | 4 |
| Atomaton Validate PR | `api repos/:repo/compare/7126e8697bae4c348758f0f98a280f9e4e66caa9...452336260dbb8b2df522c65390efc12509b87d96` | 4 |
| Atomaton Validate PR | `workflow run` | 4 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n/jobs` | 3 |
| Atomaton Validate PR | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 3 |
| Atomaton Validate PR | `api repos/:repo/check-runs/:n` | 3 |
| Atomaton Validate PR | `api repos/:repo/check-runs` | 2 |
| Atomaton Validate PR | `workflow view` | 2 |
| Atomaton Validate PR | `api repos/:repo/commits/452336260dbb8b2df522c65390efc12509b87d96/statuses` | 1 |
| Atomaton Validate PR | `api repos/:repo/commits/5cf3faf417d556e3a07a36e01745de7e2ae59a90/statuses` | 1 |
| **Atomaton Patrol** | (all) | 98 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts/:n/zip` | 33 |
| Atomaton Patrol | `api graphql` | 19 |
| Atomaton Patrol | `api rate_limit` | 14 |
| Atomaton Patrol | `api repos/:repo/issues` | 8 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts` | 4 |
| Atomaton Patrol | `issue list` | 4 |
| Atomaton Patrol | `run list` | 4 |
| Atomaton Patrol | `api repos/:repo/actions/runs` | 2 |
| Atomaton Patrol | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 2 |
| Atomaton Patrol | `api repos/:repo/issues/:n` | 2 |
| Atomaton Patrol | `api repos/:repo/issues/comments` | 2 |
| Atomaton Patrol | `api repos/:repo/actions/runs/:n` | 1 |
| Atomaton Patrol | `api repos/:repo/commits/5cf3faf417d556e3a07a36e01745de7e2ae59a90/check-runs` | 1 |
| Atomaton Patrol | `api repos/:repo/issues/:n/comments` | 1 |
| Atomaton Patrol | `pr view` | 1 |
| **Atomaton Runner** | (all) | 93 |
| Atomaton Runner | `api repos/:repo/issues/:n` | 20 |
| Atomaton Runner | `api repos/:repo/issues/:n/comments` | 17 |
| Atomaton Runner | `api graphql` | 10 |
| Atomaton Runner | `pr view` | 8 |
| Atomaton Runner | `api repos/:repo/pulls/:n/files` | 4 |
| Atomaton Runner | `run list` | 4 |
| Atomaton Runner | `api repos/:repo/actions/runs` | 3 |
| Atomaton Runner | `api repos/:repo/issues/comments/:n` | 3 |
| Atomaton Runner | `api repos/:repo/pulls/:n` | 3 |
| Atomaton Runner | `api repos/:repo/rules/branches/main` | 3 |
| Atomaton Runner | `api rate_limit` | 2 |
| Atomaton Runner | `api repos/:repo/commits/5cf3faf417d556e3a07a36e01745de7e2ae59a90/check-runs` | 2 |
| Atomaton Runner | `issue view` | 2 |
| Atomaton Runner | `workflow run` | 2 |
| Atomaton Runner | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |
| Atomaton Runner | `api repos/:repo/collaborators` | 1 |
| Atomaton Runner | `api repos/:repo/commits/452336260dbb8b2df522c65390efc12509b87d96/check-runs` | 1 |
| Atomaton Runner | `api repos/:repo/compare/main...5cf3faf417d556e3a07a36e01745de7e2ae59a90` | 1 |
| Atomaton Runner | `api repos/:repo/issues/:n/labels` | 1 |
| Atomaton Runner | `api repos/:repo/pulls/:n/comments` | 1 |
| Atomaton Runner | `api repos/:repo/pulls/:n/reviews` | 1 |
| Atomaton Runner | `issue comment` | 1 |
| Atomaton Runner | `label create` | 1 |
| Atomaton Runner | `pr list` | 1 |
| **Atomaton Check** | (all) | 19 |
| Atomaton Check | `api repos/:repo/issues/:n` | 4 |
| Atomaton Check | `api repos/:repo/commits/:sha/branches-where-head` | 2 |
| Atomaton Check | `api repos/:repo/issues/:n/comments` | 2 |
| Atomaton Check | `api repos/:repo/pulls/:n/files` | 2 |
| Atomaton Check | `pr view` | 2 |
| Atomaton Check | `run list` | 2 |
| Atomaton Check | `workflow run` | 2 |
| Atomaton Check | `api repos/:repo/actions/runs/:n/jobs` | 1 |
| Atomaton Check | `api repos/:repo/commits/452336260dbb8b2df522c65390efc12509b87d96/check-runs` | 1 |
| Atomaton Check | `api repos/:repo/commits/5cf3faf417d556e3a07a36e01745de7e2ae59a90/check-runs` | 1 |
| **Atomaton Update** | (all) | 19 |
| Atomaton Update | `pr list` | 3 |
| Atomaton Update | `api repos/:repo/issues/:n` | 2 |
| Atomaton Update | `api repos/:repo/issues/:n/comments` | 2 |
| Atomaton Update | `release download` | 2 |
| Atomaton Update | `api rate_limit` | 1 |
| Atomaton Update | `api repos/:repo` | 1 |
| Atomaton Update | `api repos/:repo/contents/.github/workflows/atomaton-pr-entry.yml` | 1 |
| Atomaton Update | `api repos/:repo/pulls/:n/files` | 1 |
| Atomaton Update | `api repos/:repo/releases/latest` | 1 |
| Atomaton Update | `issue list` | 1 |
| Atomaton Update | `pr create` | 1 |
| Atomaton Update | `pr view` | 1 |
| Atomaton Update | `run list` | 1 |
| Atomaton Update | `workflow run` | 1 |
| **Atomaton New Release** | (all) | 4 |
| Atomaton New Release | `api rate_limit` | 1 |
| Atomaton New Release | `api repos/:repo/releases/latest` | 1 |
| Atomaton New Release | `pr list` | 1 |
| Atomaton New Release | `workflow run` | 1 |
| **Atomaton Deploy Entry** | (all) | 0 |

Total: 372 calls.

### By hour

| hour (UTC) | runs | calls | 304 | by workflow |
| --- | --- | --- | --- | --- |
| 2027-01-02 04:00 | 3 | 77 | 0 | Atomaton Patrol: 75, Atomaton New Release: 2 |
| 2027-01-02 05:00 | 3 | 60 | 0 | Atomaton Patrol: 58, Atomaton New Release: 2 |
| 2027-01-02 06:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2027-01-02 07:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2027-01-02 08:00 | 3 | 58 | 0 | Atomaton Patrol: 56, Atomaton New Release: 2 |
| 2027-01-02 09:00 | 13 | 372 | 41 | Atomaton Patrol: 98, Atomaton Validate PR: 139, Atomaton Check: 19, Atomaton Deploy Entry: 0, Atomaton Update: 19, Atomaton New Release: 4, Atomaton Runner: 93 |

### Quotas by hour

Lowest `remaining` / `limit` GitHub returned in the hour. Jobs read it now and then, not after every call, so the real low can be lower. `unknown`: not read in that hour. A quota is shared by everything that uses its token, so figures of two repositories are not to be added.

| hour (UTC) | github.token core | github.token graphql | github.token search | github.token code_search | ATOMATON_UPDATE_TOKEN core | ATOMATON_UPDATE_TOKEN graphql |
| --- | --- | --- | --- | --- | --- | --- |
| 2027-01-02 04:00 | 4807 / 5000 | 4966 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-02 05:00 | 4987 / 5000 | 4992 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-02 06:00 | 4994 / 5000 | 4993 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-02 07:00 | 4982 / 5000 | 4995 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-02 08:00 | 4988 / 5000 | 4992 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-02 09:00 | 4864 / 5000 | 4960 / 5000 | 30 / 30 | 10 / 10 | 4984 / 5000 | 4950 / 5000 |

### By run (latest 20)

| run | workflow / job | endpoint | calls | 304 | core.used Δ | graphql.used Δ |
| --- | --- | --- | --- | --- | --- | --- |
| **53261358089#1** |  |  | 21 | 0 | 5 | 0 |
| 53261358089 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53261358089 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53261358089 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53261358089 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53261358089 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53261358089 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 3 |  |  |  |
| 53261358089 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53261358089 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53261358089 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53261358089 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53264136226#1** |  |  | 36 | 0 | 5 | 5 |
| 53264136226 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53264136226 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53264136226 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53264136226 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53264136226 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53264136226 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53264136226 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53264136226 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53264136226 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 53264136226 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53264213562#1** |  |  | 2 | 0 |  |  |
| 53264213562 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53264213562 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **53266871162#1** |  |  | 21 | 0 | 5 | 0 |
| 53266871162 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53266871162 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53266871162 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53266871162 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53266871162 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53266871162 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 3 |  |  |  |
| 53266871162 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53266871162 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53266871162 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53266871162 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53270361340#1** |  |  | 36 | 0 | 6 | 8 |
| 53270361340 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53270361340 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53270361340 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53270361340 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53270361340 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53270361340 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53270361340 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53270361340 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53270361340 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 53270361340 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53270394005#1** |  |  | 2 | 0 |  |  |
| 53270394005 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53270394005 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **53272886878#1** |  |  | 20 | 0 | 8 | 2 |
| 53272886878 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53272886878 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53272886878 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53272886878 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53272886878 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53272886878 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53272886878 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53272886878 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 2 |  |  |  |
| 53272886878 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53272886878 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53276263467#1** |  |  | 37 | 0 | 12 | 7 |
| 53276263467 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53276263467 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53276263467 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53276263467 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53276263467 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53276263467 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53276263467 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53276263467 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 1 |  |  |  |
| 53276263467 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53276263467 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 53276263467 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53276325646#1** |  |  | 4 | 0 |  |  |
| 53276325646 | Atomaton New Release / notify | `api rate_limit` | 1 |  |  |  |
| 53276325646 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53276325646 | Atomaton New Release / notify | `pr list` | 1 |  |  |  |
| 53276325646 | Atomaton New Release / notify | `workflow run` | 1 |  |  |  |
| **53276373185#1** |  |  | 0 | 0 |  |  |
| **53276345529#1** |  |  | 19 | 1 |  |  |
| 53276345529 | Atomaton Update / update | `pr list` | 3 |  |  |  |
| 53276345529 | Atomaton Update / update | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53276345529 | Atomaton Update / update | `api repos/:repo/issues/:n/comments` | 2 |  |  |  |
| 53276345529 | Atomaton Update / update | `release download` | 2 |  |  |  |
| 53276345529 | Atomaton Update / update | `api rate_limit` | 1 |  |  |  |
| 53276345529 | Atomaton Update / update | `api repos/:repo` | 1 |  |  |  |
| 53276345529 | Atomaton Update / update | `api repos/:repo/contents/.github/workflows/atomaton-pr-entry.yml` | 1 |  |  |  |
| 53276345529 | Atomaton Update / update | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 53276345529 | Atomaton Update / update | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53276345529 | Atomaton Update / update | `issue list` | 1 |  |  |  |
| 53276345529 | Atomaton Update / update | `pr create` | 1 |  |  |  |
| 53276345529 | Atomaton Update / update | `pr view` | 1 |  |  |  |
| 53276345529 | Atomaton Update / update | `run list` | 1 |  |  |  |
| 53276345529 | Atomaton Update / update | `workflow run` | 1 |  |  |  |
| **53276381537#1** |  |  | 19 | 1 |  |  |
| 53276381537 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53276381537 | Atomaton Validate PR / machinery | `api repos/:repo/compare/7126e8697bae4c348758f0f98a280f9e4e66caa9...452336260dbb8b2df522c65390efc12509b87d96` | 1 |  |  |  |
| 53276381537 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53276381537 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53276381537 | Atomaton Validate PR / validate | `api repos/:repo/commits/452336260dbb8b2df522c65390efc12509b87d96/check-runs` | 2 |  |  |  |
| 53276381537 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53276381537 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53276381537 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 53276381537 | Atomaton Validate PR / validate | `api repos/:repo/compare/7126e8697bae4c348758f0f98a280f9e4e66caa9...452336260dbb8b2df522c65390efc12509b87d96` | 1 |  |  |  |
| 53276381537 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53276381537 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53276381537 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53276381537 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 53276381537 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **53276487172#1** |  |  | 10 | 0 |  |  |
| 53276487172 | Atomaton Check / atomaton-check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |  |  |  |
| 53276487172 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53276487172 | Atomaton Check / signal-validation | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53276487172 | Atomaton Check / signal-validation | `api repos/:repo/commits/452336260dbb8b2df522c65390efc12509b87d96/check-runs` | 1 |  |  |  |
| 53276487172 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53276487172 | Atomaton Check / signal-validation | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 53276487172 | Atomaton Check / signal-validation | `pr view` | 1 |  |  |  |
| 53276487172 | Atomaton Check / signal-validation | `run list` | 1 |  |  |  |
| 53276487172 | Atomaton Check / signal-validation | `workflow run` | 1 |  |  |  |
| **53277003876#1** |  |  | 34 | 8 |  |  |
| 53277003876 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53277003876 | Atomaton Validate PR / machinery | `api repos/:repo/compare/7126e8697bae4c348758f0f98a280f9e4e66caa9...452336260dbb8b2df522c65390efc12509b87d96` | 1 |  |  |  |
| 53277003876 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 11 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `api repos/:repo/commits/452336260dbb8b2df522c65390efc12509b87d96/check-runs` | 2 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 1 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `api repos/:repo/commits/452336260dbb8b2df522c65390efc12509b87d96/statuses` | 1 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `api repos/:repo/compare/7126e8697bae4c348758f0f98a280f9e4e66caa9...452336260dbb8b2df522c65390efc12509b87d96` | 1 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53277003876 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| **53277506109#1** |  |  | 19 | 1 |  |  |
| 53277506109 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53277506109 | Atomaton Validate PR / machinery | `api repos/:repo/compare/7126e8697bae4c348758f0f98a280f9e4e66caa9...5cf3faf417d556e3a07a36e01745de7e2ae59a90` | 1 |  |  |  |
| 53277506109 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53277506109 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53277506109 | Atomaton Validate PR / validate | `api repos/:repo/commits/5cf3faf417d556e3a07a36e01745de7e2ae59a90/check-runs` | 2 |  |  |  |
| 53277506109 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53277506109 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53277506109 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 53277506109 | Atomaton Validate PR / validate | `api repos/:repo/compare/7126e8697bae4c348758f0f98a280f9e4e66caa9...5cf3faf417d556e3a07a36e01745de7e2ae59a90` | 1 |  |  |  |
| 53277506109 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53277506109 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53277506109 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53277506109 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 53277506109 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **53277626776#1** |  |  | 9 | 0 |  |  |
| 53277626776 | Atomaton Check / atomaton-check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |  |  |  |
| 53277626776 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53277626776 | Atomaton Check / signal-validation | `api repos/:repo/commits/5cf3faf417d556e3a07a36e01745de7e2ae59a90/check-runs` | 1 |  |  |  |
| 53277626776 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53277626776 | Atomaton Check / signal-validation | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 53277626776 | Atomaton Check / signal-validation | `pr view` | 1 |  |  |  |
| 53277626776 | Atomaton Check / signal-validation | `run list` | 1 |  |  |  |
| 53277626776 | Atomaton Check / signal-validation | `workflow run` | 1 |  |  |  |
| **53277613296#1** |  |  | 18 | 1 |  |  |
| 53277613296 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53277613296 | Atomaton Validate PR / machinery | `api repos/:repo/compare/7126e8697bae4c348758f0f98a280f9e4e66caa9...5cf3faf417d556e3a07a36e01745de7e2ae59a90` | 1 |  |  |  |
| 53277613296 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53277613296 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53277613296 | Atomaton Validate PR / validate | `api repos/:repo/commits/5cf3faf417d556e3a07a36e01745de7e2ae59a90/check-runs` | 2 |  |  |  |
| 53277613296 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53277613296 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53277613296 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53277613296 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53277613296 | Atomaton Validate PR / validate | `api repos/:repo/compare/7126e8697bae4c348758f0f98a280f9e4e66caa9...5cf3faf417d556e3a07a36e01745de7e2ae59a90` | 1 |  |  |  |
| 53277613296 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53277613296 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53277613296 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| **53277126878#1** |  |  | 93 | 16 | 40 | 13 |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/issues/:n` | 20 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/issues/:n/comments` | 17 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api graphql` | 10 |  |  |  |
| 53277126878 | Atomaton Runner / run | `pr view` | 8 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/pulls/:n/files` | 4 |  |  |  |
| 53277126878 | Atomaton Runner / run | `run list` | 4 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/actions/runs` | 3 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/issues/comments/:n` | 3 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/pulls/:n` | 3 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/rules/branches/main` | 3 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api rate_limit` | 2 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/commits/5cf3faf417d556e3a07a36e01745de7e2ae59a90/check-runs` | 2 |  |  |  |
| 53277126878 | Atomaton Runner / run | `issue view` | 2 |  |  |  |
| 53277126878 | Atomaton Runner / run | `workflow run` | 2 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/collaborators` | 1 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/commits/452336260dbb8b2df522c65390efc12509b87d96/check-runs` | 1 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/compare/main...5cf3faf417d556e3a07a36e01745de7e2ae59a90` | 1 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/issues/:n/labels` | 1 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/pulls/:n/comments` | 1 |  |  |  |
| 53277126878 | Atomaton Runner / run | `api repos/:repo/pulls/:n/reviews` | 1 |  |  |  |
| 53277126878 | Atomaton Runner / run | `issue comment` | 1 |  |  |  |
| 53277126878 | Atomaton Runner / run | `label create` | 1 |  |  |  |
| 53277126878 | Atomaton Runner / run | `pr list` | 1 |  |  |  |
| **53278243165#1** |  |  | 49 | 13 |  |  |
| 53278243165 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53278243165 | Atomaton Validate PR / machinery | `api repos/:repo/compare/7126e8697bae4c348758f0f98a280f9e4e66caa9...5cf3faf417d556e3a07a36e01745de7e2ae59a90` | 1 |  |  |  |
| 53278243165 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 12 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `run list` | 8 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `api graphql` | 4 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 3 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `api repos/:repo/commits/5cf3faf417d556e3a07a36e01745de7e2ae59a90/check-runs` | 2 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `api repos/:repo/commits/5cf3faf417d556e3a07a36e01745de7e2ae59a90/statuses` | 1 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `api repos/:repo/compare/7126e8697bae4c348758f0f98a280f9e4e66caa9...5cf3faf417d556e3a07a36e01745de7e2ae59a90` | 1 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53278243165 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| **53279122032#1** |  |  | 61 | 0 | 34 | 2 |
| 53279122032 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53279122032 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53279122032 | Atomaton Patrol / patrol | `run list` | 4 |  |  |  |
| 53279122032 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53279122032 | Atomaton Patrol / patrol | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53279122032 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53279122032 | Atomaton Patrol / patrol | `api graphql` | 1 |  |  |  |
| 53279122032 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53279122032 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs/:n` | 1 |  |  |  |
| 53279122032 | Atomaton Patrol / patrol | `api repos/:repo/commits/5cf3faf417d556e3a07a36e01745de7e2ae59a90/check-runs` | 1 |  |  |  |
| 53279122032 | Atomaton Patrol / patrol | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53279122032 | Atomaton Patrol / patrol | `pr view` | 1 |  |  |  |
| 53279122032 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| 53279122032 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 32 |  |  |  |
| 53279122032 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53279122032 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53279122032 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
