# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-31.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 5 | 0% | 139 | 295 | 23 | 6.0 |
| Last 30 days | 1,297 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| Last year | 1,297 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| All time | 1,297 | 1.5% | 131 | 5,040 | 12 | 9.2 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,278 |
| `stopped` | 11 |
| `failed` | 8 |

## Last 7 days

4 sessions.

**Ran to an end without a report:** 0 of 4 sessions whose last run the core recorded as `completed` — 0%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**5,844,643 tokens** over 4 runs that reported them, **98.8% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**69.6% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,629,889 | 2,055,293 | 2,055,293 | 2,055,293 | 5,844,643 |
| messages per session | 71 | 83 | 83 | 83 | 244 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 2 | 50% |
| `reviewer` | 2 | 50% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `read` | 50 | 0 | 0 | 0% |
| `bash` | 17 | 1 | 0 | 5.9% |
| `fetch` | 9 | 0 | 0 | 0% |
| `check_merge_readiness` | 6 | 0 | 0 | 0% |
| `grep` | 6 | 0 | 0 | 0% |
| `load_skill` | 4 | 0 | 0 | 0% |
| `get_check_runs` | 3 | 0 | 0 | 0% |
| `get_pr` | 3 | 0 | 0 | 0% |
| `commit_and_push` | 2 | 0 | 0 | 0% |
| `get_issue_comments` | 2 | 0 | 0 | 0% |
| `get_workflow_run` | 2 | 0 | 0 | 0% |
| `list_workflow_runs` | 2 | 0 | 0 | 0% |
| `get_branch` | 1 | 0 | 0 | 0% |
| `list_prs` | 1 | 0 | 0 | 0% |
| `search_issues` | 1 | 0 | 0 | 0% |
| `update_pr` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 16 | 94.1% |
| `edit` | 1 | 5.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 4 | 100% |

## Last 30 days

470 sessions.

**Ran to an end without a report:** 146 of 462 sessions whose last run the core recorded as `completed` — 31.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,072,107,015 tokens** over 528 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,551,231 | 11,212,471 | 68,943,594 | 1,072,107,015 |
| messages per session | 106 | 237 | 354 | 715 | 57,264 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 164 | 34.9% |
| `engineer` | 161 | 34.3% |
| `atomaton` | 113 | 24% |
| `designer` | 25 | 5.3% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,506 | 412 | 210 | 3.6% |
| `read` | 6,874 | 67 | 0 | 1% |
| `grep` | 2,049 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 646 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 453 | 12 | 0 | 2.6% |
| `get_pr` | 386 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 375 | 0 | 0 | 0% |
| `get_issue_comments` | 368 | 2 | 0 | 0.5% |
| `commit_and_push` | 347 | 21 | 0 | 6.1% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 279 | 0 | 0 | 0% |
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
| `list_workflow_runs` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,824 | 68% |
| `edit` | 1,782 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 239 | 85.7% |
| `environment` | 10 | 3.6% |
| `vector-design` | 10 | 3.6% |
| `web-search` | 9 | 3.2% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Last year

470 sessions.

**Ran to an end without a report:** 146 of 462 sessions whose last run the core recorded as `completed` — 31.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,072,107,015 tokens** over 528 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,551,231 | 11,212,471 | 68,943,594 | 1,072,107,015 |
| messages per session | 106 | 237 | 354 | 715 | 57,264 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 164 | 34.9% |
| `engineer` | 161 | 34.3% |
| `atomaton` | 113 | 24% |
| `designer` | 25 | 5.3% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,506 | 412 | 210 | 3.6% |
| `read` | 6,874 | 67 | 0 | 1% |
| `grep` | 2,049 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 646 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 453 | 12 | 0 | 2.6% |
| `get_pr` | 386 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 375 | 0 | 0 | 0% |
| `get_issue_comments` | 368 | 2 | 0 | 0.5% |
| `commit_and_push` | 347 | 21 | 0 | 6.1% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 279 | 0 | 0 | 0% |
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
| `list_workflow_runs` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,824 | 68% |
| `edit` | 1,782 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 239 | 85.7% |
| `environment` | 10 | 3.6% |
| `vector-design` | 10 | 3.6% |
| `web-search` | 9 | 3.2% |
| `visual-design` | 5 | 1.8% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## All time

512 sessions.

