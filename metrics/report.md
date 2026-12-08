# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-08.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 15 | 6.7% | 134 | 962 | 7 | 12.3 |
| Last 30 days | 15 | 6.7% | 134 | 962 | 7 | 12.3 |
| Last year | 15 | 6.7% | 134 | 962 | 7 | 12.3 |
| All time | 15 | 6.7% | 134 | 962 | 7 | 12.3 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 14 |
| `failed` | 1 |

## Last 7 days

8 sessions.

**Ran to an end without a report:** 3 of 7 sessions whose last run the core recorded as `completed` — 42.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**10,225,400 tokens** over 7 runs that reported them, **99% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.4% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 930,896 | 4,993,180 | 4,993,180 | 4,993,180 | 10,225,400 |
| messages per session | 93 | 179 | 179 | 179 | 705 |

| agent | sessions | share |
| --- | ---: | ---: |
| `atomaton` | 3 | 37.5% |
| `reviewer` | 2 | 25% |
| `architect` | 1 | 12.5% |
| `designer` | 1 | 12.5% |
| `engineer` | 1 | 12.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 109 | 5 | 2 | 4.6% |
| `fetch` | 67 | 8 | 0 | 11.9% |
| `read` | 55 | 3 | 0 | 5.5% |
| `write` | 21 | 0 | 0 | 0% |
| `grep` | 19 | 0 | 0 | 0% |
| `list` | 14 | 0 | 0 | 0% |
| `get_issue_comments` | 11 | 0 | 0 | 0% |
| `load_skill` | 7 | 0 | 0 | 0% |
| `get_issue` | 6 | 0 | 0 | 0% |
| `create_sub_issue` | 5 | 0 | 0 | 0% |
| `edit` | 5 | 0 | 0 | 0% |
| `get_pr` | 5 | 0 | 0 | 0% |
| `check_merge_readiness` | 4 | 0 | 0 | 0% |
| `get_check_runs` | 4 | 0 | 0 | 0% |
| `get_branch` | 3 | 0 | 0 | 0% |
| `get_pr_diff` | 3 | 0 | 0 | 0% |
| `commit_and_push` | 2 | 0 | 0 | 0% |
| `create_pr` | 2 | 0 | 0 | 0% |
| `get_pr_reviews` | 2 | 0 | 0 | 0% |
| `launch_sub_agent` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `list_pr_review_comments` | 2 | 0 | 0 | 0% |
| `request_close_issue` | 2 | 0 | 0 | 0% |
| `update_pr` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |
| `glob` | 1 | 0 | 0 | 0% |
| `merge_pr` | 1 | 0 | 0 | 0% |
| `publish_draft` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 96 | 88.1% |
| `edit` | 9 | 8.3% |
| `verify` | 2 | 1.8% |
| `open` | 1 | 0.9% |
| `search` | 1 | 0.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 5 | 71.4% |
| `vector-design` | 1 | 14.3% |
| `visual-design` | 1 | 14.3% |

## Last 30 days

8 sessions.

**Ran to an end without a report:** 3 of 7 sessions whose last run the core recorded as `completed` — 42.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**10,225,400 tokens** over 7 runs that reported them, **99% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.4% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 930,896 | 4,993,180 | 4,993,180 | 4,993,180 | 10,225,400 |
| messages per session | 93 | 179 | 179 | 179 | 705 |

| agent | sessions | share |
| --- | ---: | ---: |
| `atomaton` | 3 | 37.5% |
| `reviewer` | 2 | 25% |
| `architect` | 1 | 12.5% |
| `designer` | 1 | 12.5% |
| `engineer` | 1 | 12.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 109 | 5 | 2 | 4.6% |
| `fetch` | 67 | 8 | 0 | 11.9% |
| `read` | 55 | 3 | 0 | 5.5% |
| `write` | 21 | 0 | 0 | 0% |
| `grep` | 19 | 0 | 0 | 0% |
| `list` | 14 | 0 | 0 | 0% |
| `get_issue_comments` | 11 | 0 | 0 | 0% |
| `load_skill` | 7 | 0 | 0 | 0% |
| `get_issue` | 6 | 0 | 0 | 0% |
| `create_sub_issue` | 5 | 0 | 0 | 0% |
| `edit` | 5 | 0 | 0 | 0% |
| `get_pr` | 5 | 0 | 0 | 0% |
| `check_merge_readiness` | 4 | 0 | 0 | 0% |
| `get_check_runs` | 4 | 0 | 0 | 0% |
| `get_branch` | 3 | 0 | 0 | 0% |
| `get_pr_diff` | 3 | 0 | 0 | 0% |
| `commit_and_push` | 2 | 0 | 0 | 0% |
| `create_pr` | 2 | 0 | 0 | 0% |
| `get_pr_reviews` | 2 | 0 | 0 | 0% |
| `launch_sub_agent` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `list_pr_review_comments` | 2 | 0 | 0 | 0% |
| `request_close_issue` | 2 | 0 | 0 | 0% |
| `update_pr` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |
| `glob` | 1 | 0 | 0 | 0% |
| `merge_pr` | 1 | 0 | 0 | 0% |
| `publish_draft` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 96 | 88.1% |
| `edit` | 9 | 8.3% |
| `verify` | 2 | 1.8% |
| `open` | 1 | 0.9% |
| `search` | 1 | 0.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 5 | 71.4% |
| `vector-design` | 1 | 14.3% |
| `visual-design` | 1 | 14.3% |

