/**
 * release-mark.ts — the one place the adopt mark is spelled.
 *
 * ## A mark, and a mention
 *
 * A release says it should be adopted promptly by carrying an HTML comment in its
 * notes. That comment is the MARK, and it is the only thing detection looks for:
 * `update.detection_scope: marked` notices a release by finding the whole comment in
 * the raw body.
 *
 * The token inside it is how prose names the mark -- a config comment, a paragraph
 * explaining the mechanism, a release note announcing an adoption -- and a body that
 * merely mentions the token is NOT marked. The distinction is the reason detection
 * matches the comment rather than the token: `--generate-notes` quotes pull request
 * titles and commit subjects into the body, so a release whose generated notes happen
 * to carry the token would otherwise read as marked without anybody saying so.
 *
 * ## Why one file
 *
 * The mark's ends have to agree -- the workflow that writes it, the notice that reads
 * it, the documentation that tells a person to set it -- and each end spelling the
 * string for itself is a place to drift. This module is the one spelling of it: the
 * notice imports the mark from here and the prose quotes it, so the thing that looks
 * for a mark and the thing that explains one cannot disagree about what a mark is.
 */

/** The token prose names the mark by. Never what detection looks for. */
export const ADOPT_TOKEN = "atomaton:adopt";

/**
 * The mark a release's notes carry when it should be adopted promptly.
 *
 * An HTML comment rather than a visible line, so the rendered notes stay the
 * generated prose they are while the raw body -- which the notice reads -- carries it.
 * `NOTICE_MARKER` is the same shape for the notice it keeps.
 */
export const ADOPT_MARK = `<!-- ${ADOPT_TOKEN} -->`;
