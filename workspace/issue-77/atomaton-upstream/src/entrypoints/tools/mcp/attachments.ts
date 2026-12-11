#!/usr/bin/env bun
/**
 * attachments.ts — the three things about files a run cannot do through the shell:
 * read a document a person attached to an issue (`fetch_attachment`), attach a file
 * to the thread the way a person drags one in (`attach_file`), and put a document
 * where a person can open it (`publish_draft`, onto an orphan branch).
 *
 * ## Why a server, and not the shell
 *
 * All three are refused there. `curl` and `wget` are routed away from the shell by
 * `shell-guard`, so a GET has no way to run at all — measured, the command is
 * refused before a request is built. Every mutating `git` subcommand is refused
 * the same way, and `commit_and_push` names a branch from the work-branch
 * convention and can build no other.
 *
 * ## `fetch_attachment` writes the bytes instead of the conversation
 *
 * Handing a document back through the conversation does not work: measured, one
 * pasted that way arrives as 8,000 characters of mojibake and is cut off. So the
 * body is written under `/tmp` and the answer is a path, which the run can then
 * open, edit and publish.
 *
 * It sends no credential. A public asset answers an anonymous GET with the bytes,
 * and there a token accepted and a token ignored are the same response — so there
 * is no observation the credential buys here, and one fewer place it goes. What
 * that costs is in the refusal a `404` produces: "not there" and "not visible to
 * this run" are the same answer. The redirect GitHub answers with is followed
 * inside the same call, because the signed URL behind it expires in five minutes
 * and a `Location` handed back would be dead by the second call.
 *
 * ## Why an orphan branch is published from here too
 *
 * The other half of the same question — where a document that is not a
 * deliverable lives — is an orphan branch, and it is reached from here because
 * the shell cannot do it either. What makes it a *credential* question is that
 * this is a tool server: it runs `git` in its own process, and the checkout it
 * inherits already carries what `actions/checkout` wrote into `.git/config`. No
 * token is read here and none is passed — the point is that the command runs
 * where the run's own credential is, rather than in a shell that has none.
 *
 * ## `attach_file` is the one tool here that spends the token
 *
 * It sends the token to two hosts, and both are names rather than anything derived
 * from a caller's argument: `api.github.com`, for the one read of the repository's
 * numeric id the upload requires, and `uploads.github.com`, where the bytes go — the
 * single endpoint gh's own `--attach` uses. `uploads.github.com` is the host this
 * change added. The other two tools deliberately send nothing, so the boundary
 * comment in `defaults.yaml` names which one spends it and where.
 *
 * An upload cannot be undone: there is no endpoint to delete an asset. That is why
 * every file is validated before the first byte goes out, and why a failure part-way
 * stops rather than carrying on over the rest.
 *
 * ## Where the three tools live
 *
 * This file is the server and nothing else: the hardening, the three tool definitions,
 * and the entry. What each tool does is under `lib/attachments/`, one module per tool —
 * `fetch-attachment.ts`, `attach-file.ts`, `publish-draft.ts` — with the few things more
 * than one of them answers with in `shared.ts`. `lib/` is excluded from the bundle walk
 * (`src/build-dist.ts`), so a module there is inlined into this server rather than
 * shipped as a second script nobody runs.
 */
import { buildMcpTools, defineMcpTool, serveMcpServer } from "../../../adapters/mcp/mcp-tool.ts";
import { hardenCredentialHolder } from "../lib/harden.ts";
import { ATTACH_DESCRIPTION, ATTACH_SCHEMA, attachFile } from "./lib/attachments/attach-file.ts";
import {
  FETCH_ATTACHMENT_DESCRIPTION,
  FETCH_ATTACHMENT_SCHEMA,
  fetchAttachment,
} from "./lib/attachments/fetch-attachment.ts";
import {
  PUBLISH_DRAFT_DESCRIPTION,
  PUBLISH_DRAFT_SCHEMA,
  publishDraft,
} from "./lib/attachments/publish-draft.ts";
import { log } from "./lib/attachments/shared.ts";

// This path is the server: `run_as_untrusted.sh` and the tools file name it, and the
// contract tests read the pieces they drive from here. So every name this file exported
// before the split is still exported here, from the module that now owns it — the three
// tools' insides moved to `lib/attachments/`, their surface did not.
export {
  ATTACHMENT_DIR,
  attachmentPathFor,
  attachmentUrlAllowed,
  attachmentUrlFrom,
  downloadAttachment,
  FETCH_ATTACHMENT_SCHEMA,
} from "./lib/attachments/fetch-attachment.ts";
export {
  ATTACH_BUDGET_MS,
  ATTACH_SCHEMA,
  ATTACH_TYPES,
  IMAGE_LIMIT_BYTES,
  MAX_ATTACH_FILES,
  VIDEO_LIMIT_BYTES,
  attachFile,
  attachTypeFor,
  isSingleImage,
  markdownFor,
  repositoryIdFor,
  resolveAttachFiles,
  supportedExtensions,
  uploadAttachment,
  uploadRefusal,
} from "./lib/attachments/attach-file.ts";
export {
  INLINE_IMAGE_EXTENSIONS,
  PUBLISH_DRAFT_SCHEMA,
  blobUrlFor,
  extensionOf,
  indexInfoFor,
  inlineImageFor,
  rawUrlFor,
  resolveDraftFiles,
} from "./lib/attachments/publish-draft.ts";
export { REQUEST_ABORT_MS, UPLOAD_LIMIT_BYTES } from "./lib/attachments/shared.ts";
export type { AttachFile, AttachHosts } from "./lib/attachments/attach-file.ts";
export type { DraftFile } from "./lib/attachments/publish-draft.ts";

// On the trusted OS user: this process holds a credential, and the shell and every
// third-party server run as a different one, so neither can read its environment.
// Within this class it still makes itself unreadable to its peers and drops
// writable directories from its PATH. See `../lib/harden.ts`.
hardenCredentialHolder(log);

const { tools, dispatch } = buildMcpTools([
  defineMcpTool({
    name: "publish_draft",
    description: PUBLISH_DRAFT_DESCRIPTION,
    schema: PUBLISH_DRAFT_SCHEMA,
    handler: publishDraft,
  }),
  defineMcpTool({
    name: "fetch_attachment",
    description: FETCH_ATTACHMENT_DESCRIPTION,
    schema: FETCH_ATTACHMENT_SCHEMA,
    handler: fetchAttachment,
  }),
  defineMcpTool({
    name: "attach_file",
    description: ATTACH_DESCRIPTION,
    schema: ATTACH_SCHEMA,
    handler: attachFile,
  }),
]);

async function main(): Promise<void> {
  await serveMcpServer({ name: "atomaton-attachments-mcp", version: "1.0.0", tools, dispatch, log });
}
if (import.meta.main) void main();
