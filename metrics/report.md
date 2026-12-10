# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-10.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 233 | 0.9% | 103 | 1,752 | 7 | 11.0 |
| Last 30 days | 233 | 0.9% | 103 | 1,752 | 7 | 11.0 |
| Last year | 233 | 0.9% | 103 | 1,752 | 7 | 11.0 |
| All time | 233 | 0.9% | 103 | 1,752 | 7 | 11.0 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 231 |
| `failed` | 1 |
| `stopped` | 1 |

## Last 7 days

63 sessions.

**Ran to an end without a report:** 19 of 61 sessions whose last run the core recorded as `completed` — 31.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**163,264,129 tokens** over 76 runs that reported them, **99.3% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,261,835 | 39,466,498 | 39,466,498 | 163,264,129 |
| messages per session | 128 | 241 | 630 | 630 | 8,588 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 26 | 41.3% |
| `reviewer` | 20 | 31.7% |
| `atomaton` | 15 | 23.8% |
| `architect` | 1 | 1.6% |
| `designer` | 1 | 1.6% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,661 | 70 | 32 | 4.2% |
| `read` | 819 | 10 | 0 | 1.2% |
| `edit` | 275 | 7 | 0 | 2.5% |
| `grep` | 209 | 1 | 0 | 0.5% |
| `write` | 201 | 2 | 0 | 1% |
| `fetch` | 183 | 25 | 0 | 13.7% |
| `get_check_runs` | 78 | 5 | 0 | 6.4% |
| `get_issue` | 76 | 0 | 0 | 0% |
| `get_pr` | 74 | 0 | 0 | 0% |
| `list` | 72 | 1 | 0 | 1.4% |
| `get_issue_comments` | 67 | 0 | 0 | 0% |
| `check_merge_readiness` | 61 | 0 | 0 | 0% |
| `commit_and_push` | 53 | 2 | 0 | 3.8% |
| `load_skill` | 52 | 0 | 0 | 0% |
| `create_pr` | 51 | 16 | 0 | 31.4% |
| `get_branch` | 47 | 0 | 0 | 0% |
| `get_pr_diff` | 37 | 0 | 0 | 0% |
| `get_pr_reviews` | 36 | 0 | 0 | 0% |
| `list_pr_review_comments` | 24 | 0 | 0 | 0% |
| `merge_pr` | 24 | 2 | 0 | 8.3% |
| `update_pr` | 24 | 0 | 0 | 0% |
| `glob` | 23 | 0 | 0 | 0% |
| `create_sub_issue` | 21 | 0 | 0 | 0% |
| `request_close_issue` | 21 | 0 | 0 | 0% |
| `launch_sub_agent` | 13 | 0 | 0 | 0% |
| `list_prs` | 13 | 0 | 0 | 0% |
| `search_issues` | 8 | 0 | 0 | 0% |
| `delegate` | 7 | 0 | 0 | 0% |
| `publish_draft` | 7 | 0 | 0 | 0% |
| `merge_base_into_branch` | 5 | 0 | 0 | 0% |
| `attach_file` | 4 | 4 | 0 | 100% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `create_root_issue` | 3 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,071 | 64.5% |
| `edit` | 260 | 15.7% |
| `search` | 187 | 11.3% |
| `open` | 78 | 4.7% |
| `verify` | 65 | 3.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 41 | 78.8% |
| `pipeline-setup` | 3 | 5.8% |
| `environment` | 2 | 3.8% |
| `visual-design` | 2 | 3.8% |
| `web-search` | 2 | 3.8% |
| `invariant-shape` | 1 | 1.9% |
| `vector-design` | 1 | 1.9% |

## Last 30 days

63 sessions.

