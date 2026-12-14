import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import { DEFAULT_LANGUAGE, type Language } from './languages'
import { resources } from './locales'

/**
 * Points the app's own i18next at the real dictionaries, in the language asked
 * for, and reads it back with `i18next.t`.
 *
 * The suite runs with no browser to detect a language from and no `main.tsx` to
 * start the app, so the choice is made here instead. The instance is the one
 * `useTranslation` reads, which is what makes a screen rendered in a test say the
 * words a phone would say — and what makes a key the dictionary does not carry
 * fail loudly as the key itself rather than pass as a blank.
 */
export async function speak(language: Language = DEFAULT_LANGUAGE): Promise<void> {
  if (!i18next.isInitialized) {
    await i18next.use(initReactI18next).init({
      resources,
      lng: language,
      fallbackLng: DEFAULT_LANGUAGE,
      interpolation: { escapeValue: false },
      initAsync: false,
    })
    return
  }
  await i18next.changeLanguage(language)
}
