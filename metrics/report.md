# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2027-01-02.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 13 | 0% | 139 | 828 | 20 | 6.6 |
| Last 30 days | 1,305 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| Last year | 1,305 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| All time | 1,305 | 1.5% | 131 | 5,040 | 12 | 9.2 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,286 |
| `stopped` | 11 |
| `failed` | 8 |

## Last 7 days

10 sessions.

**Ran to an end without a report:** 2 of 10 sessions whose last run the core recorded as `completed` — 20%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**13,412,931 tokens** over 9 runs that reported them, **98.8% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**71.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,598,791 | 2,603,736 | 2,603,736 | 2,603,736 | 13,412,931 |
| messages per session | 71 | 83 | 83 | 83 | 641 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 5 | 50% |
| `reviewer` | 5 | 50% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `read` | 107 | 0 | 0 | 0% |
| `bash` | 66 | 4 | 0 | 6.1% |
| `grep` | 32 | 0 | 0 | 0% |
| `check_merge_readiness` | 11 | 0 | 0 | 0% |
| `fetch` | 11 | 0 | 0 | 0% |
| `load_skill` | 11 | 0 | 0 | 0% |
| `get_issue_comments` | 9 | 0 | 0 | 0% |
| `get_pr` | 7 | 0 | 0 | 0% |
| `commit_and_push` | 6 | 0 | 0 | 0% |
| `get_check_runs` | 5 | 0 | 0 | 0% |
| `list_workflow_runs` | 4 | 0 | 0 | 0% |
| `get_branch` | 3 | 0 | 0 | 0% |
| `get_issue` | 3 | 0 | 0 | 0% |
| `hand_off_after_ci` | 3 | 0 | 0 | 0% |
| `get_workflow_run` | 2 | 0 | 0 | 0% |
| `delegate` | 1 | 0 | 0 | 0% |
| `edit` | 1 | 0 | 0 | 0% |
| `get_pr_diff` | 1 | 0 | 0 | 0% |
| `glob` | 1 | 0 | 0 | 0% |
| `list_prs` | 1 | 0 | 0 | 0% |
| `search_issues` | 1 | 0 | 0 | 0% |
| `update_pr` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 47 | 71.2% |
| `edit` | 10 | 15.2% |
| `open` | 6 | 9.1% |
| `search` | 2 | 3% |
| `verify` | 1 | 1.5% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 9 | 81.8% |
| `testing` | 2 | 18.2% |

## Last 30 days

476 sessions.

**Ran to an end without a report:** 148 of 468 sessions whose last run the core recorded as `completed` — 31.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,079,675,303 tokens** over 533 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,546,549 | 11,212,471 | 68,943,594 | 1,079,675,303 |
| messages per session | 104 | 235 | 354 | 715 | 57,661 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 167 | 35.1% |
| `engineer` | 164 | 34.5% |
| `atomaton` | 113 | 23.7% |
| `designer` | 25 | 5.3% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,555 | 415 | 210 | 3.6% |
| `read` | 6,931 | 67 | 0 | 1% |
| `grep` | 2,075 | 22 | 0 | 1.1% |
| `edit` | 2,000 | 32 | 0 | 1.6% |
| `fetch` | 648 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 455 | 12 | 0 | 2.6% |
| `get_pr` | 390 | 1 | 0 | 0.3% |
| `check_merge_readiness` | 380 | 0 | 0 | 0% |
| `get_issue` | 380 | 2 | 0 | 0.5% |
| `get_issue_comments` | 375 | 2 | 0 | 0.5% |
| `commit_and_push` | 351 | 21 | 0 | 6% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 286 | 0 | 0 | 0% |
| `get_pr_diff` | 250 | 0 | 0 | 0% |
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
| `list_workflow_runs` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `hand_off_after_ci` | 3 | 0 | 0 | 0% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,855 | 68% |
| `edit` | 1,791 | 15.5% |
| `search` | 983 | 8.5% |
| `open` | 605 | 5.2% |
| `verify` | 321 | 2.8% |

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

476 sessions.

