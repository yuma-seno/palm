# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2027-01-01.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 7 | 0% | 150 | 828 | 23 | 6.6 |
| Last 30 days | 1,299 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| Last year | 1,299 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| All time | 1,299 | 1.5% | 131 | 5,040 | 12 | 9.2 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,280 |
| `stopped` | 11 |
| `failed` | 8 |

## Last 7 days

6 sessions.

**Ran to an end without a report:** 0 of 6 sessions whose last run the core recorded as `completed` — 0%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**8,887,099 tokens** over 6 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**78.5% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,629,889 | 2,603,736 | 2,603,736 | 2,603,736 | 8,887,099 |
| messages per session | 71 | 83 | 83 | 83 | 385 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 3 | 50% |
| `reviewer` | 3 | 50% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `read` | 69 | 0 | 0 | 0% |
| `bash` | 42 | 3 | 0 | 7.1% |
| `grep` | 12 | 0 | 0 | 0% |
| `fetch` | 10 | 0 | 0 | 0% |
| `check_merge_readiness` | 9 | 0 | 0 | 0% |
| `load_skill` | 8 | 0 | 0 | 0% |
| `get_check_runs` | 4 | 0 | 0 | 0% |
| `get_pr` | 4 | 0 | 0 | 0% |
| `list_workflow_runs` | 4 | 0 | 0 | 0% |
| `commit_and_push` | 3 | 0 | 0 | 0% |
| `get_issue_comments` | 3 | 0 | 0 | 0% |
| `get_branch` | 2 | 0 | 0 | 0% |
| `get_workflow_run` | 2 | 0 | 0 | 0% |
| `delegate` | 1 | 0 | 0 | 0% |
| `list_prs` | 1 | 0 | 0 | 0% |
| `search_issues` | 1 | 0 | 0 | 0% |
| `update_pr` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 38 | 90.5% |
| `edit` | 4 | 9.5% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 6 | 75% |
| `testing` | 2 | 25% |

## Last 30 days

472 sessions.

**Ran to an end without a report:** 146 of 464 sessions whose last run the core recorded as `completed` — 31.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,075,149,471 tokens** over 530 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,551,231 | 11,212,471 | 68,943,594 | 1,075,149,471 |
| messages per session | 106 | 235 | 354 | 715 | 57,405 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 165 | 35% |
| `engineer` | 162 | 34.3% |
| `atomaton` | 113 | 23.9% |
| `designer` | 25 | 5.3% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,531 | 414 | 210 | 3.6% |
| `read` | 6,893 | 67 | 0 | 1% |
| `grep` | 2,055 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 647 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 454 | 12 | 0 | 2.6% |
| `get_pr` | 387 | 1 | 0 | 0.3% |
| `check_merge_readiness` | 378 | 0 | 0 | 0% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `get_issue_comments` | 369 | 2 | 0 | 0.5% |
| `commit_and_push` | 348 | 21 | 0 | 6% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 283 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 245 | 2 | 0 | 0.8% |
| `create_pr` | 240 | 36 | 0 | 15% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 165 | 0 | 0 | 0% |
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
| `get_job_log` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,846 | 68% |
| `edit` | 1,785 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 241 | 85.2% |
| `environment` | 10 | 3.5% |
| `vector-design` | 10 | 3.5% |
| `web-search` | 9 | 3.2% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |
| `testing` | 2 | 0.7% |

## Last year

472 sessions.

