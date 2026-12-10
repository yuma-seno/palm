import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Pill } from './Pill'
import { copyLink, shareLink, shareTarget } from './share'
import { x } from './design'

/** How long the copy button says what it did before offering again. */
const CONFIRM_MS = 2000

/**
 * The room link, handed over without the QR: a copy for anything that can paste
 * and, where the device has one, its own share sheet. Both chips keep the code
 * chip's shape and sit two abreast under the QR's width.
 */
export function InviteLink({ url, top }: { url: string; top: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const target = shareTarget(navigator)

  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    if (!(await copyLink(url, target))) return
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), CONFIRM_MS)
  }

  const chip = (left: string): CSSProperties => ({
    top,
    left,
    right: 'auto',
    width: x(120),
    height: 34,
    borderRadius: 17,
    fontSize: 13,
  })

  return (
    <>
      <Pill onPress={copy} style={chip(x(69))}>
        {copied ? 'コピーしました' : 'コピー'}
      </Pill>
      {target.share !== undefined && (
        <Pill onPress={() => void shareLink(url, target)} style={chip(x(201))}>
          共有
        </Pill>
      )}
    </>
  )
}
