# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-11.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 332 | 1.5% | 110 | 1,752 | 8 | 10.8 |
| Last 30 days | 332 | 1.5% | 110 | 1,752 | 8 | 10.8 |
| Last year | 332 | 1.5% | 110 | 1,752 | 8 | 10.8 |
| All time | 332 | 1.5% | 110 | 1,752 | 8 | 10.8 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 327 |
| `stopped` | 3 |
| `failed` | 2 |

## Last 7 days

111 sessions.

**Ran to an end without a report:** 33 of 108 sessions whose last run the core recorded as `completed` — 30.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**238,441,196 tokens** over 127 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 238,441,196 |
| messages per session | 106 | 237 | 321 | 630 | 13,635 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 36 | 32.4% |
| `reviewer` | 36 | 32.4% |
| `atomaton` | 35 | 31.5% |
| `architect` | 3 | 2.7% |
| `designer` | 1 | 0.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,366 | 93 | 68 | 3.9% |
| `read` | 1,595 | 22 | 0 | 1.4% |
| `edit` | 583 | 13 | 0 | 2.2% |
| `grep` | 400 | 5 | 0 | 1.3% |
| `fetch` | 256 | 31 | 0 | 12.1% |
| `write` | 243 | 2 | 0 | 0.8% |
| `get_issue` | 134 | 2 | 0 | 1.5% |
| `list` | 134 | 2 | 0 | 1.5% |
| `get_issue_comments` | 120 | 2 | 0 | 1.7% |
| `get_check_runs` | 118 | 6 | 0 | 5.1% |
| `get_pr` | 112 | 1 | 0 | 0.9% |
| `check_merge_readiness` | 91 | 0 | 0 | 0% |
| `commit_and_push` | 85 | 6 | 0 | 7.1% |
| `load_skill` | 83 | 0 | 0 | 0% |
| `get_branch` | 82 | 0 | 0 | 0% |
| `create_pr` | 68 | 17 | 0 | 25% |
| `get_pr_diff` | 62 | 0 | 0 | 0% |
| `get_pr_reviews` | 53 | 0 | 0 | 0% |
| `glob` | 48 | 0 | 0 | 0% |
| `merge_pr` | 39 | 2 | 0 | 5.1% |
| `request_close_issue` | 35 | 0 | 0 | 0% |
| `list_pr_review_comments` | 34 | 1 | 0 | 2.9% |
| `update_pr` | 34 | 1 | 0 | 2.9% |
| `create_sub_issue` | 33 | 1 | 0 | 3% |
| `list_prs` | 21 | 0 | 0 | 0% |
| `launch_sub_agent` | 20 | 0 | 0 | 0% |
| `search_issues` | 18 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `delegate` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `search_code` | 6 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,559 | 65.9% |
| `edit` | 338 | 14.3% |
| `search` | 262 | 11.1% |
| `open` | 116 | 4.9% |
| `verify` | 91 | 3.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 66 | 79.5% |
| `environment` | 6 | 7.2% |
| `pipeline-setup` | 3 | 3.6% |
| `visual-design` | 3 | 3.6% |
| `vector-design` | 2 | 2.4% |
| `web-search` | 2 | 2.4% |
| `invariant-shape` | 1 | 1.2% |

## Last 30 days

111 sessions.

