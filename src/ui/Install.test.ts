import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ShareSheet } from './Install'

const noop = () => {}
const markup = renderToStaticMarkup(createElement(ShareSheet, { onClose: noop }))

/**
 * The steps iOS installs by. `navigator.share` raises a sheet of the page's own
 * making, and that one has no 「ホーム画面に追加」 row — only the sheet Safari's
 * toolbar button raises does — so the words send the reader to the toolbar and
 * the sheet itself offers nothing to press.
 */
describe('the steps iOS installs by', () => {
  it('sends the reader to the toolbar and the row hidden below the fold', () => {
    expect(markup).toContain('ツールバーの共有')
    expect(markup).toContain('「ホーム画面に追加」')
  })

  it('says which switch decides between a web app and a shortcut', () => {
    expect(markup).toContain('「ウェブアプリとして開く」')
    expect(markup).toContain('ショートカット')
  })

  it('raises no share sheet of its own: that one cannot install anything', () => {
    expect(markup).not.toContain('共有を開く')
  })
})
