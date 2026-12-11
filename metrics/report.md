# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-11.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 469 | 1.3% | 133 | 5,040 | 12 | 10.1 |
| Last 30 days | 469 | 1.3% | 133 | 5,040 | 12 | 10.1 |
| Last year | 469 | 1.3% | 133 | 5,040 | 12 | 10.1 |
| All time | 469 | 1.3% | 133 | 5,040 | 12 | 10.1 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 463 |
| `stopped` | 4 |
| `failed` | 2 |

## Last 7 days

156 sessions.

**Ran to an end without a report:** 46 of 153 sessions whose last run the core recorded as `completed` — 30.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**428,192,752 tokens** over 180 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,152,690 | 4,238,229 | 39,466,498 | 68,943,594 | 428,192,752 |
| messages per session | 107 | 241 | 630 | 715 | 19,874 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 51 | 32.7% |
| `engineer` | 50 | 32.1% |
| `atomaton` | 44 | 28.2% |
| `designer` | 8 | 5.1% |
| `architect` | 3 | 1.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,614 | 127 | 80 | 3.5% |
| `read` | 2,453 | 24 | 0 | 1% |
| `edit` | 912 | 16 | 0 | 1.8% |
| `grep` | 586 | 6 | 0 | 1% |
| `fetch` | 309 | 36 | 0 | 11.7% |
| `write` | 265 | 2 | 0 | 0.8% |
| `get_check_runs` | 169 | 6 | 0 | 3.6% |
| `get_issue` | 167 | 2 | 0 | 1.2% |
| `list` | 163 | 2 | 0 | 1.2% |
| `get_issue_comments` | 153 | 2 | 0 | 1.3% |
| `get_pr` | 153 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 137 | 0 | 0 | 0% |
| `commit_and_push` | 121 | 10 | 0 | 8.3% |
| `load_skill` | 115 | 0 | 0 | 0% |
| `get_branch` | 98 | 0 | 0 | 0% |
| `get_pr_diff` | 88 | 0 | 0 | 0% |
| `create_pr` | 87 | 17 | 0 | 19.5% |
| `get_pr_reviews` | 75 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 52 | 2 | 0 | 3.8% |
| `list_pr_review_comments` | 50 | 1 | 0 | 2% |
| `request_close_issue` | 50 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 39 | 1 | 0 | 2.6% |
| `publish_draft` | 29 | 0 | 0 | 0% |
| `launch_sub_agent` | 26 | 0 | 0 | 0% |
| `search_issues` | 26 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate` | 11 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,284 | 63.2% |
| `edit` | 545 | 15.1% |
| `search` | 414 | 11.5% |
| `open` | 219 | 6.1% |
| `verify` | 152 | 4.2% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 92 | 80% |
| `environment` | 6 | 5.2% |
| `web-search` | 6 | 5.2% |
| `vector-design` | 4 | 3.5% |
| `pipeline-setup` | 3 | 2.6% |
| `visual-design` | 3 | 2.6% |
| `invariant-shape` | 1 | 0.9% |

## Last 30 days

156 sessions.

**Ran to an end without a report:** 46 of 153 sessions whose last run the core recorded as `completed` — 30.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**428,192,752 tokens** over 180 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,152,690 | 4,238,229 | 39,466,498 | 68,943,594 | 428,192,752 |
| messages per session | 107 | 241 | 630 | 715 | 19,874 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 51 | 32.7% |
| `engineer` | 50 | 32.1% |
| `atomaton` | 44 | 28.2% |
| `designer` | 8 | 5.1% |
| `architect` | 3 | 1.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,614 | 127 | 80 | 3.5% |
| `read` | 2,453 | 24 | 0 | 1% |
| `edit` | 912 | 16 | 0 | 1.8% |
| `grep` | 586 | 6 | 0 | 1% |
| `fetch` | 309 | 36 | 0 | 11.7% |
| `write` | 265 | 2 | 0 | 0.8% |
| `get_check_runs` | 169 | 6 | 0 | 3.6% |
| `get_issue` | 167 | 2 | 0 | 1.2% |
| `list` | 163 | 2 | 0 | 1.2% |
| `get_issue_comments` | 153 | 2 | 0 | 1.3% |
| `get_pr` | 153 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 137 | 0 | 0 | 0% |
| `commit_and_push` | 121 | 10 | 0 | 8.3% |
| `load_skill` | 115 | 0 | 0 | 0% |
| `get_branch` | 98 | 0 | 0 | 0% |
| `get_pr_diff` | 88 | 0 | 0 | 0% |
| `create_pr` | 87 | 17 | 0 | 19.5% |
| `get_pr_reviews` | 75 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 52 | 2 | 0 | 3.8% |
| `list_pr_review_comments` | 50 | 1 | 0 | 2% |
| `request_close_issue` | 50 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 39 | 1 | 0 | 2.6% |
| `publish_draft` | 29 | 0 | 0 | 0% |
| `launch_sub_agent` | 26 | 0 | 0 | 0% |
| `search_issues` | 26 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate` | 11 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,284 | 63.2% |
| `edit` | 545 | 15.1% |
| `search` | 414 | 11.5% |
| `open` | 219 | 6.1% |
| `verify` | 152 | 4.2% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 92 | 80% |
| `environment` | 6 | 5.2% |
| `web-search` | 6 | 5.2% |
| `vector-design` | 4 | 3.5% |
| `pipeline-setup` | 3 | 2.6% |
| `visual-design` | 3 | 2.6% |
| `invariant-shape` | 1 | 0.9% |

