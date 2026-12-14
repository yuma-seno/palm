/**
 * The languages the app offers. English is first because it is the one a person
 * whose browser asks for none of the others gets.
 */
export const LANGUAGES = ['en', 'ja', 'zh-Hans', 'ko', 'es', 'pt-BR'] as const

export type Language = (typeof LANGUAGES)[number]

export const DEFAULT_LANGUAGE: Language = 'en'

/** Where a manual choice is kept, read back before the browser is asked. */
export const LANGUAGE_STORAGE_KEY = 'palm.language'

/**
 * The offered language a browser tag asks for, or null when it asks for none.
 *
 * Only one Chinese and one Portuguese are offered, so every `zh-*` is served as
 * `zh-Hans` and every `pt-*` as `pt-BR` -- a preference for the other script or
 * the other continent is still a preference for the language. The remaining
 * four are told apart by their primary subtag alone: `en-GB`, `ja-JP` and
 * `es-419` each mean the language this app has.
 */
export function narrowLanguage(tag: string): Language | null {
  switch (tag.toLowerCase().split(/[-_]/)[0]) {
    case 'en':
      return 'en'
    case 'ja':
      return 'ja'
    case 'zh':
      return 'zh-Hans'
    case 'ko':
      return 'ko'
    case 'es':
      return 'es'
    case 'pt':
      return 'pt-BR'
    default:
      return null
  }
}
