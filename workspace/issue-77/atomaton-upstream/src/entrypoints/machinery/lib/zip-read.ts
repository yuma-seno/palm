/**
 * zip-read.ts — the release asset's entries, as bytes and as text, without a zip binary.
 *
 * The delivery asset is produced by `publish-release.sh` and read back here — in two
 * shapes, because two different questions are asked of it and only one of them is
 * about text.
 *
 * `zipEntries` is the consumer's: the notice and the update both answer "what does
 * this release actually hold", and they read a member as a string. `zipRawEntries` is
 * the verifier's: `src/verify-release-archive.ts` asserts before the asset is
 * published that every member is UTF-8 text and that the member set is the
 * manifest's, and the string reader cannot answer the first — it replaces an invalid
 * sequence with U+FFFD, so a binary arrives as text with one odd character in it.
 *
 * The reader is in this tree rather than delegated to `unzip` because it is
 * load-bearing in both directions at once: the notice and the update both answer "what
 * does this release actually hold", and an environment without the binary would
 * silently degrade every one of those answers into "not computed". Bun ships `zlib`,
 * so the archive's two methods — STORED (0) and DEFLATE (8) — cover every zip `zip`
 * and `publish-release.sh` write, on every platform this runs on. One definition of
 * "read this archive", no dependency on what a runner image happens to have
 * installed.
 *
 * The zip format here is only what such a file can contain: local file headers,
 * one central directory, and an end record. Encrypted and multi-disk archives are
 * out of scope by construction — `publish-release.sh` writes a plain zip — so an
 * entry that claims either is refused rather than half-read.
 */
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
/** The EOCD is at most 22 bytes plus a comment; the comment field may hold 64Ki. */
const EOCD_MAX_SEARCH = 22 + 0xffff;

/** An entry as read: the name, the method, and the compressed bytes, ready to expand. */
interface ZipEntry {
  readonly name: string;
  readonly method: number;
  readonly compressed: Uint8Array;
}

/**
 * Every FILE entry of the zip at `path`, still compressed — the one walk both readers
 * below take.
 *
 * Directories are not entries here even when the archive carries them: a directory
 * member is a zero-byte entry with a trailing slash, and both questions asked of an
 * archive are about files. Every entry's headers are validated first, directory
 * members included, so a malformed archive is refused rather than partly read.
 *
 * Repeated names come back in the order the archive holds them; each reader keeps the
 * first (the format allows duplicates; archives in the wild practically never carry
 * them, and if one turns up it means the producer was rerun over itself).
 */
function readFileEntries(path: string): { entries: ZipEntry[] } | { why: string } {
  let buf: Buffer;
  try {
    buf = readFileSync(path);
  } catch (error) {
    return { why: `could not read the archive at ${path}: ${(error as Error).message}` };
  }

  // Scanning backwards for the EOCD signature: the comment is unbounded from the
  // format's point of view, so the record's position is found, not computed.
  const floor = Math.max(0, buf.length - EOCD_MAX_SEARCH);
  let eocd = -1;
  for (let at = buf.length - 22; at >= floor; at--) {
    if (buf.readUInt32LE(at) === EOCD_SIG) {
      eocd = at;
      break;
    }
  }
  if (eocd === -1) {
    return { why: `${path} does not end like a zip archive (no end-of-central-directory record)` };
  }

  const entryCount = buf.readUInt16LE(eocd + 10);
  const centralOffset = buf.readUInt32LE(eocd + 16);

  const entries: ZipEntry[] = [];
  let at = centralOffset;
  for (let index = 0; index < entryCount; index++) {
    if (at + 46 > buf.length || buf.readUInt32LE(at) !== CENTRAL_SIG) {
      return { why: `${path}'s central directory ends after ${index} of ${entryCount} entries` };
    }
    const method = buf.readUInt16LE(at + 10);
    const compressedSize = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28);
    const extraLength = buf.readUInt16LE(at + 30);
    const commentLength = buf.readUInt16LE(at + 32);
    const localOffset = buf.readUInt32LE(at + 42);
    const name = buf.subarray(at + 46, at + 46 + nameLength).toString("utf8");

    // A comment on an entry is not in scope; claiming one means an archive this
    // producer does not write, so it is refused rather than half-understood.
    if (commentLength !== 0) {
      return { why: `${path}'s entry ${name} carries a central-directory comment, which this reader does not handle` };
    }

    // The local header holds the size fields again; where they differ, the central
    // values win (that is what the format says a streaming writer leaves zero).
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== LOCAL_SIG) {
      return { why: `${path}'s entry ${name} points at a local header that is not one` };
    }
    const localNameLength = buf.readUInt16LE(localOffset + 26);
    const localExtraLength = buf.readUInt16LE(localOffset + 28);
    const dataAt = localOffset + 30 + localNameLength + localExtraLength;
    if (dataAt + compressedSize > buf.length) {
      return { why: `${path}'s entry ${name} claims more bytes than the archive holds` };
    }

    entries.push({ name, method, compressed: buf.subarray(dataAt, dataAt + compressedSize) });
    at += 46 + nameLength + extraLength + commentLength;
  }

  return { entries: entries.filter((entry) => !entry.name.endsWith("/")) };
}

/** One entry's bytes, decompressed. Throws when the archive's method is not one of the two. */
function expand(entry: ZipEntry): Buffer {
  return entry.method === 0 ? Buffer.from(entry.compressed) : inflateRawSync(entry.compressed);
}

/** Every file entry expanded and converted, keeping the first of a repeated name. */
function expanded<T>(
  path: string,
  entries: ZipEntry[],
  convert: (bytes: Buffer) => T,
): { entries: Map<string, T> } | { why: string } {
  const out = new Map<string, T>();
  for (const entry of entries) {
    let value: T;
    try {
      value = convert(expand(entry));
    } catch (error) {
      return { why: `${path}'s entry ${entry.name} could not be expanded: ${(error as Error).message}` };
    }
    if (!out.has(entry.name)) out.set(entry.name, value);
  }
  return { entries: out };
}

/**
 * Every file entry of the zip at `path`, decoded as UTF-8 text, name → content.
 *
 * The decoding is deliberately lossy: an invalid sequence becomes U+FFFD rather than
 * a failure, because this reader's callers read OLD releases too and must keep
 * reading whatever they shipped. What is a failure is an entry that cannot be
 * expanded at all.
 *
 * Whether the asset is text is not this reader's question. Set equality with the
 * manifest, and that every member is UTF-8 text, are asserted on the producing side at
 * publish time by `src/verify-release-archive.ts`; the tolerance here is what older
 * releases, published before that check existed, are still read with.
 */
export function zipEntries(path: string): { entries: Map<string, string> } | { why: string } {
  const read = readFileEntries(path);
  if ("why" in read) return read;
  return expanded(path, read.entries, (bytes) => bytes.toString("utf8"));
}

/**
 * Every file entry of the zip at `path`, undecoded, name → bytes.
 *
 * The same walk, stopped before any conversion: a question about the asset's bytes
 * cannot be answered from `zipEntries`, which is exactly what the release verification
 * needs — an entry that is not UTF-8, and an entry that carries a NUL, are both
 * readable through the lossy decoder and invisible in its output.
 */
export function zipRawEntries(path: string): { entries: Map<string, Uint8Array> } | { why: string } {
  const read = readFileEntries(path);
  if ("why" in read) return read;
  return expanded(path, read.entries, (bytes) => bytes);
}