**Ran to an end without a report:** 148 of 468 sessions whose last run the core recorded as `completed` — 31.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,079,675,303 tokens** over 533 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,546,549 | 11,212,471 | 68,943,594 | 1,079,675,303 |
| messages per session | 104 | 235 | 354 | 715 | 57,661 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 167 | 35.1% |
| `engineer` | 164 | 34.5% |
| `atomaton` | 113 | 23.7% |
| `designer` | 25 | 5.3% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,555 | 415 | 210 | 3.6% |
| `read` | 6,931 | 67 | 0 | 1% |
| `grep` | 2,075 | 22 | 0 | 1.1% |
| `edit` | 2,000 | 32 | 0 | 1.6% |
| `fetch` | 648 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 455 | 12 | 0 | 2.6% |
| `get_pr` | 390 | 1 | 0 | 0.3% |
| `check_merge_readiness` | 380 | 0 | 0 | 0% |
| `get_issue` | 380 | 2 | 0 | 0.5% |
| `get_issue_comments` | 375 | 2 | 0 | 0.5% |
| `commit_and_push` | 351 | 21 | 0 | 6% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 286 | 0 | 0 | 0% |
| `get_pr_diff` | 250 | 0 | 0 | 0% |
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
| `list_workflow_runs` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `hand_off_after_ci` | 3 | 0 | 0 | 0% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,855 | 68% |
| `edit` | 1,791 | 15.5% |
| `search` | 983 | 8.5% |
| `open` | 605 | 5.2% |
| `verify` | 321 | 2.8% |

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

527 sessions.