**Ran to an end without a report:** 19 of 61 sessions whose last run the core recorded as `completed` — 31.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**163,264,129 tokens** over 76 runs that reported them, **99.3% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,261,835 | 39,466,498 | 39,466,498 | 163,264,129 |
| messages per session | 128 | 241 | 630 | 630 | 8,588 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 26 | 41.3% |
| `reviewer` | 20 | 31.7% |
| `atomaton` | 15 | 23.8% |
| `architect` | 1 | 1.6% |
| `designer` | 1 | 1.6% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,661 | 70 | 32 | 4.2% |
| `read` | 819 | 10 | 0 | 1.2% |
| `edit` | 275 | 7 | 0 | 2.5% |
| `grep` | 209 | 1 | 0 | 0.5% |
| `write` | 201 | 2 | 0 | 1% |
| `fetch` | 183 | 25 | 0 | 13.7% |
| `get_check_runs` | 78 | 5 | 0 | 6.4% |
| `get_issue` | 76 | 0 | 0 | 0% |
| `get_pr` | 74 | 0 | 0 | 0% |
| `list` | 72 | 1 | 0 | 1.4% |
| `get_issue_comments` | 67 | 0 | 0 | 0% |
| `check_merge_readiness` | 61 | 0 | 0 | 0% |
| `commit_and_push` | 53 | 2 | 0 | 3.8% |
| `load_skill` | 52 | 0 | 0 | 0% |
| `create_pr` | 51 | 16 | 0 | 31.4% |
| `get_branch` | 47 | 0 | 0 | 0% |
| `get_pr_diff` | 37 | 0 | 0 | 0% |
| `get_pr_reviews` | 36 | 0 | 0 | 0% |
| `list_pr_review_comments` | 24 | 0 | 0 | 0% |
| `merge_pr` | 24 | 2 | 0 | 8.3% |
| `update_pr` | 24 | 0 | 0 | 0% |
| `glob` | 23 | 0 | 0 | 0% |
| `create_sub_issue` | 21 | 0 | 0 | 0% |
| `request_close_issue` | 21 | 0 | 0 | 0% |
| `launch_sub_agent` | 13 | 0 | 0 | 0% |
| `list_prs` | 13 | 0 | 0 | 0% |
| `search_issues` | 8 | 0 | 0 | 0% |
| `delegate` | 7 | 0 | 0 | 0% |
| `publish_draft` | 7 | 0 | 0 | 0% |
| `merge_base_into_branch` | 5 | 0 | 0 | 0% |
| `attach_file` | 4 | 4 | 0 | 100% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `create_root_issue` | 3 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,071 | 64.5% |
| `edit` | 260 | 15.7% |
| `search` | 187 | 11.3% |
| `open` | 78 | 4.7% |
| `verify` | 65 | 3.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 41 | 78.8% |
| `pipeline-setup` | 3 | 5.8% |
| `environment` | 2 | 3.8% |
| `visual-design` | 2 | 3.8% |
| `web-search` | 2 | 3.8% |
| `invariant-shape` | 1 | 1.9% |
| `vector-design` | 1 | 1.9% |

## Last year

63 sessions.

**Ran to an end without a report:** 19 of 61 sessions whose last run the core recorded as `completed` — 31.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**163,264,129 tokens** over 76 runs that reported them, **99.3% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,261,835 | 39,466,498 | 39,466,498 | 163,264,129 |
| messages per session | 128 | 241 | 630 | 630 | 8,588 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 26 | 41.3% |
| `reviewer` | 20 | 31.7% |
| `atomaton` | 15 | 23.8% |
| `architect` | 1 | 1.6% |
| `designer` | 1 | 1.6% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,661 | 70 | 32 | 4.2% |
| `read` | 819 | 10 | 0 | 1.2% |
| `edit` | 275 | 7 | 0 | 2.5% |
| `grep` | 209 | 1 | 0 | 0.5% |
| `write` | 201 | 2 | 0 | 1% |
| `fetch` | 183 | 25 | 0 | 13.7% |
| `get_check_runs` | 78 | 5 | 0 | 6.4% |
| `get_issue` | 76 | 0 | 0 | 0% |
| `get_pr` | 74 | 0 | 0 | 0% |
| `list` | 72 | 1 | 0 | 1.4% |
| `get_issue_comments` | 67 | 0 | 0 | 0% |
| `check_merge_readiness` | 61 | 0 | 0 | 0% |
| `commit_and_push` | 53 | 2 | 0 | 3.8% |
| `load_skill` | 52 | 0 | 0 | 0% |
| `create_pr` | 51 | 16 | 0 | 31.4% |
| `get_branch` | 47 | 0 | 0 | 0% |
| `get_pr_diff` | 37 | 0 | 0 | 0% |
| `get_pr_reviews` | 36 | 0 | 0 | 0% |
| `list_pr_review_comments` | 24 | 0 | 0 | 0% |
| `merge_pr` | 24 | 2 | 0 | 8.3% |
| `update_pr` | 24 | 0 | 0 | 0% |
| `glob` | 23 | 0 | 0 | 0% |
| `create_sub_issue` | 21 | 0 | 0 | 0% |
| `request_close_issue` | 21 | 0 | 0 | 0% |
| `launch_sub_agent` | 13 | 0 | 0 | 0% |
| `list_prs` | 13 | 0 | 0 | 0% |
| `search_issues` | 8 | 0 | 0 | 0% |
| `delegate` | 7 | 0 | 0 | 0% |
| `publish_draft` | 7 | 0 | 0 | 0% |
| `merge_base_into_branch` | 5 | 0 | 0 | 0% |
| `attach_file` | 4 | 4 | 0 | 100% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `create_root_issue` | 3 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,071 | 64.5% |
| `edit` | 260 | 15.7% |
| `search` | 187 | 11.3% |
| `open` | 78 | 4.7% |
| `verify` | 65 | 3.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 41 | 78.8% |
| `pipeline-setup` | 3 | 5.8% |
| `environment` | 2 | 3.8% |
| `visual-design` | 2 | 3.8% |
| `web-search` | 2 | 3.8% |
| `invariant-shape` | 1 | 1.9% |
| `vector-design` | 1 | 1.9% |

