#!/usr/bin/env bun
/**
 * resolve-reranker.ts — which cross encoder this run will load, as the cache key
 * that keeps its weights between runs.
 *
 * The search server starts loading its reranker the moment it starts, and the
 * weights are hundreds of megabytes, so the runner caches them. The key has to name
 * the model exactly, because that is the only thing that invalidates the cache: an
 * unrelated setting changing must not throw the weights away.
 *
 * The model is read through `getRerankerModel`, which owns the default -- a fallback
 * written here would key the cache on one name while the server loaded another, and
 * the cache would simply never hit, which is the kind of miss nobody finds.
 *
 * Usage:
 *   resolve-reranker.ts
 *
 * Writes `cache_key=<key>` to $GITHUB_OUTPUT.
 */
import { getRerankerModel } from "../../adapters/runner/config.ts";
import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";

export const ref = defineScript(import.meta.url);

/**
 * The cache key for a model name.
 *
 * The name carries a `/` — `onnx-community/...` — and a colon is legal in an ONNX
 * model name too; a cache key is not a path. Both fold to `-`, which is what the
 * `restore-keys` prefix beside the cache action expects of every key it shares.
 */
export function rerankerCacheKey(model: string): string {
  return `atomaton-reranker-${model.replace(/[/:]/g, "-")}`;
}

function main(): void {
  const model = getRerankerModel();
  console.error(`[atomaton-reranker] ${model}`);
  writeStepOutput({ cache_key: rerankerCacheKey(model) });
}

if (import.meta.main) main();