**Ran to an end without a report:** 148 of 468 sessions whose last run the core recorded as `completed` — 31.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 51 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,079,675,303 tokens** over 533 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,546,549 | 11,212,471 | 68,943,594 | 1,079,675,303 |
| messages per session | 93 | 231 | 353 | 715 | 57,926 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 195 | 37% |
| `reviewer` | 186 | 35.3% |
| `atomaton` | 113 | 21.4% |
| `designer` | 26 | 4.9% |
| `architect` | 7 | 1.3% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,555 | 415 | 210 | 3.6% |
| `read` | 6,931 | 67 | 0 | 1% |
| `grep` | 2,075 | 22 | 0 | 1.1% |
| `edit` | 2,000 | 32 | 0 | 1.6% |
| `fetch` | 648 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 455 | 12 | 0 | 2.6% |
| `get_pr` | 390 | 1 | 0 | 0.3% |
| `check_merge_readiness` | 380 | 0 | 0 | 0% |
| `get_issue` | 380 | 2 | 0 | 0.5% |
| `get_issue_comments` | 375 | 2 | 0 | 0.5% |
| `commit_and_push` | 351 | 21 | 0 | 6% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 286 | 0 | 0 | 0% |
| `get_pr_diff` | 250 | 0 | 0 | 0% |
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
| `list_workflow_runs` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `hand_off_after_ci` | 3 | 0 | 0 | 0% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,855 | 68% |
| `edit` | 1,791 | 15.5% |
| `search` | 983 | 8.5% |
| `open` | 605 | 5.2% |
| `verify` | 321 | 2.8% |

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
| `atomaton-github-mcp/commit_and_push` | 5 | 55 | 11.0 | `api repos/:repo/issues/:n` 16, `api repos/:repo/issues/:n/comments` 16, `api repos/:repo/pulls/:n/files` 7, `pr list` 5, `run list` 5, `workflow run` 5, `api repos/:repo/collaborators/yuma-seno/permission` 1 |
| `atomaton-search-mcp/search_issues` | 1 | 32 | 32.0 | `api repos/:repo/issues/comments` 27, `api repos/:repo/issues` 4, `api rate_limit` 1 |
| `atomaton-github-mcp/get_issue_comments` | 7 | 21 | 3.0 | `api graphql` 14, `issue view` 7 |
| `atomaton-github-mcp/get_pr` | 13 | 13 | 1.0 | `pr view` 13 |
| `atomaton-github-mcp/hand_off_after_ci` | 2 | 10 | 5.0 | `api repos/:repo/issues/:n` 4, `api repos/:repo/issues/:n/comments` 2, `issue comment` 2, `pr view` 2 |
| `atomaton-github-mcp/get_check_runs` | 5 | 5 | 1.0 | `api repos/:repo/commits/atomaton/update-v0.45.55/check-runs` 2, `api repos/:repo/commits/atomaton/update-v0.45.53/check-runs` 1, `api repos/:repo/commits/atomaton/update-v0.45.56/check-runs` 1, `api repos/:repo/commits/atomaton/update-v0.46.0/check-runs` 1 |
| `atomaton-github-mcp/get_pr_diff` | 5 | 5 | 1.0 | `api repos/:repo/pulls/:n` 5 |
| `atomaton-github-mcp/update_pr` | 1 | 5 | 5.0 | `api repos/:repo/collaborators` 1, `api repos/:repo/issues/:n` 1, `api repos/:repo/issues/:n/comments` 1, `pr edit` 1, `pr view` 1 |
| `atomaton-github-mcp/list_workflow_runs` | 4 | 4 | 1.0 | `api repos/:repo/actions/runs` 4 |
| `atomaton-github-mcp/get_workflow_run` | 2 | 4 | 2.0 | `api repos/:repo/actions/runs/:n` 2, `api repos/:repo/actions/runs/:n/jobs` 2 |
| `atomaton-github-mcp/get_branch` | 3 | 3 | 1.0 | `api repos/:repo/branches/atomaton/update-v0.45.53` 1, `api repos/:repo/branches/atomaton/update-v0.45.56` 1, `api repos/:repo/branches/atomaton/update-v0.46.0` 1 |
| `atomaton-github-mcp/get_pr_reviews` | 3 | 3 | 1.0 | `pr view` 3 |
| `atomaton-github-mcp/get_issue` | 1 | 3 | 3.0 | `api graphql` 2, `issue view` 1 |
| `atomaton-github-mcp/list_prs` | 1 | 2 | 2.0 | `api graphql` 1, `pr list` 1 |
| `atomaton-files-mcp/read` | 449 | 0 | 0.0 |  |
| `atomaton-shell-mcp/bash@untrusted` | 57 | 0 | 0.0 |  |
| `atomaton-files-mcp/grep` | 49 | 0 | 0.0 |  |
| `atomaton-files-mcp/read@untrusted` | 15 | 0 | 0.0 |  |
| `atomaton-web-mcp/fetch` | 10 | 0 | 0.0 |  |
| `atomaton-files-mcp/grep@untrusted` | 8 | 0 | 0.0 |  |
| `atomaton-files-mcp/glob` | 2 | 0 | 0.0 |  |
| `atomaton-delegate-mcp/delegate` | 1 | 0 | 0.0 |  |
| `atomaton-files-mcp/list@untrusted` | 1 | 0 | 0.0 |  |

### Last hour, all runs