## Last year

156 sessions.

**Ran to an end without a report:** 46 of 153 sessions whose last run the core recorded as `completed` — 30.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**428,192,752 tokens** over 180 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,152,690 | 4,238,229 | 39,466,498 | 68,943,594 | 428,192,752 |
| messages per session | 107 | 241 | 630 | 715 | 19,874 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 51 | 32.7% |
| `engineer` | 50 | 32.1% |
| `atomaton` | 44 | 28.2% |
| `designer` | 8 | 5.1% |
| `architect` | 3 | 1.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,614 | 127 | 80 | 3.5% |
| `read` | 2,453 | 24 | 0 | 1% |
| `edit` | 912 | 16 | 0 | 1.8% |
| `grep` | 586 | 6 | 0 | 1% |
| `fetch` | 309 | 36 | 0 | 11.7% |
| `write` | 265 | 2 | 0 | 0.8% |
| `get_check_runs` | 169 | 6 | 0 | 3.6% |
| `get_issue` | 167 | 2 | 0 | 1.2% |
| `list` | 163 | 2 | 0 | 1.2% |
| `get_issue_comments` | 153 | 2 | 0 | 1.3% |
| `get_pr` | 153 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 137 | 0 | 0 | 0% |
| `commit_and_push` | 121 | 10 | 0 | 8.3% |
| `load_skill` | 115 | 0 | 0 | 0% |
| `get_branch` | 98 | 0 | 0 | 0% |
| `get_pr_diff` | 88 | 0 | 0 | 0% |
| `create_pr` | 87 | 17 | 0 | 19.5% |
| `get_pr_reviews` | 75 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 52 | 2 | 0 | 3.8% |
| `list_pr_review_comments` | 50 | 1 | 0 | 2% |
| `request_close_issue` | 50 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 39 | 1 | 0 | 2.6% |
| `publish_draft` | 29 | 0 | 0 | 0% |
| `launch_sub_agent` | 26 | 0 | 0 | 0% |
| `search_issues` | 26 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate` | 11 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,284 | 63.2% |
| `edit` | 545 | 15.1% |
| `search` | 414 | 11.5% |
| `open` | 219 | 6.1% |
| `verify` | 152 | 4.2% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 92 | 80% |
| `environment` | 6 | 5.2% |
| `web-search` | 6 | 5.2% |
| `vector-design` | 4 | 3.5% |
| `pipeline-setup` | 3 | 2.6% |
| `visual-design` | 3 | 2.6% |
| `invariant-shape` | 1 | 0.9% |

## All time

159 sessions.

**Ran to an end without a report:** 46 of 153 sessions whose last run the core recorded as `completed` — 30.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 3 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**428,192,752 tokens** over 180 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,152,690 | 4,238,229 | 39,466,498 | 68,943,594 | 428,192,752 |
| messages per session | 106 | 241 | 630 | 715 | 19,883 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 53 | 33.3% |
| `reviewer` | 51 | 32.1% |
| `atomaton` | 44 | 27.7% |
| `designer` | 8 | 5% |
| `architect` | 3 | 1.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,614 | 127 | 80 | 3.5% |
| `read` | 2,453 | 24 | 0 | 1% |
| `edit` | 912 | 16 | 0 | 1.8% |
| `grep` | 586 | 6 | 0 | 1% |
| `fetch` | 309 | 36 | 0 | 11.7% |
| `write` | 265 | 2 | 0 | 0.8% |
| `get_check_runs` | 169 | 6 | 0 | 3.6% |
| `get_issue` | 167 | 2 | 0 | 1.2% |
| `list` | 163 | 2 | 0 | 1.2% |
| `get_issue_comments` | 153 | 2 | 0 | 1.3% |
| `get_pr` | 153 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 137 | 0 | 0 | 0% |
| `commit_and_push` | 121 | 10 | 0 | 8.3% |
| `load_skill` | 115 | 0 | 0 | 0% |
| `get_branch` | 98 | 0 | 0 | 0% |
| `get_pr_diff` | 88 | 0 | 0 | 0% |
| `create_pr` | 87 | 17 | 0 | 19.5% |
| `get_pr_reviews` | 75 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 52 | 2 | 0 | 3.8% |
| `list_pr_review_comments` | 50 | 1 | 0 | 2% |
| `request_close_issue` | 50 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 39 | 1 | 0 | 2.6% |
| `publish_draft` | 29 | 0 | 0 | 0% |
| `launch_sub_agent` | 26 | 0 | 0 | 0% |
| `search_issues` | 26 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate` | 11 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,284 | 63.2% |
| `edit` | 545 | 15.1% |
| `search` | 414 | 11.5% |
| `open` | 219 | 6.1% |
| `verify` | 152 | 4.2% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 92 | 80% |
| `environment` | 6 | 5.2% |
| `web-search` | 6 | 5.2% |
| `vector-design` | 4 | 3.5% |
| `pipeline-setup` | 3 | 2.6% |
| `visual-design` | 3 | 2.6% |
| `invariant-shape` | 1 | 0.9% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

Nothing reported a problem alongside an answer.

## Never used

Over all time, because something used once a year is still used. Each of these sits in the prompt of every run and returns nothing.

Every declared server has been called at least once.

Skills never loaded:

- `agent-prompt-surface`
- `customer-doc`
- `gh-actions-surface`
- `on-demand-audit`
- `secrets-in-a-check`
