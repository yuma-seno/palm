# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2027-01-01.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 12 | 0% | 150 | 828 | 23 | 6.6 |
| Last 30 days | 1,304 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| Last year | 1,304 | 1.5% | 131 | 5,040 | 12 | 9.2 |
| All time | 1,304 | 1.5% | 131 | 5,040 | 12 | 9.2 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,285 |
| `stopped` | 11 |
| `failed` | 8 |

## Last 7 days

9 sessions.

**Ran to an end without a report:** 1 of 9 sessions whose last run the core recorded as `completed` — 11.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**10,163,772 tokens** over 7 runs that reported them, **99% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**76.5% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,598,791 | 2,603,736 | 2,603,736 | 2,603,736 | 10,163,772 |
| messages per session | 71 | 83 | 83 | 83 | 592 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 5 | 55.6% |
| `engineer` | 4 | 44.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `read` | 104 | 0 | 0 | 0% |
| `bash` | 57 | 3 | 0 | 5.3% |
| `grep` | 29 | 0 | 0 | 0% |
| `check_merge_readiness` | 11 | 0 | 0 | 0% |
| `load_skill` | 11 | 0 | 0 | 0% |
| `fetch` | 10 | 0 | 0 | 0% |
| `get_issue_comments` | 8 | 0 | 0 | 0% |
| `get_pr` | 7 | 0 | 0 | 0% |
| `commit_and_push` | 5 | 0 | 0 | 0% |
| `get_check_runs` | 5 | 0 | 0 | 0% |
| `list_workflow_runs` | 4 | 0 | 0 | 0% |
| `get_branch` | 3 | 0 | 0 | 0% |
| `get_issue` | 2 | 0 | 0 | 0% |
| `get_workflow_run` | 2 | 0 | 0 | 0% |
| `hand_off_after_ci` | 2 | 0 | 0 | 0% |
| `delegate` | 1 | 0 | 0 | 0% |
| `get_pr_diff` | 1 | 0 | 0 | 0% |
| `list_prs` | 1 | 0 | 0 | 0% |
| `search_issues` | 1 | 0 | 0 | 0% |
| `update_pr` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 44 | 77.2% |
| `open` | 6 | 10.5% |
| `edit` | 5 | 8.8% |
| `search` | 1 | 1.8% |
| `verify` | 1 | 1.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 9 | 81.8% |
| `testing` | 2 | 18.2% |

## Last 30 days

475 sessions.

**Ran to an end without a report:** 147 of 467 sessions whose last run the core recorded as `completed` — 31.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,076,426,144 tokens** over 531 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,546,549 | 11,212,471 | 68,943,594 | 1,076,426,144 |
| messages per session | 104 | 235 | 354 | 715 | 57,612 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 167 | 35.2% |
| `engineer` | 163 | 34.3% |
| `atomaton` | 113 | 23.8% |
| `designer` | 25 | 5.3% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,546 | 414 | 210 | 3.6% |
| `read` | 6,928 | 67 | 0 | 1% |
| `grep` | 2,072 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 647 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 455 | 12 | 0 | 2.6% |
| `get_pr` | 390 | 1 | 0 | 0.3% |
| `check_merge_readiness` | 380 | 0 | 0 | 0% |
| `get_issue` | 379 | 2 | 0 | 0.5% |
| `get_issue_comments` | 374 | 2 | 0 | 0.5% |
| `commit_and_push` | 350 | 21 | 0 | 6% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 286 | 0 | 0 | 0% |
| `get_pr_diff` | 250 | 0 | 0 | 0% |
| `get_branch` | 246 | 2 | 0 | 0.8% |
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
| `hand_off_after_ci` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,852 | 68% |
| `edit` | 1,786 | 15.5% |
| `search` | 982 | 8.5% |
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

475 sessions.