| workflow | endpoint | calls |
| --- | --- | --- |
| **Atomaton Validate PR** | (all) | 71 |
| Atomaton Validate PR | `release download` | 15 |
| Atomaton Validate PR | `api repos/:repo/issues/:n/comments` | 12 |
| Atomaton Validate PR | `pr view` | 10 |
| Atomaton Validate PR | `api repos/:repo/commits/42bd89527b338950d1bac3832fce98fe365e9342/check-runs` | 4 |
| Atomaton Validate PR | `api repos/:repo/compare/b12de2a80c335e6814e03e38693eb4774f5f78a9...42bd89527b338950d1bac3832fce98fe365e9342` | 4 |
| Atomaton Validate PR | `api repos/:repo/issues/:n` | 3 |
| Atomaton Validate PR | `api repos/:repo/rules/branches/main` | 3 |
| Atomaton Validate PR | `issue list` | 3 |
| Atomaton Validate PR | `workflow run` | 3 |
| Atomaton Validate PR | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 2 |
| Atomaton Validate PR | `api repos/:repo/check-runs` | 2 |
| Atomaton Validate PR | `api repos/:repo/commits/9d06afcf1019440651e5c59570707b80b5111fed/check-runs` | 2 |
| Atomaton Validate PR | `api repos/:repo/compare/b12de2a80c335e6814e03e38693eb4774f5f78a9...9d06afcf1019440651e5c59570707b80b5111fed` | 2 |
| Atomaton Validate PR | `workflow view` | 2 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n` | 1 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n/jobs` | 1 |
| Atomaton Validate PR | `api repos/:repo/check-runs/:n` | 1 |
| Atomaton Validate PR | `api repos/:repo/commits/42bd89527b338950d1bac3832fce98fe365e9342/statuses` | 1 |
| **Atomaton Patrol** | (all) | 63 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts/:n/zip` | 19 |
| Atomaton Patrol | `api graphql` | 18 |
| Atomaton Patrol | `api rate_limit` | 11 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts` | 4 |
| Atomaton Patrol | `api repos/:repo/issues` | 4 |
| Atomaton Patrol | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 2 |
| Atomaton Patrol | `api repos/:repo/issues/comments` | 2 |
| Atomaton Patrol | `issue list` | 2 |
| Atomaton Patrol | `api repos/:repo/actions/runs` | 1 |
| **Atomaton Update** | (all) | 21 |
| Atomaton Update | `api repos/:repo/issues/:n/comments` | 3 |
| Atomaton Update | `pr list` | 3 |
| Atomaton Update | `api repos/:repo/issues/:n` | 2 |
| Atomaton Update | `release download` | 2 |
| Atomaton Update | `api rate_limit` | 1 |
| Atomaton Update | `api repos/:repo` | 1 |
| Atomaton Update | `api repos/:repo/contents/.github/workflows/atomaton-pr-entry.yml` | 1 |
| Atomaton Update | `api repos/:repo/pulls/:n/files` | 1 |
| Atomaton Update | `api repos/:repo/releases/latest` | 1 |
| Atomaton Update | `issue comment` | 1 |
| Atomaton Update | `issue list` | 1 |
| Atomaton Update | `pr create` | 1 |
| Atomaton Update | `pr view` | 1 |
| Atomaton Update | `run list` | 1 |
| Atomaton Update | `workflow run` | 1 |
| **Atomaton Check** | (all) | 10 |
| Atomaton Check | `api repos/:repo/issues/:n` | 2 |
| Atomaton Check | `api repos/:repo/issues/:n/comments` | 2 |
| Atomaton Check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |
| Atomaton Check | `api repos/:repo/commits/42bd89527b338950d1bac3832fce98fe365e9342/check-runs` | 1 |
| Atomaton Check | `api repos/:repo/pulls/:n/files` | 1 |
| Atomaton Check | `pr view` | 1 |
| Atomaton Check | `run list` | 1 |
| Atomaton Check | `workflow run` | 1 |
| **Atomaton New Release** | (all) | 6 |
| Atomaton New Release | `api repos/:repo/releases/latest` | 2 |
| Atomaton New Release | `api rate_limit` | 1 |
| Atomaton New Release | `issue list` | 1 |
| Atomaton New Release | `pr list` | 1 |
| Atomaton New Release | `workflow run` | 1 |
| **Atomaton Deploy Entry** | (all) | 0 |

Total: 171 calls.

### By hour

| hour (UTC) | runs | calls | 304 | by workflow |
| --- | --- | --- | --- | --- |
| 2027-01-01 22:00 | 8 | 143 | 8 | Atomaton Validate PR: 43, Atomaton PR Closed: 14, Atomaton Patrol: 74, Atomaton Deploy Entry: 1, Atomaton Deploy: 1, Atomaton Check: 8, Atomaton New Release: 2 |
| 2027-01-01 23:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2027-01-02 00:00 | 8 | 105 | 2 | Atomaton Patrol: 57, Atomaton New Release: 6, Atomaton Validate PR: 19, Atomaton Check: 0, Atomaton Deploy Entry: 0, Atomaton Update: 23 |
| 2027-01-02 01:00 | 8 | 146 | 9 | Atomaton Validate PR: 43, Atomaton PR Closed: 14, Atomaton Deploy Entry: 1, Atomaton Deploy: 1, Atomaton Check: 10, Atomaton Patrol: 75, Atomaton New Release: 2 |
| 2027-01-02 02:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2027-01-02 03:00 | 10 | 171 | 12 | Atomaton Patrol: 63, Atomaton Validate PR: 71, Atomaton Update: 21, Atomaton Check: 10, Atomaton New Release: 6, Atomaton Deploy Entry: 0 |