**Ran to an end without a report:** 146 of 464 sessions whose last run the core recorded as `completed` — 31.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,075,149,471 tokens** over 530 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,551,231 | 11,212,471 | 68,943,594 | 1,075,149,471 |
| messages per session | 106 | 235 | 354 | 715 | 57,405 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 165 | 35% |
| `engineer` | 162 | 34.3% |
| `atomaton` | 113 | 23.9% |
| `designer` | 25 | 5.3% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,531 | 414 | 210 | 3.6% |
| `read` | 6,893 | 67 | 0 | 1% |
| `grep` | 2,055 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 647 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 454 | 12 | 0 | 2.6% |
| `get_pr` | 387 | 1 | 0 | 0.3% |
| `check_merge_readiness` | 378 | 0 | 0 | 0% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `get_issue_comments` | 369 | 2 | 0 | 0.5% |
| `commit_and_push` | 348 | 21 | 0 | 6% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 283 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 245 | 2 | 0 | 0.8% |
| `create_pr` | 240 | 36 | 0 | 15% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 165 | 0 | 0 | 0% |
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
| `get_job_log` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,846 | 68% |
| `edit` | 1,785 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 241 | 85.2% |
| `environment` | 10 | 3.5% |
| `vector-design` | 10 | 3.5% |
| `web-search` | 9 | 3.2% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |
| `testing` | 2 | 0.7% |

## All time

516 sessions.

**Ran to an end without a report:** 146 of 464 sessions whose last run the core recorded as `completed` — 31.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 44 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,075,149,471 tokens** over 530 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,551,231 | 11,212,471 | 68,943,594 | 1,075,149,471 |
| messages per session | 95 | 231 | 353 | 715 | 57,635 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 193 | 37.4% |
| `reviewer` | 177 | 34.3% |
| `atomaton` | 113 | 21.9% |
| `designer` | 26 | 5% |
| `architect` | 7 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,531 | 414 | 210 | 3.6% |
| `read` | 6,893 | 67 | 0 | 1% |
| `grep` | 2,055 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 647 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 454 | 12 | 0 | 2.6% |
| `get_pr` | 387 | 1 | 0 | 0.3% |
| `check_merge_readiness` | 378 | 0 | 0 | 0% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `get_issue_comments` | 369 | 2 | 0 | 0.5% |
| `commit_and_push` | 348 | 21 | 0 | 6% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 283 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 245 | 2 | 0 | 0.8% |
| `create_pr` | 240 | 36 | 0 | 15% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 165 | 0 | 0 | 0% |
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
| `get_job_log` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,846 | 68% |
| `edit` | 1,785 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 241 | 85.2% |
| `environment` | 10 | 3.5% |
| `vector-design` | 10 | 3.5% |
| `web-search` | 9 | 3.2% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |
| `testing` | 2 | 0.7% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

