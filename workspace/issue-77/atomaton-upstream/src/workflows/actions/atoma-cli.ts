/**
 * atoma-cli.ts — the steps that put the `atoma` binary on a runner, and the
 * version they install by default.
 *
 * Two workflows need it now. `atomaton-runner` runs agents with it; `atomaton-validate-pr`
 * calls `atoma validate` on the agent definitions and tools file a pull request
 * would merge, so that a name resolving to nothing is a red check rather than a
 * failure on whoever triggers the next run. Both install it the same way, from one
 * place, because a second copy of a download-and-chmod is a second thing to fix
 * when a release asset is renamed.
 */
import { ActionsCheckoutV4 } from "@github-actions-workflow-ts/actions";
import { TypedOutputsStep } from "./base.ts";

/**
 * The Atoma release a run installs unless the dispatch says otherwise.
 *
 * ## Raising this pin is never a version bump on its own
 *
 * Almost every capability this repository depends on arrives as a NEW release
 * rather than as a change here, so a raise is usually one half of a change whose
 * other half is in this tree -- and the two have to move together, because the
 * halves fail differently: a binary that is too old refuses the invocation, while a
 * tree that expects a binary which is too old fails later and more quietly.
 *
 * So the list below is the checklist, keyed by what the pin is coupled TO. A raise
 * crosses the entries it crosses, and the rest are what to check when something
 * starts behaving unlike itself. Which release carried which entry is deliberately
 * not recorded: it is in that repository's history, the tags were renumbered when
 * it was recreated, and a number here would be one no reader can look up.
 *
 * ## What a raise is coupled to
 *
 * **The flags the runner passes.** The runner passes `--max-runtime-secs`,
 * `--stop-file`, `--loop-retries`, `--tools-file`, `--skills-dir`, `--template`,
 * `--agent-def`, `--in-session` and `--out-session`; a binary that does not know one
 * refuses the invocation before the agent starts. This is the entry that makes a
 * raise mandatory rather than optional, and it is why the runner's arguments are
 * worth reading before raising: adding a flag here without raising the pin is a
 * workflow that fails every run.
 *
 * **`tools.servers` in `config.yaml`, which the tools file is generated from.** Three
 * separate couplings: the pin strips the credentials it knows about from a tool
 * server's environment unless that server names them, and expands `${NAME}` in an
 * `env:` value and in an `args:` entry against the run's credentials and environment.
 * An older binary takes those as literal text -- so a `${GH_TOKEN}` reaches a server
 * as those nine characters, overriding what it was inheriting. Raising without the
 * declarations strips a token nothing asks for; shipping the declarations without
 * raising passes a literal.
 *
 * **The `request_timeout_secs` in those declarations.** This one is different: the
 * older binary does not reject the key, it ignores it and caps every call at 60
 * seconds instead. `shell` offers the agent `timeout_seconds` up to 3600 — every
 * value above 60 is a promise the client will not keep — and `search`'s first call
 * loads a reranker measured at 63.9s, so under a binary without this the first search
 * of every run fails. Nothing says so; the declaration is simply not in effect.
 *
 * **The names `tool_allowlist` and `tool_denylist` are written in.** A list lives
 * inside one server's entry, so it is written in the names that server itself uses —
 * `read`, `grep` — and the prefix `atoma` assembles afterwards is not part of what a
 * reader there could know. An older binary compares the list against the prefixed
 * name instead, so `read` matches `files_readonly__read` and every pattern matches
 * nothing. This is the raise that cannot be deferred by a run being quiet: a
 * non-empty `tool_allowlist` that matches nothing refuses EVERY tool on that server,
 * so `files_readonly`, whose whole purpose is reading, refuses all 64 of its calls.
 * The pin and `defaults.yaml` therefore move together, and the older of the two is
 * the one that breaks a run.
 *
 * **`server_calls` on `atoma_runs`.** Which tools each server was asked for, per run.
 * A session cannot answer it: `unprefixed` is what makes a tool arrive under its own
 * bare name, and it is also what strips the server off the call. So the metrics report
 * read the server out of the name — `read_text_file` split on `__` — which stopped
 * working the moment the servers were unprefixed. Under an older binary the field is
 * absent, and the report says it could not check rather than naming every server as
 * unused.
 *
 * **`agent-definitions/*.md`.** The provider names in them are this repository's, and
 * a dialect's name is a row in the core's provider table. A name the installed binary
 * does not have resolves to nothing.
 *
 * **The repository's SECRETS, by name.** Each provider reads its own credential with
 * no fallback: two credentials present for one provider is an error naming both rather
 * than a guess. A repository holding a key under a name the new binary no longer
 * reads gets a failed run, so the secret has to be renamed before or with the raise.
 *
 * **The spelling of `load_skill`'s argument.** It is `skill_name` and there is no
 * other. An older binary accepts the aliases too, so a model calling it `name`
 * succeeds there and the session records `name` -- which is not the spelling
 * `write-metrics-report.ts` reads. Until the pin moves, the skill tally counts calls
 * it cannot attribute.
 *
 * **`max_output_chars`, the per-server cap on a tool result.** It is what covers
 * third-party servers, and it is why `files-guard`'s denylist can be as short as it
 * is: an unbounded server was the reason an entry was there.
 *
 * **A report a tool makes about itself.** A server's problem -- over
 * `notifications/message`, or on stderr -- is attached to its next tool result so the
 * agent sees it. An older binary discards it. `prompt-template.md` and the skills tell
 * an agent to act on that report, so pinning back leaves them describing something the
 * agent will never be shown.
 *
 * **The `cached=` counts.** An older binary prints none, and every reader downstream --
 * the step summary, the result comment, the metrics report -- then reports it as
 * unknown, forever. A run here is almost all prompt, so this is most of what separates
 * the token counts from the bill.
 *
 * **A session with an unanswered tool call is repaired before it is written.** Saving
 * a session on failure is only safe because of that repair: a session carrying an
 * unanswered call is refused by every provider, so an older binary turns lost work
 * into an issue nothing can run on.
 *
 * **`extra_body.tools` is merged with the runtime tool definitions rather than
 * replacing them.** Every definition here carries extra server tools and uses the
 * adapter that had its own merge, so under an older binary each request sent those and
 * no MCP schema at all -- the model then infers argument shapes from the names in the
 * system prompt.
 *
 * **A retry now waits as long as the provider asks.** Up to a two-minute cap, taken
 * from the provider's own `Retry-After` rather than from this repository's fixed
 * 1s-then-4s backoff, which is what the older binary always waited. The wait is
 * spent out of `--max-runtime-secs` -- the runner floors that at 300 seconds -- so
 * a rate-limited run now pauses and carries on instead of failing five seconds in
 * with "The upstream provider is temporarily unavailable".
 *
 * **`ATOMA_LLM_ERROR`, the machine-readable reason an inference failed.** It carries
 * `label=`, `code=` and `type=` beside the prose, in the same `key=value` shape as
 * `ATOMA_TOKEN_USAGE` and `ATOMA_CONFIG_FINDING`. Nothing here reads it yet, and an
 * older binary writes no such line -- so a reader added before the raise would find
 * nothing to read. It is in the log for whoever is looking at a failed run.
 *
 * **MCP's Streamable HTTP transport.** Nothing here uses it yet, but `probe-http-transport.ts`
 * measures the binary, and a repository whose probes and whose runs are on different
 * builds is one where a green probe means less than it looks.
 *
 * **`finish_reason` on a session's assistant messages, and a contentless completion
 * counted as an empty response.** Written by the core from v0.4.1 (yuma-seno/atoma#7):
 * every assistant message a run adds now carries the provider's reason for it, and an
 * empty-text `length` completion re-asks the turn instead of ending it `completed`
 * in silence. Nothing in this tree reads the field yet -- #205's defence covers the
 * silent shape on older runners, and the metrics report's `CompletionTally` reads the
 * silence off the text either way -- so the older binary degrades nothing here. A
 * reader added before the raise would find no field to read.
 *
 * **Session compaction, and the smaller tool-output cap.** Written by the core from
 * v0.4.3 (yuma-seno/atoma#12): an agent definition may declare `context_limit`, and a
 * run whose prompt crosses it compacts in place -- the tools file's `before_compaction`
 * hooks (the embedder's one chance to archive the session), one summarizing inference,
 * and the session replaced by summary-plus-recent-turns at the same path. The
 * tool-output cap came down with it, 50,000 -> 8,000 characters, which is the ONE cap:
 * nothing in this tree caps a tool result anymore. An older binary ignores
 * `context_limit` and runs with the larger cap -- the shape this tree's own session
 * shrink used to cover, and why this raise rides with the removal of that shrink.
 *
 * **A turn that stops on its own introduction is asked to make the call.** Written by
 * the core from v0.4.7 (yuma-seno/atoma#21): a final message that ends on a colon is
 * re-asked, bounded, to make the tool call it announced or write the report instead --
 * the shape that had engineer runs ending on "Now the tests:" and completing with the
 * work uncommitted. An older binary takes such a message as the run's final answer;
 * the prompt teaches the same shape, so the degrade is the prompt's weight alone.
 *
 * **The hooks actually reach the loop.** Written by the core from v0.4.4
 * (yuma-seno/atoma#14): v0.4.3's compaction gathered the `before_compaction` scripts
 * inside the block that builds the MCP registry and an empty vec shadowed them below,
 * so the hooks -- this tree's archive among them -- silently never ran. The compaction
 * itself was unaffected. The first real compaction, observed on #149's chain, is what
 * showed it: 190 messages replaced, no hook line in the log, no archive on the data
 * branch. Every compaction this tree has recorded was against a hookless binary; the
 * archive guarantee the raise above describes holds only from v0.4.4.
 *
 * **Compaction keeps the recent turns, and the context stop has a name.** Written by
 * the core from v0.4.5 (yuma-seno/atoma#17): the recent-turns budget divided by
 * `CHARS_PER_TOKEN` instead of multiplying it, so it kept a forty-eighth of the
 * window; a session that crossed its `context_limit` then fit only its newest batch,
 * and the compaction was thrown away after the summary had been paid for. v0.4.5
 * keeps a third of the window and accepts a one-batch keep. A session it cannot
 * compact ends as `context_limit` rather than `failed` -- a soft stop the runner reads
 * back, so the thread says the window filled instead of filing it with providers that
 * hung up.
 *
 * **A compaction keeps the system prompt, and its summary is counted.** Written by
 * the core from v0.4.8 (yuma-seno/atoma#23): a compaction replaced every message,
 * system prompt included, so the rest of the run continued without its report
 * contract and dispatch rules, and the summarizing inference's usage was dropped from
 * every report. The replacement now keeps the system prompt, the summary request
 * carries only the part being replaced -- a prefix of the conversation, so the
 * provider's cache can match it -- and the summary is counted in `usage`. It writes
 * `ATOMA_INFERENCE_USAGE` with an extra `kind=compaction` field and does not move
 * `last_prompt_tokens`, which stays the budget's measurement of the conversation.
 *
 * **A skill is a directory holding `SKILL.md`.** Written by the core from v0.5.0
 * (yuma-seno/atoma#16): the loader takes a directory holding `SKILL.md` as the skill,
 * requires its `name` to equal that directory's own name, stops descending there, and
 * ignores a loose `.md` that is not a `SKILL.md`. The shipped skills, and this
 * repository's own two, are in that layout; an older binary reads a loose file and a
 * directory both, so the move was safe to land before this raise, and this is the pin
 * that makes the loader which requires the layout the one every run runs.
 *
 * **`loop_abort`, the verdict a stopped run carries.** Written by the core from
 * v0.6.0 (yuma-seno/atoma#41): the rule the guard applied, the tool, its arguments, how
 * many times it repeated and whether the answer was cut by the output cap, on the last
 * `atoma_runs` entry.
 *
 * The verdict is what is read, and the ending word beside it is not. The core records a
 * tool-loop abort as `ended_because: "failed"` -- its `soft_stop_ending` maps only
 * `Repetition`, a different guard that watches the model's own output -- so anything
 * keyed to the word `loop` finds nothing on a run that actually looped (#610). Three
 * readers are built on the verdict: `decide-reask.ts` gives that run the same one
 * second turn the other premature endings get, `inject-loop-continuation.ts` writes the
 * note that names what repeated, and `post-result-comment.ts` puts the same facts in the
 * comment so nobody has to open the log. Without the field all three fall back to what
 * they did before -- no second turn, and a comment quoting only the log -- so a run
 * under an older binary loses the recovery rather than failing, which is why this raise
 * can land on its own.
 *
 * **`loop_recoveries`, the note a looping run got in-run.** Written by the core from
 * v0.7.0 (yuma-seno/atoma#45): under `--loop-retries`, the guard hands the run one
 * recovery note on the verdict's own terms instead of stopping, and never resets the
 * tracker, so the same call once more stops the run for real and the machinery's
 * second turn (above) takes it from there. Recorded in the envelope and the
 * `atoma_runs` record next to `loop_abort`; a run under v0.6.0 simply never recovers
 * in-run and surfaces at the second turn as before, so nothing here breaks by it --
 * this is the raise that turns the two-layer recovery on.
 *
 * **`claude-code`, the provider that runs the Claude Code CLI in place of an HTTP
 * call.** Written by the core from v0.9.0: a definition may name
 * `provider: claude-code`, and each completion is one `claude -p` process carrying
 * the run's tool servers, its hooks and its session transcript. Two halves of it
 * live here rather than in the core -- the runner installs the CLI before the tool
 * servers start, and `CLAUDE_CODE_OAUTH_TOKEN`, which `RUN_CREDENTIALS` routes to
 * the run and to its delegates, is the only credential it accepts; an
 * `ANTHROPIC_API_KEY` authenticates the `anthropic` provider and stands in for
 * nothing here. Naming the provider against an older binary resolves to nothing,
 * which is the coupling the `agent-definitions/*.md` entry above describes.
 */