### Quotas by hour

Lowest `remaining` / `limit` GitHub returned in the hour. Jobs read it now and then, not after every call, so the real low can be lower. `unknown`: not read in that hour. A quota is shared by everything that uses its token, so figures of two repositories are not to be added.

| hour (UTC) | github.token core | github.token graphql | github.token search | github.token code_search | ATOMATON_UPDATE_TOKEN core | ATOMATON_UPDATE_TOKEN graphql |
| --- | --- | --- | --- | --- | --- | --- |
| 2027-01-01 22:00 | 4943 / 5000 | 4984 / 5000 | 30 / 30 | 10 / 10 | 4922 / 5000 | 4872 / 5000 |
| 2027-01-01 23:00 | 4970 / 5000 | 4983 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-02 00:00 | 4988 / 5000 | 4994 / 5000 | 30 / 30 | 10 / 10 | 4962 / 5000 | 4964 / 5000 |
| 2027-01-02 01:00 | 4920 / 5000 | 4977 / 5000 | 30 / 30 | 10 / 10 | 4938 / 5000 | 4910 / 5000 |
| 2027-01-02 02:00 | 4983 / 5000 | 4995 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-02 03:00 | 4898 / 5000 | 4982 / 5000 | 30 / 30 | 10 / 10 | 4789 / 5000 | 4905 / 5000 |

### By run (latest 20)

