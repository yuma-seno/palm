import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import { resources } from './locales'

/**
 * The app itself starting, for a test that renders a screen: `main.tsx` gives
 * i18next the dictionaries before the first render, and a screen that names a
 * hand asks it for the name rather than holding one. Without this a screen
 * rendered in a test draws the key it would have looked up.
 *
 * English, because the dictionaries are the same in every language and English is
 * the one this app reads when nothing has been chosen.
 */
export function initializeTestI18n(): Promise<void> {
  return i18next
    .use(initReactI18next)
    .init({ resources, lng: 'en', fallbackLng: false, initAsync: false })
    .then(() => undefined)
}