| last seen | server | reports | sessions | problem |
| --- | --- | ---: | ---: | --- |
| 2027-01-01 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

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
| `atomaton-github-mcp/check_merge_readiness` | 6 | 48 | 8.0 | `api repos/:repo/actions/runs` 6, `api repos/:repo/actions/workflows/atomaton-check.yml/runs` 6, `api repos/:repo/issues/:n/comments` 6, `api repos/:repo/pulls/:n/files` 6, `api repos/:repo/rules/branches/main` 6, `pr view` 6, `api repos/:repo/commits/6e36149374070ddef512b42fb0dddec780c6d14c/check-runs` 3, `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` 3, `api repos/:repo/compare/main...6e36149374070ddef512b42fb0dddec780c6d14c` 3, `api repos/:repo/compare/main...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` 3 |
| `atomaton-search-mcp/search_issues` | 1 | 32 | 32.0 | `api repos/:repo/issues/comments` 27, `api repos/:repo/issues` 4, `api rate_limit` 1 |
| `atomaton-github-mcp/commit_and_push` | 3 | 28 | 9.3 | `api repos/:repo/issues/:n` 8, `api repos/:repo/issues/:n/comments` 8, `api repos/:repo/pulls/:n/files` 3, `pr list` 3, `run list` 3, `workflow run` 3 |
| `atomaton-github-mcp/get_issue_comments` | 3 | 9 | 3.0 | `api graphql` 6, `issue view` 3 |
| `atomaton-github-mcp/get_pr` | 6 | 6 | 1.0 | `pr view` 6 |
| `atomaton-github-mcp/update_pr` | 1 | 5 | 5.0 | `api repos/:repo/collaborators` 1, `api repos/:repo/issues/:n` 1, `api repos/:repo/issues/:n/comments` 1, `pr edit` 1, `pr view` 1 |
| `atomaton-github-mcp/get_workflow_run` | 2 | 4 | 2.0 | `api repos/:repo/actions/runs/:n` 2, `api repos/:repo/actions/runs/:n/jobs` 2 |
| `atomaton-github-mcp/get_check_runs` | 3 | 3 | 1.0 | `api repos/:repo/commits/atomaton/update-v0.45.55/check-runs` 2, `api repos/:repo/commits/atomaton/update-v0.45.53/check-runs` 1 |
| `atomaton-github-mcp/get_pr_diff` | 2 | 2 | 1.0 | `api repos/:repo/pulls/:n` 2 |
| `atomaton-github-mcp/get_pr_reviews` | 2 | 2 | 1.0 | `pr view` 2 |
| `atomaton-github-mcp/list_workflow_runs` | 2 | 2 | 1.0 | `api repos/:repo/actions/runs` 2 |
| `atomaton-github-mcp/list_prs` | 1 | 2 | 2.0 | `api graphql` 1, `pr list` 1 |
| `atomaton-github-mcp/get_branch` | 1 | 1 | 1.0 | `api repos/:repo/branches/atomaton/update-v0.45.53` 1 |
| `atomaton-files-mcp/read` | 235 | 0 | 0.0 |  |
| `atomaton-shell-mcp/bash@untrusted` | 42 | 0 | 0.0 |  |
| `atomaton-files-mcp/grep` | 16 | 0 | 0.0 |  |
| `atomaton-files-mcp/read@untrusted` | 15 | 0 | 0.0 |  |
| `atomaton-web-mcp/fetch` | 10 | 0 | 0.0 |  |
| `atomaton-files-mcp/grep@untrusted` | 8 | 0 | 0.0 |  |
| `atomaton-delegate-mcp/delegate` | 1 | 0 | 0.0 |  |
| `atomaton-files-mcp/glob` | 1 | 0 | 0.0 |  |
| `atomaton-files-mcp/list@untrusted` | 1 | 0 | 0.0 |  |

### Last hour, all runs