| run | workflow / job | endpoint | calls | 304 | core.used Δ | graphql.used Δ |
| --- | --- | --- | --- | --- | --- | --- |
| **53226634005#1** |  |  | 43 | 7 |  |  |
| 53226634005 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53226634005 | Atomaton Validate PR / machinery | `api repos/:repo/compare/09100fae5a3ed06e0e11a5548775e694b038f2f0...8d4cdd558ea155ae7129ad3d835ee2993f513df2` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 6 |  |  |  |
| 53226634005 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 53226634005 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53226634005 | Atomaton Validate PR / validate | `api repos/:repo/commits/8d4cdd558ea155ae7129ad3d835ee2993f513df2/check-runs` | 2 |  |  |  |
| 53226634005 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53226634005 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / validate | `api repos/:repo/commits/8d4cdd558ea155ae7129ad3d835ee2993f513df2/statuses` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / validate | `api repos/:repo/compare/09100fae5a3ed06e0e11a5548775e694b038f2f0...8d4cdd558ea155ae7129ad3d835ee2993f513df2` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `api repos/:repo/issues/:n/comments` | 2 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `pr view` | 2 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `api rate_limit` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `api repos/:repo/commits/8d4cdd558ea155ae7129ad3d835ee2993f513df2/check-runs` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `api repos/:repo/commits/8d4cdd558ea155ae7129ad3d835ee2993f513df2/statuses` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `api repos/:repo/compare/main...8d4cdd558ea155ae7129ad3d835ee2993f513df2` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `api repos/:repo/pulls` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53226634005 | Atomaton Validate PR / auto-merge | `pr merge` | 1 |  |  |  |
| **53226841001#1** |  |  | 14 | 1 |  |  |
| 53226841001 | Atomaton PR Closed / freeze-guard | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53226841001 | Atomaton PR Closed / freeze-guard | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53226841001 | Atomaton PR Closed / reinvoke-origin-agent | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53226841001 | Atomaton PR Closed / reinvoke-origin-agent | `api repos/:repo/issues/:n/comments` | 2 |  |  |  |
| 53226841001 | Atomaton PR Closed / reinvoke-origin-agent | `api repos/:repo/pulls/:n` | 1 |  |  |  |
| 53226841001 | Atomaton PR Closed / reinvoke-origin-agent | `pr view` | 1 |  |  |  |
| 53226841001 | Atomaton PR Closed / stop-run | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53226841001 | Atomaton PR Closed / strip-turn-labels | `api repos/:repo/commits/8d4cdd558ea155ae7129ad3d835ee2993f513df2/check-runs` | 1 |  |  |  |
| 53226841001 | Atomaton PR Closed / strip-turn-labels | `api repos/:repo/issues/:n` | 1 |  |  |  |
| 53226841001 | Atomaton PR Closed / strip-turn-labels | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53226841001 | Atomaton PR Closed / strip-turn-labels | `pr view` | 1 |  |  |  |
| **53226840931#1** |  |  | 1 | 0 |  |  |
| 53226840931 | Atomaton Deploy Entry / hand-off | `workflow run` | 1 |  |  |  |
| **53226886871#1** |  |  | 1 | 0 |  |  |
| 53226886871 | Atomaton Deploy / plan-deploy | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| **53227341450#1** |  |  | 55 | 0 | 27 | 5 |
| 53227341450 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53227341450 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53227341450 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53227341450 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53227341450 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53227341450 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 19 |  |  |  |
| 53227341450 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53227341450 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53227341450 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53227341450 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 53227341450 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53227422246#1** |  |  | 2 | 0 |  |  |
| 53227422246 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53227422246 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **53230409002#1** |  |  | 20 | 0 | 4 | 0 |
| 53230409002 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53230409002 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53230409002 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53230409002 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 2 |  |  |  |
| 53230409002 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53230409002 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53230409002 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53230409002 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53230409002 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53230409002 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53233913206#1** |  |  | 37 | 0 | 4 | 4 |
| 53233913206 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53233913206 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53233913206 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53233913206 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 1 |  |  |  |
| 53233913206 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53233913206 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53233913206 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53233913206 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53233913206 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53233913206 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 53233913206 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53234032809#1** |  |  | 2 | 0 |  |  |
| 53234032809 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53234032809 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **53236544026#1** |  |  | 20 | 0 | 4 | 1 |
| 53236544026 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53236544026 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53236544026 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 2 |  |  |  |
| 53236544026 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53236544026 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53236544026 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53236544026 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53236544026 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53236544026 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53236544026 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53240059329#1** |  |  | 38 | 0 | 5 | 5 |
| 53240059329 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53240059329 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53240059329 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53240059329 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53240059329 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53240059329 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53240059329 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53240059329 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 2 |  |  |  |
| 53240059329 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53240059329 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 53240059329 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53240113413#1** |  |  | 2 | 0 |  |  |
| 53240113413 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53240113413 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **53241543888#1** |  |  | 4 | 0 |  |  |
| 53241543888 | Atomaton New Release / notify | `api rate_limit` | 1 |  |  |  |
| 53241543888 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53241543888 | Atomaton New Release / notify | `pr list` | 1 |  |  |  |
| 53241543888 | Atomaton New Release / notify | `workflow run` | 1 |  |  |  |
| **53241611436#1** |  |  | 0 | 0 |  |  |
| **53241566012#1** |  |  | 21 | 1 |  |  |
| 53241566012 | Atomaton Update / update | `api repos/:repo/issues/:n/comments` | 3 |  |  |  |
| 53241566012 | Atomaton Update / update | `pr list` | 3 |  |  |  |
| 53241566012 | Atomaton Update / update | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53241566012 | Atomaton Update / update | `release download` | 2 |  |  |  |
| 53241566012 | Atomaton Update / update | `api rate_limit` | 1 |  |  |  |
| 53241566012 | Atomaton Update / update | `api repos/:repo` | 1 |  |  |  |
| 53241566012 | Atomaton Update / update | `api repos/:repo/contents/.github/workflows/atomaton-pr-entry.yml` | 1 |  |  |  |
| 53241566012 | Atomaton Update / update | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 53241566012 | Atomaton Update / update | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53241566012 | Atomaton Update / update | `issue comment` | 1 |  |  |  |
| 53241566012 | Atomaton Update / update | `issue list` | 1 |  |  |  |
| 53241566012 | Atomaton Update / update | `pr create` | 1 |  |  |  |
| 53241566012 | Atomaton Update / update | `pr view` | 1 |  |  |  |
| 53241566012 | Atomaton Update / update | `run list` | 1 |  |  |  |
| 53241566012 | Atomaton Update / update | `workflow run` | 1 |  |  |  |
| **53241622660#1** |  |  | 19 | 1 |  |  |
| 53241622660 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53241622660 | Atomaton Validate PR / machinery | `api repos/:repo/compare/b12de2a80c335e6814e03e38693eb4774f5f78a9...42bd89527b338950d1bac3832fce98fe365e9342` | 1 |  |  |  |
| 53241622660 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53241622660 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53241622660 | Atomaton Validate PR / validate | `api repos/:repo/commits/42bd89527b338950d1bac3832fce98fe365e9342/check-runs` | 2 |  |  |  |
| 53241622660 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53241622660 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53241622660 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 53241622660 | Atomaton Validate PR / validate | `api repos/:repo/compare/b12de2a80c335e6814e03e38693eb4774f5f78a9...42bd89527b338950d1bac3832fce98fe365e9342` | 1 |  |  |  |
| 53241622660 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53241622660 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53241622660 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53241622660 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 53241622660 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **53241748389#1** |  |  | 10 | 1 |  |  |
| 53241748389 | Atomaton Check / atomaton-check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |  |  |  |
| 53241748389 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53241748389 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n/comments` | 2 |  |  |  |
| 53241748389 | Atomaton Check / signal-validation | `api repos/:repo/commits/42bd89527b338950d1bac3832fce98fe365e9342/check-runs` | 1 |  |  |  |
| 53241748389 | Atomaton Check / signal-validation | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 53241748389 | Atomaton Check / signal-validation | `pr view` | 1 |  |  |  |
| 53241748389 | Atomaton Check / signal-validation | `run list` | 1 |  |  |  |
| 53241748389 | Atomaton Check / signal-validation | `workflow run` | 1 |  |  |  |
| **53242251602#1** |  |  | 33 | 8 |  |  |
| 53242251602 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53242251602 | Atomaton Validate PR / machinery | `api repos/:repo/compare/b12de2a80c335e6814e03e38693eb4774f5f78a9...42bd89527b338950d1bac3832fce98fe365e9342` | 1 |  |  |  |
| 53242251602 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 10 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `api repos/:repo/commits/42bd89527b338950d1bac3832fce98fe365e9342/check-runs` | 2 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 1 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `api repos/:repo/commits/42bd89527b338950d1bac3832fce98fe365e9342/statuses` | 1 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `api repos/:repo/compare/b12de2a80c335e6814e03e38693eb4774f5f78a9...42bd89527b338950d1bac3832fce98fe365e9342` | 1 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53242251602 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| **53242753401#1** |  |  | 19 | 1 |  |  |
| 53242753401 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53242753401 | Atomaton Validate PR / machinery | `api repos/:repo/compare/b12de2a80c335e6814e03e38693eb4774f5f78a9...9d06afcf1019440651e5c59570707b80b5111fed` | 1 |  |  |  |
| 53242753401 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53242753401 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53242753401 | Atomaton Validate PR / validate | `api repos/:repo/commits/9d06afcf1019440651e5c59570707b80b5111fed/check-runs` | 2 |  |  |  |
| 53242753401 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53242753401 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53242753401 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 53242753401 | Atomaton Validate PR / validate | `api repos/:repo/compare/b12de2a80c335e6814e03e38693eb4774f5f78a9...9d06afcf1019440651e5c59570707b80b5111fed` | 1 |  |  |  |
| 53242753401 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53242753401 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53242753401 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53242753401 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 53242753401 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **53242783696#1** |  |  | 25 | 0 | 20 | 1 |
| 53242783696 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53242783696 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 17 |  |  |  |
| 53242783696 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53242783696 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53242783696 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53242783696 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