**Ran to an end without a report:** 33 of 108 sessions whose last run the core recorded as `completed` — 30.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**238,441,196 tokens** over 127 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 238,441,196 |
| messages per session | 106 | 237 | 321 | 630 | 13,635 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 36 | 32.4% |
| `reviewer` | 36 | 32.4% |
| `atomaton` | 35 | 31.5% |
| `architect` | 3 | 2.7% |
| `designer` | 1 | 0.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,366 | 93 | 68 | 3.9% |
| `read` | 1,595 | 22 | 0 | 1.4% |
| `edit` | 583 | 13 | 0 | 2.2% |
| `grep` | 400 | 5 | 0 | 1.3% |
| `fetch` | 256 | 31 | 0 | 12.1% |
| `write` | 243 | 2 | 0 | 0.8% |
| `get_issue` | 134 | 2 | 0 | 1.5% |
| `list` | 134 | 2 | 0 | 1.5% |
| `get_issue_comments` | 120 | 2 | 0 | 1.7% |
| `get_check_runs` | 118 | 6 | 0 | 5.1% |
| `get_pr` | 112 | 1 | 0 | 0.9% |
| `check_merge_readiness` | 91 | 0 | 0 | 0% |
| `commit_and_push` | 85 | 6 | 0 | 7.1% |
| `load_skill` | 83 | 0 | 0 | 0% |
| `get_branch` | 82 | 0 | 0 | 0% |
| `create_pr` | 68 | 17 | 0 | 25% |
| `get_pr_diff` | 62 | 0 | 0 | 0% |
| `get_pr_reviews` | 53 | 0 | 0 | 0% |
| `glob` | 48 | 0 | 0 | 0% |
| `merge_pr` | 39 | 2 | 0 | 5.1% |
| `request_close_issue` | 35 | 0 | 0 | 0% |
| `list_pr_review_comments` | 34 | 1 | 0 | 2.9% |
| `update_pr` | 34 | 1 | 0 | 2.9% |
| `create_sub_issue` | 33 | 1 | 0 | 3% |
| `list_prs` | 21 | 0 | 0 | 0% |
| `launch_sub_agent` | 20 | 0 | 0 | 0% |
| `search_issues` | 18 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `delegate` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `search_code` | 6 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,559 | 65.9% |
| `edit` | 338 | 14.3% |
| `search` | 262 | 11.1% |
| `open` | 116 | 4.9% |
| `verify` | 91 | 3.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 66 | 79.5% |
| `environment` | 6 | 7.2% |
| `pipeline-setup` | 3 | 3.6% |
| `visual-design` | 3 | 3.6% |
| `vector-design` | 2 | 2.4% |
| `web-search` | 2 | 2.4% |
| `invariant-shape` | 1 | 1.2% |

## Last year

111 sessions.

**Ran to an end without a report:** 33 of 108 sessions whose last run the core recorded as `completed` — 30.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**238,441,196 tokens** over 127 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 238,441,196 |
| messages per session | 106 | 237 | 321 | 630 | 13,635 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 36 | 32.4% |
| `reviewer` | 36 | 32.4% |
| `atomaton` | 35 | 31.5% |
| `architect` | 3 | 2.7% |
| `designer` | 1 | 0.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,366 | 93 | 68 | 3.9% |
| `read` | 1,595 | 22 | 0 | 1.4% |
| `edit` | 583 | 13 | 0 | 2.2% |
| `grep` | 400 | 5 | 0 | 1.3% |
| `fetch` | 256 | 31 | 0 | 12.1% |
| `write` | 243 | 2 | 0 | 0.8% |
| `get_issue` | 134 | 2 | 0 | 1.5% |
| `list` | 134 | 2 | 0 | 1.5% |
| `get_issue_comments` | 120 | 2 | 0 | 1.7% |
| `get_check_runs` | 118 | 6 | 0 | 5.1% |
| `get_pr` | 112 | 1 | 0 | 0.9% |
| `check_merge_readiness` | 91 | 0 | 0 | 0% |
| `commit_and_push` | 85 | 6 | 0 | 7.1% |
| `load_skill` | 83 | 0 | 0 | 0% |
| `get_branch` | 82 | 0 | 0 | 0% |
| `create_pr` | 68 | 17 | 0 | 25% |
| `get_pr_diff` | 62 | 0 | 0 | 0% |
| `get_pr_reviews` | 53 | 0 | 0 | 0% |
| `glob` | 48 | 0 | 0 | 0% |
| `merge_pr` | 39 | 2 | 0 | 5.1% |
| `request_close_issue` | 35 | 0 | 0 | 0% |
| `list_pr_review_comments` | 34 | 1 | 0 | 2.9% |
| `update_pr` | 34 | 1 | 0 | 2.9% |
| `create_sub_issue` | 33 | 1 | 0 | 3% |
| `list_prs` | 21 | 0 | 0 | 0% |
| `launch_sub_agent` | 20 | 0 | 0 | 0% |
| `search_issues` | 18 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `delegate` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `search_code` | 6 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,559 | 65.9% |
| `edit` | 338 | 14.3% |
| `search` | 262 | 11.1% |
| `open` | 116 | 4.9% |
| `verify` | 91 | 3.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 66 | 79.5% |
| `environment` | 6 | 7.2% |
| `pipeline-setup` | 3 | 3.6% |
| `visual-design` | 3 | 3.6% |
| `vector-design` | 2 | 2.4% |
| `web-search` | 2 | 2.4% |
| `invariant-shape` | 1 | 1.2% |