export const ATOMA_DEFAULT_VERSION = "v0.9.0";

export const ATOMA_VERSION_DESC =
  "Atoma CLI version tag to install (e.g. v0.4.5). Use `source` to build from a checkout of yuma-seno/atoma@main.";

/**
 * Checkout for `atoma_version: source`, which builds the CLI from `main` instead
 * of downloading a release.
 *
 * Only the runner offers that: a workflow installing a fixed version never
 * reaches the `source` branch below, so it needs no checkout.
 */
export const checkoutAtomaSourceStep = new ActionsCheckoutV4({
  name: "Checkout Atoma source (for atoma_version: source)",
  if: "inputs.atoma_version == 'source'",
  with: { repository: "yuma-seno/atoma", path: "atoma-src" },
});

/**
 * Install the CLI at `version`, which is shell text: an input expression for a
 * workflow that takes one, or a literal tag for a workflow that pins it.
 *
 * The `source` branch is generated into both workflows even though only the runner
 * can select it. A literal version simply never matches it, and one script that
 * both workflows share cannot drift; two scripts differing by one branch can.
 *
 * ## The download is asked for again, and `curl --retry` is not what does it
 *
 * GitHub's edge answers an asset download with a non-standard **618**, and it clears
 * by itself a few minutes later -- three runs failed on it before this was written
 * (#806). `--retry` alone does not help: it retries the status codes it knows
 * (408, 429, 500, 502, 503, 504) and 618 is not one of them. `--retry-all-errors`
 * does, but it retries everything, including a 404 from a tag or an asset that does
 * not exist -- which is the same answer every time, paid for in minutes of sleeping.
 *
 * So the loop below reads the status instead. A 4xx other than 408 and 429 is the
 * one answer no retry can change and it stops there; every other failure, 618 and a
 * connection that never completed (curl's `000`) included, is asked again.
 *
 * A status of 200 is not on its own an attempt that worked, which is why curl's exit
 * status is read too: a transfer that breaks after its response line leaves a
 * truncated file behind and exits 18. Taking the code alone would chmod that file,
 * and the step would die at `atoma --version` with an exec error naming nothing near
 * the download -- the same lost run #806 is about, reported worse than the single
 * `curl -fsSL` this replaced. An attempt is good only when curl exits 0 *and*
 * answered 200.
 *
 * What the retries can cost is bounded twice over, because attempts alone are not a
 * budget: each attempt may spend 20 seconds connecting and 120 in total, and there
 * are four of them, with 15s, 60s and 180s between them -- about twelve minutes at the
 * worst, and seconds in the ordinary case. The tightest job that installs this is
 * `atomaton-tools` at thirty minutes (`atomaton-check.wac.ts`), so exhausting the
 * retries still ends the step with its own message rather than a timed-out job.
 */
