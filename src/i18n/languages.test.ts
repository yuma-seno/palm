import { describe, expect, it } from 'vitest'
import { LANGUAGES, narrowLanguage } from './languages'

describe('the language a tag asks for', () => {
  it('is the tag itself for each of the six', () => {
    for (const language of LANGUAGES) expect(narrowLanguage(language)).toBe(language)
  })

  it('is Simplified Chinese for every Chinese tag', () => {
    expect(narrowLanguage('zh')).toBe('zh-Hans')
    expect(narrowLanguage('zh-CN')).toBe('zh-Hans')
    expect(narrowLanguage('zh-TW')).toBe('zh-Hans')
  })

  it('is Brazilian Portuguese for every Portuguese tag', () => {
    expect(narrowLanguage('pt')).toBe('pt-BR')
    expect(narrowLanguage('pt-PT')).toBe('pt-BR')
  })

  it('ignores the region of the other four', () => {
    expect(narrowLanguage('en-GB')).toBe('en')
    expect(narrowLanguage('ja-JP')).toBe('ja')
    expect(narrowLanguage('ko-KR')).toBe('ko')
    expect(narrowLanguage('es-419')).toBe('es')
  })

  it('is nothing for a language the app does not offer', () => {
    expect(narrowLanguage('fr-FR')).toBeNull()
    expect(narrowLanguage('')).toBeNull()
  })
})
