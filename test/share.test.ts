import { expect, test, vi } from 'vitest'
import { copyLink, shareLink, shareTarget } from '../src/ui/share'

const URL = 'https://palm.example/r/AB12'

test('copying hands the browser clipboard the room link', async () => {
  const writeText = vi.fn(async () => {})
  expect(await copyLink(URL, shareTarget({ clipboard: { writeText } }))).toBe(true)
  expect(writeText).toHaveBeenCalledWith(URL)
})

test('the clipboard is called on itself, as a browser requires', async () => {
  let receiver: unknown
  const clipboard = {
    async writeText(this: unknown) {
      receiver = this
    },
  }
  await copyLink(URL, shareTarget({ clipboard }))
  expect(receiver).toBe(clipboard)
})

test('a browser with no clipboard has nothing to copy with', () => {
  expect(shareTarget({}).copy).toBeUndefined()
})

test('a copy the browser refuses is not reported as copied', async () => {
  const writeText = async () => {
    throw new Error('NotAllowedError')
  }
  expect(await copyLink(URL, shareTarget({ clipboard: { writeText } }))).toBe(false)
})

test('sharing hands the browser share sheet the room link', async () => {
  const share = vi.fn(async () => {})
  await shareLink(URL, shareTarget({ share }))
  expect(share).toHaveBeenCalledWith({ url: URL })
})

test('a browser with no share sheet offers no share', () => {
  expect(shareTarget({}).share).toBeUndefined()
})

test('closing the share sheet without picking anything is not an error', async () => {
  const share = async () => {
    throw Object.assign(new Error('aborted'), { name: 'AbortError' })
  }
  await expect(shareLink(URL, shareTarget({ share }))).resolves.toBeUndefined()
})

test('a share that fails leaves the link to be copied instead', async () => {
  await expect(shareLink(URL, shareTarget({}))).resolves.toBeUndefined()
})