export function installAtomaCliStep(version: string): TypedOutputsStep {
  return new TypedOutputsStep({
    name: "Install Atoma CLI",
    shell: "bash",
    run: `VERSION="${version}"
if [ "$VERSION" = "source" ]; then
  echo "Building Atoma from source (atoma-src/) ..."
  cargo install --path atoma-src --force --locked
else
  if [ "$VERSION" = "latest" ]; then
    URL="https://github.com/yuma-seno/atoma/releases/latest/download/atoma-linux-x86_64"
  else
    URL="https://github.com/yuma-seno/atoma/releases/download/\${VERSION}/atoma-linux-x86_64"
  fi
  echo "Downloading Atoma \${VERSION} ..."
  waits=(15 60 180)
  attempt=1
  while :; do
    rc=0
    status=$(curl -sSL --connect-timeout 20 --max-time 120 -o /usr/local/bin/atoma -w '%{http_code}' "$URL") || rc=$?
    if [ "$rc" -eq 0 ] && [ "$status" = "200" ]; then
      break
    fi
    if [ "$rc" -eq 0 ]; then
      reason="$URL answered $status"
    else
      reason="curl exited $rc after answering $status"
    fi
    case "$status" in
      408|429) ;;
      4??)
        echo "::error::$reason, and no retry changes a $status."
        exit 1
        ;;
    esac
    if [ "$attempt" -gt \${#waits[@]} ]; then
      echo "::error::$reason on all $(( \${#waits[@]} + 1 )) attempts."
      exit 1
    fi
    wait=\${waits[$((attempt - 1))]}
    echo "::warning::$reason; retrying in \${wait}s."
    sleep "$wait"
    attempt=$((attempt + 1))
  done
  chmod +x /usr/local/bin/atoma
fi
atoma --version
`,
  });
}
