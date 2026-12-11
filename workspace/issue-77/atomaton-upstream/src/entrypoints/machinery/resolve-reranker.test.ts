import { describe, expect, test } from "bun:test";
import { DEFAULT_RERANKER } from "../../adapters/runner/config.ts";
import { rerankerCacheKey } from "./resolve-reranker.ts";

describe("the reranker cache key", () => {
  // A cache key is not a path: a model name carrying `/` or `:` cannot be one, and
  // the key is what the next run restores the same weights with.
  test("folds the characters a cache key cannot hold", () => {
    expect(rerankerCacheKey("owner/model:v2")).toBe("atomaton-reranker-owner-model-v2");
  });

  // The default is the one this repository actually caches, and `restore-keys` is
  // `atomaton-reranker-`, so the key has to start with it.
  test("keys the default model under the prefix the cache restores", () => {
    expect(rerankerCacheKey(DEFAULT_RERANKER)).toBe(
      "atomaton-reranker-onnx-community-bge-reranker-v2-m3-ONNX",
    );
  });
});
