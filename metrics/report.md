# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-09.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 83 | 2.4% | 134 | 1,009 | 8 | 11.2 |
| Last 30 days | 83 | 2.4% | 134 | 1,009 | 8 | 11.2 |
| Last year | 83 | 2.4% | 134 | 1,009 | 8 | 11.2 |
| All time | 83 | 2.4% | 134 | 1,009 | 8 | 11.2 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 81 |
| `failed` | 1 |
| `stopped` | 1 |

## Last 7 days

27 sessions.

**Ran to an end without a report:** 12 of 25 sessions whose last run the core recorded as `completed` — 48%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**60,293,636 tokens** over 30 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,322,391 | 5,714,169 | 9,354,597 | 9,354,597 | 60,293,636 |
| messages per session | 135 | 241 | 321 | 321 | 3,808 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 12 | 44.4% |
| `reviewer` | 7 | 25.9% |
| `atomaton` | 6 | 22.2% |
| `architect` | 1 | 3.7% |
| `designer` | 1 | 3.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 837 | 45 | 15 | 5.4% |
| `read` | 322 | 7 | 0 | 2.2% |
| `write` | 139 | 1 | 0 | 0.7% |
| `fetch` | 97 | 13 | 0 | 13.4% |
| `grep` | 82 | 0 | 0 | 0% |
| `edit` | 75 | 6 | 0 | 8% |
| `get_issue` | 43 | 0 | 0 | 0% |
| `get_issue_comments` | 33 | 0 | 0 | 0% |
| `get_pr` | 29 | 0 | 0 | 0% |
| `list` | 29 | 0 | 0 | 0% |
| `commit_and_push` | 26 | 2 | 0 | 7.7% |
| `get_check_runs` | 24 | 2 | 0 | 8.3% |
| `load_skill` | 23 | 0 | 0 | 0% |
| `create_pr` | 22 | 3 | 0 | 13.6% |
| `get_branch` | 19 | 0 | 0 | 0% |
| `check_merge_readiness` | 18 | 0 | 0 | 0% |
| `get_pr_diff` | 17 | 0 | 0 | 0% |
| `create_sub_issue` | 11 | 0 | 0 | 0% |
| `get_pr_reviews` | 11 | 0 | 0 | 0% |
| `update_pr` | 11 | 0 | 0 | 0% |
| `request_close_issue` | 10 | 0 | 0 | 0% |
| `glob` | 8 | 0 | 0 | 0% |
| `merge_pr` | 8 | 0 | 0 | 0% |
| `launch_sub_agent` | 6 | 0 | 0 | 0% |
| `list_pr_review_comments` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `search_issues` | 5 | 0 | 0 | 0% |
| `list_prs` | 4 | 0 | 0 | 0% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `delegate` | 3 | 0 | 0 | 0% |
| `merge_base_into_branch` | 3 | 0 | 0 | 0% |
| `attach_file` | 2 | 2 | 0 | 100% |
| `create_root_issue` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 610 | 72.9% |
| `edit` | 130 | 15.5% |
| `search` | 50 | 6% |
| `open` | 33 | 3.9% |
| `verify` | 14 | 1.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 16 | 69.6% |
| `pipeline-setup` | 3 | 13% |
| `environment` | 1 | 4.3% |
| `invariant-shape` | 1 | 4.3% |
| `vector-design` | 1 | 4.3% |
| `visual-design` | 1 | 4.3% |

## Last 30 days

27 sessions.