**Ran to an end without a report:** 146 of 462 sessions whose last run the core recorded as `completed` — 31.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 42 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,072,107,015 tokens** over 528 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,551,231 | 11,212,471 | 68,943,594 | 1,072,107,015 |
| messages per session | 96 | 231 | 353 | 715 | 57,482 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 192 | 37.5% |
| `reviewer` | 174 | 34% |
| `atomaton` | 113 | 22.1% |
| `designer` | 26 | 5.1% |
| `architect` | 7 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,506 | 412 | 210 | 3.6% |
| `read` | 6,874 | 67 | 0 | 1% |
| `grep` | 2,049 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 646 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 453 | 12 | 0 | 2.6% |
| `get_pr` | 386 | 1 | 0 | 0.3% |
| `get_issue` | 377 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 375 | 0 | 0 | 0% |
| `get_issue_comments` | 368 | 2 | 0 | 0.5% |
| `commit_and_push` | 347 | 21 | 0 | 6.1% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 279 | 0 | 0 | 0% |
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
| `list_workflow_runs` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,824 | 68% |
| `edit` | 1,782 | 15.5% |
| `search` | 981 | 8.5% |
| `open` | 599 | 5.2% |
| `verify` | 320 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 239 | 85.7% |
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
| 2026-12-31 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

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

A `@untrusted` row is counted from a file the run's shell commands can write.

| tool | times called | API calls | per call | by endpoint |
| --- | --- | --- | --- | --- |
| `atomaton-github-mcp/check_merge_readiness` | 5 | 40 | 8.0 | `api repos/:repo/actions/runs` 5, `api repos/:repo/actions/workflows/atomaton-check.yml/runs` 5, `api repos/:repo/issues/:n/comments` 5, `api repos/:repo/pulls/:n/files` 5, `api repos/:repo/rules/branches/main` 5, `pr view` 5, `api repos/:repo/commits/6e36149374070ddef512b42fb0dddec780c6d14c/check-runs` 3, `api repos/:repo/compare/main...6e36149374070ddef512b42fb0dddec780c6d14c` 3, `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` 2, `api repos/:repo/compare/main...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` 2 |
| `atomaton-search-mcp/search_issues` | 1 | 32 | 32.0 | `api repos/:repo/issues/comments` 27, `api repos/:repo/issues` 4, `api rate_limit` 1 |
| `atomaton-github-mcp/commit_and_push` | 2 | 17 | 8.5 | `api repos/:repo/issues/:n/comments` 5, `api repos/:repo/issues/:n` 4, `api repos/:repo/pulls/:n/files` 2, `pr list` 2, `run list` 2, `workflow run` 2 |
| `atomaton-github-mcp/get_issue_comments` | 2 | 6 | 3.0 | `api graphql` 4, `issue view` 2 |
| `atomaton-github-mcp/get_pr` | 5 | 5 | 1.0 | `pr view` 5 |
| `atomaton-github-mcp/update_pr` | 1 | 5 | 5.0 | `api repos/:repo/collaborators` 1, `api repos/:repo/issues/:n` 1, `api repos/:repo/issues/:n/comments` 1, `pr edit` 1, `pr view` 1 |
| `atomaton-github-mcp/get_workflow_run` | 2 | 4 | 2.0 | `api repos/:repo/actions/runs/:n` 2, `api repos/:repo/actions/runs/:n/jobs` 2 |
| `atomaton-github-mcp/get_check_runs` | 2 | 2 | 1.0 | `api repos/:repo/commits/atomaton/update-v0.45.53/check-runs` 1, `api repos/:repo/commits/atomaton/update-v0.45.55/check-runs` 1 |
| `atomaton-github-mcp/get_pr_diff` | 2 | 2 | 1.0 | `api repos/:repo/pulls/:n` 2 |
| `atomaton-github-mcp/get_pr_reviews` | 2 | 2 | 1.0 | `pr view` 2 |
| `atomaton-github-mcp/list_workflow_runs` | 2 | 2 | 1.0 | `api repos/:repo/actions/runs` 2 |
| `atomaton-github-mcp/list_prs` | 1 | 2 | 2.0 | `api graphql` 1, `pr list` 1 |
| `atomaton-github-mcp/get_branch` | 1 | 1 | 1.0 | `api repos/:repo/branches/atomaton/update-v0.45.53` 1 |
| `atomaton-files-mcp/read` | 230 | 0 | 0.0 |  |
| `atomaton-shell-mcp/bash@untrusted` | 17 | 0 | 0.0 |  |
| `atomaton-files-mcp/grep` | 14 | 0 | 0.0 |  |
| `atomaton-web-mcp/fetch` | 9 | 0 | 0.0 |  |
| `atomaton-files-mcp/glob` | 1 | 0 | 0.0 |  |

