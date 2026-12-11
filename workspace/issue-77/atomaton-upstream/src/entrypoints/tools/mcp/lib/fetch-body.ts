/**
 * fetch-body.ts — a fetched response too long to return, on disk, and what stands in for it.
 *
 * ## Why a file
 *
 * A tool result is resent on every later inference of the run, so a page returned whole is
 * paid for on every turn. `fetch` cut the text at `TOOL_OUTPUT_BUDGET` and said
 * `[truncated at 8000 characters]`, which named no way to see the rest. A JSON listing keeps
 * its later entries after the cut, so what was lost was exactly what was being looked for —
 * konban #17 spent about six calls working around one cut. A file is not resent: the head
 * stays in the result, the file sits where `read` and `grep` reach it, and the rest costs one
 * call when it is wanted. Same shape as `get_pr_diff`'s saved diff (Issue #923).
 *
 * ## Why the file is wrapped
 *
 * `read` is addressed by line, so a body written as one 30,000-character line is reachable
 * only in character windows — several calls, and none of them the line a grep hit names
 * (`read` splits such a line, #1060; it does not make one line cheap to read). So a line
 * longer than `FETCH_BODY_LINE_WIDTH` is broken when it is written: nothing is dropped, and
 * reading from the line the result names resumes at the next character of the response. The
 * cost, and it is worth knowing: the file is not byte-for-byte the response, so a value
 * copied out of it may have a line break in it.
 *
 * ## Where the file goes
 *
 * Under `WORKSPACE_PATH`, and that is a constraint rather than a preference: an agent's `read`
 * and `grep` reach the checkout and `WORKSPACE_PATH` and nothing else (`mcp/files.ts`'s
 * `ROOTS` is built from the same constant). A file anywhere else is one this tool wrote and
 * its own caller cannot open.
 *
 * One name per REQUEST, overwritten on every call — the reasoning `pr-diff.ts` gives: the
 * second call answers about the URL as it is at that call, so there is never a stale copy to
 * read by accident, and one path is the whole of what a caller has to remember. The method
 * and body are part of the name as well as the URL, unlike the diff: two POSTs to one URL are
 * two different answers, and the same path for both would hand a caller the wrong one.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { WORKSPACE_PATH } from "../../../../domain/work/workspace.ts";
import { MAX_FILE_BYTES } from "../../../../domain/work/workspace-size.ts";
import { TOOL_OUTPUT_BUDGET } from "../../../../shared/tool-output.ts";

/** The directory the bodies are saved in, under the one path an agent can read them from. */
export const FETCH_BODY_DIR = `${WORKSPACE_PATH}/fetch`;

/**
 * How much of a body the file may hold, in characters.
 *
 * Derived from the ceiling the workspace enforces, in the unit the workspace enforces it in:
 * `workspace-guard` measures a file with `statSync().size`, so the limit is BYTES, and one
 * file over it costs the whole workspace its carry into the next run
 * (`domain/work/workspace-size.ts`). A UTF-16 code unit is at most three UTF-8 bytes, and the
 * file holds at most this many code units, so a budget of a third of the ceiling cannot be written
 * past it whatever the body holds — a Japanese page is three bytes a character where ASCII is one.
 *
 * The cost, and it is the price of a bound a reader can count in the characters they see: a
 * body past this keeps only its front, and an ASCII page is written a third of the size the
 * workspace would have carried. The file says so in its own marker.
 */
export const FETCH_BODY_FILE_BUDGET = Math.floor(MAX_FILE_BYTES / 3);

/**
 * Longest line written to a saved body, in characters.
 *
 * Well under `read`'s 8,000-character budget, so no line can stall a read, and small enough
 * that a caller starting at a line is within a few hundred characters of the part it wants.
 */
export const FETCH_BODY_LINE_WIDTH = 500;

/** The request a saved body belongs to. Its text is what names the file. */
export interface FetchBodyRequest {
  url: string;
  method: string;
  body?: string;
}

/** What one call to `fetch` saved, and where the text it did not return starts. */
export interface SavedFetchBody {
  saved_to: string;
  /** Characters in the response, before any capping — whether or not the file holds them all. */
  chars: number;
  /** Characters of the response the file holds: `chars` less `dropped`, and not the note it carries. */
  saved: number;
  /** Lines in the file, counted the way `read` counts them. */
  lines: number;
  /** Characters of the response the result shows: the head's length, and the index the rest starts at. */
  shown: number;
  /** 1-based line of the file that holds the response from character `shown` on. */
  continue_at: number;
  /** Characters of the response the file does not hold, past the workspace's ceiling. */
  dropped: number;
}

/** One line of the wrapped text, and the character of the response it begins at. */
interface WrappedLine {
  text: string;
  start: number;
}

/** Whether a UTF-16 code unit is the first half of a surrogate pair. */
function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

/**
 * `text` broken into lines no longer than `width`, with the character each line begins at.
 *
 * A break falls where the response already has one, and wherever a line would otherwise run
 * past `width`. The pieces in order are the response — a line's `text` is the response at its
 * `start` — and never is a pair split: half an emoji is not text any reader can put back
 * together.
 */
function wrap(text: string, width: number): WrappedLine[] {
  const lines: WrappedLine[] = [];
  let at = 0;
  for (const paragraph of text.split("\n")) {
    let from = 0;
    do {
      let to = Math.min(from + width, paragraph.length);
      if (to < paragraph.length && isHighSurrogate(paragraph.charCodeAt(to - 1))) to -= 1;
      lines.push({ text: paragraph.slice(from, to), start: at + from });
      from = to;
    } while (from < paragraph.length);
    at += paragraph.length + 1;
  }
  return lines;
}