**Ran to an end without a report:** 12 of 25 sessions whose last run the core recorded as `completed` — 48%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**60,293,636 tokens** over 30 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,322,391 | 5,714,169 | 9,354,597 | 9,354,597 | 60,293,636 |
| messages per session | 135 | 241 | 321 | 321 | 3,808 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 12 | 44.4% |
| `reviewer` | 7 | 25.9% |
| `atomaton` | 6 | 22.2% |
| `architect` | 1 | 3.7% |
| `designer` | 1 | 3.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 837 | 45 | 15 | 5.4% |
| `read` | 322 | 7 | 0 | 2.2% |
| `write` | 139 | 1 | 0 | 0.7% |
| `fetch` | 97 | 13 | 0 | 13.4% |
| `grep` | 82 | 0 | 0 | 0% |
| `edit` | 75 | 6 | 0 | 8% |
| `get_issue` | 43 | 0 | 0 | 0% |
| `get_issue_comments` | 33 | 0 | 0 | 0% |
| `get_pr` | 29 | 0 | 0 | 0% |
| `list` | 29 | 0 | 0 | 0% |
| `commit_and_push` | 26 | 2 | 0 | 7.7% |
| `get_check_runs` | 24 | 2 | 0 | 8.3% |
| `load_skill` | 23 | 0 | 0 | 0% |
| `create_pr` | 22 | 3 | 0 | 13.6% |
| `get_branch` | 19 | 0 | 0 | 0% |
| `check_merge_readiness` | 18 | 0 | 0 | 0% |
| `get_pr_diff` | 17 | 0 | 0 | 0% |
| `create_sub_issue` | 11 | 0 | 0 | 0% |
| `get_pr_reviews` | 11 | 0 | 0 | 0% |
| `update_pr` | 11 | 0 | 0 | 0% |
| `request_close_issue` | 10 | 0 | 0 | 0% |
| `glob` | 8 | 0 | 0 | 0% |
| `merge_pr` | 8 | 0 | 0 | 0% |
| `launch_sub_agent` | 6 | 0 | 0 | 0% |
| `list_pr_review_comments` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `search_issues` | 5 | 0 | 0 | 0% |
| `list_prs` | 4 | 0 | 0 | 0% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `delegate` | 3 | 0 | 0 | 0% |
| `merge_base_into_branch` | 3 | 0 | 0 | 0% |
| `attach_file` | 2 | 2 | 0 | 100% |
| `create_root_issue` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 610 | 72.9% |
| `edit` | 130 | 15.5% |
| `search` | 50 | 6% |
| `open` | 33 | 3.9% |
| `verify` | 14 | 1.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 16 | 69.6% |
| `pipeline-setup` | 3 | 13% |
| `environment` | 1 | 4.3% |
| `invariant-shape` | 1 | 4.3% |
| `vector-design` | 1 | 4.3% |
| `visual-design` | 1 | 4.3% |

## Last year

27 sessions.

**Ran to an end without a report:** 12 of 25 sessions whose last run the core recorded as `completed` — 48%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**60,293,636 tokens** over 30 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,322,391 | 5,714,169 | 9,354,597 | 9,354,597 | 60,293,636 |
| messages per session | 135 | 241 | 321 | 321 | 3,808 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 12 | 44.4% |
| `reviewer` | 7 | 25.9% |
| `atomaton` | 6 | 22.2% |
| `architect` | 1 | 3.7% |
| `designer` | 1 | 3.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 837 | 45 | 15 | 5.4% |
| `read` | 322 | 7 | 0 | 2.2% |
| `write` | 139 | 1 | 0 | 0.7% |
| `fetch` | 97 | 13 | 0 | 13.4% |
| `grep` | 82 | 0 | 0 | 0% |
| `edit` | 75 | 6 | 0 | 8% |
| `get_issue` | 43 | 0 | 0 | 0% |
| `get_issue_comments` | 33 | 0 | 0 | 0% |
| `get_pr` | 29 | 0 | 0 | 0% |
| `list` | 29 | 0 | 0 | 0% |
| `commit_and_push` | 26 | 2 | 0 | 7.7% |
| `get_check_runs` | 24 | 2 | 0 | 8.3% |
| `load_skill` | 23 | 0 | 0 | 0% |
| `create_pr` | 22 | 3 | 0 | 13.6% |
| `get_branch` | 19 | 0 | 0 | 0% |
| `check_merge_readiness` | 18 | 0 | 0 | 0% |
| `get_pr_diff` | 17 | 0 | 0 | 0% |
| `create_sub_issue` | 11 | 0 | 0 | 0% |
| `get_pr_reviews` | 11 | 0 | 0 | 0% |
| `update_pr` | 11 | 0 | 0 | 0% |
| `request_close_issue` | 10 | 0 | 0 | 0% |
| `glob` | 8 | 0 | 0 | 0% |
| `merge_pr` | 8 | 0 | 0 | 0% |
| `launch_sub_agent` | 6 | 0 | 0 | 0% |
| `list_pr_review_comments` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `search_issues` | 5 | 0 | 0 | 0% |
| `list_prs` | 4 | 0 | 0 | 0% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `delegate` | 3 | 0 | 0 | 0% |
| `merge_base_into_branch` | 3 | 0 | 0 | 0% |
| `attach_file` | 2 | 2 | 0 | 100% |
| `create_root_issue` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 610 | 72.9% |
| `edit` | 130 | 15.5% |
| `search` | 50 | 6% |
| `open` | 33 | 3.9% |
| `verify` | 14 | 1.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 16 | 69.6% |
| `pipeline-setup` | 3 | 13% |
| `environment` | 1 | 4.3% |
| `invariant-shape` | 1 | 4.3% |
| `vector-design` | 1 | 4.3% |
| `visual-design` | 1 | 4.3% |