### Last hour, all runs

| workflow | endpoint | calls |
| --- | --- | --- |
| **Atomaton Runner** | (all) | 252 |
| Atomaton Runner | `api repos/:repo/issues/:n/comments` | 64 |
| Atomaton Runner | `api repos/:repo/issues/:n` | 42 |
| Atomaton Runner | `run list` | 33 |
| Atomaton Runner | `pr view` | 20 |
| Atomaton Runner | `api repos/:repo/pulls/:n/files` | 11 |
| Atomaton Runner | `api repos/:repo/rules/branches/main` | 10 |
| Atomaton Runner | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` | 9 |
| Atomaton Runner | `api graphql` | 8 |
| Atomaton Runner | `api repos/:repo/actions/runs` | 7 |
| Atomaton Runner | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 6 |
| Atomaton Runner | `api repos/:repo/compare/main...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 6 |
| Atomaton Runner | `workflow run` | 6 |
| Atomaton Runner | `api repos/:repo/pulls/:n` | 5 |
| Atomaton Runner | `api rate_limit` | 4 |
| Atomaton Runner | `api repos/:repo/actions/runs/:n` | 4 |
| Atomaton Runner | `api repos/:repo/issues/comments/:n` | 3 |
| Atomaton Runner | `api repos/:repo/actions/runs/:n/jobs` | 2 |
| Atomaton Runner | `api repos/:repo/collaborators` | 2 |
| Atomaton Runner | `api repos/:repo/pulls/:n/comments` | 2 |
| Atomaton Runner | `api repos/:repo/pulls/:n/reviews` | 2 |
| Atomaton Runner | `api repos/:repo/commits/0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b/check-runs` | 1 |
| Atomaton Runner | `api repos/:repo/commits/atomaton/update-v0.45.55/check-runs` | 1 |
| Atomaton Runner | `api repos/:repo/issues/:n/labels` | 1 |
| Atomaton Runner | `issue view` | 1 |
| Atomaton Runner | `label create` | 1 |
| Atomaton Runner | `pr list` | 1 |
| **Atomaton Validate PR** | (all) | 166 |
| Atomaton Validate PR | `release download` | 35 |
| Atomaton Validate PR | `pr view` | 23 |
| Atomaton Validate PR | `api repos/:repo/issues/:n/comments` | 19 |
| Atomaton Validate PR | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` | 10 |
| Atomaton Validate PR | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 10 |
| Atomaton Validate PR | `run list` | 8 |
| Atomaton Validate PR | `api repos/:repo/rules/branches/main` | 7 |
| Atomaton Validate PR | `issue list` | 7 |
| Atomaton Validate PR | `api repos/:repo/issues/:n` | 6 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n/jobs` | 5 |
| Atomaton Validate PR | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 5 |
| Atomaton Validate PR | `api repos/:repo/check-runs/:n` | 5 |
| Atomaton Validate PR | `api graphql` | 4 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n` | 4 |
| Atomaton Validate PR | `api repos/:repo/commits/0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b/check-runs` | 4 |
| Atomaton Validate PR | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b` | 4 |
| Atomaton Validate PR | `workflow run` | 4 |
| Atomaton Validate PR | `api repos/:repo/check-runs` | 2 |
| Atomaton Validate PR | `workflow view` | 2 |
| Atomaton Validate PR | `api repos/:repo/commits/0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b/statuses` | 1 |
| Atomaton Validate PR | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/statuses` | 1 |
| **Atomaton Patrol** | (all) | 81 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts/:n/zip` | 37 |
| Atomaton Patrol | `api graphql` | 18 |
| Atomaton Patrol | `api rate_limit` | 11 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts` | 4 |
| Atomaton Patrol | `api repos/:repo/issues` | 4 |
| Atomaton Patrol | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 2 |
| Atomaton Patrol | `api repos/:repo/issues/comments` | 2 |
| Atomaton Patrol | `issue list` | 2 |
| Atomaton Patrol | `api repos/:repo/actions/runs` | 1 |
| **Atomaton Check** | (all) | 21 |
| Atomaton Check | `api repos/:repo/issues/:n` | 4 |
| Atomaton Check | `api repos/:repo/issues/:n/comments` | 4 |
| Atomaton Check | `api repos/:repo/commits/:sha/branches-where-head` | 2 |
| Atomaton Check | `api repos/:repo/pulls/:n/files` | 2 |
| Atomaton Check | `pr view` | 2 |
| Atomaton Check | `run list` | 2 |
| Atomaton Check | `workflow run` | 2 |
| Atomaton Check | `api repos/:repo/actions/runs/:n/jobs` | 1 |
| Atomaton Check | `api repos/:repo/commits/0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b/check-runs` | 1 |
| Atomaton Check | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` | 1 |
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
| **Atomaton New Release** | (all) | 4 |
| Atomaton New Release | `api rate_limit` | 1 |
| Atomaton New Release | `api repos/:repo/releases/latest` | 1 |
| Atomaton New Release | `pr list` | 1 |
| Atomaton New Release | `workflow run` | 1 |
| **Atomaton Deploy Entry** | (all) | 0 |

