# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-30.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 3 | 0% | 139 | 197 | 23 | 6.0 |
| Last 30 days | 1,294 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| Last year | 1,294 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| All time | 1,294 | 1.5% | 131 | 5,040 | 12 | 9.2 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,275 |
| `stopped` | 11 |
| `failed` | 8 |

## Last 7 days

3 sessions.

**Ran to an end without a report:** 0 of 3 sessions whose last run the core recorded as `completed` — 0%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**447,957 tokens** over 1 run that reported them, **98.6% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**86.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 447,957 | 447,957 | 447,957 | 447,957 | 447,957 |
| messages per session | 68 | 71 | 71 | 71 | 177 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 2 | 66.7% |
| `engineer` | 1 | 33.3% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `read` | 25 | 0 | 0 | 0% |
| `bash` | 12 | 1 | 0 | 8.3% |
| `fetch` | 12 | 0 | 0 | 0% |
| `grep` | 9 | 0 | 0 | 0% |
| `check_merge_readiness` | 4 | 0 | 0 | 0% |
| `get_pr` | 3 | 0 | 0 | 0% |
| `load_skill` | 3 | 0 | 0 | 0% |
| `get_check_runs` | 2 | 0 | 0 | 0% |
| `get_workflow_run` | 2 | 0 | 0 | 0% |
| `commit_and_push` | 1 | 0 | 0 | 0% |
| `get_branch` | 1 | 0 | 0 | 0% |
| `get_issue_comments` | 1 | 0 | 0 | 0% |
| `glob` | 1 | 0 | 0 | 0% |
| `list` | 1 | 0 | 0 | 0% |
| `list_prs` | 1 | 0 | 0 | 0% |
| `list_workflow_runs` | 1 | 0 | 0 | 0% |
| `search_issues` | 1 | 0 | 0 | 0% |
| `update_pr` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 11 | 91.7% |
| `edit` | 1 | 8.3% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 3 | 100% |

## Last 30 days

468 sessions.

**Ran to an end without a report:** 146 of 460 sessions whose last run the core recorded as `completed` — 31.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,066,262,372 tokens** over 524 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,068,052 | 4,551,231 | 11,212,471 | 68,943,594 | 1,066,262,372 |
| messages per session | 106 | 237 | 354 | 715 | 57,159 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 163 | 34.8% |
| `engineer` | 160 | 34.2% |
| `atomaton` | 113 | 24.1% |
| `designer` | 25 | 5.3% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,501 | 412 | 210 | 3.6% |
| `read` | 6,848 | 67 | 0 | 1% |
| `grep` | 2,046 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 646 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 451 | 12 | 0 | 2.7% |
| `get_pr` | 385 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 372 | 0 | 0 | 0% |
| `get_issue_comments` | 367 | 2 | 0 | 0.5% |
| `commit_and_push` | 346 | 21 | 0 | 6.1% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 277 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 244 | 2 | 0 | 0.8% |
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
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 24 | 6 | 0 | 25% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 17 | 7 | 0 | 41.2% |
| `delegate_readonly` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_large` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `get_workflow_run` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `list_workflow_runs` | 1 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,819 | 68% |
| `edit` | 1,782 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 237 | 85.6% |
| `environment` | 10 | 3.6% |
| `vector-design` | 10 | 3.6% |
| `web-search` | 9 | 3.2% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Last year

468 sessions.

**Ran to an end without a report:** 146 of 460 sessions whose last run the core recorded as `completed` — 31.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,066,262,372 tokens** over 524 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,068,052 | 4,551,231 | 11,212,471 | 68,943,594 | 1,066,262,372 |
| messages per session | 106 | 237 | 354 | 715 | 57,159 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 163 | 34.8% |
| `engineer` | 160 | 34.2% |
| `atomaton` | 113 | 24.1% |
| `designer` | 25 | 5.3% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,501 | 412 | 210 | 3.6% |
| `read` | 6,848 | 67 | 0 | 1% |
| `grep` | 2,046 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 646 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 451 | 12 | 0 | 2.7% |
| `get_pr` | 385 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 372 | 0 | 0 | 0% |
| `get_issue_comments` | 367 | 2 | 0 | 0.5% |
| `commit_and_push` | 346 | 21 | 0 | 6.1% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 277 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 244 | 2 | 0 | 0.8% |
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
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 24 | 6 | 0 | 25% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 17 | 7 | 0 | 41.2% |
| `delegate_readonly` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_large` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `get_workflow_run` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `list_workflow_runs` | 1 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,819 | 68% |
| `edit` | 1,782 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 237 | 85.6% |
| `environment` | 10 | 3.6% |
| `vector-design` | 10 | 3.6% |
| `web-search` | 9 | 3.2% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## All time

