import type { Resource } from 'i18next'
import { en } from './en'
import { es } from './es'
import { ja } from './ja'
import { ko } from './ko'
import { ptBR } from './pt-BR'
import { zhHans } from './zh-Hans'

export const resources = {
  en: { translation: en },
  ja: { translation: ja },
  'zh-Hans': { translation: zhHans },
  ko: { translation: ko },
  es: { translation: es },
  'pt-BR': { translation: ptBR },
} satisfies Resource
