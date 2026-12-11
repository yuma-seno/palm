#!/usr/bin/env bun
/**
 * delegate-shell-guard.ts — the `shell` guard, for a delegated sub-run.
 *
 * `shell-guard.ts` holds the rules, and they are rules about running a command, so
 * they apply in a sub-run exactly as they apply to the agent that started it. What a
 * sub-run must not be given is the agent's wording: a refusal that sends the reader to
 * `fetch` or to the `github` tools is a refusal sending it to tools it does not hold.
 *
 * ## Why this is a file rather than an argument
 *
 * A `before_tool` declaration in a tools file carries one thing: the path of a script
 * to spawn. There is nowhere in it to say "delegate scope", and adding a field the
 * core does not read would be a setting that silently does nothing. So the scope
 * travels the way the core already carries the difference between one hook and
 * another — in which script the file names. This is that script, and it is this short
 * because the moment it holds a rule of its own there are two guards to keep in step.
 */
import { main } from "./shell-guard.ts";

await main("delegate");