**Ran to an end without a report:** 147 of 467 sessions whose last run the core recorded as `completed` — 31.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,076,426,144 tokens** over 531 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,546,549 | 11,212,471 | 68,943,594 | 1,076,426,144 |
| messages per session | 104 | 235 | 354 | 715 | 57,612 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 167 | 35.2% |
| `engineer` | 163 | 34.3% |
| `atomaton` | 113 | 23.8% |
| `designer` | 25 | 5.3% |
| `architect` | 7 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,546 | 414 | 210 | 3.6% |
| `read` | 6,928 | 67 | 0 | 1% |
| `grep` | 2,072 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 647 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 455 | 12 | 0 | 2.6% |
| `get_pr` | 390 | 1 | 0 | 0.3% |
| `check_merge_readiness` | 380 | 0 | 0 | 0% |
| `get_issue` | 379 | 2 | 0 | 0.5% |
| `get_issue_comments` | 374 | 2 | 0 | 0.5% |
| `commit_and_push` | 350 | 21 | 0 | 6% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 286 | 0 | 0 | 0% |
| `get_pr_diff` | 250 | 0 | 0 | 0% |
| `get_branch` | 246 | 2 | 0 | 0.8% |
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
| `hand_off_after_ci` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,852 | 68% |
| `edit` | 1,786 | 15.5% |
| `search` | 982 | 8.5% |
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

526 sessions.

**Ran to an end without a report:** 147 of 467 sessions whose last run the core recorded as `completed` — 31.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 51 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,076,426,144 tokens** over 531 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,073,694 | 4,546,549 | 11,212,471 | 68,943,594 | 1,076,426,144 |
| messages per session | 93 | 231 | 353 | 715 | 57,877 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 194 | 36.9% |
| `reviewer` | 186 | 35.4% |
| `atomaton` | 113 | 21.5% |
| `designer` | 26 | 4.9% |
| `architect` | 7 | 1.3% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,546 | 414 | 210 | 3.6% |
| `read` | 6,928 | 67 | 0 | 1% |
| `grep` | 2,072 | 22 | 0 | 1.1% |
| `edit` | 1,999 | 32 | 0 | 1.6% |
| `fetch` | 647 | 101 | 0 | 15.6% |
| `write` | 500 | 9 | 0 | 1.8% |
| `get_check_runs` | 455 | 12 | 0 | 2.6% |
| `get_pr` | 390 | 1 | 0 | 0.3% |
| `check_merge_readiness` | 380 | 0 | 0 | 0% |
| `get_issue` | 379 | 2 | 0 | 0.5% |
| `get_issue_comments` | 374 | 2 | 0 | 0.5% |
| `commit_and_push` | 350 | 21 | 0 | 6% |
| `list` | 345 | 4 | 0 | 1.2% |
| `load_skill` | 286 | 0 | 0 | 0% |
| `get_pr_diff` | 250 | 0 | 0 | 0% |
| `get_branch` | 246 | 2 | 0 | 0.8% |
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
| `hand_off_after_ci` | 2 | 0 | 0 | 0% |
| `reload_environment` | 1 | 0 | 0 | 0% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,852 | 68% |
| `edit` | 1,786 | 15.5% |
| `search` | 982 | 8.5% |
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
| `atomaton-github-mcp/check_merge_readiness` | 9 | 72 | 8.0 | `api repos/:repo/actions/runs` 9, `api repos/:repo/actions/workflows/atomaton-check.yml/runs` 9, `api repos/:repo/issues/:n/comments` 9, `api repos/:repo/pulls/:n/files` 9, `api repos/:repo/rules/branches/main` 9, `pr view` 9, `api repos/:repo/commits/6d70355885d8020c19f69d4a25629db3eba7bdba/check-runs` 3, `api repos/:repo/commits/6e36149374070ddef512b42fb0dddec780c6d14c/check-runs` 3, `api repos/:repo/commits/ceea53e7e1ce563ac27aba28406fa061ba9fe94a/check-runs` 3, `api repos/:repo/compare/main...6d70355885d8020c19f69d4a25629db3eba7bdba` 3, `api repos/:repo/compare/main...6e36149374070ddef512b42fb0dddec780c6d14c` 3, `api repos/:repo/compare/main...ceea53e7e1ce563ac27aba28406fa061ba9fe94a` 3 |
| `atomaton-github-mcp/commit_and_push` | 4 | 41 | 10.3 | `api repos/:repo/issues/:n` 12, `api repos/:repo/issues/:n/comments` 12, `api repos/:repo/pulls/:n/files` 5, `pr list` 4, `run list` 4, `workflow run` 4 |
| `atomaton-search-mcp/search_issues` | 1 | 32 | 32.0 | `api repos/:repo/issues/comments` 27, `api repos/:repo/issues` 4, `api rate_limit` 1 |
| `atomaton-github-mcp/get_issue_comments` | 4 | 12 | 3.0 | `api graphql` 8, `issue view` 4 |
| `atomaton-github-mcp/get_pr` | 9 | 9 | 1.0 | `pr view` 9 |
| `atomaton-github-mcp/hand_off_after_ci` | 1 | 5 | 5.0 | `api repos/:repo/issues/:n` 2, `api repos/:repo/issues/:n/comments` 1, `issue comment` 1, `pr view` 1 |
| `atomaton-github-mcp/update_pr` | 1 | 5 | 5.0 | `api repos/:repo/collaborators` 1, `api repos/:repo/issues/:n` 1, `api repos/:repo/issues/:n/comments` 1, `pr edit` 1, `pr view` 1 |
| `atomaton-github-mcp/get_check_runs` | 4 | 4 | 1.0 | `api repos/:repo/commits/atomaton/update-v0.45.55/check-runs` 2, `api repos/:repo/commits/atomaton/update-v0.45.53/check-runs` 1, `api repos/:repo/commits/atomaton/update-v0.45.56/check-runs` 1 |
| `atomaton-github-mcp/list_workflow_runs` | 4 | 4 | 1.0 | `api repos/:repo/actions/runs` 4 |
| `atomaton-github-mcp/get_workflow_run` | 2 | 4 | 2.0 | `api repos/:repo/actions/runs/:n` 2, `api repos/:repo/actions/runs/:n/jobs` 2 |
| `atomaton-github-mcp/get_pr_diff` | 3 | 3 | 1.0 | `api repos/:repo/pulls/:n` 3 |
| `atomaton-github-mcp/get_pr_reviews` | 3 | 3 | 1.0 | `pr view` 3 |
| `atomaton-github-mcp/get_branch` | 2 | 2 | 1.0 | `api repos/:repo/branches/atomaton/update-v0.45.53` 1, `api repos/:repo/branches/atomaton/update-v0.45.56` 1 |
| `atomaton-github-mcp/list_prs` | 1 | 2 | 2.0 | `api graphql` 1, `pr list` 1 |
| `atomaton-files-mcp/read` | 286 | 0 | 0.0 |  |
| `atomaton-shell-mcp/bash@untrusted` | 55 | 0 | 0.0 |  |
| `atomaton-files-mcp/grep` | 25 | 0 | 0.0 |  |
| `atomaton-files-mcp/read@untrusted` | 15 | 0 | 0.0 |  |
| `atomaton-web-mcp/fetch` | 10 | 0 | 0.0 |  |
| `atomaton-files-mcp/grep@untrusted` | 8 | 0 | 0.0 |  |
| `atomaton-files-mcp/glob` | 2 | 0 | 0.0 |  |
| `atomaton-delegate-mcp/delegate` | 1 | 0 | 0.0 |  |
| `atomaton-files-mcp/list@untrusted` | 1 | 0 | 0.0 |  |