## All time

65 sessions.

**Ran to an end without a report:** 19 of 61 sessions whose last run the core recorded as `completed` — 31.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 2 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**163,264,129 tokens** over 76 runs that reported them, **99.3% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,261,835 | 39,466,498 | 39,466,498 | 163,264,129 |
| messages per session | 113 | 241 | 630 | 630 | 8,594 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 28 | 43.1% |
| `reviewer` | 20 | 30.8% |
| `atomaton` | 15 | 23.1% |
| `architect` | 1 | 1.5% |
| `designer` | 1 | 1.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,661 | 70 | 32 | 4.2% |
| `read` | 819 | 10 | 0 | 1.2% |
| `edit` | 275 | 7 | 0 | 2.5% |
| `grep` | 209 | 1 | 0 | 0.5% |
| `write` | 201 | 2 | 0 | 1% |
| `fetch` | 183 | 25 | 0 | 13.7% |
| `get_check_runs` | 78 | 5 | 0 | 6.4% |
| `get_issue` | 76 | 0 | 0 | 0% |
| `get_pr` | 74 | 0 | 0 | 0% |
| `list` | 72 | 1 | 0 | 1.4% |
| `get_issue_comments` | 67 | 0 | 0 | 0% |
| `check_merge_readiness` | 61 | 0 | 0 | 0% |
| `commit_and_push` | 53 | 2 | 0 | 3.8% |
| `load_skill` | 52 | 0 | 0 | 0% |
| `create_pr` | 51 | 16 | 0 | 31.4% |
| `get_branch` | 47 | 0 | 0 | 0% |
| `get_pr_diff` | 37 | 0 | 0 | 0% |
| `get_pr_reviews` | 36 | 0 | 0 | 0% |
| `list_pr_review_comments` | 24 | 0 | 0 | 0% |
| `merge_pr` | 24 | 2 | 0 | 8.3% |
| `update_pr` | 24 | 0 | 0 | 0% |
| `glob` | 23 | 0 | 0 | 0% |
| `create_sub_issue` | 21 | 0 | 0 | 0% |
| `request_close_issue` | 21 | 0 | 0 | 0% |
| `launch_sub_agent` | 13 | 0 | 0 | 0% |
| `list_prs` | 13 | 0 | 0 | 0% |
| `search_issues` | 8 | 0 | 0 | 0% |
| `delegate` | 7 | 0 | 0 | 0% |
| `publish_draft` | 7 | 0 | 0 | 0% |
| `merge_base_into_branch` | 5 | 0 | 0 | 0% |
| `attach_file` | 4 | 4 | 0 | 100% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `create_root_issue` | 3 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,071 | 64.5% |
| `edit` | 260 | 15.7% |
| `search` | 187 | 11.3% |
| `open` | 78 | 4.7% |
| `verify` | 65 | 3.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 41 | 78.8% |
| `pipeline-setup` | 3 | 5.8% |
| `environment` | 2 | 3.8% |
| `visual-design` | 2 | 3.8% |
| `web-search` | 2 | 3.8% |
| `invariant-shape` | 1 | 1.9% |
| `vector-design` | 1 | 1.9% |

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
