# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-10.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 228 | 0.9% | 103 | 1,752 | 7 | 11.0 |
| Last 30 days | 228 | 0.9% | 103 | 1,752 | 7 | 11.0 |
| Last year | 228 | 0.9% | 103 | 1,752 | 7 | 11.0 |
| All time | 228 | 0.9% | 103 | 1,752 | 7 | 11.0 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 226 |
| `failed` | 1 |
| `stopped` | 1 |

## Last 7 days

60 sessions.

**Ran to an end without a report:** 18 of 58 sessions whose last run the core recorded as `completed` — 31%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**158,054,671 tokens** over 73 runs that reported them, **99.3% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 940,775 | 3,261,835 | 39,466,498 | 39,466,498 | 158,054,671 |
| messages per session | 128 | 241 | 630 | 630 | 8,160 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 25 | 41.7% |
| `reviewer` | 19 | 31.7% |
| `atomaton` | 14 | 23.3% |
| `architect` | 1 | 1.7% |
| `designer` | 1 | 1.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,589 | 67 | 29 | 4.2% |
| `read` | 751 | 9 | 0 | 1.2% |
| `edit` | 248 | 7 | 0 | 2.8% |
| `grep` | 197 | 1 | 0 | 0.5% |
| `write` | 195 | 1 | 0 | 0.5% |
| `fetch` | 178 | 25 | 0 | 14% |
| `get_check_runs` | 74 | 5 | 0 | 6.8% |
| `get_issue` | 72 | 0 | 0 | 0% |
| `get_pr` | 71 | 0 | 0 | 0% |
| `list` | 66 | 1 | 0 | 1.5% |
| `get_issue_comments` | 63 | 0 | 0 | 0% |
| `check_merge_readiness` | 59 | 0 | 0 | 0% |
| `commit_and_push` | 50 | 2 | 0 | 4% |
| `create_pr` | 50 | 16 | 0 | 32% |
| `load_skill` | 49 | 0 | 0 | 0% |
| `get_branch` | 44 | 0 | 0 | 0% |
| `get_pr_diff` | 36 | 0 | 0 | 0% |
| `get_pr_reviews` | 35 | 0 | 0 | 0% |
| `list_pr_review_comments` | 23 | 0 | 0 | 0% |
| `merge_pr` | 23 | 2 | 0 | 8.7% |
| `update_pr` | 23 | 0 | 0 | 0% |
| `glob` | 22 | 0 | 0 | 0% |
| `create_sub_issue` | 21 | 0 | 0 | 0% |
| `request_close_issue` | 20 | 0 | 0 | 0% |
| `launch_sub_agent` | 13 | 0 | 0 | 0% |
| `list_prs` | 13 | 0 | 0 | 0% |
| `search_issues` | 8 | 0 | 0 | 0% |
| `delegate` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `merge_base_into_branch` | 5 | 0 | 0 | 0% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `attach_file` | 3 | 3 | 0 | 100% |
| `create_root_issue` | 3 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,004 | 63.2% |
| `edit` | 258 | 16.2% |
| `search` | 186 | 11.7% |
| `open` | 78 | 4.9% |
| `verify` | 63 | 4% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 39 | 79.6% |
| `pipeline-setup` | 3 | 6.1% |
| `environment` | 2 | 4.1% |
| `web-search` | 2 | 4.1% |
| `invariant-shape` | 1 | 2% |
| `vector-design` | 1 | 2% |
| `visual-design` | 1 | 2% |

## Last 30 days

60 sessions.

