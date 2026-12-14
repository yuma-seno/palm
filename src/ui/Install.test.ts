import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ShareSheet } from './Install'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')

const noop = () => {}
const markup = renderToStaticMarkup(createElement(ShareSheet, { onClose: noop }))

/**
 * The steps iOS installs by. `navigator.share` raises a sheet of the page's own
 * making, and that one has no "Add to Home Screen" row — only the sheet Safari's
 * toolbar button raises does — so the words send the reader to the toolbar and
 * the sheet itself offers nothing to press.
 */
describe('the steps iOS installs by', () => {
  it('sends the reader to the toolbar and the row hidden below the fold', () => {
    expect(markup).toContain(ja.install.stepShare)
    expect(markup).toContain(ja.install.stepAdd)
  })

  it('says which switch decides between a web app and a shortcut', () => {
    expect(markup).toContain(ja.install.openAsApp)
    expect(markup).toContain(ja.install.label)
  })

  it('raises no share sheet of its own: that one cannot install anything', () => {
    expect(markup).not.toContain(ja.invite.share)
  })
})
