/**
 * fetch-body.test.ts — the file a long `fetch` leaves behind, and how its part is found.
 *
 * A unit test rather than a call through the server, for the reason `pr-diff.test.ts` gives:
 * the interesting case cannot be reached through one. A body past the file budget does not fit
 * in a fixture an HTTP server would serve, and the wrap width cannot be exercised at all through
 * the tool's own 8,000-character cut — `saveFetchBody` takes the text, which is what makes both
 * testable.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, rmSync } from "node:fs";
import { MAX_FILE_BYTES } from "../../../../domain/work/workspace-size.ts";
import {
  FETCH_BODY_DIR,
  FETCH_BODY_FILE_BUDGET,
  FETCH_BODY_LINE_WIDTH,
  fetchBodyNote,
  fetchBodyPath,
  saveFetchBody,
} from "./fetch-body.ts";

/** The file one call leaves, removed afterwards whatever the test did. */
function withSavedBody(request: { url: string; method: string; body?: string }, body: (path: string) => void): void {
  const path = fetchBodyPath(request);
  try {
    body(path);
  } finally {
    rmSync(path, { force: true });
  }
}

/** Characters that are half of a pair — what a cut through an emoji leaves behind. */
function unpairedSurrogates(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const first = code >= 0xd800 && code <= 0xdbff;
    const second = code >= 0xdc00 && code <= 0xdfff;
    const next = text.charCodeAt(i + 1);
    if (first && next >= 0xdc00 && next <= 0xdfff) {
      i += 1;
      continue;
    }
    if (first || second) count += 1;
  }
  return count;
}

const REQUEST = { url: "https://files.example.com/api/v1/items?page=2", method: "GET" };