| workflow | endpoint | calls |
| --- | --- | --- |
| **Atomaton Runner** | (all) | 146 |
| Atomaton Runner | `api repos/:repo/issues/:n/comments` | 56 |
| Atomaton Runner | `api repos/:repo/issues/:n` | 25 |
| Atomaton Runner | `run list` | 17 |
| Atomaton Runner | `pr view` | 8 |
| Atomaton Runner | `api graphql` | 5 |
| Atomaton Runner | `api repos/:repo/pulls/:n/files` | 5 |
| Atomaton Runner | `api repos/:repo/rules/branches/main` | 4 |
| Atomaton Runner | `api repos/:repo/commits/6d70355885d8020c19f69d4a25629db3eba7bdba/check-runs` | 3 |
| Atomaton Runner | `workflow run` | 3 |
| Atomaton Runner | `api rate_limit` | 2 |
| Atomaton Runner | `api repos/:repo/actions/runs` | 2 |
| Atomaton Runner | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 2 |
| Atomaton Runner | `api repos/:repo/compare/main...6d70355885d8020c19f69d4a25629db3eba7bdba` | 2 |
| Atomaton Runner | `api repos/:repo/pulls/:n` | 2 |
| Atomaton Runner | `api repos/:repo/actions/runs/:n` | 1 |
| Atomaton Runner | `api repos/:repo/collaborators` | 1 |
| Atomaton Runner | `api repos/:repo/commits/f38f10552c10311bbc6949d8aac1bad2e724fa8c/check-runs` | 1 |
| Atomaton Runner | `api repos/:repo/issues/:n/labels` | 1 |
| Atomaton Runner | `api repos/:repo/issues/comments/:n` | 1 |
| Atomaton Runner | `api repos/:repo/pulls/:n/comments` | 1 |
| Atomaton Runner | `api repos/:repo/pulls/:n/reviews` | 1 |
| Atomaton Runner | `issue view` | 1 |
| Atomaton Runner | `label create` | 1 |
| Atomaton Runner | `pr list` | 1 |
| **Atomaton Validate PR** | (all) | 134 |
| Atomaton Validate PR | `release download` | 28 |
| Atomaton Validate PR | `pr view` | 19 |
| Atomaton Validate PR | `api repos/:repo/issues/:n/comments` | 16 |
| Atomaton Validate PR | `api repos/:repo/commits/f38f10552c10311bbc6949d8aac1bad2e724fa8c/check-runs` | 8 |
| Atomaton Validate PR | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...f38f10552c10311bbc6949d8aac1bad2e724fa8c` | 8 |
| Atomaton Validate PR | `api repos/:repo/rules/branches/main` | 6 |
| Atomaton Validate PR | `issue list` | 6 |
| Atomaton Validate PR | `api repos/:repo/issues/:n` | 5 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n/jobs` | 4 |
| Atomaton Validate PR | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 4 |
| Atomaton Validate PR | `api repos/:repo/check-runs/:n` | 4 |
| Atomaton Validate PR | `api repos/:repo/commits/6d70355885d8020c19f69d4a25629db3eba7bdba/check-runs` | 4 |
| Atomaton Validate PR | `run list` | 4 |
| Atomaton Validate PR | `workflow run` | 4 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n` | 3 |
| Atomaton Validate PR | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...6d70355885d8020c19f69d4a25629db3eba7bdba` | 3 |
| Atomaton Validate PR | `workflow view` | 3 |
| Atomaton Validate PR | `api repos/:repo/check-runs` | 2 |
| Atomaton Validate PR | `api repos/:repo/commits/f38f10552c10311bbc6949d8aac1bad2e724fa8c/statuses` | 1 |
| Atomaton Validate PR | `issue comment` | 1 |
| Atomaton Validate PR | `run view` | 1 |
| **Atomaton Patrol** | (all) | 77 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts/:n/zip` | 33 |
| Atomaton Patrol | `api graphql` | 18 |
| Atomaton Patrol | `api rate_limit` | 11 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts` | 4 |
| Atomaton Patrol | `api repos/:repo/issues` | 4 |
| Atomaton Patrol | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 2 |
| Atomaton Patrol | `api repos/:repo/issues/comments` | 2 |
| Atomaton Patrol | `issue list` | 2 |
| Atomaton Patrol | `api repos/:repo/actions/runs` | 1 |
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
| **Atomaton Check** | (all) | 18 |
| Atomaton Check | `api repos/:repo/issues/:n` | 4 |
| Atomaton Check | `api repos/:repo/commits/:sha/branches-where-head` | 2 |
| Atomaton Check | `api repos/:repo/commits/f38f10552c10311bbc6949d8aac1bad2e724fa8c/check-runs` | 2 |
| Atomaton Check | `api repos/:repo/issues/:n/comments` | 2 |
| Atomaton Check | `api repos/:repo/pulls/:n/files` | 2 |
| Atomaton Check | `pr view` | 2 |
| Atomaton Check | `run list` | 2 |
| Atomaton Check | `workflow run` | 2 |
| **Atomaton New Release** | (all) | 4 |
| Atomaton New Release | `api rate_limit` | 1 |
| Atomaton New Release | `api repos/:repo/releases/latest` | 1 |
| Atomaton New Release | `pr list` | 1 |
| Atomaton New Release | `workflow run` | 1 |
| **Atomaton Deploy Entry** | (all) | 0 |

Total: 398 calls.

### By hour