/** The file one request's body is saved to, under the workspace. */
export function fetchBodyPath(request: FetchBodyRequest): string {
  const url = new URL(request.url);
  const slug = `${url.host}${url.pathname}`
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 60)
    .replace(/[-.]+$/, "");
  // The query is left out of the slug and hashed instead: it is where a token ends up, and a
  // filename is a thing that gets quoted in a comment.
  const digest = createHash("sha256")
    .update(`${request.method} ${request.url}\n${request.body ?? ""}`)
    .digest("hex")
    .slice(0, 12);
  return `${FETCH_BODY_DIR}/${slug === "" ? "" : `${slug}-`}${digest}.txt`;
}

/**
 * The line the file ends with when the response does not fit in it.
 *
 * In the response's own characters, so a reader of the file and a reader of the result are told the
 * same number. Short on purpose: it is what `read` shows at the end of the file, and the result's
 * note is where the sizes are set out.
 */
function droppedMarker(dropped: number): string {
  return `\n\n[${dropped} characters dropped from the end]`;
}

/**
 * Save `text` as this request's file, and say what the result may show and where the rest is.
 *
 * `shown` is where the head ends, and it is a line start of the file by construction: a caller
 * reading from `continue_at` picks up at the next character of the response with nothing
 * repeated and nothing skipped. That is worth up to one line width short of the budget, which
 * is the trade the other way round from a cut mid-line. `continue_at` is inside the file
 * whatever `dropped` says, because the head is a tool result, far below the file's ceiling.
 *
 * The file is filled a whole wrapped line at a time, and every count returned is in characters of
 * the RESPONSE — never of the wrapped text, whose line breaks are not characters the response has.
 * Both matter to what the result can honestly say: a count taken from the wrapped text is out by
 * the breaks inside the part it describes, and a file cut mid-line holds a character that the
 * caller is then told went missing.
 *
 * No fallback to the text when the write fails: a caller handed the text after being told the
 * result is a path is the failure this file exists to end. The error names the path and the
 * reason, which is what a caller can act on.
 */
export function saveFetchBody(
  request: FetchBodyRequest,
  text: string,
  budget: number = TOOL_OUTPUT_BUDGET,
): SavedFetchBody {
  const saved_to = fetchBodyPath(request);
  const wrapped = wrap(text, FETCH_BODY_LINE_WIDTH);

  // The marker's room, reserved at its longest — the number it quotes is never bigger than the
  // response. It comes out of the file's budget rather than sitting on top of it, because the file
  // is what the workspace measures and a file over its ceiling costs the whole workspace its carry
  // into the next run (`domain/work/workspace-size.ts`). `budget` is the head's, not the file's:
  // the two are separate numbers and only the head goes in the result.
  const room = FETCH_BODY_FILE_BUDGET - droppedMarker(text.length).length;

  // Lines are taken whole while they fit, and the counts follow the response rather than the file:
  // `used` is where the file's text ends, `saved` the character of the response that lines up with
  // it.
  let used = 0;
  let saved = 0;
  let kept = 0;
  for (const line of wrapped) {
    const through = used + line.text.length;
    if (through > room) break;
    used = through + 1; // the break that follows the line, inserted only where the response has none
    saved = line.start + line.text.length;
    kept += 1;
  }

  const dropped = text.length - saved;
  const file =
    wrapped.slice(0, kept).map((line) => line.text).join("\n") + (dropped > 0 ? droppedMarker(dropped) : "");

  try {
    mkdirSync(FETCH_BODY_DIR, { recursive: true });
    writeFileSync(saved_to, file);
  } catch (error) {
    throw new Error(`the response from ${request.url} could not be saved to ${saved_to}: ${(error as Error).message}`);
  }

  // The last line start at or before the budget, and always a line the file holds. A budget
  // narrower than one line leaves none, and the head is then a plain cut with the first line
  // named — the degenerate case, since the tool's budget is sixteen line widths.
  let boundary = 0;
  for (let i = 1; i < kept; i += 1) {
    if (wrapped[i]!.start > budget) break;
    boundary = i;
  }
  const shown = boundary === 0 ? Math.min(budget, saved) : wrapped[boundary]!.start;

  const fileLines = file.split("\n");
  if (fileLines.length > 0 && fileLines[fileLines.length - 1] === "") fileLines.pop();

  return {
    saved_to,
    chars: text.length,
    saved,
    lines: fileLines.length,
    shown,
    continue_at: boundary + 1,
    dropped,
  };
}

/**
 * What the result says in place of the body, in the words of what was actually saved.
 *
 * Two sentences for two facts, and they are not interchangeable. A file holding the whole response
 * says so. A file holding the front says how much is in it and how much is not, because `read`
 * answers the end of a capped file exactly as it answers the end of a complete one — "no more
 * lines" — so a note claiming the whole response is how a tail that was never written gets
 * reported as a response that did not have one. The second sentence also says a re-fetch does not
 * help: the same URL writes the same front to the same path.
 */
export function fetchBodyNote(saved: SavedFetchBody): string {
  const where =
    `continue with read(path: "${saved.saved_to}:${saved.continue_at}"), ` +
    `or read from near the end of the file when the end is what you want.`;
  const head = `\n\n[Showing the first ${saved.shown} of ${saved.chars} characters. `;
  if (saved.dropped === 0) {
    return `${head}The whole response is saved at ${saved.saved_to}, ${saved.lines} lines: ${where}]`;
  }
  return (
    `${head}${saved.saved} of them are saved at ${saved.saved_to}, ${saved.lines} lines: ${where} ` +
    `The last ${saved.dropped} characters were not saved anywhere: one workspace file holds at most ` +
    `${FETCH_BODY_FILE_BUDGET} characters, and a second fetch of the same URL keeps the same front ` +
    `rather than the rest.]`
  );
}
