/**
 * The `--patch-svg-as-text` argument of the web server's argv.
 *
 * The shipped `fetch` treats every `image/*` response as a bitmap: it sniffs
 * png/jpeg/gif/webp magic bytes and throws on anything else. An SVG arrives
 * with content-type `image/svg+xml`, has no bitmap signature, and so is
 * refused whole — body and all, `raw: true` included (#136). But an SVG is
 * also text, and its text is what a caller usually wants: reading a design
 * asset on another branch, checking what a mock-up's paths actually say.
 *
 * This patch rewrites that one branch inside the loaded module before the
 * server starts: `image/svg+xml` falls through to the text path, which hands
 * the body back as-is. Bitmaps are untouched, and so is everything else about
 * the server.
 */

type FetchArgs = { url: string; raw?: boolean; method?: string; body?: string }

/**
 * Why the argv form rather than a fork of `web.ts`: the shipped runtime is
 * replaced wholesale on upgrade, and a fork takes the upgrade's fixes with it
 * the moment the file moves. The patch rides the same module the upgrade
 * ships, so it keeps working across upgrades unless the branch itself is
 * rewritten — and then the failure is loud (the argv's `--patch` argument is
 * not understood, the server refuses to start) rather than silently losing
 * the SVG reading this patch exists for.
 */

/** The branch the shipped server refuses SVGs in, and what it becomes. */
const REFUSED = `if (declared.startsWith("image/")) {`
const PATCHED = `if (declared.startsWith("image/") && !declared.includes("svg")) {`

/**
 * The marker the patched source carries, so a double application is a no-op
 * and a mismatch with an upgraded runtime is detectable rather than silent.
 */
export const PATCH_MARKER = "fetch-patch:svg-as-text-v1"

/**
 * What the server reads before starting the fetch tool. `source` is the whole
 * text of the shipped `web.ts` as the upgrade delivered it.
 */
export function applyPatches(source: string): { code: string; applied: string[] } {
  const applied: string[] = []
  if (source.includes(PATCH_MARKER)) return { code: source, applied: ["already-patched"] }
  if (!source.includes(REFUSED)) {
    // The upgrade rewrote the branch: the patch no longer matches. Say so —
    // the server refusing to start is the signal to re-read web.ts and re-cut
    // this patch against the new source, not something to ride over.
    throw new Error(
      "web-fetch-svg patch: the shipped web.ts no longer contains the bitmap branch this patch matches; re-cut the patch against the upgraded source (#136)",
    )
  }
  return {
    code: source.replace(REFUSED, `${PATCHED} /* ${PATCH_MARKER} */`),
    applied: ["svg-as-text"],
  }
}

/** Only for typing the caller's argv: the patch itself is declared above. */
export type { FetchArgs }