### Last hour, all runs

| workflow | endpoint | calls |
| --- | --- | --- |
| **Atomaton Validate PR** | (all) | 241 |
| Atomaton Validate PR | `api repos/:repo/issues/:n/comments` | 45 |
| Atomaton Validate PR | `release download` | 37 |
| Atomaton Validate PR | `pr view` | 27 |
| Atomaton Validate PR | `run list` | 16 |
| Atomaton Validate PR | `api repos/:repo/issues/:n` | 12 |
| Atomaton Validate PR | `api repos/:repo/rules/branches/main` | 9 |
| Atomaton Validate PR | `issue list` | 9 |
| Atomaton Validate PR | `api graphql` | 8 |
| Atomaton Validate PR | `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/check-runs` | 8 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n` | 7 |
| Atomaton Validate PR | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45` | 7 |
| Atomaton Validate PR | `workflow run` | 7 |
| Atomaton Validate PR | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 6 |
| Atomaton Validate PR | `api repos/:repo/collaborators/yuma-seno/permission` | 6 |
| Atomaton Validate PR | `api repos/:repo/commits/ee62126675cfe0fb9320455e03a22d4f88d33608/check-runs` | 6 |
| Atomaton Validate PR | `api repos/:repo/actions/runs/:n/jobs` | 5 |
| Atomaton Validate PR | `api repos/:repo/check-runs/:n` | 5 |
| Atomaton Validate PR | `api repos/:repo/commits/89bcfbe1989c2a178a381d76aff98b9eea19a61f/check-runs` | 4 |
| Atomaton Validate PR | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...89bcfbe1989c2a178a381d76aff98b9eea19a61f` | 4 |
| Atomaton Validate PR | `api repos/:repo/check-runs` | 3 |
| Atomaton Validate PR | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...ee62126675cfe0fb9320455e03a22d4f88d33608` | 3 |
| Atomaton Validate PR | `workflow view` | 3 |
| Atomaton Validate PR | `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/statuses` | 2 |
| Atomaton Validate PR | `api repos/:repo/commits/89bcfbe1989c2a178a381d76aff98b9eea19a61f/statuses` | 1 |
| Atomaton Validate PR | `api repos/:repo/commits/ee62126675cfe0fb9320455e03a22d4f88d33608/statuses` | 1 |
| **Atomaton Runner** | (all) | 112 |
| Atomaton Runner | `api repos/:repo/issues/:n/comments` | 27 |
| Atomaton Runner | `api repos/:repo/issues/:n` | 24 |
| Atomaton Runner | `run list` | 12 |
| Atomaton Runner | `pr view` | 9 |
| Atomaton Runner | `api repos/:repo/pulls/:n/files` | 8 |
| Atomaton Runner | `api graphql` | 5 |
| Atomaton Runner | `api repos/:repo/rules/branches/main` | 3 |
| Atomaton Runner | `api rate_limit` | 2 |
| Atomaton Runner | `api repos/:repo/actions/runs/:n` | 2 |
| Atomaton Runner | `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/check-runs` | 2 |
| Atomaton Runner | `api repos/:repo/issues/comments/:n` | 2 |
| Atomaton Runner | `api repos/:repo/pulls/:n` | 2 |
| Atomaton Runner | `workflow run` | 2 |
| Atomaton Runner | `api repos/:repo/actions/runs` | 1 |
| Atomaton Runner | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |
| Atomaton Runner | `api repos/:repo/collaborators` | 1 |
| Atomaton Runner | `api repos/:repo/commits/89bcfbe1989c2a178a381d76aff98b9eea19a61f/check-runs` | 1 |
| Atomaton Runner | `api repos/:repo/compare/main...ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45` | 1 |
| Atomaton Runner | `api repos/:repo/issues/:n/labels` | 1 |
| Atomaton Runner | `api repos/:repo/pulls/:n/comments` | 1 |
| Atomaton Runner | `api repos/:repo/pulls/:n/reviews` | 1 |
| Atomaton Runner | `issue comment` | 1 |
| Atomaton Runner | `issue view` | 1 |
| Atomaton Runner | `label create` | 1 |
| Atomaton Runner | `pr list` | 1 |
| **Atomaton Patrol** | (all) | 75 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts/:n/zip` | 31 |
| Atomaton Patrol | `api graphql` | 18 |
| Atomaton Patrol | `api rate_limit` | 11 |
| Atomaton Patrol | `api repos/:repo/actions/artifacts` | 4 |
| Atomaton Patrol | `api repos/:repo/issues` | 4 |
| Atomaton Patrol | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 2 |
| Atomaton Patrol | `api repos/:repo/issues/comments` | 2 |
| Atomaton Patrol | `issue list` | 2 |
| Atomaton Patrol | `api repos/:repo/actions/runs` | 1 |
| **Atomaton Manual Comment** | (all) | 24 |
| Atomaton Manual Comment | `api repos/:repo/issues/:n` | 5 |
| Atomaton Manual Comment | `api repos/:repo/issues/:n/comments` | 5 |
| Atomaton Manual Comment | `run list` | 5 |
| Atomaton Manual Comment | `api repos/:repo/collaborators/yuma-seno/permission` | 4 |
| Atomaton Manual Comment | `api repos/:repo/pulls/:n/files` | 2 |
| Atomaton Manual Comment | `api repos/:repo/issues/comments/:n` | 1 |
| Atomaton Manual Comment | `pr view` | 1 |
| Atomaton Manual Comment | `workflow run` | 1 |
| **Atomaton Check** | (all) | 23 |
| Atomaton Check | `api repos/:repo/issues/:n` | 4 |
| Atomaton Check | `api repos/:repo/issues/:n/comments` | 4 |
| Atomaton Check | `api repos/:repo/pulls/:n/files` | 4 |
| Atomaton Check | `api repos/:repo/commits/:sha/branches-where-head` | 2 |
| Atomaton Check | `pr view` | 2 |
| Atomaton Check | `run list` | 2 |
| Atomaton Check | `workflow run` | 2 |
| Atomaton Check | `api repos/:repo/actions/runs/:n/jobs` | 1 |
| Atomaton Check | `api repos/:repo/commits/89bcfbe1989c2a178a381d76aff98b9eea19a61f/check-runs` | 1 |
| Atomaton Check | `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/check-runs` | 1 |
| **Atomaton Update** | (all) | 22 |
| Atomaton Update | `api repos/:repo/issues/:n/comments` | 3 |
| Atomaton Update | `pr list` | 3 |
| Atomaton Update | `api repos/:repo/issues/:n` | 2 |
| Atomaton Update | `api repos/:repo/pulls/:n/files` | 2 |
| Atomaton Update | `release download` | 2 |
| Atomaton Update | `api rate_limit` | 1 |
| Atomaton Update | `api repos/:repo` | 1 |
| Atomaton Update | `api repos/:repo/contents/.github/workflows/atomaton-pr-entry.yml` | 1 |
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

Total: 501 calls.

### By hour

| hour (UTC) | runs | calls | 304 | by workflow |
| --- | --- | --- | --- | --- |
| 2027-01-01 07:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2027-01-01 08:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2027-01-01 09:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2027-01-01 10:00 | 3 | 59 | 0 | Atomaton Patrol: 57, Atomaton New Release: 2 |
| 2027-01-01 11:00 | 3 | 60 | 0 | Atomaton Patrol: 58, Atomaton New Release: 2 |
| 2027-01-01 12:00 | 18 | 501 | 89 | Atomaton Patrol: 75, Atomaton Validate PR: 241, Atomaton Check: 23, Atomaton Update: 22, Atomaton New Release: 4, Atomaton Runner: 112, Atomaton Deploy Entry: 0, Atomaton Manual Comment: 24 |

### Quotas by hour

Lowest `remaining` / `limit` GitHub returned in the hour. Jobs read it now and then, not after every call, so the real low can be lower. `unknown`: not read in that hour. A quota is shared by everything that uses its token, so figures of two repositories are not to be added.

| hour (UTC) | github.token core | github.token graphql | github.token search | github.token code_search | ATOMATON_UPDATE_TOKEN core | ATOMATON_UPDATE_TOKEN graphql |
| --- | --- | --- | --- | --- | --- | --- |
| 2027-01-01 07:00 | 4966 / 5000 | 4986 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-01 08:00 | 4992 / 5000 | 4997 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-01 09:00 | 4985 / 5000 | 4988 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-01 10:00 | 4988 / 5000 | 4995 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-01 11:00 | 4984 / 5000 | 4987 / 5000 | 30 / 30 | 10 / 10 | unknown | unknown |
| 2027-01-01 12:00 | 4828 / 5000 | 4968 / 5000 | 30 / 30 | 10 / 10 | 4983 / 5000 | 4964 / 5000 |

### By run (latest 20)

| run | workflow / job | endpoint | calls | 304 | core.used Δ | graphql.used Δ |
| --- | --- | --- | --- | --- | --- | --- |
| **53129796939#1** |  |  | 2 | 0 |  |  |
| 53129796939 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53129796939 | Atomaton New Release / notify | `issue list` | 1 |  |  |  |
| **53132691856#1** |  |  | 21 | 0 | 6 | 1 |
| 53132691856 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53132691856 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53132691856 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53132691856 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53132691856 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53132691856 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| 53132691856 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 3 |  |  |  |
| 53132691856 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53132691856 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53132691856 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| **53136568068#1** |  |  | 36 | 0 | 4 | 6 |
| 53136568068 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53136568068 | Atomaton Patrol / patrol | `api repos/:repo/issues` | 4 |  |  |  |
| 53136568068 | Atomaton Patrol / patrol | `api rate_limit` | 3 |  |  |  |
| 53136568068 | Atomaton Patrol / patrol | `issue list` | 2 |  |  |  |
| 53136568068 | Atomaton Patrol / patrol | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53136568068 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53136568068 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53136568068 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53136568068 | Atomaton Patrol / dashboard | `api graphql` | 18 |  |  |  |
| 53136568068 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53136685678#1** |  |  | 4 | 0 |  |  |
| 53136685678 | Atomaton New Release / notify | `api rate_limit` | 1 |  |  |  |
| 53136685678 | Atomaton New Release / notify | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53136685678 | Atomaton New Release / notify | `pr list` | 1 |  |  |  |
| 53136685678 | Atomaton New Release / notify | `workflow run` | 1 |  |  |  |
| **53136769706#1** |  |  | 0 | 0 |  |  |
| **53136701458#1** |  |  | 22 | 1 |  |  |
| 53136701458 | Atomaton Update / update | `api repos/:repo/issues/:n/comments` | 3 |  |  |  |
| 53136701458 | Atomaton Update / update | `pr list` | 3 |  |  |  |
| 53136701458 | Atomaton Update / update | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53136701458 | Atomaton Update / update | `api repos/:repo/pulls/:n/files` | 2 |  |  |  |
| 53136701458 | Atomaton Update / update | `release download` | 2 |  |  |  |
| 53136701458 | Atomaton Update / update | `api rate_limit` | 1 |  |  |  |
| 53136701458 | Atomaton Update / update | `api repos/:repo` | 1 |  |  |  |
| 53136701458 | Atomaton Update / update | `api repos/:repo/contents/.github/workflows/atomaton-pr-entry.yml` | 1 |  |  |  |
| 53136701458 | Atomaton Update / update | `api repos/:repo/releases/latest` | 1 |  |  |  |
| 53136701458 | Atomaton Update / update | `issue comment` | 1 |  |  |  |
| 53136701458 | Atomaton Update / update | `issue list` | 1 |  |  |  |
| 53136701458 | Atomaton Update / update | `pr create` | 1 |  |  |  |
| 53136701458 | Atomaton Update / update | `pr view` | 1 |  |  |  |
| 53136701458 | Atomaton Update / update | `run list` | 1 |  |  |  |
| 53136701458 | Atomaton Update / update | `workflow run` | 1 |  |  |  |
| **53136781336#1** |  |  | 19 | 1 |  |  |
| 53136781336 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53136781336 | Atomaton Validate PR / machinery | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...89bcfbe1989c2a178a381d76aff98b9eea19a61f` | 1 |  |  |  |
| 53136781336 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53136781336 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53136781336 | Atomaton Validate PR / validate | `api repos/:repo/commits/89bcfbe1989c2a178a381d76aff98b9eea19a61f/check-runs` | 2 |  |  |  |
| 53136781336 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53136781336 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53136781336 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 53136781336 | Atomaton Validate PR / validate | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...89bcfbe1989c2a178a381d76aff98b9eea19a61f` | 1 |  |  |  |
| 53136781336 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53136781336 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53136781336 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53136781336 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 53136781336 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **53136879280#1** |  |  | 11 | 1 |  |  |
| 53136879280 | Atomaton Check / atomaton-check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |  |  |  |
| 53136879280 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53136879280 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n/comments` | 2 |  |  |  |
| 53136879280 | Atomaton Check / signal-validation | `api repos/:repo/pulls/:n/files` | 2 |  |  |  |
| 53136879280 | Atomaton Check / signal-validation | `api repos/:repo/commits/89bcfbe1989c2a178a381d76aff98b9eea19a61f/check-runs` | 1 |  |  |  |
| 53136879280 | Atomaton Check / signal-validation | `pr view` | 1 |  |  |  |
| 53136879280 | Atomaton Check / signal-validation | `run list` | 1 |  |  |  |
| 53136879280 | Atomaton Check / signal-validation | `workflow run` | 1 |  |  |  |
| **53137344337#1** |  |  | 33 | 8 |  |  |
| 53137344337 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53137344337 | Atomaton Validate PR / machinery | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...89bcfbe1989c2a178a381d76aff98b9eea19a61f` | 1 |  |  |  |
| 53137344337 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 10 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `api repos/:repo/commits/89bcfbe1989c2a178a381d76aff98b9eea19a61f/check-runs` | 2 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 1 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `api repos/:repo/commits/89bcfbe1989c2a178a381d76aff98b9eea19a61f/statuses` | 1 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...89bcfbe1989c2a178a381d76aff98b9eea19a61f` | 1 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53137344337 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| **53137780077#1** |  |  | 19 | 1 |  |  |
| 53137780077 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53137780077 | Atomaton Validate PR / machinery | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45` | 1 |  |  |  |
| 53137780077 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53137780077 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53137780077 | Atomaton Validate PR / validate | `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/check-runs` | 2 |  |  |  |
| 53137780077 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53137780077 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53137780077 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 53137780077 | Atomaton Validate PR / validate | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45` | 1 |  |  |  |
| 53137780077 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53137780077 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53137780077 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53137780077 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 53137780077 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **53137901854#1** |  |  | 18 | 1 |  |  |
| 53137901854 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53137901854 | Atomaton Validate PR / machinery | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45` | 1 |  |  |  |
| 53137901854 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53137901854 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53137901854 | Atomaton Validate PR / validate | `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/check-runs` | 2 |  |  |  |
| 53137901854 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53137901854 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53137901854 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53137901854 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53137901854 | Atomaton Validate PR / validate | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45` | 1 |  |  |  |
| 53137901854 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53137901854 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53137901854 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| **53137461545#1** |  |  | 112 | 26 | 50 | 15 |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/issues/:n/comments` | 27 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/issues/:n` | 24 |  |  |  |
| 53137461545 | Atomaton Runner / run | `run list` | 12 |  |  |  |
| 53137461545 | Atomaton Runner / run | `pr view` | 9 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/pulls/:n/files` | 8 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api graphql` | 5 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/rules/branches/main` | 3 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api rate_limit` | 2 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/actions/runs/:n` | 2 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/check-runs` | 2 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/issues/comments/:n` | 2 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/pulls/:n` | 2 |  |  |  |
| 53137461545 | Atomaton Runner / run | `workflow run` | 2 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/actions/runs` | 1 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/collaborators` | 1 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/commits/89bcfbe1989c2a178a381d76aff98b9eea19a61f/check-runs` | 1 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/compare/main...ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45` | 1 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/issues/:n/labels` | 1 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/pulls/:n/comments` | 1 |  |  |  |
| 53137461545 | Atomaton Runner / run | `api repos/:repo/pulls/:n/reviews` | 1 |  |  |  |
| 53137461545 | Atomaton Runner / run | `issue comment` | 1 |  |  |  |
| 53137461545 | Atomaton Runner / run | `issue view` | 1 |  |  |  |
| 53137461545 | Atomaton Runner / run | `label create` | 1 |  |  |  |
| 53137461545 | Atomaton Runner / run | `pr list` | 1 |  |  |  |
| **53137895733#1** |  |  | 12 | 1 |  |  |
| 53137895733 | Atomaton Check / atomaton-check | `api repos/:repo/commits/:sha/branches-where-head` | 1 |  |  |  |
| 53137895733 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n` | 2 |  |  |  |
| 53137895733 | Atomaton Check / signal-validation | `api repos/:repo/issues/:n/comments` | 2 |  |  |  |
| 53137895733 | Atomaton Check / signal-validation | `api repos/:repo/pulls/:n/files` | 2 |  |  |  |
| 53137895733 | Atomaton Check / signal-validation | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53137895733 | Atomaton Check / signal-validation | `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/check-runs` | 1 |  |  |  |
| 53137895733 | Atomaton Check / signal-validation | `pr view` | 1 |  |  |  |
| 53137895733 | Atomaton Check / signal-validation | `run list` | 1 |  |  |  |
| 53137895733 | Atomaton Check / signal-validation | `workflow run` | 1 |  |  |  |
| **53138380547#1** |  |  | 48 | 13 |  |  |
| 53138380547 | Atomaton Validate PR / machinery | `release download` | 2 |  |  |  |
| 53138380547 | Atomaton Validate PR / machinery | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45` | 1 |  |  |  |
| 53138380547 | Atomaton Validate PR / machinery | `pr view` | 1 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 11 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `run list` | 8 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `api graphql` | 4 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 3 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/check-runs` | 2 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/statuses` | 1 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45` | 1 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53138380547 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| **53139439923#1** |  |  | 39 | 0 | 34 | 1 |
| 53139439923 | Atomaton Patrol / prune-rescue | `api repos/:repo/git/matching-refs/heads/atomaton/rescue/` | 1 |  |  |  |
| 53139439923 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts/:n/zip` | 31 |  |  |  |
| 53139439923 | Atomaton Patrol / collect | `api rate_limit` | 2 |  |  |  |
| 53139439923 | Atomaton Patrol / collect | `api repos/:repo/actions/artifacts` | 2 |  |  |  |
| 53139439923 | Atomaton Patrol / collect | `api repos/:repo/issues/comments` | 1 |  |  |  |
| 53139439923 | Atomaton Patrol / dashboard | `api rate_limit` | 2 |  |  |  |
| **53139920031#1** |  |  | 24 | 10 |  |  |
| 53139920031 | Atomaton Manual Comment / parse | `api repos/:repo/issues/:n` | 5 |  |  |  |
| 53139920031 | Atomaton Manual Comment / parse | `api repos/:repo/issues/:n/comments` | 5 |  |  |  |
| 53139920031 | Atomaton Manual Comment / parse | `run list` | 5 |  |  |  |
| 53139920031 | Atomaton Manual Comment / parse | `api repos/:repo/collaborators/yuma-seno/permission` | 4 |  |  |  |
| 53139920031 | Atomaton Manual Comment / parse | `api repos/:repo/pulls/:n/files` | 2 |  |  |  |
| 53139920031 | Atomaton Manual Comment / parse | `api repos/:repo/issues/comments/:n` | 1 |  |  |  |
| 53139920031 | Atomaton Manual Comment / parse | `pr view` | 1 |  |  |  |
| 53139920031 | Atomaton Manual Comment / parse | `workflow run` | 1 |  |  |  |
| **53139960658#1** |  |  | 27 | 10 |  |  |
| 53139960658 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 8 |  |  |  |
| 53139960658 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 53139960658 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 53139960658 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53139960658 | Atomaton Validate PR / validate | `api repos/:repo/collaborators/yuma-seno/permission` | 2 |  |  |  |
| 53139960658 | Atomaton Validate PR / validate | `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/check-runs` | 2 |  |  |  |
| 53139960658 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53139960658 | Atomaton Validate PR / validate | `api repos/:repo/commits/ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45/statuses` | 1 |  |  |  |
| 53139960658 | Atomaton Validate PR / validate | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...ac3dd0f1139e6c5d2eab12c95df8ce1ff68e4f45` | 1 |  |  |  |
| 53139960658 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53139960658 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53139960658 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| **53140339173#1** |  |  | 16 | 1 |  |  |
| 53140339173 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53140339173 | Atomaton Validate PR / validate | `api repos/:repo/commits/ee62126675cfe0fb9320455e03a22d4f88d33608/check-runs` | 2 |  |  |  |
| 53140339173 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53140339173 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53140339173 | Atomaton Validate PR / validate | `api repos/:repo/check-runs` | 1 |  |  |  |
| 53140339173 | Atomaton Validate PR / validate | `api repos/:repo/collaborators/yuma-seno/permission` | 1 |  |  |  |
| 53140339173 | Atomaton Validate PR / validate | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...ee62126675cfe0fb9320455e03a22d4f88d33608` | 1 |  |  |  |
| 53140339173 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53140339173 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53140339173 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53140339173 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
| 53140339173 | Atomaton Validate PR / validate | `workflow view` | 1 |  |  |  |
| **53140451276#1** |  |  | 15 | 1 |  |  |
| 53140451276 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53140451276 | Atomaton Validate PR / validate | `api repos/:repo/commits/ee62126675cfe0fb9320455e03a22d4f88d33608/check-runs` | 2 |  |  |  |
| 53140451276 | Atomaton Validate PR / validate | `pr view` | 2 |  |  |  |
| 53140451276 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53140451276 | Atomaton Validate PR / validate | `api repos/:repo/actions/workflows/atomaton-check.yml/runs` | 1 |  |  |  |
| 53140451276 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53140451276 | Atomaton Validate PR / validate | `api repos/:repo/collaborators/yuma-seno/permission` | 1 |  |  |  |
| 53140451276 | Atomaton Validate PR / validate | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...ee62126675cfe0fb9320455e03a22d4f88d33608` | 1 |  |  |  |
| 53140451276 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 1 |  |  |  |
| 53140451276 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53140451276 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| **53140940680#1** |  |  | 46 | 14 |  |  |
| 53140940680 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n/comments` | 11 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `run list` | 8 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `api graphql` | 4 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n` | 3 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `api repos/:repo/issues/:n` | 3 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `pr view` | 3 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `release download` | 3 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `api repos/:repo/collaborators/yuma-seno/permission` | 2 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `api repos/:repo/commits/ee62126675cfe0fb9320455e03a22d4f88d33608/check-runs` | 2 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `api repos/:repo/actions/runs/:n/jobs` | 1 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `api repos/:repo/check-runs/:n` | 1 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `api repos/:repo/commits/ee62126675cfe0fb9320455e03a22d4f88d33608/statuses` | 1 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `api repos/:repo/compare/292b8a9073d4d927da06a2de4c6d68d4a5e9ab88...ee62126675cfe0fb9320455e03a22d4f88d33608` | 1 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `api repos/:repo/rules/branches/main` | 1 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `issue list` | 1 |  |  |  |
| 53140940680 | Atomaton Validate PR / validate | `workflow run` | 1 |  |  |  |