| hour (UTC) | runs | calls | 304 | by workflow |
| --- | --- | --- | --- | --- |
| 2027-01-01 00:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2027-01-01 01:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2027-01-01 02:00 | 3 | 60 | 0 | Atomaton Patrol: 58, Atomaton New Release: 2 |
| 2027-01-01 03:00 | 3 | 58 | 0 | Atomaton Patrol: 56, Atomaton New Release: 2 |
| 2027-01-01 04:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2027-01-01 05:00 | 15 | 398 | 52 | Atomaton Patrol: 77, Atomaton Validate PR: 134, Atomaton Check: 18, Atomaton Runner: 146, Atomaton New Release: 4, Atomaton Update: 19, Atomaton Deploy Entry: 0 |

### Quotas by hour

Lowest `remaining` / `limit` GitHub returned in the hour. Jobs read it now and then, not after every call, so the real low can be lower. `unknown`: not read in that hour. A quota is shared by everything that uses its token, so figures of two repositories are not to be added.

| hour (UTC) | github.token core | github.token graphql | github.token search | github.token code_search | ATOMATON_UPDATE_TOKEN core | ATOMATON_UPDATE_TOKEN graphql |
| --- | --- | --- | --- | --- | --- | --- |
| 2027-01-01 00:00 | 4986 / 5000 | 4996 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-01 01:00 | 4983 / 5000 | 4994 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-01 02:00 | 4983 / 5000 | 4989 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-01 03:00 | 4989 / 5000 | 4991 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-01 04:00 | 4985 / 5000 | 4990 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-01 05:00 | 4842 / 5000 | 4953 / 5000 | 30 / 30 | 10 / 10 | 4990 / 5000 | 4959 / 5000 |

### By run (latest 20)

