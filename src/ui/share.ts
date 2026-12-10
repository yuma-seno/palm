/**
 * What the two invite buttons need from the device, as far as they touch it:
 * `navigator.clipboard.writeText` and `navigator.share`. Naming them here keeps
 * both calls out of the screen, and lets a test hand over a device of its own.
 */
export type ShareTarget = {
  copy?: (url: string) => Promise<void>
  share?: (url: string) => Promise<void>
}

/** The half of `navigator` these buttons read, so a test can be the navigator. */
export type NavigatorLike = {
  clipboard?: { writeText?: (url: string) => Promise<void> }
  share?: (data: { url: string }) => Promise<void>
}

/** The clipboard and the share sheet this browser has, if it has them at all. */
export function shareTarget(navigator: NavigatorLike): ShareTarget {
  const clipboard = navigator.clipboard
  const write = clipboard?.writeText
  const sheet = navigator.share
  return {
    // Through the object they came from: a browser's clipboard and share sheet
    // are Web IDL methods, and one called detached throws Illegal invocation.
    copy: write && clipboard ? (url) => write.call(clipboard, url) : undefined,
    share: sheet ? (url) => sheet.call(navigator, { url }) : undefined,
  }
}

/**
 * Put the link on the clipboard, answering whether it landed: a browser refuses
 * without permission or outside a secure context, and the button must not say
 * it copied when nothing reached the clipboard.
 */
export async function copyLink(url: string, target: ShareTarget): Promise<boolean> {
  if (target.copy === undefined) return false
  try {
    await target.copy(url)
    return true
  } catch {
    return false
  }
}

/**
 * Hand the link to the device's own share sheet. Closing that sheet without
 * picking anything rejects with AbortError, which is somebody changing their
 * mind rather than a failure, so no rejection is shown at all -- and the copy
 * button beside this one is what the devices without a sheet use.
 */
export async function shareLink(url: string, target: ShareTarget): Promise<void> {
  try {
    await target.share?.(url)
  } catch {
    // Nothing worth saying: the link is still on the screen to copy.
  }
}
