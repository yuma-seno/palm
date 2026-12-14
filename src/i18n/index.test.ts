import { afterEach, describe, expect, it, vi } from 'vitest'
import { LANGUAGE_STORAGE_KEY, LANGUAGES } from './languages'
import { resources } from './locales'

/** A `localStorage` answering like the browser's, behind a stubbed `window`. */
const fakeStorage = (saved?: string): Storage => {
  const entries = new Map<string, string>()
  if (saved !== undefined) entries.set(LANGUAGE_STORAGE_KEY, saved)
  return {
    get length() {
      return entries.size
    },
    clear: () => entries.clear(),
    getItem: (key) => entries.get(key) ?? null,
    key: (index) => [...entries.keys()][index] ?? null,
    removeItem: (key) => void entries.delete(key),
    setItem: (key, value) => void entries.set(key, value),
  }
}

/**
 * The browser a test starts the app in: what it remembers from an earlier
 * choice, and what it says it prefers. The suite runs where neither exists, so
 * both are stubbed rather than imitated by the module under test.
 */
const browser = ({
  saved,
  languages,
}: {
  saved?: string
  languages?: string[]
}) => {
  const localStorage = fakeStorage(saved)
  vi.stubGlobal('window', { localStorage })
  vi.stubGlobal(
    'navigator',
    languages ? { languages, language: languages[0] } : {},
  )
  const documentElement = { lang: '' }
  vi.stubGlobal('document', { documentElement })
  return { localStorage, documentElement }
}

/** The app starting behind those stubs: fresh modules, then initialization. */
const start = async () => {
  vi.resetModules()
  const { initializeI18n } = await import('./index')
  await initializeI18n()
  const { default: i18next } = await import('i18next')
  return i18next
}

afterEach(() => vi.unstubAllGlobals())

describe('the language the app starts in', () => {
  it('is English when the browser asks for none of the six', async () => {
    browser({ languages: ['fr-FR', 'de-DE'] })
    expect((await start()).language).toBe('en')
  })

  it('is English when the browser names no language at all', async () => {
    browser({})
    expect((await start()).language).toBe('en')
  })

  it('is the first language the browser names that the app has', async () => {
    browser({ languages: ['fr-FR', 'ja-JP', 'ko-KR'] })
    expect((await start()).language).toBe('ja')
  })

  it('is Simplified Chinese for a Chinese browser', async () => {
    browser({ languages: ['zh-TW', 'en-US'] })
    expect((await start()).language).toBe('zh-Hans')
  })

  it('is Brazilian Portuguese for a Portuguese browser', async () => {
    browser({ languages: ['pt-PT'] })
    expect((await start()).language).toBe('pt-BR')
  })

  it('is the choice somebody saved, whatever the browser asks for', async () => {
    browser({ saved: 'ko', languages: ['es-ES'] })
    expect((await start()).language).toBe('ko')
  })

  it('passes over a saved value the app has no dictionary for', async () => {
    browser({ saved: 'fr', languages: ['es-ES'] })
    expect((await start()).language).toBe('es')
  })

  it('is written onto the document', async () => {
    const { documentElement } = browser({ languages: ['ko-KR'] })
    await start()
    expect(documentElement.lang).toBe('ko')
  })

  it('leaves the document in English when nothing matches', async () => {
    const { documentElement } = browser({ languages: ['fr-FR'] })
    await start()
    expect(documentElement.lang).toBe('en')
  })
})

describe('a manual choice', () => {
  it('is read back as the language it saved', async () => {
    browser({ languages: ['en-US'] })
    vi.resetModules()
    const { getSavedLanguage, saveLanguage } = await import('./index')
    expect(getSavedLanguage()).toBeNull()

    saveLanguage('ja')

    expect(getSavedLanguage()).toBe('ja')
  })

  it('narrows a region-tagged value an older build left behind', async () => {
    browser({ saved: 'zh-CN' })
    vi.resetModules()
    const { getSavedLanguage } = await import('./index')
    expect(getSavedLanguage()).toBe('zh-Hans')
  })

  it('is what the next start uses', async () => {
    browser({ languages: ['en-US'] })
    vi.resetModules()
    const { saveLanguage } = await import('./index')
    saveLanguage('pt-BR')

    expect((await start()).language).toBe('pt-BR')
  })
})

describe('the dictionaries', () => {
  it('cover every language the app lists', () => {
    expect(Object.keys(resources).sort()).toEqual([...LANGUAGES].sort())
  })
})