## All time

29 sessions.

**Ran to an end without a report:** 12 of 25 sessions whose last run the core recorded as `completed` — 48%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 2 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**60,293,636 tokens** over 30 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,322,391 | 5,714,169 | 9,354,597 | 9,354,597 | 60,293,636 |
| messages per session | 128 | 241 | 321 | 321 | 3,814 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 14 | 48.3% |
| `reviewer` | 7 | 24.1% |
| `atomaton` | 6 | 20.7% |
| `architect` | 1 | 3.4% |
| `designer` | 1 | 3.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 837 | 45 | 15 | 5.4% |
| `read` | 322 | 7 | 0 | 2.2% |
| `write` | 139 | 1 | 0 | 0.7% |
| `fetch` | 97 | 13 | 0 | 13.4% |
| `grep` | 82 | 0 | 0 | 0% |
| `edit` | 75 | 6 | 0 | 8% |
| `get_issue` | 43 | 0 | 0 | 0% |
| `get_issue_comments` | 33 | 0 | 0 | 0% |
| `get_pr` | 29 | 0 | 0 | 0% |
| `list` | 29 | 0 | 0 | 0% |
| `commit_and_push` | 26 | 2 | 0 | 7.7% |
| `get_check_runs` | 24 | 2 | 0 | 8.3% |
| `load_skill` | 23 | 0 | 0 | 0% |
| `create_pr` | 22 | 3 | 0 | 13.6% |
| `get_branch` | 19 | 0 | 0 | 0% |
| `check_merge_readiness` | 18 | 0 | 0 | 0% |
| `get_pr_diff` | 17 | 0 | 0 | 0% |
| `create_sub_issue` | 11 | 0 | 0 | 0% |
| `get_pr_reviews` | 11 | 0 | 0 | 0% |
| `update_pr` | 11 | 0 | 0 | 0% |
| `request_close_issue` | 10 | 0 | 0 | 0% |
| `glob` | 8 | 0 | 0 | 0% |
| `merge_pr` | 8 | 0 | 0 | 0% |
| `launch_sub_agent` | 6 | 0 | 0 | 0% |
| `list_pr_review_comments` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `search_issues` | 5 | 0 | 0 | 0% |
| `list_prs` | 4 | 0 | 0 | 0% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `delegate` | 3 | 0 | 0 | 0% |
| `merge_base_into_branch` | 3 | 0 | 0 | 0% |
| `attach_file` | 2 | 2 | 0 | 100% |
| `create_root_issue` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 610 | 72.9% |
| `edit` | 130 | 15.5% |
| `search` | 50 | 6% |
| `open` | 33 | 3.9% |
| `verify` | 14 | 1.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 16 | 69.6% |
| `pipeline-setup` | 3 | 13% |
| `environment` | 1 | 4.3% |
| `invariant-shape` | 1 | 4.3% |
| `vector-design` | 1 | 4.3% |
| `visual-design` | 1 | 4.3% |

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
- `web-search`