Total: 545 calls.

### By hour

| hour (UTC) | runs | calls | 304 | by workflow |
| --- | --- | --- | --- | --- |
| 2026-12-31 12:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2026-12-31 13:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2026-12-31 14:00 | 3 | 60 | 0 | Atomaton Patrol: 58, Atomaton New Release: 2 |
| 2026-12-31 15:00 | 3 | 58 | 0 | Atomaton New Release: 2, Atomaton Patrol: 56 |
| 2026-12-31 16:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2026-12-31 17:00 | 16 | 545 | 100 | Atomaton Patrol: 81, Atomaton Validate PR: 166, Atomaton Check: 21, Atomaton Runner: 252, Atomaton New Release: 4, Atomaton Update: 21, Atomaton Deploy Entry: 0 |

### Quotas by hour

Lowest `remaining` / `limit` GitHub returned in the hour. Jobs read it now and then, not after every call, so the real low can be lower. `unknown`: not read in that hour. A quota is shared by everything that uses its token, so figures of two repositories are not to be added.

| hour (UTC) | github.token core | github.token graphql | github.token search | github.token code_search | ATOMATON_UPDATE_TOKEN core | ATOMATON_UPDATE_TOKEN graphql |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-31 12:00 | 4992 / 5000 | 4994 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2026-12-31 13:00 | 4984 / 5000 | 4992 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2026-12-31 14:00 | 4987 / 5000 | 4991 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2026-12-31 15:00 | 4989 / 5000 | 4994 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2026-12-31 16:00 | 4987 / 5000 | 4995 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2026-12-31 17:00 | 4787 / 5000 | 4960 / 5000 | 30 / 30 | 10 / 10 | 4980 / 5000 | 4948 / 5000 |

### By run (latest 20)