## All time

114 sessions.

**Ran to an end without a report:** 33 of 108 sessions whose last run the core recorded as `completed` — 30.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 3 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**238,441,196 tokens** over 127 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 238,441,196 |
| messages per session | 104 | 237 | 321 | 630 | 13,644 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 39 | 34.2% |
| `reviewer` | 36 | 31.6% |
| `atomaton` | 35 | 30.7% |
| `architect` | 3 | 2.6% |
| `designer` | 1 | 0.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,366 | 93 | 68 | 3.9% |
| `read` | 1,595 | 22 | 0 | 1.4% |
| `edit` | 583 | 13 | 0 | 2.2% |
| `grep` | 400 | 5 | 0 | 1.3% |
| `fetch` | 256 | 31 | 0 | 12.1% |
| `write` | 243 | 2 | 0 | 0.8% |
| `get_issue` | 134 | 2 | 0 | 1.5% |
| `list` | 134 | 2 | 0 | 1.5% |
| `get_issue_comments` | 120 | 2 | 0 | 1.7% |
| `get_check_runs` | 118 | 6 | 0 | 5.1% |
| `get_pr` | 112 | 1 | 0 | 0.9% |
| `check_merge_readiness` | 91 | 0 | 0 | 0% |
| `commit_and_push` | 85 | 6 | 0 | 7.1% |
| `load_skill` | 83 | 0 | 0 | 0% |
| `get_branch` | 82 | 0 | 0 | 0% |
| `create_pr` | 68 | 17 | 0 | 25% |
| `get_pr_diff` | 62 | 0 | 0 | 0% |
| `get_pr_reviews` | 53 | 0 | 0 | 0% |
| `glob` | 48 | 0 | 0 | 0% |
| `merge_pr` | 39 | 2 | 0 | 5.1% |
| `request_close_issue` | 35 | 0 | 0 | 0% |
| `list_pr_review_comments` | 34 | 1 | 0 | 2.9% |
| `update_pr` | 34 | 1 | 0 | 2.9% |
| `create_sub_issue` | 33 | 1 | 0 | 3% |
| `list_prs` | 21 | 0 | 0 | 0% |
| `launch_sub_agent` | 20 | 0 | 0 | 0% |
| `search_issues` | 18 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `delegate` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `search_code` | 6 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,559 | 65.9% |
| `edit` | 338 | 14.3% |
| `search` | 262 | 11.1% |
| `open` | 116 | 4.9% |
| `verify` | 91 | 3.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 66 | 79.5% |
| `environment` | 6 | 7.2% |
| `pipeline-setup` | 3 | 3.6% |
| `visual-design` | 3 | 3.6% |
| `vector-design` | 2 | 2.4% |
| `web-search` | 2 | 2.4% |
| `invariant-shape` | 1 | 1.2% |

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