**Ran to an end without a report:** 18 of 58 sessions whose last run the core recorded as `completed` — 31%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**158,054,671 tokens** over 73 runs that reported them, **99.3% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 940,775 | 3,261,835 | 39,466,498 | 39,466,498 | 158,054,671 |
| messages per session | 128 | 241 | 630 | 630 | 8,160 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 25 | 41.7% |
| `reviewer` | 19 | 31.7% |
| `atomaton` | 14 | 23.3% |
| `architect` | 1 | 1.7% |
| `designer` | 1 | 1.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,589 | 67 | 29 | 4.2% |
| `read` | 751 | 9 | 0 | 1.2% |
| `edit` | 248 | 7 | 0 | 2.8% |
| `grep` | 197 | 1 | 0 | 0.5% |
| `write` | 195 | 1 | 0 | 0.5% |
| `fetch` | 178 | 25 | 0 | 14% |
| `get_check_runs` | 74 | 5 | 0 | 6.8% |
| `get_issue` | 72 | 0 | 0 | 0% |
| `get_pr` | 71 | 0 | 0 | 0% |
| `list` | 66 | 1 | 0 | 1.5% |
| `get_issue_comments` | 63 | 0 | 0 | 0% |
| `check_merge_readiness` | 59 | 0 | 0 | 0% |
| `commit_and_push` | 50 | 2 | 0 | 4% |
| `create_pr` | 50 | 16 | 0 | 32% |
| `load_skill` | 49 | 0 | 0 | 0% |
| `get_branch` | 44 | 0 | 0 | 0% |
| `get_pr_diff` | 36 | 0 | 0 | 0% |
| `get_pr_reviews` | 35 | 0 | 0 | 0% |
| `list_pr_review_comments` | 23 | 0 | 0 | 0% |
| `merge_pr` | 23 | 2 | 0 | 8.7% |
| `update_pr` | 23 | 0 | 0 | 0% |
| `glob` | 22 | 0 | 0 | 0% |
| `create_sub_issue` | 21 | 0 | 0 | 0% |
| `request_close_issue` | 20 | 0 | 0 | 0% |
| `launch_sub_agent` | 13 | 0 | 0 | 0% |
| `list_prs` | 13 | 0 | 0 | 0% |
| `search_issues` | 8 | 0 | 0 | 0% |
| `delegate` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `merge_base_into_branch` | 5 | 0 | 0 | 0% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `attach_file` | 3 | 3 | 0 | 100% |
| `create_root_issue` | 3 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,004 | 63.2% |
| `edit` | 258 | 16.2% |
| `search` | 186 | 11.7% |
| `open` | 78 | 4.9% |
| `verify` | 63 | 4% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 39 | 79.6% |
| `pipeline-setup` | 3 | 6.1% |
| `environment` | 2 | 4.1% |
| `web-search` | 2 | 4.1% |
| `invariant-shape` | 1 | 2% |
| `vector-design` | 1 | 2% |
| `visual-design` | 1 | 2% |

## Last year

60 sessions.

**Ran to an end without a report:** 18 of 58 sessions whose last run the core recorded as `completed` — 31%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**158,054,671 tokens** over 73 runs that reported them, **99.3% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 940,775 | 3,261,835 | 39,466,498 | 39,466,498 | 158,054,671 |
| messages per session | 128 | 241 | 630 | 630 | 8,160 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 25 | 41.7% |
| `reviewer` | 19 | 31.7% |
| `atomaton` | 14 | 23.3% |
| `architect` | 1 | 1.7% |
| `designer` | 1 | 1.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,589 | 67 | 29 | 4.2% |
| `read` | 751 | 9 | 0 | 1.2% |
| `edit` | 248 | 7 | 0 | 2.8% |
| `grep` | 197 | 1 | 0 | 0.5% |
| `write` | 195 | 1 | 0 | 0.5% |
| `fetch` | 178 | 25 | 0 | 14% |
| `get_check_runs` | 74 | 5 | 0 | 6.8% |
| `get_issue` | 72 | 0 | 0 | 0% |
| `get_pr` | 71 | 0 | 0 | 0% |
| `list` | 66 | 1 | 0 | 1.5% |
| `get_issue_comments` | 63 | 0 | 0 | 0% |
| `check_merge_readiness` | 59 | 0 | 0 | 0% |
| `commit_and_push` | 50 | 2 | 0 | 4% |
| `create_pr` | 50 | 16 | 0 | 32% |
| `load_skill` | 49 | 0 | 0 | 0% |
| `get_branch` | 44 | 0 | 0 | 0% |
| `get_pr_diff` | 36 | 0 | 0 | 0% |
| `get_pr_reviews` | 35 | 0 | 0 | 0% |
| `list_pr_review_comments` | 23 | 0 | 0 | 0% |
| `merge_pr` | 23 | 2 | 0 | 8.7% |
| `update_pr` | 23 | 0 | 0 | 0% |
| `glob` | 22 | 0 | 0 | 0% |
| `create_sub_issue` | 21 | 0 | 0 | 0% |
| `request_close_issue` | 20 | 0 | 0 | 0% |
| `launch_sub_agent` | 13 | 0 | 0 | 0% |
| `list_prs` | 13 | 0 | 0 | 0% |
| `search_issues` | 8 | 0 | 0 | 0% |
| `delegate` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `merge_base_into_branch` | 5 | 0 | 0 | 0% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `attach_file` | 3 | 3 | 0 | 100% |
| `create_root_issue` | 3 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,004 | 63.2% |
| `edit` | 258 | 16.2% |
| `search` | 186 | 11.7% |
| `open` | 78 | 4.9% |
| `verify` | 63 | 4% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 39 | 79.6% |
| `pipeline-setup` | 3 | 6.1% |
| `environment` | 2 | 4.1% |
| `web-search` | 2 | 4.1% |
| `invariant-shape` | 1 | 2% |
| `vector-design` | 1 | 2% |
| `visual-design` | 1 | 2% |