| run | workflow / job | endpoint | calls | 304 | core.used Δ | graphql.used Δ |
| --- | --- | --- | --- | --- | --- | --- |
| **53080421106#1** |  |  | 2 | 0 |  |  |
| 53080421106 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53080421106 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **53083180630#1** |  |  | 20 | 0 | 4 | 2 |
| 53083180630 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53083180630 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53083180630 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53083180630 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 2 |  |  |  |
| 53083180630 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53083180630 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53083180630 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53083180630 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53083180630 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53083180630 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53086500943#1** |  |  | 37 | 0 | -12 | 1 |
| 53086500943 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53086500943 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53086500943 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53086500943 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 1 |  |  |  |
| 53086500943 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53086500943 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53086500943 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53086500943 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53086500943 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53086500943 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 53086500943 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53086564560#1** |  |  | 2 | 0 |  |  |
| 53086564560 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53086564560 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **53089145797#1** |  |  | 20 | 0 | 4 | 0 |
| 53089145797 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53089145797 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53089145797 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53089145797 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 2 |  |  |  |
| 53089145797 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53089145797 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53089145797 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53089145797 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53089145797 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53089145797 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53092517061#1** |  |  | 38 | 0 | 7 | 8 |
| 53092517061 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53092517061 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53092517061 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53092517061 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53092517061 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53092517061 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53092517061 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53092517061 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 2 |  |  |  |
| 53092517061 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53092517061 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 53092517061 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53092600565#1** |  |  | 4 | 0 |  |  |
| 53092600565 | Atomaton New Release / notify | `api rate_limit` | 1 |  |  |  |
| 53092600565 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53092600565 | Atomaton New Release / notify | `pr list` | 1 |  |  |  |
| 53092600565 | Atomaton New Release / notify | `workflow run` | 1 |  |  |  |
| **53092646369#1** |  |  | 0 | 0 |  |  |
| **53092618133#1** |  |  | 19 | 1 |  |  |
| 53092618133 | Atomaton Update / update | `pr list` | 3 |  |  |  |
| 53092618133 | Atomaton Update / update | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53092618133 | Atomaton Update / update | `api repos/:repo/issues/:n/comments` | 2 |  |  |  |
| 53092618133 | Atomaton Update / update | `release download` | 2 |  |  |  |
| 53092618133 | Atomaton Update / update | `api rate_limit` | 1 |  |  |  |
| 53092618133 | Atomaton Update / update | `api repos/:repo` | 1 |  |  |  |
| 53092618133 | Atomaton Update / update | `api repos/:repo/contents/.github/workflows/atomaton-pr-entry.yml` | 1 |  |  |  |
| 53092618133 | Atomaton Update / update | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 53092618133 | Atomaton Update / update | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53092618133 | Atomaton Update / update | `issue list` | 1 |  |  |  |
| 53092618133 | Atomaton Update / update | `pr create` | 1 |  |  |  |
| 53092618133 | Atomaton Update / update | `pr view` | 1 |  |  |  |
| 53092618133 | Atomaton Update / update | `run list` | 1 |  |  |  |
| 53092618133 | Atomaton Update / update | `workflow run` | 1 |  |  |  |
| **53092654344#1** |  |  | 18 | 1 |  |  |
| 53092654344 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53092654344 | Atomaton Validate PR / machinery | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...f38f10552c10311bbc6949d8aac1bad2e724fa8c` | 1 |  |  |  |
| 53092654344 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53092654344 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53092654344 | Atomaton Validate PR / validate | `api repos/:repo/commits/f38f10552c10311bbc6949d8aac1bad2e724fa8c/check-runs` | 2 |  |  |  |
| 53092654344 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53092654344 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53092654344 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 53092654344 | Atomaton Validate PR / validate | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...f38f10552c10311bbc6949d8aac1bad2e724fa8c` | 1 |  |  |  |
| 53092654344 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53092654344 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53092654344 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 53092654344 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **53092789598#1** |  |  | 9 | 0 |  |  |
| 53092789598 | Atomaton Check / atomaton-check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |  |  |  |
| 53092789598 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53092789598 | Atomaton Check / signal-validation | `api repos/:repo/commits/f38f10552c10311bbc6949d8aac1bad2e724fa8c/check-runs` | 1 |  |  |  |
| 53092789598 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53092789598 | Atomaton Check / signal-validation | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 53092789598 | Atomaton Check / signal-validation | `pr view` | 1 |  |  |  |
| 53092789598 | Atomaton Check / signal-validation | `run list` | 1 |  |  |  |
| 53092789598 | Atomaton Check / signal-validation | `workflow run` | 1 |  |  |  |
| **53093257318#1** |  |  | 35 | 7 |  |  |
| 53093257318 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53093257318 | Atomaton Validate PR / machinery | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...f38f10552c10311bbc6949d8aac1bad2e724fa8c` | 1 |  |  |  |
| 53093257318 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 10 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 2 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `api repos/:repo/commits/f38f10552c10311bbc6949d8aac1bad2e724fa8c/check-runs` | 2 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 1 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...f38f10552c10311bbc6949d8aac1bad2e724fa8c` | 1 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `issue comment` | 1 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `run view` | 1 |  |  |  |
| 53093257318 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| **53093482702#1** |  |  | 18 | 1 |  |  |
| 53093482702 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53093482702 | Atomaton Validate PR / machinery | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...f38f10552c10311bbc6949d8aac1bad2e724fa8c` | 1 |  |  |  |
| 53093482702 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53093482702 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53093482702 | Atomaton Validate PR / validate | `api repos/:repo/commits/f38f10552c10311bbc6949d8aac1bad2e724fa8c/check-runs` | 2 |  |  |  |
| 53093482702 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53093482702 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53093482702 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53093482702 | Atomaton Validate PR / validate | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...f38f10552c10311bbc6949d8aac1bad2e724fa8c` | 1 |  |  |  |
| 53093482702 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53093482702 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53093482702 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 53093482702 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **53093634608#1** |  |  | 9 | 0 |  |  |
| 53093634608 | Atomaton Check / atomaton-check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |  |  |  |
| 53093634608 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53093634608 | Atomaton Check / signal-validation | `api repos/:repo/commits/f38f10552c10311bbc6949d8aac1bad2e724fa8c/check-runs` | 1 |  |  |  |
| 53093634608 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53093634608 | Atomaton Check / signal-validation | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 53093634608 | Atomaton Check / signal-validation | `pr view` | 1 |  |  |  |
| 53093634608 | Atomaton Check / signal-validation | `run list` | 1 |  |  |  |
| 53093634608 | Atomaton Check / signal-validation | `workflow run` | 1 |  |  |  |
| **53094008415#1** |  |  | 32 | 6 |  |  |
| 53094008415 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53094008415 | Atomaton Validate PR / machinery | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...f38f10552c10311bbc6949d8aac1bad2e724fa8c` | 1 |  |  |  |
| 53094008415 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 6 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `run list` | 4 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 2 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `api repos/:repo/commits/f38f10552c10311bbc6949d8aac1bad2e724fa8c/check-runs` | 2 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `api repos/:repo/commits/f38f10552c10311bbc6949d8aac1bad2e724fa8c/statuses` | 1 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...f38f10552c10311bbc6949d8aac1bad2e724fa8c` | 1 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53094008415 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| **53095002582#1** |  |  | 18 | 1 |  |  |
| 53095002582 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53095002582 | Atomaton Validate PR / machinery | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...6d70355885d8020c19f69d4a25629db3eba7bdba` | 1 |  |  |  |
| 53095002582 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53095002582 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53095002582 | Atomaton Validate PR / validate | `api repos/:repo/commits/6d70355885d8020c19f69d4a25629db3eba7bdba/check-runs` | 2 |  |  |  |
| 53095002582 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53095002582 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53095002582 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 53095002582 | Atomaton Validate PR / validate | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...6d70355885d8020c19f69d4a25629db3eba7bdba` | 1 |  |  |  |
| 53095002582 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53095002582 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53095002582 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 53095002582 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **53095131222#1** |  |  | 0 | 0 |  |  |
| **53093378024#1** |  |  | 146 | 34 | 79 | 22 |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/issues/:n/comments` | 56 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/issues/:n` | 25 |  |  |  |
| 53093378024 | Atomaton Runner / run | `run list` | 17 |  |  |  |
| 53093378024 | Atomaton Runner / run | `pr view` | 8 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api graphql` | 5 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/pulls/:n/files` | 5 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/rules/branches/main` | 4 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/commits/6d70355885d8020c19f69d4a25629db3eba7bdba/check-runs` | 3 |  |  |  |
| 53093378024 | Atomaton Runner / run | `workflow run` | 3 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api rate_limit` | 2 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/actions/runs` | 2 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 2 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/compare/main...6d70355885d8020c19f69d4a25629db3eba7bdba` | 2 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/pulls/:n` | 2 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/actions/runs/:n` | 1 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/collaborators` | 1 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/commits/f38f10552c10311bbc6949d8aac1bad2e724fa8c/check-runs` | 1 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/issues/:n/labels` | 1 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/issues/comments/:n` | 1 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/pulls/:n/comments` | 1 |  |  |  |
| 53093378024 | Atomaton Runner / run | `api repos/:repo/pulls/:n/reviews` | 1 |  |  |  |
| 53093378024 | Atomaton Runner / run | `issue view` | 1 |  |  |  |
| 53093378024 | Atomaton Runner / run | `label create` | 1 |  |  |  |
| 53093378024 | Atomaton Runner / run | `pr list` | 1 |  |  |  |
| **53095194312#1** |  |  | 39 | 0 | 41 | 2 |
| 53095194312 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53095194312 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 31 |  |  |  |
| 53095194312 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53095194312 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53095194312 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53095194312 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53095237204#1** |  |  | 13 | 1 |  |  |
| 53095237204 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53095237204 | Atomaton Validate PR / validate | `api repos/:repo/commits/6d70355885d8020c19f69d4a25629db3eba7bdba/check-runs` | 2 |  |  |  |
| 53095237204 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53095237204 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53095237204 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53095237204 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53095237204 | Atomaton Validate PR / validate | `api repos/:repo/compare/806eb9dcf449ea5271293bff5b96db358564bac3...6d70355885d8020c19f69d4a25629db3eba7bdba` | 1 |  |  |  |
| 53095237204 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53095237204 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