describe("saving a fetched body", () => {
  test("the head is the file's front and the line named holds the very next character", () => {
    const text = Array.from({ length: 900 }, (_, i) => `{"name":"file-${i}.ts","size":${i * 7}}`).join("\n");
    expect(text.length).toBeGreaterThan(20_000); // over the tool's budget, so this is the saved case

    withSavedBody(REQUEST, (path) => {
      const saved = saveFetchBody(REQUEST, text);
      expect(saved.saved_to).toBe(path);
      expect(saved.saved_to.startsWith(`${FETCH_BODY_DIR}/files.example.com-api-v1-items-`)).toBe(true);
      // The query is hashed rather than written down: it is where a token ends up.
      expect(saved.chars).toBe(text.length);
      expect(saved.dropped).toBe(0);

      const lines = readFileSync(path, "utf8").split("\n");
      expect(lines.length).toBe(saved.lines);
      // Every break in this body is one the response has, so the file with its separators is the
      // response — nothing dropped, nothing invented.
      expect(lines.join("\n")).toBe(text);
      // Where the result stops, and where the line it names begins: the head is the lines above
      // the named one plus the break that ends the last of them, and the named line holds the
      // next character of the response.
      const head = lines.slice(0, saved.continue_at - 1);
      expect(text.slice(0, saved.shown)).toBe(`${head.join("\n")}\n`);
      expect(lines.slice(saved.continue_at - 1).join("\n")).toBe(text.slice(saved.shown));
      expect(saved.shown).toBeLessThanOrEqual(8_000);
      expect(saved.shown).toBeGreaterThan(8_000 - FETCH_BODY_LINE_WIDTH);
    });
  });

  test("a body with no line breaks at all is still readable, line by line", () => {
    // The reported case: a minified JSON listing is one enormous line, and `read` answers a
    // file whose first line is over its own budget with "continue at line 1" — the offset it
    // was just given — so opening the file without breaking it would fix nothing.
    const text = `[{"path":"${"a/very/long/path/".repeat(2_000)}"}]`;
    expect(text.includes("\n")).toBe(false);

    withSavedBody({ url: "https://api.example.com/tree", method: "GET" }, (path) => {
      const saved = saveFetchBody({ url: "https://api.example.com/tree", method: "GET" }, text);
      const lines = readFileSync(path, "utf8").split("\n");

      expect(saved.lines).toBeGreaterThan(1);
      for (const line of lines) expect(line.length).toBeLessThanOrEqual(FETCH_BODY_LINE_WIDTH);
      // The response holds no break of its own, so its characters are the file's lines with the
      // inserts taken back out — and the head and the line named split them with no gap and no
      // overlap.
      expect(lines.join("")).toBe(text);
      expect(lines.slice(0, saved.continue_at - 1).join("")).toBe(text.slice(0, saved.shown));
      expect(lines.slice(saved.continue_at - 1).join("")).toBe(text.slice(saved.shown));
    });
  });

  test("a line is never broken through a character, whatever the width", () => {
    const text = `${"x".repeat(FETCH_BODY_LINE_WIDTH - 1)}🙂${"y".repeat(20_000)}`;
    withSavedBody({ url: "https://emoji.example.com/list", method: "GET" }, (path) => {
      saveFetchBody({ url: "https://emoji.example.com/list", method: "GET" }, text);
      const file = readFileSync(path, "utf8");
      expect(unpairedSurrogates(file)).toBe(0);
      expect(file.split("\n").join("")).toBe(text);
    });
  });

  test("a second call overwrites the same file, and a different request gets its own", () => {
    const later = `{"files":["${"z".repeat(9_000)}"]}`;
    withSavedBody({ url: "https://api.example.com/search", method: "POST", body: "q=one" }, (path) => {
      const first = saveFetchBody({ url: "https://api.example.com/search", method: "POST", body: "q=one" }, "x".repeat(9_000));
      expect(first.saved_to).toBe(path);
      const again = saveFetchBody({ url: "https://api.example.com/search", method: "POST", body: "q=one" }, later);
      expect(again.saved_to).toBe(path);
      expect(readFileSync(path, "utf8").split("\n").join("")).toBe(later);

      // One URL, two bodies: the same path for both would hand the second answer to a caller
      // reading what it saved from the first.
      const other = fetchBodyPath({ url: "https://api.example.com/search", method: "POST", body: "q=two" });
      expect(other).not.toBe(path);
      expect(other.startsWith(`${FETCH_BODY_DIR}/`)).toBe(true);
    });
  });

  // The workspace measures a file with `statSync().size`, so the ceiling is bytes and a budget
  // counted in characters has to assume the dearest character. Japanese is that case here rather
  // than the corner: at three bytes each, a body this size is what fills the ceiling exactly.
  test("past the workspace's file ceiling the file stops and says what it dropped", () => {
    const text = "あ".repeat(FETCH_BODY_FILE_BUDGET + 100_000);
    withSavedBody({ url: "https://big.example.com/everything", method: "GET" }, (path) => {
      const saved = saveFetchBody({ url: "https://big.example.com/everything", method: "GET" }, text);
      const file = readFileSync(path, "utf8");

      expect(saved.dropped).toBeGreaterThan(0);
      // The counts describe the response, not the part that fitted — and the file says so
      // itself, because a capped body that reads as complete is how an absent entry is
      // reported as an absent file.
      expect(saved.chars).toBe(text.length);
      expect(saved.saved).toBe(text.length - saved.dropped);
      expect(file.length).toBeLessThanOrEqual(FETCH_BODY_FILE_BUDGET);
      // The bound that matters: the file the workspace will carry on to the next run.
      expect(Buffer.byteLength(file, "utf8")).toBeLessThanOrEqual(MAX_FILE_BYTES);
      expect(file).toContain(`[${saved.dropped} characters dropped from the end]`);
      // The marker quotes a number of the response's characters, and the file before it is the
      // response's front — this body has no breaks of its own, so the wrapper's are the only ones
      // in it.
      const front = file.slice(0, file.indexOf("\n\n["));
      expect(front.split("\n").join("")).toBe(text.slice(0, saved.saved));

      // What the result says about it. `read` answers the end of this file exactly as it answers
      // the end of a complete one, so the sizes in the note are the only thing that tells a caller
      // the tail it wants was never written — and it says what was saved, not that all of it was.
      const note = fetchBodyNote(saved);
      expect(note).toContain(`${saved.saved} of them are saved at ${saved.saved_to}`);
      expect(note).toContain(`The last ${saved.dropped} characters were not saved`);
      expect(note).not.toMatch(/whole|in full/i);
    });
  }, 30_000);

  test("a body the file holds says the response is there in full, and one past the ceiling does not", () => {
    const fits = Array.from({ length: 400 }, (_, i) => `{"name":"file-${i}.ts"}`).join("\n");
    withSavedBody({ url: "https://api.example.com/listing", method: "GET" }, () => {
      const saved = saveFetchBody({ url: "https://api.example.com/listing", method: "GET" }, fits);
      expect(saved.dropped).toBe(0);
      const note = fetchBodyNote(saved);
      expect(note).toContain(`The whole response is saved at ${saved.saved_to}`);
      expect(note).toContain(`read(path: "${saved.saved_to}:${saved.continue_at}")`);
      expect(note).not.toMatch(/not saved/i);
    });
  });
});