## All time

62 sessions.

**Ran to an end without a report:** 18 of 58 sessions whose last run the core recorded as `completed` — 31%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 2 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**158,054,671 tokens** over 73 runs that reported them, **99.3% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 940,775 | 3,261,835 | 39,466,498 | 39,466,498 | 158,054,671 |
| messages per session | 113 | 241 | 630 | 630 | 8,166 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 27 | 43.5% |
| `reviewer` | 19 | 30.6% |
| `atomaton` | 14 | 22.6% |
| `architect` | 1 | 1.6% |
| `designer` | 1 | 1.6% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,589 | 67 | 29 | 4.2% |
| `read` | 751 | 9 | 0 | 1.2% |
| `edit` | 248 | 7 | 0 | 2.8% |
| `grep` | 197 | 1 | 0 | 0.5% |
| `write` | 195 | 1 | 0 | 0.5% |
| `fetch` | 178 | 25 | 0 | 14% |
| `get_check_runs` | 74 | 5 | 0 | 6.8% |
| `get_issue` | 72 | 0 | 0 | 0% |
| `get_pr` | 71 | 0 | 0 | 0% |
| `list` | 66 | 1 | 0 | 1.5% |
| `get_issue_comments` | 63 | 0 | 0 | 0% |
| `check_merge_readiness` | 59 | 0 | 0 | 0% |
| `commit_and_push` | 50 | 2 | 0 | 4% |
| `create_pr` | 50 | 16 | 0 | 32% |
| `load_skill` | 49 | 0 | 0 | 0% |
| `get_branch` | 44 | 0 | 0 | 0% |
| `get_pr_diff` | 36 | 0 | 0 | 0% |
| `get_pr_reviews` | 35 | 0 | 0 | 0% |
| `list_pr_review_comments` | 23 | 0 | 0 | 0% |
| `merge_pr` | 23 | 2 | 0 | 8.7% |
| `update_pr` | 23 | 0 | 0 | 0% |
| `glob` | 22 | 0 | 0 | 0% |
| `create_sub_issue` | 21 | 0 | 0 | 0% |
| `request_close_issue` | 20 | 0 | 0 | 0% |
| `launch_sub_agent` | 13 | 0 | 0 | 0% |
| `list_prs` | 13 | 0 | 0 | 0% |
| `search_issues` | 8 | 0 | 0 | 0% |
| `delegate` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `merge_base_into_branch` | 5 | 0 | 0 | 0% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `attach_file` | 3 | 3 | 0 | 100% |
| `create_root_issue` | 3 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,004 | 63.2% |
| `edit` | 258 | 16.2% |
| `search` | 186 | 11.7% |
| `open` | 78 | 4.9% |
| `verify` | 63 | 4% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 39 | 79.6% |
| `pipeline-setup` | 3 | 6.1% |
| `environment` | 2 | 4.1% |
| `web-search` | 2 | 4.1% |
| `invariant-shape` | 1 | 2% |
| `vector-design` | 1 | 2% |
| `visual-design` | 1 | 2% |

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