## Last year

8 sessions.

**Ran to an end without a report:** 3 of 7 sessions whose last run the core recorded as `completed` — 42.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**10,225,400 tokens** over 7 runs that reported them, **99% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.4% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 930,896 | 4,993,180 | 4,993,180 | 4,993,180 | 10,225,400 |
| messages per session | 93 | 179 | 179 | 179 | 705 |

| agent | sessions | share |
| --- | ---: | ---: |
| `atomaton` | 3 | 37.5% |
| `reviewer` | 2 | 25% |
| `architect` | 1 | 12.5% |
| `designer` | 1 | 12.5% |
| `engineer` | 1 | 12.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 109 | 5 | 2 | 4.6% |
| `fetch` | 67 | 8 | 0 | 11.9% |
| `read` | 55 | 3 | 0 | 5.5% |
| `write` | 21 | 0 | 0 | 0% |
| `grep` | 19 | 0 | 0 | 0% |
| `list` | 14 | 0 | 0 | 0% |
| `get_issue_comments` | 11 | 0 | 0 | 0% |
| `load_skill` | 7 | 0 | 0 | 0% |
| `get_issue` | 6 | 0 | 0 | 0% |
| `create_sub_issue` | 5 | 0 | 0 | 0% |
| `edit` | 5 | 0 | 0 | 0% |
| `get_pr` | 5 | 0 | 0 | 0% |
| `check_merge_readiness` | 4 | 0 | 0 | 0% |
| `get_check_runs` | 4 | 0 | 0 | 0% |
| `get_branch` | 3 | 0 | 0 | 0% |
| `get_pr_diff` | 3 | 0 | 0 | 0% |
| `commit_and_push` | 2 | 0 | 0 | 0% |
| `create_pr` | 2 | 0 | 0 | 0% |
| `get_pr_reviews` | 2 | 0 | 0 | 0% |
| `launch_sub_agent` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `list_pr_review_comments` | 2 | 0 | 0 | 0% |
| `request_close_issue` | 2 | 0 | 0 | 0% |
| `update_pr` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |
| `glob` | 1 | 0 | 0 | 0% |
| `merge_pr` | 1 | 0 | 0 | 0% |
| `publish_draft` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 96 | 88.1% |
| `edit` | 9 | 8.3% |
| `verify` | 2 | 1.8% |
| `open` | 1 | 0.9% |
| `search` | 1 | 0.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 5 | 71.4% |
| `vector-design` | 1 | 14.3% |
| `visual-design` | 1 | 14.3% |

## All time

8 sessions.

**Ran to an end without a report:** 3 of 7 sessions whose last run the core recorded as `completed` — 42.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**10,225,400 tokens** over 7 runs that reported them, **99% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.4% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 930,896 | 4,993,180 | 4,993,180 | 4,993,180 | 10,225,400 |
| messages per session | 93 | 179 | 179 | 179 | 705 |

| agent | sessions | share |
| --- | ---: | ---: |
| `atomaton` | 3 | 37.5% |
| `reviewer` | 2 | 25% |
| `architect` | 1 | 12.5% |
| `designer` | 1 | 12.5% |
| `engineer` | 1 | 12.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 109 | 5 | 2 | 4.6% |
| `fetch` | 67 | 8 | 0 | 11.9% |
| `read` | 55 | 3 | 0 | 5.5% |
| `write` | 21 | 0 | 0 | 0% |
| `grep` | 19 | 0 | 0 | 0% |
| `list` | 14 | 0 | 0 | 0% |
| `get_issue_comments` | 11 | 0 | 0 | 0% |
| `load_skill` | 7 | 0 | 0 | 0% |
| `get_issue` | 6 | 0 | 0 | 0% |
| `create_sub_issue` | 5 | 0 | 0 | 0% |
| `edit` | 5 | 0 | 0 | 0% |
| `get_pr` | 5 | 0 | 0 | 0% |
| `check_merge_readiness` | 4 | 0 | 0 | 0% |
| `get_check_runs` | 4 | 0 | 0 | 0% |
| `get_branch` | 3 | 0 | 0 | 0% |
| `get_pr_diff` | 3 | 0 | 0 | 0% |
| `commit_and_push` | 2 | 0 | 0 | 0% |
| `create_pr` | 2 | 0 | 0 | 0% |
| `get_pr_reviews` | 2 | 0 | 0 | 0% |
| `launch_sub_agent` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `list_pr_review_comments` | 2 | 0 | 0 | 0% |
| `request_close_issue` | 2 | 0 | 0 | 0% |
| `update_pr` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |
| `glob` | 1 | 0 | 0 | 0% |
| `merge_pr` | 1 | 0 | 0 | 0% |
| `publish_draft` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 96 | 88.1% |
| `edit` | 9 | 8.3% |
| `verify` | 2 | 1.8% |
| `open` | 1 | 0.9% |
| `search` | 1 | 0.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 5 | 71.4% |
| `vector-design` | 1 | 14.3% |
| `visual-design` | 1 | 14.3% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

Nothing reported a problem alongside an answer.

## Never used

Over all time, because something used once a year is still used. Each of these sits in the prompt of every run and returns nothing.

Every declared server has been called at least once.

Skills never loaded:

- `agent-prompt-surface`
- `customer-doc`
- `environment`
- `gh-actions-surface`
- `invariant-shape`
- `on-demand-audit`
- `pipeline-setup`
- `secrets-in-a-check`
- `web-search`