505 sessions.

**Ran to an end without a report:** 146 of 460 sessions whose last run the core recorded as `completed` — 31.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 37 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,066,262,372 tokens** over 524 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,068,052 | 4,551,231 | 11,212,471 | 68,943,594 | 1,066,262,372 |
| messages per session | 98 | 231 | 353 | 715 | 57,352 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 191 | 37.8% |
| `reviewer` | 168 | 33.3% |
| `atomaton` | 113 | 22.4% |
| `designer` | 26 | 5.1% |
| `architect` | 7 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,501 | 412 | 210 | 3.6% |
| `read` | 6,848 | 67 | 0 | 1% |
| `grep` | 2,046 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 646 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 451 | 12 | 0 | 2.7% |
| `get_pr` | 385 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 372 | 0 | 0 | 0% |
| `get_issue_comments` | 367 | 2 | 0 | 0.5% |
| `commit_and_push` | 346 | 21 | 0 | 6.1% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 277 | 0 | 0 | 0% |
| `get_pr_diff` | 249 | 0 | 0 | 0% |
| `get_branch` | 244 | 2 | 0 | 0.8% |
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
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 24 | 6 | 0 | 25% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 17 | 7 | 0 | 41.2% |
| `delegate_readonly` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_large` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `get_workflow_run` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `get_job_log` | 2 | 0 | 0 | 0% |
| `list_workflow_runs` | 1 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,819 | 68% |
| `edit` | 1,782 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 237 | 85.6% |
| `environment` | 10 | 3.6% |
| `vector-design` | 10 | 3.6% |
| `web-search` | 9 | 3.2% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

| last seen | server | reports | sessions | problem |
| --- | --- | ---: | ---: | --- |
| 2026-12-30 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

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

### By MCP tool, all records

No tool call was recorded.

### Last hour, all runs

| workflow | endpoint | calls |
| --- | --- | --- |
| **Atomaton Validate PR** | (all) | 69 |
| Atomaton Validate PR | `release download` | 12 |
| Atomaton Validate PR | `api repos/:repo/issues/:n/comments` | 9 |
| Atomaton Validate PR | `pr view` | 9 |
| Atomaton Validate PR | `api repos/:repo/commits/6e36149374070ddef512b42fb0dddec780c6d14c/check-runs` | 4 |
| Atomaton Validate PR | `api repos/:repo/commits/fe04d1f2f11ce71e825608df73e474c5c772dacf/check-runs` | 4 |
| Atomaton Validate PR | `api repos/:repo/rules/branches/main` | 4 |
| Atomaton Validate PR | `issue list` | 4 |
| Atomaton Validate PR | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 3 |
| Atomaton Validate PR | `api repos/:repo/issues/:n` | 3 |
| Atomaton Validate PR | `workflow run` | 3 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n/jobs` | 2 |
| Atomaton Validate PR | `api repos/:repo/check-runs` | 2 |
| Atomaton Validate PR | `api repos/:repo/check-runs/:n` | 2 |
| Atomaton Validate PR | `api repos/:repo/compare/b57a3052ade0b951fc87de90bd6964404268399e...6e36149374070ddef512b42fb0dddec780c6d14c` | 2 |
| Atomaton Validate PR | `api repos/:repo/compare/b57a3052ade0b951fc87de90bd6964404268399e...fe04d1f2f11ce71e825608df73e474c5c772dacf` | 2 |
| Atomaton Validate PR | `workflow view` | 2 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n` | 1 |
| Atomaton Validate PR | `api repos/:repo/commits/fe04d1f2f11ce71e825608df73e474c5c772dacf/statuses` | 1 |
| **Atomaton Patrol** | (all) | 47 |
| Atomaton Patrol | `api graphql` | 18 |
| Atomaton Patrol | `api rate_limit` | 11 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts` | 4 |
| Atomaton Patrol | `api repos/:repo/issues` | 4 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts/:n/zip` | 3 |
| Atomaton Patrol | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 2 |
| Atomaton Patrol | `api repos/:repo/issues/comments` | 2 |
| Atomaton Patrol | `issue list` | 2 |
| Atomaton Patrol | `api repos/:repo/actions/runs` | 1 |

Total: 116 calls.

### By hour

| hour (UTC) | runs | calls | 304 | by workflow |
| --- | --- | --- | --- | --- |
| 2026-12-30 13:00 | 3 | 58 | 0 | Atomaton Patrol: 56, Atomaton New Release: 2 |
| 2026-12-30 14:00 | 3 | 60 | 0 | Atomaton Patrol: 58, Atomaton New Release: 2 |
| 2026-12-30 15:00 | 3 | 58 | 0 | Atomaton Patrol: 56, Atomaton New Release: 2 |
| 2026-12-30 16:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2026-12-30 17:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2026-12-30 18:00 | 5 | 96 | 10 | Atomaton Patrol: 27, Atomaton Validate PR: 69 |

### Quotas by hour

Lowest `remaining` / `limit` GitHub returned in the hour. Jobs read it now and then, not after every call, so the real low can be lower. `unknown`: not read in that hour. A quota is shared by everything that uses its token, so figures of two repositories are not to be added.

| hour (UTC) | github.token core | github.token graphql | github.token search | github.token code_search | ATOMATON_UPDATE_TOKEN core | ATOMATON_UPDATE_TOKEN graphql |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-30 13:00 | 4924 / 5000 | 4995 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2026-12-30 14:00 | 4982 / 5000 | 4993 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2026-12-30 15:00 | 4989 / 5000 | 4989 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2026-12-30 16:00 | 4986 / 5000 | 4995 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2026-12-30 17:00 | 4981 / 5000 | 4991 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2026-12-30 18:00 | 4994 / 5000 | 4993 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |

### By run (latest 20)

| run | workflow / job | endpoint | calls | 304 | core.used Δ | graphql.used Δ |
| --- | --- | --- | --- | --- | --- | --- |
| **52756361240#1** |  |  | 36 | 0 | 5 | 5 |
| 52756361240 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 52756361240 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 52756361240 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 52756361240 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 52756361240 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52756361240 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52756361240 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52756361240 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52756361240 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 52756361240 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52756494546#1** |  |  | 2 | 0 |  |  |
| 52756494546 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 52756494546 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **52760930023#1** |  |  | 20 | 0 | 4 | 0 |
| 52760930023 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52760930023 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52760930023 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52760930023 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 2 |  |  |  |
| 52760930023 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52760930023 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 52760930023 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 52760930023 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 52760930023 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 52760930023 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52766589696#1** |  |  | 37 | 0 | 6 | 5 |
| 52766589696 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52766589696 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 52766589696 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 52766589696 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 52766589696 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 52766589696 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52766589696 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52766589696 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 1 |  |  |  |
| 52766589696 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52766589696 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 52766589696 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52766735630#1** |  |  | 2 | 0 |  |  |
| 52766735630 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 52766735630 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **52771194350#1** |  |  | 21 | 0 | 5 | 2 |
| 52771194350 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52771194350 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 52771194350 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 52771194350 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 52771194350 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 52771194350 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 3 |  |  |  |
| 52771194350 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52771194350 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52771194350 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52771194350 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52777078457#1** |  |  | 36 | 0 | 5 | 6 |
| 52777078457 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52777078457 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 52777078457 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 52777078457 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 52777078457 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 52777078457 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52777078457 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52777078457 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52777078457 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 52777078457 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52777169604#1** |  |  | 2 | 0 |  |  |
| 52777169604 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 52777169604 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **52781998895#1** |  |  | 20 | 0 | 4 | 0 |
| 52781998895 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52781998895 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52781998895 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52781998895 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 2 |  |  |  |
| 52781998895 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52781998895 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 52781998895 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 52781998895 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 52781998895 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 52781998895 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52788122970#1** |  |  | 38 | 0 | 6 | 4 |
| 52788122970 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52788122970 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 52788122970 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 52788122970 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 52788122970 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 52788122970 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52788122970 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52788122970 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 2 |  |  |  |
| 52788122970 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52788122970 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 52788122970 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52788270488#1** |  |  | 2 | 0 |  |  |
| 52788270488 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 52788270488 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **52793022702#1** |  |  | 19 | 0 | 6 | 0 |
| 52793022702 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52793022702 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 52793022702 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 52793022702 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 52793022702 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 52793022702 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52793022702 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52793022702 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 1 |  |  |  |
| 52793022702 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52793022702 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52798710920#1** |  |  | 37 | 0 | 5 | 4 |
| 52798710920 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52798710920 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52798710920 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 1 |  |  |  |
| 52798710920 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52798710920 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52798710920 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 52798710920 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 52798710920 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 52798710920 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 52798710920 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 52798710920 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52798854570#1** |  |  | 2 | 0 |  |  |
| 52798854570 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 52798854570 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **52803750541#1** |  |  | 20 | 0 | 4 | 1 |
| 52803750541 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52803750541 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52803750541 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52803750541 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 2 |  |  |  |
| 52803750541 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52803750541 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 52803750541 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 52803750541 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 52803750541 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 52803750541 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52809757134#1** |  |  | 27 | 0 | 5 | 6 |
| 52809757134 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52809757134 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52809757134 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52809757134 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 1 |  |  |  |
| 52809757134 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52809757134 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 52809757134 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52809997539#1** |  |  | 14 | 1 |  |  |
| 52809997539 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 52809997539 | Atomaton Validate PR / validate | `api repos/:repo/commits/fe04d1f2f11ce71e825608df73e474c5c772dacf/check-runs` | 2 |  |  |  |
| 52809997539 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 52809997539 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 52809997539 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 52809997539 | Atomaton Validate PR / validate | `api repos/:repo/compare/b57a3052ade0b951fc87de90bd6964404268399e...fe04d1f2f11ce71e825608df73e474c5c772dacf` | 1 |  |  |  |
| 52809997539 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 52809997539 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 52809997539 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 52809997539 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **52811048901#1** |  |  | 28 | 7 |  |  |
| 52811048901 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 9 |  |  |  |
| 52811048901 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 52811048901 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 52811048901 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 52811048901 | Atomaton Validate PR / validate | `api repos/:repo/commits/fe04d1f2f11ce71e825608df73e474c5c772dacf/check-runs` | 2 |  |  |  |
| 52811048901 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 1 |  |  |  |
| 52811048901 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 52811048901 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 52811048901 | Atomaton Validate PR / validate | `api repos/:repo/commits/fe04d1f2f11ce71e825608df73e474c5c772dacf/statuses` | 1 |  |  |  |
| 52811048901 | Atomaton Validate PR / validate | `api repos/:repo/compare/b57a3052ade0b951fc87de90bd6964404268399e...fe04d1f2f11ce71e825608df73e474c5c772dacf` | 1 |  |  |  |
| 52811048901 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 52811048901 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 52811048901 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| **52812140355#1** |  |  | 14 | 1 |  |  |
| 52812140355 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 52812140355 | Atomaton Validate PR / validate | `api repos/:repo/commits/6e36149374070ddef512b42fb0dddec780c6d14c/check-runs` | 2 |  |  |  |
| 52812140355 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 52812140355 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 52812140355 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 52812140355 | Atomaton Validate PR / validate | `api repos/:repo/compare/b57a3052ade0b951fc87de90bd6964404268399e...6e36149374070ddef512b42fb0dddec780c6d14c` | 1 |  |  |  |
| 52812140355 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 52812140355 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 52812140355 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 52812140355 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **52812604111#1** |  |  | 13 | 1 |  |  |
| 52812604111 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 52812604111 | Atomaton Validate PR / validate | `api repos/:repo/commits/6e36149374070ddef512b42fb0dddec780c6d14c/check-runs` | 2 |  |  |  |
| 52812604111 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 52812604111 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 52812604111 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 52812604111 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 52812604111 | Atomaton Validate PR / validate | `api repos/:repo/compare/b57a3052ade0b951fc87de90bd6964404268399e...6e36149374070ddef512b42fb0dddec780c6d14c` | 1 |  |  |  |
| 52812604111 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 52812604111 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
