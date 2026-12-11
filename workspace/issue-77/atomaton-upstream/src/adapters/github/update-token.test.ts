/**
 * update-token.test.ts — the boundary, and the type that only it can produce.
 *
 * The type is the deliverable here rather than a convenience: a `GITHUB_TOKEN` reaching a
 * push, a `pr create`, a merge or the pull-request read is not a mistake the runtime
 * catches, because both credentials are strings and the refusal arrives as a permission
 * error or — worse, on a private repository — as `0`, "no pull request is open".
 *
 * So the assertions below are in two halves. The runtime ones pin what the one boundary
 * does with the environment. The `@ts-expect-error` ones are what makes the type hold:
 * each is a line that must NOT compile, and `bun run typecheck` fails if it starts to.
 */
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gh, ghAs, ghReadAs } from "./gh.ts";
import { updateTokenFromEnv, type UpdateToken } from "./update-token.ts";

const BOUNDARY = "src/adapters/github/update-token.ts";

describe("updateTokenFromEnv", () => {
  test("the secret becomes a token, trimmed", () => {
    expect(String(updateTokenFromEnv({ ATOMATON_UPDATE_TOKEN: "  a-secret \n" }))).toBe("a-secret");
  });

  /**
   * `null`, not `""`, and not an exception: the two callers answer a missing secret very
   * differently. The update says so and exits 1; the notice warns, still writes its
   * notice, and stays green. Collapsing this into an empty string is what used to let a
   * caller drift into the ambient identity instead.
   */
  test("no secret and a blank secret are both null", () => {
    expect(updateTokenFromEnv({})).toBeNull();
    expect(updateTokenFromEnv({ ATOMATON_UPDATE_TOKEN: "" })).toBeNull();
    expect(updateTokenFromEnv({ ATOMATON_UPDATE_TOKEN: "   " })).toBeNull();
  });

  test("it reads ATOMATON_UPDATE_TOKEN and not some other variable", () => {
    expect(updateTokenFromEnv({ GITHUB_TOKEN: "the-workflows-own" })).toBeNull();
  });

  /**
   * The other half of "one boundary": a second reader is a second place where a missing
   * secret is decided about, and the two callers must keep answering it in their own
   * words (one exits, one warns and carries on).
   */
  test("nothing but the boundary reads the secret out of the environment", () => {
    const readers = readdirSync("src", { recursive: true })
      .map(String)
      .map((name) => join("src", name).replaceAll("\\", "/"))
      .filter((path) => path.endsWith(".ts") && !path.endsWith(".test.ts") && path !== BOUNDARY)
      .filter((path) => readFileSync(path, "utf8").includes("process.env.ATOMATON_UPDATE_TOKEN"));
    expect(readers, "a second reader decides for itself what a missing secret means").toEqual([]);
  });
});

describe("the type", () => {
  test("a string is not an UpdateToken, and no call site may make one", () => {
    // @ts-expect-error — `GITHUB_TOKEN` is a `string`; the brand is what makes them different types.
    const wrong: UpdateToken = process.env.GITHUB_TOKEN ?? "";
    expect(typeof wrong).toBe("string");
  });

  /**
   * The two wrappers a token-bearing call goes through. Both take the update lane's
   * credential; neither takes whichever token was in scope, which is the mix-up this
   * issue is about — and nor does a hardcoded one.
   */
  test("a token-bearing `gh` call refuses a plain string", () => {
    const call = () => {
      // @ts-expect-error — a write as the update token needs an UpdateToken.
      ghAs("a-token", "pr", "create", "--repo", "o/r");
      // @ts-expect-error — and so does a read made as it.
      ghReadAs("a-token", "pr", "list", "--repo", "o/r");
    };
    expect(typeof call).toBe("function");
    // The ambient wrapper is unchanged: it takes no token at all.
    expect(typeof gh).toBe("function");
  });
});