| run | workflow / job | endpoint | calls | 304 | core.used Δ | graphql.used Δ |
| --- | --- | --- | --- | --- | --- | --- |
| **52991639991#1** |  |  | 19 | 0 | 4 | 0 |
| 52991639991 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52991639991 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 52991639991 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 52991639991 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 52991639991 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 52991639991 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52991639991 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52991639991 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 1 |  |  |  |
| 52991639991 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52991639991 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52996665420#1** |  |  | 37 | 0 | 4 | 5 |
| 52996665420 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 52996665420 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 52996665420 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 52996665420 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 1 |  |  |  |
| 52996665420 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 52996665420 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 52996665420 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 52996665420 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 52996665420 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 52996665420 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 52996665420 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **52996785658#1** |  |  | 2 | 0 |  |  |
| 52996785658 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 52996785658 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **53000569832#1** |  |  | 20 | 0 | 9 | 0 |
| 53000569832 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53000569832 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53000569832 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53000569832 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53000569832 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53000569832 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53000569832 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53000569832 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 2 |  |  |  |
| 53000569832 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53000569832 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53005337976#1** |  |  | 37 | 0 | 13 | 8 |
| 53005337976 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53005337976 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53005337976 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53005337976 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53005337976 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53005337976 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53005337976 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53005337976 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 1 |  |  |  |
| 53005337976 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53005337976 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 53005337976 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53005415865#1** |  |  | 4 | 0 |  |  |
| 53005415865 | Atomaton New Release / notify | `api rate_limit` | 1 |  |  |  |
| 53005415865 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53005415865 | Atomaton New Release / notify | `pr list` | 1 |  |  |  |
| 53005415865 | Atomaton New Release / notify | `workflow run` | 1 |  |  |  |
| **53005495588#1** |  |  | 0 | 0 |  |  |
| **53005447007#1** |  |  | 21 | 1 |  |  |
| 53005447007 | Atomaton Update / update | `api repos/:repo/issues/:n/comments` | 3 |  |  |  |
| 53005447007 | Atomaton Update / update | `pr list` | 3 |  |  |  |
| 53005447007 | Atomaton Update / update | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53005447007 | Atomaton Update / update | `release download` | 2 |  |  |  |
| 53005447007 | Atomaton Update / update | `api rate_limit` | 1 |  |  |  |
| 53005447007 | Atomaton Update / update | `api repos/:repo` | 1 |  |  |  |
| 53005447007 | Atomaton Update / update | `api repos/:repo/contents/.github/workflows/atomaton-pr-entry.yml` | 1 |  |  |  |
| 53005447007 | Atomaton Update / update | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 53005447007 | Atomaton Update / update | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53005447007 | Atomaton Update / update | `issue comment` | 1 |  |  |  |
| 53005447007 | Atomaton Update / update | `issue list` | 1 |  |  |  |
| 53005447007 | Atomaton Update / update | `pr create` | 1 |  |  |  |
| 53005447007 | Atomaton Update / update | `pr view` | 1 |  |  |  |
| 53005447007 | Atomaton Update / update | `run list` | 1 |  |  |  |
| 53005447007 | Atomaton Update / update | `workflow run` | 1 |  |  |  |
| **53005513779#1** |  |  | 18 | 1 |  |  |
| 53005513779 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53005513779 | Atomaton Validate PR / machinery | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b` | 1 |  |  |  |
| 53005513779 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53005513779 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53005513779 | Atomaton Validate PR / validate | `api repos/:repo/commits/0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b/check-runs` | 2 |  |  |  |
| 53005513779 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53005513779 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53005513779 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 53005513779 | Atomaton Validate PR / validate | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b` | 1 |  |  |  |
| 53005513779 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53005513779 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53005513779 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 53005513779 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **53005690272#1** |  |  | 11 | 1 |  |  |
| 53005690272 | Atomaton Check / atomaton-check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |  |  |  |
| 53005690272 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53005690272 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n/comments` | 2 |  |  |  |
| 53005690272 | Atomaton Check / signal-validation | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53005690272 | Atomaton Check / signal-validation | `api repos/:repo/commits/0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b/check-runs` | 1 |  |  |  |
| 53005690272 | Atomaton Check / signal-validation | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 53005690272 | Atomaton Check / signal-validation | `pr view` | 1 |  |  |  |
| 53005690272 | Atomaton Check / signal-validation | `run list` | 1 |  |  |  |
| 53005690272 | Atomaton Check / signal-validation | `workflow run` | 1 |  |  |  |
| **53006471181#1** |  |  | 32 | 7 |  |  |
| 53006471181 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53006471181 | Atomaton Validate PR / machinery | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b` | 1 |  |  |  |
| 53006471181 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 9 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `api repos/:repo/commits/0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b/check-runs` | 2 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 1 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `api repos/:repo/commits/0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b/statuses` | 1 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b` | 1 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53006471181 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| **53007137891#1** |  |  | 18 | 1 |  |  |
| 53007137891 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53007137891 | Atomaton Validate PR / machinery | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 1 |  |  |  |
| 53007137891 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53007137891 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53007137891 | Atomaton Validate PR / validate | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` | 2 |  |  |  |
| 53007137891 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53007137891 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53007137891 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 53007137891 | Atomaton Validate PR / validate | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 1 |  |  |  |
| 53007137891 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53007137891 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53007137891 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 53007137891 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **53006716970#1** |  |  | 116 | 33 | 48 | 10 |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/issues/:n/comments` | 30 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/issues/:n` | 23 |  |  |  |
| 53006716970 | Atomaton Runner / run | `run list` | 16 |  |  |  |
| 53006716970 | Atomaton Runner / run | `pr view` | 8 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api graphql` | 5 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/pulls/:n/files` | 4 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/rules/branches/main` | 4 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` | 3 |  |  |  |
| 53006716970 | Atomaton Runner / run | `workflow run` | 3 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api rate_limit` | 2 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/actions/runs` | 2 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 2 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/compare/main...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 2 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/pulls/:n` | 2 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/actions/runs/:n` | 1 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/collaborators` | 1 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/commits/0d7ec2f0eba9f7330f68fe9de8bce8976ae7835b/check-runs` | 1 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/issues/:n/labels` | 1 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/issues/comments/:n` | 1 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/pulls/:n/comments` | 1 |  |  |  |
| 53006716970 | Atomaton Runner / run | `api repos/:repo/pulls/:n/reviews` | 1 |  |  |  |
| 53006716970 | Atomaton Runner / run | `issue view` | 1 |  |  |  |
| 53006716970 | Atomaton Runner / run | `label create` | 1 |  |  |  |
| 53006716970 | Atomaton Runner / run | `pr list` | 1 |  |  |  |
| **53007319559#1** |  |  | 10 | 1 |  |  |
| 53007319559 | Atomaton Check / atomaton-check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |  |  |  |
| 53007319559 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53007319559 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n/comments` | 2 |  |  |  |
| 53007319559 | Atomaton Check / signal-validation | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` | 1 |  |  |  |
| 53007319559 | Atomaton Check / signal-validation | `api repos/:repo/pulls/:n/files` | 1 |  |  |  |
| 53007319559 | Atomaton Check / signal-validation | `pr view` | 1 |  |  |  |
| 53007319559 | Atomaton Check / signal-validation | `run list` | 1 |  |  |  |
| 53007319559 | Atomaton Check / signal-validation | `workflow run` | 1 |  |  |  |
| **53007502495#1** |  |  | 17 | 1 |  |  |
| 53007502495 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53007502495 | Atomaton Validate PR / machinery | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 1 |  |  |  |
| 53007502495 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53007502495 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53007502495 | Atomaton Validate PR / validate | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` | 2 |  |  |  |
| 53007502495 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53007502495 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53007502495 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53007502495 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53007502495 | Atomaton Validate PR / validate | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 1 |  |  |  |
| 53007502495 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53007502495 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| **53008497101#1** |  |  | 17 | 1 |  |  |
| 53008497101 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53008497101 | Atomaton Validate PR / machinery | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 1 |  |  |  |
| 53008497101 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53008497101 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53008497101 | Atomaton Validate PR / validate | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` | 2 |  |  |  |
| 53008497101 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53008497101 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53008497101 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53008497101 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53008497101 | Atomaton Validate PR / validate | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 1 |  |  |  |
| 53008497101 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53008497101 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| **53007316133#1** |  |  | 136 | 40 | 45 | 9 |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/issues/:n/comments` | 34 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/issues/:n` | 19 |  |  |  |
| 53007316133 | Atomaton Runner / run | `run list` | 17 |  |  |  |
| 53007316133 | Atomaton Runner / run | `pr view` | 12 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/pulls/:n/files` | 7 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` | 6 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/rules/branches/main` | 6 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/actions/runs` | 5 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 4 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/compare/main...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 4 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api graphql` | 3 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/actions/runs/:n` | 3 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/pulls/:n` | 3 |  |  |  |
| 53007316133 | Atomaton Runner / run | `workflow run` | 3 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api rate_limit` | 2 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/actions/runs/:n/jobs` | 2 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/issues/comments/:n` | 2 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/collaborators` | 1 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/commits/atomaton/update-v0.45.55/check-runs` | 1 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/pulls/:n/comments` | 1 |  |  |  |
| 53007316133 | Atomaton Runner / run | `api repos/:repo/pulls/:n/reviews` | 1 |  |  |  |
| **53008540654#1** |  |  | 17 | 1 |  |  |
| 53008540654 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53008540654 | Atomaton Validate PR / machinery | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 1 |  |  |  |
| 53008540654 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53008540654 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53008540654 | Atomaton Validate PR / validate | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` | 2 |  |  |  |
| 53008540654 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53008540654 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53008540654 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53008540654 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53008540654 | Atomaton Validate PR / validate | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 1 |  |  |  |
| 53008540654 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53008540654 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| **53009101215#1** |  |  | 47 | 12 |  |  |
| 53009101215 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53009101215 | Atomaton Validate PR / machinery | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 1 |  |  |  |
| 53009101215 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 10 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `run list` | 8 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `api graphql` | 4 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 3 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` | 2 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/statuses` | 1 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `api repos/:repo/compare/b2c1f6780a5a46bde2fb4fb63bc5cb596b54b78c...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` | 1 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53009101215 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| **53009394974#1** |  |  | 44 | 0 | 42 | 3 |
| 53009394974 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53009394974 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 36 |  |  |  |
| 53009394974 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53009394974 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53009394974 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53009394974 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
