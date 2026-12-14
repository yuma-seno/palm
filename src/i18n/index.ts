import i18next from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  LANGUAGES,
  narrowLanguage,
  type Language,
} from './languages'
import { resources } from './locales'

/** The choice somebody made by hand, or null when nobody has made one. */
export function getSavedLanguage(): Language | null {
  const saved = storage()?.getItem(LANGUAGE_STORAGE_KEY)
  return saved ? narrowLanguage(saved) : null
}

/** Keeps a manual choice for the next start; switching the app is the caller's. */
export function saveLanguage(language: Language): void {
  storage()?.setItem(LANGUAGE_STORAGE_KEY, language)
}

/**
 * Reads the saved choice and then the browser's own order of preference, and
 * gives the result to i18next. Nothing waits on the returned promise: the
 * dictionaries are bundled and `initAsync` is off, so i18next has already
 * chosen by the time this returns, and every later switch reaches
 * `<html lang>` through the listener registered here.
 */
export function initializeI18n(): Promise<void> {
  i18next.on('languageChanged', (language) => {
    document.documentElement.lang = narrowLanguage(language) ?? DEFAULT_LANGUAGE
  })

  return i18next
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      resources,
      supportedLngs: [...LANGUAGES],
      fallbackLng: DEFAULT_LANGUAGE,
      detection: {
        order: ['localStorage', 'navigator'],
        lookupLocalStorage: LANGUAGE_STORAGE_KEY,
        caches: [],
        // A detected tag that is none of the six is left as it is, so i18next
        // passes over it and reads the next one the browser named.
        convertDetectedLanguage: (tag) => narrowLanguage(tag) ?? tag,
      },
      interpolation: { escapeValue: false },
      initAsync: false,
    })
    .then(() => undefined)
}

/**
 * The browser's own storage, or nothing where reaching it is denied — an
 * installed app can be opened in a context that throws instead of answering.
 */
function storage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}
